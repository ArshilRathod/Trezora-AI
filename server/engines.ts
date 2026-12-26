import {
  BASE_DATE,
  newId,
  recordAudit,
  type AgentRun,
  type AgentToolLog,
  type Approval,
  type FundingPlan,
  type FundingSource,
  type Investigation,
  type LegalEntity,
  type Store,
} from './store.ts'
import { addDaysISO, formatMoney, formatMoneyInt, formatSigned, roundMoney, roundTo, toNum } from './money.ts'

export function calculateSourceFundingCost(params: {
  principal_usd: number
  annual_interest_rate: number
  duration_days: number
  variable_fee_rate?: number
  fixed_fee_usd?: number
}) {
  const principal = roundMoney(params.principal_usd)
  const rate = toNum(params.annual_interest_rate)
  const varFeeRate = toNum(params.variable_fee_rate)
  const fixFee = principal > 0 ? roundMoney(params.fixed_fee_usd) : 0

  if (principal <= 0) {
    return {
      principal_usd: 0,
      interest_cost_usd: 0,
      variable_fee_cost_usd: 0,
      fixed_fee_usd: 0,
      total_cost_usd: 0,
      effective_annualized_rate: 0,
    }
  }

  const days = params.duration_days
  const interest = roundMoney((principal * rate * days) / 365)
  const varFee = roundMoney(principal * varFeeRate)
  const total = roundMoney(interest + varFee + fixFee)
  const effRate = days > 0 ? (total / principal) * (365 / days) : 0

  return {
    principal_usd: principal,
    interest_cost_usd: interest,
    variable_fee_cost_usd: varFee,
    fixed_fee_usd: fixFee,
    total_cost_usd: total,
    effective_annualized_rate: roundTo(effRate, 6),
  }
}

export function getEntityOpeningBalanceUsd(db: Store, entityId: string): number {
  const total = db.accounts
    .filter((a) => a.entity_id === entityId && a.is_active)
    .reduce((acc, a) => acc + a.balance_usd, 0)
  return roundMoney(total)
}

export interface ForecastFlowInput {
  day_offset: number
  amount_usd: number
  category?: string
  description?: string
  counterparty?: string
  status?: string
}

export function computeForecastFromFlows(params: {
  opening_balance_usd: number
  min_reserve_usd: number
  flows: ForecastFlowInput[]
  horizon_days?: number
  start_date?: string
  warning_buffer_usd?: number
}) {
  const opening = roundMoney(params.opening_balance_usd)
  const minRes = roundMoney(params.min_reserve_usd)
  const horizonDays = params.horizon_days ?? 30
  const warnThreshold = roundMoney(minRes + toNum(params.warning_buffer_usd))
  const base = params.start_date || BASE_DATE

  const grouped = new Map<number, ForecastFlowInput[]>()
  for (const f of params.flows) {
    const off = Math.trunc(f.day_offset)
    if (off >= 0 && off <= horizonDays) {
      const list = grouped.get(off) || []
      list.push(f)
      grouped.set(off, list)
    }
  }

  let running = opening
  let minBalance = opening
  let minBalanceDay = 0
  let firstBreachDay: number | null = null
  let firstBreachShortfall = 0
  let totalInflows = 0
  let totalOutflows = 0

  const timeline = []
  for (let d = 0; d <= horizonDays; d++) {
    const dayFlows = grouped.get(d) || []
    let dayIn = 0
    let dayOut = 0
    const events = []
    for (const f of dayFlows) {
      const amt = roundMoney(f.amount_usd)
      if (amt >= 0) dayIn += amt
      else dayOut += amt
      events.push({
        category: f.category || 'other',
        description: f.description || '',
        amount_usd: amt,
        counterparty: f.counterparty || '',
        status: f.status || 'scheduled',
      })
    }
    const openingDay = running
    running = roundMoney(running + dayIn + dayOut)
    totalInflows = roundMoney(totalInflows + dayIn)
    totalOutflows = roundMoney(totalOutflows + Math.abs(dayOut))

    const reserveGap = roundMoney(running - minRes)
    const breached = running < minRes
    const warning = !breached && running < warnThreshold

    if (breached && firstBreachDay === null) {
      firstBreachDay = d
      firstBreachShortfall = roundMoney(minRes - running)
    }
    if (running < minBalance) {
      minBalance = running
      minBalanceDay = d
    }

    timeline.push({
      day: d,
      date: addDaysISO(base, d),
      opening_balance_usd: openingDay,
      inflows_usd: roundMoney(dayIn),
      outflows_usd: roundMoney(Math.abs(dayOut)),
      net_flow_usd: roundMoney(dayIn + dayOut),
      closing_balance_usd: running,
      min_reserve_usd: minRes,
      reserve_gap_usd: reserveGap,
      breached,
      warning,
      events,
    })
  }

  const requiredFunding = roundMoney(Math.max(0, minRes - minBalance))
  const endingSurplus = roundMoney(Math.max(0, running - minRes))
  let riskStatus = 'healthy'
  if (requiredFunding > 0) riskStatus = minBalance < 0 ? 'critical' : 'warning'
  else if (minBalance < warnThreshold) riskStatus = 'watch'

  return {
    horizon_days: horizonDays,
    opening_balance_usd: opening,
    ending_balance_usd: running,
    min_reserve_usd: minRes,
    warning_threshold_usd: warnThreshold,
    total_inflows_usd: totalInflows,
    total_outflows_usd: totalOutflows,
    min_projected_balance_usd: minBalance,
    min_balance_day: minBalanceDay,
    first_breach_day: firstBreachDay,
    first_breach_shortfall_usd: firstBreachShortfall,
    required_funding_usd: requiredFunding,
    expected_surplus_usd: endingSurplus,
    risk_status: riskStatus,
    timeline,
    assumptions: {
      calculation_method: 'deterministic_scheduled_cash_flow_rollup',
      currency: 'USD',
      monetary_precision: 'ROUND_HALF_UP (2 decimal places)',
      includes_projected_flows: horizonDays > 30,
    },
  }
}

export function forecastEntityLiquidity(
  db: Store,
  entity: LegalEntity,
  horizonDays = 30,
  warningBufferUsd = 0
) {
  const opening = getEntityOpeningBalanceUsd(db, entity.id)
  const cfRows = db.cashFlows
    .filter((cf) => cf.entity_id === entity.id && cf.day_offset <= horizonDays)
    .sort((a, b) => a.day_offset - b.day_offset)

  const res = computeForecastFromFlows({
    opening_balance_usd: opening,
    min_reserve_usd: entity.min_cash_reserve_usd,
    flows: cfRows.map((cf) => ({
      day_offset: cf.day_offset,
      amount_usd: cf.amount_usd,
      category: cf.category,
      description: cf.description,
      counterparty: cf.counterparty,
      status: cf.status,
    })),
    horizon_days: horizonDays,
    start_date: BASE_DATE,
    warning_buffer_usd: warningBufferUsd,
  })

  return {
    ...res,
    entity_id: entity.id,
    entity_code: entity.code,
    entity_name: entity.name,
    country_code: entity.country_code,
    functional_currency: entity.functional_currency,
    is_synthetic: true,
  }
}

export function getFxRateMap(db: Store): Map<string, number> {
  const m = new Map<string, number>()
  for (const q of db.fxQuotes) {
    m.set(`${q.base_currency}/${q.quote_currency}`, q.rate)
  }
  return m
}

export function computeGlobalTreasurySummary(db: Store, horizonDays = 30) {
  const entities = [...db.entities].sort((a, b) => a.code.localeCompare(b.code))
  let totalCash = 0
  let totalObligations = 0
  let totalInflows = 0
  let totalFundingReq = 0
  let totalSurplus = 0
  const currencyTotals = new Map<string, number>()
  const entitySummaries = []
  const countriesSet = new Set<string>()

  for (const ent of entities) {
    countriesSet.add(ent.country_code)
    const fc = forecastEntityLiquidity(db, ent, horizonDays)
    totalCash = roundMoney(totalCash + fc.opening_balance_usd)
    totalObligations = roundMoney(totalObligations + fc.total_outflows_usd)
    totalInflows = roundMoney(totalInflows + fc.total_inflows_usd)
    totalFundingReq = roundMoney(totalFundingReq + fc.required_funding_usd)
    totalSurplus = roundMoney(totalSurplus + fc.expected_surplus_usd)

    for (const acc of db.accounts) {
      if (acc.entity_id === ent.id && acc.is_active) {
        currencyTotals.set(acc.currency, roundMoney((currencyTotals.get(acc.currency) || 0) + acc.balance_usd))
      }
    }

    entitySummaries.push({
      entity_id: ent.id,
      code: ent.code,
      name: ent.name,
      country_code: ent.country_code,
      currency: ent.functional_currency,
      cash_usd: fc.opening_balance_usd,
      obligations_usd: fc.total_outflows_usd,
      inflows_usd: fc.total_inflows_usd,
      min_reserve_usd: ent.min_cash_reserve_usd,
      min_projected_balance_usd: fc.min_projected_balance_usd,
      first_breach_day: fc.first_breach_day,
      required_funding_usd: fc.required_funding_usd,
      surplus_usd: fc.expected_surplus_usd,
      risk_status: fc.risk_status,
    })
  }

  const rates = getFxRateMap(db)
  let fxExposureUsd = 0
  for (const ex of db.fxExposures) {
    const usdVal =
      ex.exposure_currency === 'USD'
        ? ex.amount
        : roundMoney(ex.amount * (rates.get(`${ex.exposure_currency}/USD`) ?? 1))
    fxExposureUsd = roundMoney(fxExposureUsd + usdVal * (1 - ex.hedge_ratio))
  }

  const groupNetPosition = roundMoney(totalCash - totalObligations)

  return {
    as_of_horizon_days: horizonDays,
    total_global_cash_usd: totalCash,
    total_obligations_usd: totalObligations,
    total_scheduled_inflows_usd: totalInflows,
    net_liquidity_position_usd: groupNetPosition,
    available_surplus_usd: totalSurplus,
    total_funding_required_usd: totalFundingReq,
    fx_net_unhedged_exposure_usd: fxExposureUsd,
    legal_entities_count: entities.length,
    countries_count: countriesSet.size,
    currencies_count: currencyTotals.size,
    entities_at_risk: entitySummaries.filter((e) => e.risk_status === 'warning' || e.risk_status === 'critical'),
    cash_by_entity: entitySummaries,
    cash_by_currency: Array.from(currencyTotals.entries())
      .map(([currency, balance_usd]) => ({ currency, balance_usd }))
      .sort((a, b) => b.balance_usd - a.balance_usd),
    is_synthetic: true,
    data_label: 'Synthetic Demonstration Data',
  }
}

export interface OptimizerSourceInput {
  id?: string
  code: string
  name: string
  source_type: string
  currency?: string
  max_available_usd: number
  annual_interest_rate: number
  variable_fee_rate?: number
  fixed_fee_usd?: number
  max_duration_days?: number
  is_active?: boolean
}

export function optimizeFunding(params: {
  required_amount_usd: number
  sources: OptimizerSourceInput[]
  duration_days?: number
  entity_borrowing_limit_usd?: number | null
  prefer_internal_order?: boolean
}) {
  const required = roundMoney(params.required_amount_usd)
  const durationDays = params.duration_days ?? 30
  const preferInternal = params.prefer_internal_order ?? true

  if (durationDays <= 0) throw new Error('Duration days must be positive.')

  const eligible: Array<OptimizerSourceInput & { cap: number }> = []
  const excluded: Array<{ code: string; name: string; reason: string }> = []

  for (const s of params.sources) {
    if (s.is_active === false) {
      excluded.push({ code: s.code, name: s.name, reason: 'Source is inactive' })
      continue
    }
    const maxDur = Math.trunc(s.max_duration_days ?? 180)
    if (durationDays > maxDur) {
      excluded.push({
        code: s.code,
        name: s.name,
        reason: `Requested duration (${durationDays}d) exceeds max (${maxDur}d)`,
      })
      continue
    }
    const cap = roundMoney(s.max_available_usd)
    if (cap <= 0) {
      excluded.push({ code: s.code, name: s.name, reason: 'Available capacity is USD 0' })
      continue
    }
    eligible.push({ ...s, cap })
  }

  const baseAssumptions = {
    formula: 'Interest = Principal × Annual Rate × Days / 365; Total = Interest + Variable Fee + Fixed Fee',
    day_count_convention: 'ACT/365 Simple Interest',
    solver: 'Deterministic Exact Min-Cost Allocation Solver (Node.js)',
    duration_days: durationDays,
    authoritative_cost_precision: 'ROUND_HALF_UP (2 decimal places)',
  }

  if (required <= 0) {
    return {
      required_amount_usd: 0,
      allocated_amount_usd: 0,
      duration_days: durationDays,
      solver_status: 'OPTIMAL',
      feasibility_status: 'no_funding_needed',
      total_cost_usd: 0,
      alternative_label: 'External Bank-Only Alternative',
      alternative_bank_only_cost_usd: 0,
      alternative_interest_cost_usd: 0,
      alternative_fee_cost_usd: 0,
      alternative_breakdown: [],
      savings_usd: 0,
      savings_pct: 0,
      allocations: [],
      excluded_sources: excluded,
      constraints: ['No funding deficit detected; required funding is USD 0.'],
      assumptions: baseAssumptions,
      explanation: 'Projected balances remain at or above the minimum cash reserve across the horizon. No funding draw is required.',
    }
  }

  const totalCapacity = roundMoney(eligible.reduce((acc, s) => acc + s.cap, 0))
  if (totalCapacity < required) {
    return {
      required_amount_usd: required,
      allocated_amount_usd: 0,
      duration_days: durationDays,
      solver_status: 'INFEASIBLE',
      feasibility_status: 'infeasible_insufficient_capacity',
      total_cost_usd: 0,
      alternative_label: 'External Bank-Only Alternative',
      alternative_bank_only_cost_usd: 0,
      alternative_interest_cost_usd: 0,
      alternative_fee_cost_usd: 0,
      alternative_breakdown: [],
      savings_usd: 0,
      savings_pct: 0,
      allocations: [],
      excluded_sources: excluded,
      constraints: [
        `Total eligible funding capacity (USD ${formatMoney(totalCapacity)}) is below required funding (USD ${formatMoney(required)}).`,
        `Shortfall beyond all available sources: USD ${formatMoney(required - totalCapacity)}.`,
      ],
      assumptions: baseAssumptions,
      explanation: `Optimization is infeasible: available capacity of USD ${formatMoney(totalCapacity)} cannot cover the required USD ${formatMoney(required)}.`,
    }
  }

  const constraintsDesc = [`Total allocation must equal required funding of USD ${formatMoney(required)}.`]
  for (const s of eligible) {
    constraintsDesc.push(
      `${s.name} (${s.code}): max capacity USD ${formatMoney(s.cap)}, rate ${(toNum(s.annual_interest_rate) * 100).toFixed(2)}% APR, variable fee ${(toNum(s.variable_fee_rate) * 100).toFixed(2)}%.`
    )
  }

  const extCapLimit =
    params.entity_borrowing_limit_usd !== null && params.entity_borrowing_limit_usd !== undefined
      ? roundMoney(params.entity_borrowing_limit_usd)
      : null
  if (extCapLimit !== null && eligible.some((s) => s.source_type === 'external_bank')) {
    constraintsDesc.push(`External bank borrowing capped at entity limit USD ${formatMoney(extCapLimit)}.`)
  }

  // Exact min-cost solver across all subsets of fixed-fee sources (typically 3 sources -> 8 subsets)
  const unitCostOf = (s: OptimizerSourceInput) => {
    const base = (toNum(s.annual_interest_rate) * durationDays) / 365 + toNum(s.variable_fee_rate)
    const tieBreak = preferInternal && s.source_type !== 'external_bank' ? 0 : 1e-9
    return base + tieBreak
  }

  const fixedFeeSources = eligible.filter((s) => toNum(s.fixed_fee_usd) > 0)
  const subsetCount = 1 << Math.min(fixedFeeSources.length, 10)
  let bestAlloc: Map<string, number> | null = null
  let bestObj = Number.POSITIVE_INFINITY

  for (let mask = 0; mask < subsetCount; mask++) {
    const disabled = new Set<string>()
    fixedFeeSources.forEach((s, idx) => {
      if ((mask & (1 << idx)) === 0) disabled.add(s.code)
    })

    const active = eligible
      .filter((s) => !disabled.has(s.code))
      .sort((a, b) => unitCostOf(a) - unitCostOf(b))

    const alloc = new Map<string, number>()
    let remaining = required
    let extUsed = 0
    for (const s of active) {
      if (remaining <= 0) break
      let limit = s.cap
      if (s.source_type === 'external_bank' && extCapLimit !== null) {
        limit = Math.max(0, Math.min(limit, roundMoney(extCapLimit - extUsed)))
      }
      const take = roundMoney(Math.min(remaining, limit))
      if (take > 0) {
        alloc.set(s.code, take)
        remaining = roundMoney(remaining - take)
        if (s.source_type === 'external_bank') extUsed = roundMoney(extUsed + take)
      }
    }

    if (remaining > 0.01) continue

    let obj = 0
    for (const s of active) {
      const amt = alloc.get(s.code) || 0
      if (amt > 0) {
        obj += amt * unitCostOf(s) + toNum(s.fixed_fee_usd)
      }
    }
    if (obj < bestObj) {
      bestObj = obj
      bestAlloc = alloc
    }
  }

  if (!bestAlloc) {
    return {
      required_amount_usd: required,
      allocated_amount_usd: 0,
      duration_days: durationDays,
      solver_status: 'INFEASIBLE',
      feasibility_status: 'infeasible_constraints',
      total_cost_usd: 0,
      alternative_label: 'External Bank-Only Alternative',
      alternative_bank_only_cost_usd: 0,
      alternative_interest_cost_usd: 0,
      alternative_fee_cost_usd: 0,
      alternative_breakdown: [],
      savings_usd: 0,
      savings_pct: 0,
      allocations: [],
      excluded_sources: excluded,
      constraints: constraintsDesc,
      assumptions: baseAssumptions,
      explanation: 'Solver could not find a feasible allocation satisfying all constraints (e.g., entity borrowing cap).',
    }
  }

  let totalAllocated = 0
  let totalCost = 0
  const allocations = eligible.map((s) => {
    const raw = roundMoney(bestAlloc!.get(s.code) || 0)
    const amt = raw < 0.01 ? 0 : raw
    const cost = calculateSourceFundingCost({
      principal_usd: amt,
      annual_interest_rate: s.annual_interest_rate,
      duration_days: durationDays,
      variable_fee_rate: s.variable_fee_rate,
      fixed_fee_usd: s.fixed_fee_usd,
    })
    totalAllocated = roundMoney(totalAllocated + amt)
    totalCost = roundMoney(totalCost + cost.total_cost_usd)
    return {
      funding_source_id: s.id ?? null,
      source_code: s.code,
      source_name: s.name,
      source_type: s.source_type,
      currency: s.currency || 'USD',
      max_available_usd: s.cap,
      allocated_amount_usd: amt,
      utilization_pct: s.cap > 0 ? roundTo((amt / s.cap) * 100, 2) : 0,
      annual_interest_rate: toNum(s.annual_interest_rate),
      variable_fee_rate: toNum(s.variable_fee_rate),
      fixed_fee_usd: roundMoney(s.fixed_fee_usd),
      interest_cost_usd: cost.interest_cost_usd,
      variable_fee_cost_usd: cost.variable_fee_cost_usd,
      total_cost_usd: cost.total_cost_usd,
    }
  })

  // Alternative comparison (bank-first or highest-cost)
  const externalSources = eligible.filter((s) => s.source_type === 'external_bank')
  let altCost = 0
  let altInterest = 0
  let altFee = 0
  let altLabel = 'External Bank-Only Alternative'
  const altBreakdown = []

  if (externalSources.length > 0) {
    const bank = [...externalSources].sort((a, b) => toNum(b.annual_interest_rate) - toNum(a.annual_interest_rate))[0]
    const altAmt = Math.min(required, bank.cap)
    const bc = calculateSourceFundingCost({
      principal_usd: altAmt,
      annual_interest_rate: bank.annual_interest_rate,
      duration_days: durationDays,
      variable_fee_rate: bank.variable_fee_rate,
      fixed_fee_usd: bank.fixed_fee_usd,
    })
    altCost = bc.total_cost_usd
    altInterest = bc.interest_cost_usd
    altFee = roundMoney(bc.variable_fee_cost_usd + bc.fixed_fee_usd)
    altBreakdown.push({
      source_code: bank.code,
      source_name: bank.name,
      allocated_amount_usd: altAmt,
      interest_cost_usd: bc.interest_cost_usd,
      fee_cost_usd: roundMoney(bc.variable_fee_cost_usd + bc.fixed_fee_usd),
      total_cost_usd: bc.total_cost_usd,
    })
    if (altAmt < required) {
      let rem = roundMoney(required - altAmt)
      altLabel = `Bank-First Alternative (${bank.name} + highest-rate backup)`
      const others = eligible
        .filter((x) => x.code !== bank.code)
        .sort((a, b) => toNum(b.annual_interest_rate) - toNum(a.annual_interest_rate))
      for (const other of others) {
        if (rem <= 0) break
        const take = Math.min(rem, other.cap)
        const oc = calculateSourceFundingCost({
          principal_usd: take,
          annual_interest_rate: other.annual_interest_rate,
          duration_days: durationDays,
          variable_fee_rate: other.variable_fee_rate,
          fixed_fee_usd: other.fixed_fee_usd,
        })
        altCost = roundMoney(altCost + oc.total_cost_usd)
        altInterest = roundMoney(altInterest + oc.interest_cost_usd)
        altFee = roundMoney(altFee + oc.variable_fee_cost_usd + oc.fixed_fee_usd)
        altBreakdown.push({
          source_code: other.code,
          source_name: other.name,
          allocated_amount_usd: take,
          interest_cost_usd: oc.interest_cost_usd,
          fee_cost_usd: roundMoney(oc.variable_fee_cost_usd + oc.fixed_fee_usd),
          total_cost_usd: oc.total_cost_usd,
        })
        rem = roundMoney(rem - take)
      }
    }
  } else {
    altLabel = 'Highest-Cost Feasible Alternative'
    let rem = required
    for (const other of [...eligible].sort((a, b) => toNum(b.annual_interest_rate) - toNum(a.annual_interest_rate))) {
      if (rem <= 0) break
      const take = Math.min(rem, other.cap)
      const oc = calculateSourceFundingCost({
        principal_usd: take,
        annual_interest_rate: other.annual_interest_rate,
        duration_days: durationDays,
        variable_fee_rate: other.variable_fee_rate,
        fixed_fee_usd: other.fixed_fee_usd,
      })
      altCost = roundMoney(altCost + oc.total_cost_usd)
      altInterest = roundMoney(altInterest + oc.interest_cost_usd)
      altFee = roundMoney(altFee + oc.variable_fee_cost_usd + oc.fixed_fee_usd)
      altBreakdown.push({
        source_code: other.code,
        source_name: other.name,
        allocated_amount_usd: take,
        interest_cost_usd: oc.interest_cost_usd,
        fee_cost_usd: roundMoney(oc.variable_fee_cost_usd + oc.fixed_fee_usd),
        total_cost_usd: oc.total_cost_usd,
      })
      rem = roundMoney(rem - take)
    }
  }

  const savings = roundMoney(altCost - totalCost)
  const savingsPct = altCost > 0 ? roundTo((savings / altCost) * 100, 2) : 0

  const usedParts = allocations
    .filter((a) => a.allocated_amount_usd > 0)
    .map((a) => `${a.source_name} (USD ${formatMoneyInt(a.allocated_amount_usd)}, cost USD ${formatMoney(a.total_cost_usd)})`)

  const explanation =
    `Optimal ${durationDays}-day funding plan to cover USD ${formatMoney(required)}: ` +
    usedParts.join(', ') +
    `. Total optimized cost is USD ${formatMoney(totalCost)} vs USD ${formatMoney(altCost)} for the ${altLabel.toLowerCase()}, ` +
    `saving USD ${formatMoney(savings)} (${savingsPct.toFixed(2)}%).`

  return {
    required_amount_usd: required,
    allocated_amount_usd: totalAllocated,
    duration_days: durationDays,
    solver_status: 'OPTIMAL',
    feasibility_status: 'optimal',
    total_cost_usd: totalCost,
    alternative_label: altLabel,
    alternative_bank_only_cost_usd: altCost,
    alternative_interest_cost_usd: altInterest,
    alternative_fee_cost_usd: altFee,
    alternative_breakdown: altBreakdown,
    savings_usd: savings,
    savings_pct: savingsPct,
    allocations,
    excluded_sources: excluded,
    constraints: constraintsDesc,
    assumptions: baseAssumptions,
    explanation,
  }
}

export function verifyFundingPlan(params: {
  required_amount_usd: number
  allocations: Array<Record<string, unknown>>
  reported_total_cost_usd: number
  duration_days: number
  min_projected_balance_before_funding_usd: number
  min_reserve_usd: number
  source_limits_by_code: Map<string, number>
}) {
  const required = roundMoney(params.required_amount_usd)
  const reportedCost = roundMoney(params.reported_total_cost_usd)
  const preMin = roundMoney(params.min_projected_balance_before_funding_usd)
  const reserve = roundMoney(params.min_reserve_usd)
  const issues: string[] = []
  const checks: Array<Record<string, unknown>> = []

  const allocSum = roundMoney(params.allocations.reduce((acc, a) => acc + roundMoney(toNum(a.allocated_amount_usd as number)), 0))
  const sumOk = Math.abs(allocSum - required) <= 0.01
  checks.push({ check: 'allocation_sum_matches_requirement', passed: sumOk, expected: required, actual: allocSum })
  if (!sumOk) {
    issues.push(`Allocation sum (USD ${formatMoney(allocSum)}) does not match required funding (USD ${formatMoney(required)}).`)
  }

  const capViolations: string[] = []
  for (const a of params.allocations) {
    const code = String(a.source_code || '')
    const amt = roundMoney(toNum(a.allocated_amount_usd as number))
    if (amt < 0) capViolations.push(`${code} has negative allocation USD ${formatMoney(amt)}`)
    const lim = params.source_limits_by_code.get(code)
    if (lim !== undefined && amt > roundMoney(lim) + 0.01) {
      capViolations.push(`${code} allocation USD ${formatMoney(amt)} exceeds limit USD ${formatMoney(lim)}`)
    }
  }
  const capOk = capViolations.length === 0
  checks.push({ check: 'source_capacity_limits', passed: capOk, violations: capViolations })
  if (!capOk) issues.push(...capViolations)

  let recalcTotal = 0
  const perSourceDiffs: string[] = []
  for (const a of params.allocations) {
    const c = calculateSourceFundingCost({
      principal_usd: toNum(a.allocated_amount_usd as number),
      annual_interest_rate: toNum(a.annual_interest_rate as number),
      duration_days: params.duration_days,
      variable_fee_rate: toNum(a.variable_fee_rate as number),
      fixed_fee_usd: toNum(a.fixed_fee_usd as number),
    })
    recalcTotal = roundMoney(recalcTotal + c.total_cost_usd)
    const reportedLine = roundMoney(toNum(a.total_cost_usd as number))
    if (Math.abs(reportedLine - c.total_cost_usd) > 0.02) {
      perSourceDiffs.push(`${String(a.source_code)}: reported ${reportedLine} vs recalculated ${c.total_cost_usd}`)
    }
  }
  const costOk = Math.abs(recalcTotal - reportedCost) <= 0.05 && perSourceDiffs.length === 0
  checks.push({
    check: 'independent_cost_recalculation',
    passed: costOk,
    recalculated_total_cost_usd: recalcTotal,
    reported_total_cost_usd: reportedCost,
    line_mismatches: perSourceDiffs,
  })
  if (!costOk) {
    issues.push(
      `Cost verification mismatch: reported USD ${formatMoney(reportedCost)} vs independently calculated USD ${formatMoney(recalcTotal)}.`
    )
  }

  const postMin = roundMoney(preMin + allocSum)
  const reserveOk = postMin >= reserve - 0.01
  checks.push({
    check: 'minimum_reserve_restored',
    passed: reserveOk,
    post_funding_min_balance_usd: postMin,
    min_reserve_usd: reserve,
  })
  if (!reserveOk) {
    issues.push(
      `Post-funding balance (USD ${formatMoney(postMin)}) fails to restore minimum reserve (USD ${formatMoney(reserve)}).`
    )
  }

  const passed = issues.length === 0
  return {
    verified: passed,
    status: passed ? 'verified' : 'rejected',
    recalculated_total_cost_usd: recalcTotal,
    post_funding_min_balance_usd: postMin,
    checks,
    issues,
    summary: passed
      ? `Independent verification PASSED all ${checks.length} checks. Recalculated cost USD ${formatMoney(recalcTotal)} matches plan; post-funding balance USD ${formatMoney(postMin)} restores minimum reserve.`
      : `Independent verification REJECTED plan with ${issues.length} issue(s): ${issues.join('; ')}`,
  }
}

export function calculateFxStress(params: {
  amount: number
  base_currency: string
  quote_currency: string
  base_rate: number
  stress_rate: number
  hedge_ratio?: number
}) {
  const amt = roundMoney(params.amount)
  const bRate = toNum(params.base_rate)
  const sRate = toNum(params.stress_rate)
  const hedge = toNum(params.hedge_ratio)
  if (bRate <= 0 || sRate <= 0) throw new Error('Exchange rates must be strictly positive.')
  if (amt < 0) throw new Error('Exposure amount must be non-negative.')

  const baseValue = roundMoney(amt * bRate)
  const stressValue = roundMoney(amt * sRate)
  const absDiff = roundMoney(stressValue - baseValue)
  const pctDiff = baseValue > 0 ? roundTo((absDiff / baseValue) * 100, 2) : 0
  const unhedgedAmt = roundMoney(amt * (1 - hedge))
  const unhedgedImpact = roundMoney(unhedgedAmt * (sRate - bRate))

  const ladder = [-10, -5, -2, 0, 2, 5, 8.15, 10, 15].map((shockPct) => {
    const r = roundTo(bRate * (1 + shockPct / 100), 4)
    const val = roundMoney(amt * r)
    return {
      shock_pct: shockPct,
      rate: r,
      converted_value: val,
      delta_vs_base: roundMoney(val - baseValue),
    }
  })

  return {
    base_currency: params.base_currency.toUpperCase(),
    quote_currency: params.quote_currency.toUpperCase(),
    exposure_amount: amt,
    hedge_ratio: hedge,
    base_rate: bRate,
    stress_rate: sRate,
    base_value: baseValue,
    stress_value: stressValue,
    absolute_difference: absDiff,
    percentage_difference: pctDiff,
    unhedged_impact: unhedgedImpact,
    direction: absDiff > 0 ? 'unfavorable' : absDiff < 0 ? 'favorable' : 'neutral',
    sensitivity_ladder: ladder,
    formula: `Converted Value = Exposure (${params.base_currency}) × Rate (${params.quote_currency}/${params.base_currency})`,
    is_synthetic_rate: true,
    disclaimer: 'Illustrative synthetic exchange rates only — NOT live market quotations.',
  }
}

export function convertCurrency(amount: number, fromCurrency: string, toCurrency: string, rate: number) {
  const amt = roundMoney(amount)
  if (rate <= 0) throw new Error('Conversion rate must be strictly positive.')
  return {
    from_currency: fromCurrency.toUpperCase(),
    to_currency: toCurrency.toUpperCase(),
    input_amount: amt,
    rate,
    converted_amount: roundMoney(amt * rate),
    is_synthetic_rate: true,
  }
}

export function evaluateFundingPlanCompliance(
  db: Store,
  params: {
    required_funding_usd: number
    allocations: Array<Record<string, unknown>>
    entity_min_reserve_usd: number
    post_funding_min_balance_usd: number
    external_borrowing_limit_usd?: number
  }
) {
  const policies = [...db.policies].sort((a, b) => a.code.localeCompare(b.code))
  const checks = []
  let overallPass = true
  let highestApproval = 'treasury_manager'

  const req = roundMoney(params.required_funding_usd)
  const minRes = roundMoney(params.entity_min_reserve_usd)
  const postMin = roundMoney(params.post_funding_min_balance_usd)
  const extCap = roundMoney(params.external_borrowing_limit_usd ?? 5_000_000)

  for (const pol of policies) {
    const threshold = pol.threshold_value
    if (pol.rule_key === 'max_intercompany_per_lender_usd') {
      const violators = params.allocations.filter(
        (a) => a.source_type === 'intercompany' && roundMoney(toNum(a.allocated_amount_usd as number)) > threshold
      )
      const passed = violators.length === 0
      checks.push({
        policy_code: pol.code,
        policy_name: pol.name,
        category: pol.category,
        rule: `Single-lender intercompany principal ≤ USD ${formatMoney(threshold)}`,
        status: passed ? 'PASS' : 'FAIL',
        explanation: passed
          ? `All intercompany allocations are within the USD ${formatMoney(threshold)} single-lender limit.`
          : `Exceeded limit on: ${violators.map((v) => String(v.source_name)).join(', ')}.`,
        evidence: pol.summary,
        required_approval_level: pol.approval_level,
        is_internal_policy: true,
      })
      if (!passed) overallPass = false
    } else if (pol.rule_key === 'enforce_min_cash_reserve') {
      const passed = postMin >= minRes
      checks.push({
        policy_code: pol.code,
        policy_name: pol.name,
        category: pol.category,
        rule: `Post-funding projected cash ≥ minimum reserve (USD ${formatMoney(minRes)})`,
        status: passed ? 'PASS' : 'FAIL',
        explanation: passed
          ? `Post-funding minimum projected balance (USD ${formatMoney(postMin)}) satisfies minimum reserve (USD ${formatMoney(minRes)}).`
          : `Post-funding minimum balance (USD ${formatMoney(postMin)}) remains below reserve (USD ${formatMoney(minRes)}).`,
        evidence: pol.summary,
        required_approval_level: pol.approval_level,
        is_internal_policy: true,
      })
      if (!passed) overallPass = false
    } else if (pol.rule_key === 'prefer_internal_over_external') {
      const extUsed = roundMoney(
        params.allocations
          .filter((a) => a.source_type === 'external_bank')
          .reduce((acc, a) => acc + roundMoney(toNum(a.allocated_amount_usd as number)), 0)
      )
      const unusedIc = params.allocations.filter(
        (a) =>
          a.source_type === 'intercompany' &&
          roundMoney(toNum(a.allocated_amount_usd as number)) < roundMoney(toNum(a.max_available_usd as number))
      )
      const passed = !(extUsed > 0 && unusedIc.length > 0)
      checks.push({
        policy_code: pol.code,
        policy_name: pol.name,
        category: pol.category,
        rule: 'Exhaust lower-cost eligible internal pools before drawing external debt',
        status: passed ? 'PASS' : 'WARN',
        explanation: passed
          ? 'Funding waterfall respected: lower-cost intercompany pools utilized before external borrowing.'
          : `External bank used (USD ${formatMoney(extUsed)}) while intercompany capacity remains unused.`,
        evidence: pol.summary,
        required_approval_level: pol.approval_level,
        is_internal_policy: true,
      })
    } else if (pol.rule_key === 'approval_threshold_usd') {
      const needsApprover = req > threshold
      if (needsApprover) highestApproval = 'approver'
      checks.push({
        policy_code: pol.code,
        policy_name: pol.name,
        category: pol.category,
        rule: `Plans > USD ${formatMoney(threshold)} require authorized Approver sign-off`,
        status: needsApprover ? 'REVIEW_REQUIRED' : 'PASS',
        explanation: needsApprover
          ? `Funding plan (USD ${formatMoney(req)}) exceeds USD ${formatMoney(threshold)}; formal Approver review is mandatory prior to execution.`
          : `Funding plan (USD ${formatMoney(req)}) is within Treasury Manager threshold.`,
        evidence: pol.summary,
        required_approval_level: needsApprover ? 'approver' : 'treasury_manager',
        is_internal_policy: true,
      })
    } else if (pol.rule_key === 'max_external_bank_facility_usd') {
      const extUsed = roundMoney(
        params.allocations
          .filter((a) => a.source_type === 'external_bank')
          .reduce((acc, a) => acc + roundMoney(toNum(a.allocated_amount_usd as number)), 0)
      )
      const limit = Math.min(threshold, extCap)
      const passed = extUsed <= limit
      checks.push({
        policy_code: pol.code,
        policy_name: pol.name,
        category: pol.category,
        rule: `External bank draw ≤ USD ${formatMoney(limit)}`,
        status: passed ? 'PASS' : 'FAIL',
        explanation: passed
          ? `External borrowing (USD ${formatMoney(extUsed)}) is within the USD ${formatMoney(limit)} facility cap.`
          : `External borrowing (USD ${formatMoney(extUsed)}) exceeds USD ${formatMoney(limit)}.`,
        evidence: pol.summary,
        required_approval_level: pol.approval_level,
        is_internal_policy: true,
      })
      if (!passed) overallPass = false
    } else if (pol.rule_key === 'max_unhedged_fx_exposure_usd') {
      const rates = getFxRateMap(db)
      let maxUnhedged = 0
      let maxLabel = 'None'
      const breaches: string[] = []
      for (const ex of db.fxExposures) {
        const usdEq =
          ex.exposure_currency === 'USD'
            ? ex.amount
            : roundMoney(ex.amount * (rates.get(`${ex.exposure_currency}/USD`) ?? 1))
        const unhedged = roundMoney(usdEq * (1 - ex.hedge_ratio))
        if (unhedged > maxUnhedged) {
          maxUnhedged = unhedged
          maxLabel = `${ex.exposure_currency}/${ex.reporting_currency} (${ex.exposure_name})`
        }
        if (unhedged > threshold) {
          breaches.push(`${ex.exposure_name} (USD ${formatMoneyInt(unhedged)})`)
        }
      }
      const passed = breaches.length === 0
      checks.push({
        policy_code: pol.code,
        policy_name: pol.name,
        category: pol.category,
        rule: `Unhedged single-currency FX exposure review above USD ${formatMoney(threshold)}`,
        status: passed ? 'PASS' : 'WARN',
        explanation: passed
          ? `Largest unhedged FX exposure is ${maxLabel} at USD ${formatMoney(maxUnhedged)}, within the USD ${formatMoney(threshold)} threshold.`
          : `Threshold exceeded on: ${breaches.join(', ')}. Stress testing and risk review required.`,
        evidence: pol.summary,
        required_approval_level: pol.approval_level,
        is_internal_policy: true,
      })
    }
  }

  return {
    overall_status: !overallPass ? 'fail' : highestApproval === 'approver' ? 'review_required' : 'pass',
    all_hard_rules_passed: overallPass,
    required_approval_level: highestApproval,
    checks,
    disclaimer:
      'Compliance checks evaluate synthetic INTERNAL corporate treasury policies only. This prototype is NOT certified against RBI, IFSCA, GIFT IFSC, or external legal regulations.',
  }
}

export function searchInternalPolicies(db: Store, query: string, limit = 6) {
  const tokens = new Set(
    query
      .replace(/[,.]/g, ' ')
      .split(/\s+/)
      .map((t) => t.toLowerCase())
      .filter((t) => t.length > 2)
  )
  const scored = []
  for (const p of db.policies) {
    const haystack = `${p.code} ${p.name} ${p.category} ${p.summary} ${p.policy_text}`.toLowerCase()
    let score = 0
    for (const tok of tokens) {
      if (haystack.includes(tok)) score++
    }
    if (score > 0 || tokens.size === 0) scored.push({ score, p })
  }
  scored.sort((a, b) => b.score - a.score || a.p.code.localeCompare(b.p.code))
  return scored.slice(0, limit).map(({ score, p }) => ({
    code: p.code,
    name: p.name,
    category: p.category,
    summary: p.summary,
    policy_text: p.policy_text,
    approval_level: p.approval_level,
    version: p.version,
    is_internal_policy: true,
    is_synthetic: true,
    match_score: score,
  }))
}

export function getLlmStatus() {
  return {
    available: false,
    mode: 'deterministic_fallback',
    model: null as string | null,
    detail: 'Local Ollama endpoint offline in hosted runtime — operating in deterministic calculation & fallback mode.',
  }
}

function extractEntityCode(query: string, fallback?: string | null): string {
  if (fallback && ['US', 'SG', 'UK', 'EU', 'IN', 'AE'].includes(fallback.toUpperCase())) {
    return fallback.toUpperCase()
  }
  const q = query.toUpperCase()
  const rules: Array<[string, string[]]> = [
    ['US', ['US ', 'UNITED STATES', 'AMERICA', 'U.S.']],
    ['SG', ['SG ', 'SINGAPORE', 'APAC']],
    ['UK', ['UK ', 'BRITAIN', 'UNITED KINGDOM', 'GBP']],
    ['EU', ['EU ', 'EUROPE', 'GERMANY', 'EUR']],
    ['IN', ['IN ', 'INDIA', 'GIFT', 'IFSC', 'INR']],
    ['AE', ['AE ', 'UAE', 'MENA', 'DUBAI', 'AED']],
  ]
  for (const [code, words] of rules) {
    if (words.some((w) => q.includes(w))) return code
  }
  return 'US'
}

export function buildEffectiveSources(
  db: Store,
  customLimits?: Record<string, number>,
  customRates?: Record<string, number>
): { sources: OptimizerSourceInput[]; limitsMap: Map<string, number> } {
  const limitsMap = new Map<string, number>()
  const sorted = [...db.fundingSources].sort((a: FundingSource, b: FundingSource) => a.priority_rank - b.priority_rank)
  const sources: OptimizerSourceInput[] = sorted.map((r) => {
    const cap = customLimits && customLimits[r.code] !== undefined ? roundMoney(customLimits[r.code]) : r.max_available_usd
    const rate = customRates && customRates[r.code] !== undefined ? toNum(customRates[r.code]) : r.annual_interest_rate
    limitsMap.set(r.code, cap)
    return {
      id: r.id,
      code: r.code,
      name: r.name,
      source_type: r.source_type,
      currency: r.currency,
      max_available_usd: cap,
      annual_interest_rate: rate,
      variable_fee_rate: r.variable_fee_rate,
      fixed_fee_usd: r.fixed_fee_usd,
      max_duration_days: r.max_duration_days,
      is_active: r.is_active,
    }
  })
  return { sources, limitsMap }
}

export function runMultiAgentInvestigation(
  db: Store,
  params: {
    query: string
    entity_code?: string
    horizon_days?: number
    duration_days?: number
    fx_stress_rate?: number
    custom_source_limits?: Record<string, number>
    auto_submit_approval?: boolean
    triggered_by?: string
  },
  emitEvent?: (evt: Record<string, unknown>) => void
) {
  const entityCode = extractEntityCode(params.query, params.entity_code)
  const entity = db.entities.find((e) => e.code === entityCode) || db.entities[0]
  const horizonDays = params.horizon_days ?? 30
  const durationDays = params.duration_days ?? 30
  const fxStressRate = params.fx_stress_rate ?? 1.46
  const triggeredBy = params.triggered_by || 'manager@trezora.demo'
  const llm = getLlmStatus()

  const investigation: Investigation = {
    id: newId('inv'),
    title: `${entity.code} Liquidity & Funding Investigation`,
    user_query: params.query,
    entity_code: entity.code,
    status: 'running',
    execution_mode: llm.mode,
    llm_model: llm.model,
    plan_json: null,
    summary: null,
    recommendation_json: null,
    verification_status: null,
    compliance_status: null,
    retry_count: 0,
    triggered_by: triggeredBy,
    started_at: new Date().toISOString(),
    completed_at: null,
    agent_runs: [],
  }
  db.investigations.unshift(investigation)

  const emit = (event: string, payload: Record<string, unknown>) => {
    if (emitEvent) {
      emitEvent({
        event,
        investigation_id: investigation.id,
        timestamp: new Date().toISOString(),
        ...payload,
      })
    }
  }

  emit('investigation_started', {
    title: investigation.title,
    execution_mode: llm.mode,
    llm_model: llm.model,
    llm_detail: llm.detail,
    entity_code: entity.code,
  })

  const agentSummaries: Array<Record<string, unknown>> = []

  const runAgent = <T extends Record<string, unknown>>(
    agentName: string,
    fn: (logTool: (toolName: string, toolInput: Record<string, unknown>, toolFn: () => Record<string, unknown>) => Record<string, unknown>) => {
      status: string
      reasoning: string
      output: T
      evidence_refs: string[]
      error_message?: string | null
    }
  ): T => {
    const ar: AgentRun = {
      id: newId('run'),
      investigation_id: investigation.id,
      agent_name: agentName,
      status: 'running',
      attempt: 1,
      reasoning_summary: '',
      structured_output: {},
      evidence_refs: [],
      error_message: null,
      started_at: new Date().toISOString(),
      completed_at: null,
      tool_logs: [],
    }
    investigation.agent_runs.push(ar)
    emit('agent_started', { agent_name: agentName, agent_run_id: ar.id, attempt: 1 })

    const logTool = (toolName: string, toolInput: Record<string, unknown>, toolFn: () => Record<string, unknown>) => {
      emit('tool_started', { agent_name: agentName, tool_name: toolName, tool_input: toolInput })
      const start = Date.now()
      const out = toolFn()
      const durationMs = Math.max(1, Date.now() - start)
      const tlog: AgentToolLog = {
        id: newId('tl'),
        agent_run_id: ar.id,
        tool_name: toolName,
        tool_input: toolInput,
        tool_output: out,
        status: 'error' in out ? 'failed' : 'completed',
        duration_ms: durationMs,
        error_message: typeof out.error === 'string' ? out.error : null,
        executed_at: new Date().toISOString(),
      }
      ar.tool_logs.push(tlog)
      emit('tool_completed', {
        agent_name: agentName,
        tool_name: toolName,
        status: tlog.status,
        duration_ms: durationMs,
        error_message: tlog.error_message,
      })
      return out
    }

    const res = fn(logTool)
    ar.status = res.status
    ar.reasoning_summary = res.reasoning
    ar.structured_output = res.output
    ar.evidence_refs = res.evidence_refs
    ar.error_message = res.error_message ?? null
    ar.completed_at = new Date().toISOString()

    emit('agent_completed', {
      agent_name: ar.agent_name,
      agent_run_id: ar.id,
      status: ar.status,
      attempt: ar.attempt,
      reasoning_summary: ar.reasoning_summary,
      evidence_refs: ar.evidence_refs,
      error_message: ar.error_message,
    })

    agentSummaries.push({
      agent_name: ar.agent_name,
      status: ar.status,
      reasoning_summary: ar.reasoning_summary,
      evidence_refs: ar.evidence_refs,
    })
    return res.output
  }

  // 1. Treasury Manager
  const planObj = {
    objective: `Diagnose ${entity.code} liquidity over ${horizonDays}d, optimize minimum-cost funding, stress-test USD/SGD FX risk, verify policies, and independently validate calculations.`,
    target_entity_code: entity.code,
    horizon_days: horizonDays,
    duration_days: durationDays,
    fx_stress_pair: 'USD/SGD',
    fx_stress_rate: fxStressRate,
    planned_agents: [
      'Cash Flow Agent',
      'Liquidity Agent',
      'FX Risk Agent',
      'Funding Agent',
      'Optimization Agent',
      'Compliance Agent',
      'Verification Agent',
      'Reporting Agent',
    ],
    rationale: 'Sequential multi-agent orchestration separating discovery, deterministic calculation, optimization, policy checks, and independent verification.',
  }
  investigation.plan_json = planObj
  runAgent('Treasury Manager Agent', () => ({
    status: 'completed',
    reasoning: `Created structured investigation plan for ${entity.code} (${horizonDays}-day horizon, ${durationDays}-day funding term). Dispatching Cash Flow, Liquidity, and FX Risk specialist agents.`,
    output: planObj,
    evidence_refs: ['investigation_plan', `entity:${entity.code}`],
  }))

  // 2. Cash Flow Agent
  const cfFlows = db.cashFlows.filter((cf) => cf.entity_id === entity.id && cf.day_offset <= horizonDays)
  const cfTxns = db.transactions.filter((t) => t.entity_id === entity.id).slice(0, 12)
  const cfOutflows = cfFlows.filter((c) => c.amount_usd < 0).sort((a, b) => a.amount_usd - b.amount_usd)
  const totalOut = roundMoney(cfOutflows.reduce((s, c) => s + Math.abs(c.amount_usd), 0))
  const totalIn = roundMoney(cfFlows.filter((c) => c.amount_usd > 0).reduce((s, c) => s + c.amount_usd, 0))
  runAgent('Cash Flow Agent', (logTool) => {
    const out = logTool('get_cash_flow_records', { entity_code: entity.code, horizon_days: horizonDays }, () => ({
      entity_name: entity.name,
      scheduled_flows_count: cfFlows.length,
      historical_sample_count: cfTxns.length,
      total_scheduled_inflows_usd: totalIn,
      total_scheduled_outflows_usd: totalOut,
      major_outflows: cfOutflows.slice(0, 4).map((o) => ({ day: o.day_offset, category: o.category, amount_usd: o.amount_usd })),
    }))
    const topOut = cfOutflows
      .slice(0, 4)
      .map((o) => `Day ${o.day_offset} ${o.category} (-USD ${formatMoneyInt(Math.abs(o.amount_usd))})`)
      .join(', ')
    return {
      status: 'completed',
      reasoning: `Examined ${cfFlows.length} scheduled cash flows and ${cfTxns.length} recent historical transactions for ${entity.name}. Total outflows: USD ${formatMoney(totalOut)}; inflows: USD ${formatMoney(totalIn)}. Key outflows: ${topOut || 'None'}.`,
      output: out,
      evidence_refs: [`cash_flows:${entity.code}`, `txns:${entity.code}`],
    }
  })

  // 3. Liquidity Agent
  const fc = forecastEntityLiquidity(db, entity, horizonDays)
  const summary = computeGlobalTreasurySummary(db, horizonDays)
  const surplusEntities = summary.cash_by_entity.filter((e) => e.surplus_usd > 0).sort((a, b) => b.surplus_usd - a.surplus_usd)
  runAgent('Liquidity Agent', (logTool) => {
    const out = logTool('evaluate_entity_liquidity', { entity_code: entity.code, horizon_days: horizonDays }, () => ({
      group_global_cash_usd: summary.total_global_cash_usd,
      group_total_obligations_usd: summary.total_obligations_usd,
      group_net_position_usd: summary.net_liquidity_position_usd,
      surplus_entities: surplusEntities,
      summary_forecast: { ...fc, timeline: undefined },
    }))
    const surpDesc = surplusEntities
      .slice(0, 3)
      .map((e) => `${e.code} (+USD ${formatMoneyInt(e.surplus_usd)})`)
      .join(', ')
    const reasoning =
      fc.required_funding_usd > 0
        ? `Global group cash is USD ${formatMoneyInt(summary.total_global_cash_usd)} vs obligations USD ${formatMoneyInt(summary.total_obligations_usd)} (net surplus USD ${formatMoneyInt(summary.net_liquidity_position_usd)}). However, ${fc.entity_code} breaches its USD ${formatMoneyInt(fc.min_reserve_usd)} reserve on Day ${fc.first_breach_day} (shortfall USD ${formatMoneyInt(fc.first_breach_shortfall_usd)}) and reaches USD ${formatMoneyInt(fc.min_projected_balance_usd)} on Day ${fc.min_balance_day}, requiring USD ${formatMoneyInt(fc.required_funding_usd)} total funding. Surplus entities detected: ${surpDesc}.`
        : `${fc.entity_code} maintains minimum balance USD ${formatMoneyInt(fc.min_projected_balance_usd)} above reserve USD ${formatMoneyInt(fc.min_reserve_usd)}. Surplus peers: ${surpDesc}.`
    return {
      status: 'completed',
      reasoning,
      output: out,
      evidence_refs: [`forecast:${fc.entity_code}`, 'global_treasury_summary'],
    }
  })

  // 4. FX Risk Agent
  const fx = calculateFxStress({
    amount: 3_500_000,
    base_currency: 'USD',
    quote_currency: 'SGD',
    base_rate: getFxRateMap(db).get('USD/SGD') ?? 1.35,
    stress_rate: fxStressRate,
  })
  runAgent('FX Risk Agent', (logTool) => {
    const out = logTool('run_fx_stress_test', { base_currency: 'USD', quote_currency: 'SGD', amount: 3_500_000, stress_rate: fxStressRate }, () => fx as unknown as Record<string, unknown>)
    return {
      status: 'completed',
      reasoning: `Stress-tested USD ${formatMoneyInt(fx.exposure_amount)} synthetic FX exposure at USD/SGD base ${fx.base_rate} → stress ${fx.stress_rate}: SGD ${formatMoneyInt(fx.base_value)} → SGD ${formatMoneyInt(fx.stress_value)} (${formatSigned(fx.absolute_difference, 0)} SGD, ${formatSigned(fx.percentage_difference, 2)}%). Illustrative synthetic rates only.`,
      output: out,
      evidence_refs: ['fx_quote:USD/SGD', 'fx_exposure:US_SG'],
    }
  })

  // 5. Funding Agent
  const { sources, limitsMap } = buildEffectiveSources(db, params.custom_source_limits)
  runAgent('Funding Agent', (logTool) => {
    const out = logTool('list_available_funding_sources', { custom_source_limits: params.custom_source_limits || {} }, () => ({
      count: sources.length,
      sources,
    }))
    const parts = sources.map(
      (s) => `${s.name} (cap USD ${formatMoneyInt(s.max_available_usd)}, ${(s.annual_interest_rate * 100).toFixed(2)}% APR, ${(toNum(s.variable_fee_rate) * 100).toFixed(2)}% fee)`
    )
    return {
      status: 'completed',
      reasoning: `Evaluated ${sources.length} active funding sources for potential allocation: ${parts.join('; ')}.`,
      output: out,
      evidence_refs: ['funding_sources'],
    }
  })

  // 6. Optimization Agent
  const opt = optimizeFunding({
    required_amount_usd: fc.required_funding_usd,
    sources,
    duration_days: durationDays,
    entity_borrowing_limit_usd: entity.borrowing_limit_usd,
  })
  runAgent('Optimization Agent', (logTool) => {
    const out = logTool(
      'optimize_funding_min_cost',
      { required_amount_usd: fc.required_funding_usd, duration_days: durationDays, entity_code: entity.code },
      () => opt as unknown as Record<string, unknown>
    )
    const ok = opt.solver_status === 'OPTIMAL' || opt.solver_status === 'FEASIBLE'
    return {
      status: ok ? 'completed' : 'failed',
      reasoning: opt.explanation,
      output: out,
      evidence_refs: ['min_cost_solver', 'funding_cost_decimal_model'],
      error_message: ok ? null : opt.explanation,
    }
  })

  // 7. Compliance Agent
  const postMin = roundMoney(fc.min_projected_balance_usd + opt.allocated_amount_usd)
  const compliance = evaluateFundingPlanCompliance(db, {
    required_funding_usd: opt.required_amount_usd,
    allocations: opt.allocations as Array<Record<string, unknown>>,
    entity_min_reserve_usd: entity.min_cash_reserve_usd,
    post_funding_min_balance_usd: postMin,
    external_borrowing_limit_usd: entity.borrowing_limit_usd,
  })
  runAgent('Compliance Agent', (logTool) => {
    const out = logTool(
      'evaluate_internal_policies',
      { required_amount_usd: opt.required_amount_usd, entity_code: entity.code, allocations_count: opt.allocations.length },
      () => compliance as unknown as Record<string, unknown>
    )
    return {
      status: 'completed',
      reasoning: `Checked ${compliance.checks.length} synthetic internal corporate treasury policies. Overall status: ${compliance.overall_status.toUpperCase()}; required approval level: ${compliance.required_approval_level}. External regulatory citations are intentionally excluded.`,
      output: out,
      evidence_refs: compliance.checks.map((c) => c.policy_code),
    }
  })

  // 8. Verification Agent
  const verification =
    opt.solver_status === 'OPTIMAL' || opt.solver_status === 'FEASIBLE'
      ? verifyFundingPlan({
          required_amount_usd: opt.required_amount_usd,
          allocations: opt.allocations as Array<Record<string, unknown>>,
          reported_total_cost_usd: opt.total_cost_usd,
          duration_days: durationDays,
          min_projected_balance_before_funding_usd: fc.min_projected_balance_usd,
          min_reserve_usd: entity.min_cash_reserve_usd,
          source_limits_by_code: limitsMap,
        })
      : {
          verified: false,
          status: 'rejected',
          recalculated_total_cost_usd: 0,
          post_funding_min_balance_usd: fc.min_projected_balance_usd,
          checks: [],
          issues: [`Optimizer returned non-feasible status: ${opt.solver_status}`],
          summary: `Verification rejected plan because solver status is ${opt.solver_status}.`,
        }
  runAgent('Verification Agent', (logTool) => {
    const out = logTool(
      'independent_verify_funding_plan',
      { required_amount_usd: opt.required_amount_usd, reported_total_cost_usd: opt.total_cost_usd, duration_days: durationDays, entity_code: entity.code },
      () => verification as unknown as Record<string, unknown>
    )
    return {
      status: verification.verified ? 'completed' : 'failed',
      reasoning: verification.summary,
      output: out,
      evidence_refs: ['decimal_cost_recalc', 'reserve_restoration_check'],
      error_message: verification.verified ? null : verification.summary,
    }
  })

  // 9. Reporting Agent & Persistence
  const fp: FundingPlan = {
    id: newId('fp'),
    investigation_id: investigation.id,
    entity_id: entity.id,
    entity_code: entity.code,
    plan_name: `${entity.code} ${durationDays}-Day Optimal Funding Plan (${investigation.id.slice(-6)})`,
    required_amount_usd: opt.required_amount_usd,
    allocated_amount_usd: opt.allocated_amount_usd,
    duration_days: durationDays,
    total_cost_usd: opt.total_cost_usd,
    alternative_cost_usd: opt.alternative_bank_only_cost_usd,
    savings_usd: opt.savings_usd,
    solver_status: opt.solver_status,
    feasibility_status: opt.feasibility_status,
    assumptions_json: opt.assumptions,
    constraints_json: opt.constraints,
    explanation: opt.explanation,
    verification_passed: verification.verified,
    allocations: opt.allocations.map((a) => ({
      funding_source_id: a.funding_source_id,
      source_code: a.source_code,
      source_name: a.source_name,
      source_type: a.source_type,
      allocated_amount_usd: a.allocated_amount_usd,
      annual_interest_rate: a.annual_interest_rate,
      variable_fee_rate: a.variable_fee_rate,
      fixed_fee_usd: a.fixed_fee_usd,
      interest_cost_usd: a.interest_cost_usd,
      variable_fee_cost_usd: a.variable_fee_cost_usd,
      total_cost_usd: a.total_cost_usd,
    })),
    created_at: new Date().toISOString(),
  }
  db.fundingPlans.unshift(fp)

  let approvalId: string | null = null
  if (params.auto_submit_approval && verification.verified) {
    const ap: Approval = {
      id: newId('apr'),
      investigation_id: investigation.id,
      funding_plan_id: fp.id,
      entity_id: entity.id,
      entity_code: entity.code,
      title: `Approve ${entity.code} USD ${formatMoneyInt(opt.required_amount_usd)} Funding Allocation`,
      proposed_action: opt.explanation,
      financial_rationale: `Saves USD ${formatMoney(opt.savings_usd)} (${opt.savings_pct.toFixed(2)}%) compared with ${opt.alternative_label}.`,
      estimated_cost_usd: opt.total_cost_usd,
      required_funding_usd: opt.required_amount_usd,
      risk_assessment: `FX watch: USD/SGD stress impact ${formatSigned(fx.absolute_difference, 0)} SGD (${formatSigned(fx.percentage_difference, 2)}%).`,
      compliance_status: compliance.overall_status,
      verification_status: verification.status,
      required_approval_level: compliance.required_approval_level,
      status: 'pending',
      allocation_summary_json: opt.allocations as Array<Record<string, unknown>>,
      evidence_json: {
        investigation_id: investigation.id,
        funding_plan_id: fp.id,
        verification_checks: verification.checks,
        policy_checks: compliance.checks,
      },
      requested_by: triggeredBy,
      reviewed_by: null,
      reviewer_comments: null,
      requested_at: new Date().toISOString(),
      decided_at: null,
    }
    db.approvals.unshift(ap)
    approvalId = ap.id
  }

  let execSummary =
    `TREZORA AI completed investigation ${investigation.id} for ${entity.code}. ` +
    `Projected liquidity deficit: USD ${formatMoney(fc.required_funding_usd)} (reserve breach Day ${fc.first_breach_day ?? 'N/A'}). ` +
    `${opt.explanation} ` +
    `FX stress (${fx.base_rate}→${fx.stress_rate} USD/SGD): SGD ${formatMoneyInt(fx.base_value)} → SGD ${formatMoneyInt(fx.stress_value)} (${formatSigned(fx.percentage_difference, 2)}%). ` +
    `Compliance: ${compliance.overall_status.toUpperCase()} | Verification: ${verification.status.toUpperCase()}.`

  const qLow = params.query.toLowerCase()
  let leadAnswer = ''
  if (/(fx|sgd|currency|exchange|rate)/.test(qLow)) {
    leadAnswer = `FX Stress Impact: Moving USD/SGD from ${fx.base_rate} to ${fx.stress_rate} shifts the equivalent obligation from SGD ${formatMoneyInt(fx.base_value)} to SGD ${formatMoneyInt(fx.stress_value)} (${formatSigned(fx.absolute_difference, 0)} SGD, ${formatSigned(fx.percentage_difference, 2)}%).`
  } else if (/(verif|compli|policy|approv|who can)/.test(qLow)) {
    const passed = verification.checks.filter((c) => c.passed).length
    leadAnswer = `Governance Status: Verification is ${verification.status.toUpperCase()} (${passed}/${verification.checks.length} checks passed) and compliance is ${compliance.overall_status.toUpperCase()}. Funding above USD 1,000,000 requires sign-off by the 'approver' role (administrators and submitters cannot approve).`
  } else if (/(save|saving|bank|cost|cheap|efficien|optim|strategy|singapore|cap)/.test(qLow)) {
    leadAnswer = `Funding Cost Comparison: ${opt.explanation}`
  } else if (/(why|short|deficit|breach|gap)/.test(qLow)) {
    leadAnswer = `Root Cause: ${entity.code} hits a reserve breach on Day ${fc.first_breach_day ?? 'N/A'} (lowest projected balance USD ${formatMoney(fc.min_projected_balance_usd)} vs minimum reserve), creating a USD ${formatMoney(fc.required_funding_usd)} funding requirement despite positive group-wide surplus.`
  }
  if (leadAnswer) execSummary = `${leadAnswer}\n\nFull Investigation: ${execSummary}`

  runAgent('Reporting Agent', () => ({
    status: 'completed',
    reasoning: execSummary,
    output: {
      funding_plan_id: fp.id,
      approval_id: approvalId,
      required_funding_usd: opt.required_amount_usd,
      total_cost_usd: opt.total_cost_usd,
      savings_usd: opt.savings_usd,
      verification_status: verification.status,
      compliance_status: compliance.overall_status,
    },
    evidence_refs: [`funding_plan:${fp.id}`],
  }))

  investigation.status = approvalId ? 'awaiting_approval' : verification.verified ? 'completed' : 'failed'
  investigation.summary = execSummary
  investigation.verification_status = verification.status
  investigation.compliance_status = compliance.overall_status
  investigation.recommendation_json = {
    funding_plan_id: fp.id,
    approval_id: approvalId,
    optimization: opt,
    fx_stress: fx,
    compliance,
    verification,
    liquidity_summary: { ...fc, timeline: undefined },
  }
  investigation.completed_at = new Date().toISOString()

  recordAudit({
    actor: triggeredBy,
    event_type: 'ai_investigation_completed',
    resource_type: 'investigation',
    resource_id: investigation.id,
    investigation_id: investigation.id,
    new_state: {
      status: investigation.status,
      execution_mode: llm.mode,
      funding_plan_id: fp.id,
      verification_status: verification.status,
      compliance_status: compliance.overall_status,
    },
    details: execSummary.slice(0, 500),
    calculation_snapshot: {
      required_funding_usd: opt.required_amount_usd,
      total_cost_usd: opt.total_cost_usd,
      savings_usd: opt.savings_usd,
    },
  })

  emit('investigation_completed', {
    status: investigation.status,
    funding_plan_id: fp.id,
    approval_id: approvalId,
    verification_status: investigation.verification_status,
    compliance_status: investigation.compliance_status,
    summary: execSummary,
  })

  return {
    investigation_id: investigation.id,
    title: investigation.title,
    status: investigation.status,
    execution_mode: investigation.execution_mode,
    llm_model: investigation.llm_model,
    llm_detail: llm.detail,
    summary: execSummary,
    funding_plan_id: fp.id,
    approval_id: approvalId,
    verification_status: investigation.verification_status,
    compliance_status: investigation.compliance_status,
    recommendation: investigation.recommendation_json,
    agent_summaries: agentSummaries,
  }
}

export function answerCopilotQuery(db: Store, question: string) {
  const q = question.toLowerCase().trim()
  const toolCalls: Array<Record<string, unknown>> = []
  const evidence: string[] = []
  const dataPayload: Record<string, unknown> = {}
  let answer = ''

  if (/(sgd|fx|exchange|currency|rate)/.test(q)) {
    const fx = calculateFxStress({
      amount: 3_500_000,
      base_currency: 'USD',
      quote_currency: 'SGD',
      base_rate: getFxRateMap(db).get('USD/SGD') ?? 1.35,
      stress_rate: 1.46,
    })
    toolCalls.push({
      tool: 'run_fx_stress_test',
      input: { pair: 'USD/SGD', amount: 3_500_000, stress_rate: 1.46 },
      output_summary: `Base SGD ${formatMoneyInt(fx.base_value)} -> Stress SGD ${formatMoneyInt(fx.stress_value)}`,
    })
    evidence.push('fx_quote:USD/SGD (synthetic)', 'fx_exposure:US_SG_3.5M')
    dataPayload.fx_stress = fx
    answer =
      `For the tracked **USD 3,500,000** exposure (illustrative synthetic rates, NOT live quotes):\n` +
      `- At the **base rate** (\`1 USD = ${fx.base_rate} SGD\`): **SGD ${formatMoney(fx.base_value)}** (SGD ${(fx.base_value / 1e6).toFixed(3)}M)\n` +
      `- At the **stress rate** (\`1 USD = ${fx.stress_rate} SGD\`): **SGD ${formatMoney(fx.stress_value)}** (SGD ${(fx.stress_value / 1e6).toFixed(3)}M)\n` +
      `- **Impact:** **+SGD ${formatMoney(fx.absolute_difference)}** (**${formatSigned(fx.percentage_difference, 2)}%** unfavorable payable revaluation).`
  } else if (/(cheapest|funding source|save|intercompany|optimal|recommendation|latest funding)/.test(q)) {
    const usEnt = db.entities.find((e) => e.code === 'US')!
    const fc = forecastEntityLiquidity(db, usEnt, 30)
    const req = fc.required_funding_usd || 3_500_000
    const { sources } = buildEffectiveSources(db)
    const opt = optimizeFunding({ required_amount_usd: req, sources, duration_days: 30, entity_borrowing_limit_usd: usEnt.borrowing_limit_usd })
    toolCalls.push({ tool: 'list_available_funding_sources', input: {}, output_summary: `${sources.length} active sources` })
    toolCalls.push({
      tool: 'optimize_funding_min_cost',
      input: { required_amount_usd: req, duration_days: 30 },
      output_summary: `Total cost USD ${formatMoney(opt.total_cost_usd)} vs bank-only USD ${formatMoney(opt.alternative_bank_only_cost_usd)}`,
    })
    evidence.push('funding_sources', 'min_cost_solver', 'cost_model:ACT/365')
    dataPayload.optimization = opt
    const cheapest = [...sources].sort((a, b) => a.annual_interest_rate - b.annual_interest_rate)[0]
    const allocLines = opt.allocations
      .filter((a) => a.allocated_amount_usd > 0)
      .map(
        (a) =>
          `- **${a.source_name}:** USD ${formatMoney(a.allocated_amount_usd)} (interest USD ${formatMoney(a.interest_cost_usd)} + fee USD ${formatMoney(a.variable_fee_cost_usd)} = **USD ${formatMoney(a.total_cost_usd)}**)`
      )
      .join('\n')
    answer =
      `The cheapest individual funding source is **${cheapest.name}** (${(cheapest.annual_interest_rate * 100).toFixed(2)}% APR + ${(toNum(cheapest.variable_fee_rate) * 100).toFixed(2)}% variable fee).\n\n` +
      `To cover the **USD ${formatMoney(req)}** 30-day funding requirement, the optimizer recommends:\n` +
      `${allocLines}\n\n` +
      `- **Optimized Total Cost:** **USD ${formatMoney(opt.total_cost_usd)}**\n` +
      `- **Bank-Only Alternative:** USD ${formatMoney(opt.alternative_bank_only_cost_usd)}\n` +
      `- **Intercompany Savings:** **USD ${formatMoney(opt.savings_usd)} (${opt.savings_pct.toFixed(2)}%)**`
  } else if (/(excess|surplus|which subsidiary)/.test(q)) {
    const summary = computeGlobalTreasurySummary(db, 30)
    toolCalls.push({
      tool: 'compute_global_treasury_summary',
      input: { horizon_days: 30 },
      output_summary: `Global cash USD ${formatMoneyInt(summary.total_global_cash_usd)}, Net USD ${formatMoneyInt(summary.net_liquidity_position_usd)}`,
    })
    evidence.push('global_treasury_summary')
    const surplusList = summary.cash_by_entity.filter((e) => e.surplus_usd > 0).sort((a, b) => b.surplus_usd - a.surplus_usd)
    dataPayload.surplus_entities = surplusList
    const lines = surplusList
      .map(
        (e) =>
          `- **${e.name} (${e.code}):** Cash USD ${formatMoneyInt(e.cash_usd)} | Obligations USD ${formatMoneyInt(e.obligations_usd)} | Projected surplus above reserve: **USD ${formatMoneyInt(e.surplus_usd)}**`
      )
      .join('\n')
    answer =
      `Across the group, **Global Cash is USD ${formatMoneyInt(summary.total_global_cash_usd)}** vs **Obligations of USD ${formatMoneyInt(summary.total_obligations_usd)}** (net position **USD ${formatMoneyInt(summary.net_liquidity_position_usd)}**).\n\n` +
      `Subsidiaries with **excess cash above minimum reserves**:\n${lines}`
  } else if (/(breach|reserve|at risk|warning)/.test(q)) {
    const summary = computeGlobalTreasurySummary(db, 30)
    toolCalls.push({
      tool: 'compute_global_treasury_summary',
      input: { horizon_days: 30 },
      output_summary: `${summary.entities_at_risk.length} entity(ies) at risk`,
    })
    evidence.push('liquidity_forecast_30d')
    const atRisk = summary.entities_at_risk
    dataPayload.entities_at_risk = atRisk
    if (atRisk.length === 0) {
      answer = 'No legal entities are currently projected to breach their minimum cash reserve within the 30-day window.'
    } else {
      const lines = atRisk
        .map(
          (e) =>
            `- **${e.name} (${e.code}):** First reserve breach on **Day ${e.first_breach_day}**, trough balance **USD ${formatMoneyInt(e.min_projected_balance_usd)}** vs reserve **USD ${formatMoneyInt(e.min_reserve_usd)}**, total funding needed **USD ${formatMoneyInt(e.required_funding_usd)}**.`
        )
        .join('\n')
      answer = `**${atRisk.length} subsidiary(ies)** are projected to breach minimum cash reserves in the next 30 days:\n${lines}`
    }
  } else if (/(policy|compliance|limit|approval|rule)/.test(q)) {
    const docs = searchInternalPolicies(db, question, 4)
    toolCalls.push({ tool: 'search_internal_policies', input: { query: question }, output_summary: `Retrieved ${docs.length} internal policy document(s)` })
    evidence.push(...docs.map((d) => d.code))
    dataPayload.policies = docs
    const lines = docs.map((d) => `- **${d.code} — ${d.name}:** ${d.summary} *(Approval: ${d.approval_level})*`).join('\n')
    answer = `Relevant **synthetic internal corporate treasury policies** (not external regulations):\n${lines}`
  } else if (/(report|summary|risk report|latest investigation)/.test(q)) {
    const summary = computeGlobalTreasurySummary(db, 30)
    const latestInv = db.investigations[0]
    toolCalls.push({ tool: 'compute_global_treasury_summary', input: { horizon_days: 30 }, output_summary: 'Group snapshot retrieved' })
    evidence.push('global_treasury_summary')
    if (latestInv) evidence.push(`investigation:${latestInv.id}`)
    answer =
      `**Executive Treasury Risk Summary (Synthetic Demo Data)**\n` +
      `- **Global Cash:** USD ${formatMoneyInt(summary.total_global_cash_usd)} across ${summary.legal_entities_count} legal entities / ${summary.currencies_count} currencies\n` +
      `- **30-Day Obligations:** USD ${formatMoneyInt(summary.total_obligations_usd)}\n` +
      `- **Group Net Liquidity Position:** USD ${formatMoneyInt(summary.net_liquidity_position_usd)}\n` +
      `- **Total Subsidiary Funding Required:** **USD ${formatMoneyInt(summary.total_funding_required_usd)}**\n` +
      `- **Entities at Risk:** ${summary.entities_at_risk.length}\n` +
      (latestInv
        ? `\n**Latest AI Investigation (${latestInv.id}):** ${latestInv.summary || latestInv.status}`
        : `\n*No AI investigation has been run yet — open the AI Command Center to trigger one.*`)
  } else if (/(why|us|shortage|funding requirement|30 day|liquidity)/.test(q)) {
    const usEnt = db.entities.find((e) => e.code === 'US')!
    const fc = forecastEntityLiquidity(db, usEnt, 30)
    const summary = computeGlobalTreasurySummary(db, 30)
    toolCalls.push({ tool: 'evaluate_entity_liquidity', input: { entity_code: 'US', horizon_days: 30 }, output_summary: `Required funding USD ${formatMoneyInt(fc.required_funding_usd)}` })
    evidence.push('forecast:US', 'cash_flows:US', 'global_treasury_summary')
    dataPayload.us_forecast = { ...fc, timeline: undefined }
    const steps = fc.timeline
      .filter((t) => t.events.length > 0 || t.day === 0)
      .map(
        (t) =>
          `- **Day ${t.day} (${t.date}):** Net ${formatSigned(t.net_flow_usd, 0)} → Closing **USD ${formatMoneyInt(t.closing_balance_usd)}**${t.breached ? ' ⚠️ *BREACHES $1M reserve*' : ''}`
      )
      .join('\n')
    answer =
      `Although the group holds **USD ${formatMoneyInt(summary.total_global_cash_usd)}** in cash (net surplus **USD ${formatMoneyInt(summary.net_liquidity_position_usd)}**), **Trezora US Holdings Corp.** faces a sharp timing mismatch in Week 1:\n\n` +
      `${steps}\n\n` +
      `- **First Reserve Breach:** Day ${fc.first_breach_day} (shortfall **USD ${formatMoneyInt(fc.first_breach_shortfall_usd)}** below the USD ${formatMoneyInt(fc.min_reserve_usd)} minimum reserve)\n` +
      `- **Total 30-Day Funding Requirement:** **USD ${formatMoneyInt(fc.required_funding_usd)}** to restore the USD 1,000,000 minimum reserve after the Day 7 debt repayment.`
  } else {
    const summary = computeGlobalTreasurySummary(db, 30)
    toolCalls.push({ tool: 'compute_global_treasury_summary', input: { horizon_days: 30 }, output_summary: 'General snapshot' })
    evidence.push('global_treasury_summary')
    answer =
      `I can answer questions grounded directly in TREZORA AI's live calculation engine. Currently:\n` +
      `- **Global Cash:** USD ${formatMoneyInt(summary.total_global_cash_usd)} | **30d Obligations:** USD ${formatMoneyInt(summary.total_obligations_usd)} | **Net Surplus:** USD ${formatMoneyInt(summary.net_liquidity_position_usd)}\n` +
      `- **Total Funding Requirement:** USD ${formatMoneyInt(summary.total_funding_required_usd)} (${summary.entities_at_risk.length} entity at risk)\n\n` +
      `Try asking about the **US liquidity shortage**, **excess cash subsidiaries**, **cheapest funding source**, **intercompany savings**, **USD/SGD FX stress**, **reserve breaches**, or **internal policies**.`
  }

  const llm = getLlmStatus()
  return {
    question,
    answer,
    tool_calls: toolCalls,
    evidence_refs: evidence,
    data: dataPayload,
    execution_mode: llm.mode,
    llm_model: llm.model,
    is_synthetic_data: true,
  }
}
