import express, { type Request, type Response, type NextFunction } from 'express'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import {
  BASE_DATE,
  DEMO_SEED,
  FX_FORWARD_HEDGE_RATES_ANNUAL,
  newId,
  recordAudit,
  resetDemoStore,
  store,
  type Approval,
  type BankFeedEvent,
  type FundingPlan,
  type User,
} from './server/store.ts'
import {
  answerCopilotQuery,
  buildEffectiveSources,
  calculateBasketFxStress,
  calculateFxStress,
  checkCopilotPromptGuardrail,
  computeForecastFromFlows,
  computeGlobalTreasurySummary,
  computeIdleCashSweep,
  convertCurrency,
  evaluateFundingPlanCompliance,
  forecastEntityLiquidity,
  getFxRateMap,
  getLlmStatus,
  optimizeFunding,
  parseCamt054Xml,
  runMultiAgentInvestigation,
  searchInternalPolicies,
  verifyFundingPlan,
} from './server/engines.ts'
import { createAccessToken, decodeAccessToken, hasPermission, verifyPassword } from './server/security.ts'
import { formatMoney, formatMoneyInt, formatSigned, roundMoney, toNum } from './server/money.ts'
import { buildIso20022Pacs008Preview } from './server/iso20022.ts'
import { generateExecutiveBrief, synthesizeCopilotAnswer } from './server/llm.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT) || 3000
const IS_PROD = process.env.NODE_ENV === 'production'

type AuthedRequest = Request & { user?: User }

function resolveUser(req: AuthedRequest, res: Response, next: NextFunction) {
  const auth = req.headers.authorization
  if (auth && auth.toLowerCase().startsWith('bearer ')) {
    const token = auth.slice(7).trim()
    const payload = decodeAccessToken(token)
    if (payload && (payload.sub || payload.email)) {
      const user = store.users.find(
        (u) => u.is_active && (u.id === payload.sub || (Boolean(payload.email) && u.email === payload.email))
      )
      if (user) {
        req.user = user
        return next()
      }
    }
    res.status(401).json({ detail: 'Invalid or expired authentication token.' })
    return
  }

  const demo = store.users.find((u) => u.email === 'manager@trezora.demo' && u.is_active) || store.users[0]
  if (!demo) {
    res.status(503).json({ detail: 'No users initialized in store.' })
    return
  }
  req.user = demo
  next()
}

function requirePermission(permission: string) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    resolveUser(req, res, () => {
      const user = req.user!
      if (!hasPermission(user.role, permission)) {
        res.status(403).json({ detail: `Role '${user.role}' does not have permission '${permission}'.` })
        return
      }
      next()
    })
  }
}

function sanitizeUser(u: User) {
  return {
    id: u.id,
    email: u.email,
    full_name: u.full_name,
    role: u.role,
    title: u.title,
  }
}

function csvCell(val: unknown): string {
  const raw = String(val ?? '')
  const isNumeric = typeof val === 'number' || /^-?\d+(\.\d+)?$/.test(raw)
  const safe = !isNumeric && /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw
  if (safe.includes(',') || safe.includes('"') || safe.includes('\n')) {
    return `"${safe.replace(/"/g, '""')}"`
  }
  return safe
}

export function createApiApp(): express.Express {
  const app = express()
  app.use(express.json({ limit: '2mb' }))

  // ---- Auth Routes ----
  app.post('/api/auth/login', (req: Request, res: Response) => {
    const email = String(req.body?.email || '').trim().toLowerCase()
    const password = String(req.body?.password || '')
    const user = store.users.find((u) => u.email === email && u.is_active)
    if (!user || !verifyPassword(password, user.password_hash)) {
      res.status(401).json({ detail: 'Invalid email or password.' })
      return
    }
    const token = createAccessToken({ sub: user.id, role: user.role, email: user.email })
    res.json({
      access_token: token,
      token_type: 'bearer',
      user: sanitizeUser(user),
    })
  })

  app.post('/api/auth/demo-switch', (req: Request, res: Response) => {
    const email = String(req.body?.email || '').trim().toLowerCase()
    const user = store.users.find((u) => u.email === email && u.is_active)
    if (!user) {
      res.status(404).json({ detail: 'Demo user not found.' })
      return
    }
    const token = createAccessToken({ sub: user.id, role: user.role, email: user.email })
    res.json({
      access_token: token,
      token_type: 'bearer',
      user: sanitizeUser(user),
    })
  })

  app.get('/api/auth/me', resolveUser, (req: AuthedRequest, res: Response) => {
    const demoUsers = [...store.users]
      .filter((u) => u.is_active)
      .sort((a, b) => a.role.localeCompare(b.role))
      .map((u) => ({ email: u.email, full_name: u.full_name, role: u.role, title: u.title }))
    res.json({
      user: sanitizeUser(req.user!),
      available_demo_users: demoUsers,
    })
  })

  // ---- Core Treasury Entities & Data ----
  app.get('/api/organizations', (_req: Request, res: Response) => {
    res.json(store.organizations)
  })

  app.get('/api/entities', (req: Request, res: Response) => {
    const countryCode = String(req.query.country_code || '').toUpperCase()
    const currency = String(req.query.currency || '').toUpperCase()
    const filtered = store.entities
      .filter((e) => (!countryCode || e.country_code === countryCode) && (!currency || e.functional_currency === currency))
      .sort((a, b) => a.code.localeCompare(b.code))
    res.json(
      filtered.map((ent) => {
        const fc = forecastEntityLiquidity(store, ent, 30)
        return {
          id: ent.id,
          code: ent.code,
          name: ent.name,
          country_code: ent.country_code,
          functional_currency: ent.functional_currency,
          entity_type: ent.entity_type,
          min_cash_reserve_usd: ent.min_cash_reserve_usd,
          borrowing_limit_usd: ent.borrowing_limit_usd,
          opening_cash_usd: fc.opening_balance_usd,
          obligations_30d_usd: fc.total_outflows_usd,
          inflows_30d_usd: fc.total_inflows_usd,
          required_funding_usd: fc.required_funding_usd,
          surplus_usd: fc.expected_surplus_usd,
          first_breach_day: fc.first_breach_day,
          risk_status: fc.risk_status,
          is_synthetic: ent.is_synthetic,
        }
      })
    )
  })

  app.get('/api/accounts', (req: Request, res: Response) => {
    const entityCode = String(req.query.entity_code || '').toUpperCase()
    const currency = String(req.query.currency || '').toUpperCase()
    const rows = store.accounts
      .filter((a) => (!entityCode || a.entity_code === entityCode) && (!currency || a.currency === currency))
      .sort((a, b) => a.entity_code.localeCompare(b.entity_code) || a.account_number.localeCompare(b.account_number))
    res.json(rows)
  })

  app.get('/api/transactions', (req: Request, res: Response) => {
    const entityCode = String(req.query.entity_code || '').toUpperCase()
    const category = String(req.query.category || '')
    const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 60))
    const offset = Math.max(0, Number(req.query.offset) || 0)
    const filtered = store.transactions
      .filter((t) => (!entityCode || t.entity_code === entityCode) && (!category || t.category === category))
      .sort((a, b) => b.txn_date.localeCompare(a.txn_date))
    res.json({
      total: filtered.length,
      items: filtered.slice(offset, offset + limit).map((r) => ({
        id: r.id,
        entity_code: r.entity_code,
        txn_date: r.txn_date,
        category: r.category,
        description: r.description,
        amount_local: r.amount_local,
        amount_usd: r.amount_usd,
        currency: r.currency,
        counterparty: r.counterparty,
        direction: r.direction,
        is_synthetic: r.is_synthetic,
      })),
    })
  })

  app.get('/api/cashflows', (req: Request, res: Response) => {
    const entityCode = String(req.query.entity_code || '').toUpperCase()
    const horizonDays = Math.min(180, Math.max(1, Number(req.query.horizon_days) || 90))
    const category = String(req.query.category || '')
    const rows = store.cashFlows
      .filter(
        (cf) =>
          cf.day_offset <= horizonDays &&
          (!entityCode || cf.entity_code === entityCode) &&
          (!category || cf.category === category)
      )
      .sort((a, b) => a.day_offset - b.day_offset || a.entity_code.localeCompare(b.entity_code))
    res.json(rows)
  })

  // ---- Dashboard ----
  app.get('/api/treasury/dashboard', (req: Request, res: Response) => {
    const horizonDays = Math.min(90, Math.max(7, Number(req.query.horizon_days) || 30))
    const entityCode = String(req.query.entity_code || '').toUpperCase()
    const countryCode = String(req.query.country_code || '').toUpperCase()
    const currency = String(req.query.currency || '').toUpperCase()

    const summary: Record<string, unknown> & ReturnType<typeof computeGlobalTreasurySummary> = {
      ...computeGlobalTreasurySummary(store, horizonDays),
    }

    summary.group_global_cash_usd = summary.total_global_cash_usd
    summary.group_obligations_usd = summary.total_obligations_usd
    summary.group_net_liquidity_position_usd = summary.net_liquidity_position_usd
    summary.group_funding_required_usd = summary.total_funding_required_usd

    let filteredEntities = summary.cash_by_entity
    if (entityCode || countryCode || currency) {
      filteredEntities = summary.cash_by_entity.filter(
        (e) =>
          (!entityCode || e.code === entityCode) &&
          (!countryCode || e.country_code === countryCode) &&
          (!currency || e.currency === currency)
      )
      summary.total_global_cash_usd = roundMoney(filteredEntities.reduce((s, e) => s + e.cash_usd, 0))
      summary.total_obligations_usd = roundMoney(filteredEntities.reduce((s, e) => s + e.obligations_usd, 0))
      summary.total_scheduled_inflows_usd = roundMoney(filteredEntities.reduce((s, e) => s + e.inflows_usd, 0))
      summary.net_liquidity_position_usd = roundMoney(summary.total_global_cash_usd - summary.total_obligations_usd)
      summary.available_surplus_usd = roundMoney(filteredEntities.reduce((s, e) => s + e.surplus_usd, 0))
      summary.total_funding_required_usd = roundMoney(filteredEntities.reduce((s, e) => s + e.required_funding_usd, 0))
      summary.entities_at_risk = filteredEntities.filter((e) => e.risk_status === 'warning' || e.risk_status === 'critical')
    }
    summary.filtered_entities = filteredEntities

    const allowedCodes = new Set(filteredEntities.map((e) => e.code))
    const aggByDay = new Map<number, { day: number; date: string; total_balance_usd: number; total_min_reserve_usd: number }>()
    for (const ent of store.entities) {
      if (!allowedCodes.has(ent.code)) continue
      const fc = forecastEntityLiquidity(store, ent, horizonDays)
      for (const pt of fc.timeline) {
        const cur = aggByDay.get(pt.day) || { day: pt.day, date: pt.date, total_balance_usd: 0, total_min_reserve_usd: 0 }
        cur.total_balance_usd = roundMoney(cur.total_balance_usd + pt.closing_balance_usd)
        cur.total_min_reserve_usd = roundMoney(cur.total_min_reserve_usd + pt.min_reserve_usd)
        aggByDay.set(pt.day, cur)
      }
    }
    summary.liquidity_trend = Array.from(aggByDay.values()).sort((a, b) => a.day - b.day)

    summary.upcoming_obligations = store.cashFlows
      .filter((cf) => cf.amount_usd < 0 && cf.day_offset <= horizonDays && allowedCodes.has(cf.entity_code))
      .sort((a, b) => a.day_offset - b.day_offset)
      .slice(0, 10)
      .map((cf) => ({
        id: cf.id,
        entity_code: cf.entity_code,
        day_offset: cf.day_offset,
        flow_date: cf.flow_date,
        category: cf.category,
        description: cf.description,
        amount_usd: cf.amount_usd,
        counterparty: cf.counterparty,
      }))

    const pendingApprovals = store.approvals.filter((a) => a.status === 'pending')
    summary.pending_approvals_count = pendingApprovals.length
    summary.pending_approvals = pendingApprovals.slice(0, 5).map((a) => ({
      id: a.id,
      title: a.title,
      required_funding_usd: a.required_funding_usd,
      estimated_cost_usd: a.estimated_cost_usd,
      status: a.status,
      requested_by: a.requested_by,
      requested_at: a.requested_at,
    }))

    summary.recent_activity = store.financialEvents.slice(0, 6).map((ev) => ({
      id: ev.id,
      event_type: ev.event_type,
      severity: ev.severity,
      priority: ev.priority || ev.severity,
      title: ev.title,
      description: ev.description,
      amount_usd: ev.amount_usd,
      event_date: ev.event_date,
      metadata: ev.metadata || null,
    }))

    const primaryOrg = store.organizations[0]
    summary.treasury_hub = primaryOrg
      ? {
          name: primaryOrg.treasury_hub_name,
          ibu_header_account: primaryOrg.ibu_header_account,
          ibu_currencies: primaryOrg.ibu_currencies,
          grctc_framework: primaryOrg.grctc_framework,
          snrr_account_ref: primaryOrg.snrr_account_ref,
        }
      : null

    summary.regulatory_alerts = store.financialEvents
      .filter((ev) => ev.event_type === 'snrr_sweep_deadline' || ev.priority === 'high')
      .map((ev) => ({
        id: ev.id,
        event_type: ev.event_type,
        severity: ev.severity,
        priority: ev.priority || 'high',
        title: ev.title,
        description: ev.description,
        amount_usd: ev.amount_usd,
        event_date: ev.event_date,
        metadata: ev.metadata || null,
      }))

    summary.recent_investigations = store.investigations.slice(0, 5).map((inv) => ({
      id: inv.id,
      title: inv.title,
      status: inv.status,
      execution_mode: inv.execution_mode,
      verification_status: inv.verification_status,
      compliance_status: inv.compliance_status,
      started_at: inv.started_at,
    }))

    const latestPlan = store.fundingPlans[0]
    const allocByCode = new Map<string, number>()
    if (latestPlan) {
      for (const al of latestPlan.allocations) {
        allocByCode.set(al.source_code, al.allocated_amount_usd)
      }
    }
    summary.accounts_count = allowedCodes.size > 0
      ? store.accounts.filter((a) => allowedCodes.has(a.entity_code)).length
      : store.accounts.length
    if (latestPlan) {
      const alreadyHedged = Boolean(latestPlan.assumptions_json?.fx_hedge_included)
      const latestHedgeCost = alreadyHedged
        ? Number(latestPlan.assumptions_json?.fx_hedge_cost_usd || 0)
        : latestPlan.allocations.reduce((s, a) => {
            const src = store.fundingSources.find((f) => f.code === a.source_code)
            const ccy = src?.funding_currency || 'USD'
            if (ccy === 'USD' || a.allocated_amount_usd <= 0) return s
            const annual = src?.fx_hedge_annual_rate ?? (FX_FORWARD_HEDGE_RATES_ANNUAL[ccy]?.annual_rate || 0)
            return roundMoney(s + roundMoney(a.allocated_amount_usd * annual * (latestPlan.duration_days / 365)))
          }, 0)
      const hedgedAllIn = alreadyHedged
        ? roundMoney(Number(latestPlan.assumptions_json?.hedged_all_in_cost_usd ?? latestPlan.total_cost_usd))
        : roundMoney(latestPlan.total_cost_usd + latestHedgeCost)
      const hedgedSavings = roundMoney(latestPlan.alternative_cost_usd - hedgedAllIn)
      const hedgedSavingsPct = latestPlan.alternative_cost_usd > 0
        ? Math.round((hedgedSavings / latestPlan.alternative_cost_usd) * 1000) / 10
        : 0
      summary.latest_funding_plan = {
        id: latestPlan.id,
        entity_code: latestPlan.entity_code,
        required_amount_usd: latestPlan.required_amount_usd,
        total_cost_usd: latestPlan.total_cost_usd,
        hedged_all_in_cost_usd: hedgedAllIn,
        alternative_cost_usd: latestPlan.alternative_cost_usd,
        savings_usd: latestPlan.savings_usd,
        hedged_savings_usd: hedgedSavings,
        hedged_savings_pct: hedgedSavingsPct,
      }
    } else {
      summary.latest_funding_plan = null
    }

    summary.funding_utilization = [...store.fundingSources]
      .sort((a, b) => a.priority_rank - b.priority_rank)
      .map((s) => ({
        code: s.code,
        name: s.name,
        source_type: s.source_type,
        max_available_usd: s.max_available_usd,
        utilized_usd: allocByCode.get(s.code) || 0,
        annual_interest_rate: s.annual_interest_rate,
        variable_fee_rate: s.variable_fee_rate,
        settlement_rail: s.settlement_rail,
        settlement_rail_code: s.settlement_rail_code,
        settlement_speed: s.settlement_speed,
        debit_ibu_account: s.debit_ibu_account,
        credit_ibu_account: s.credit_ibu_account,
      }))

    const rates = getFxRateMap(store)
    summary.fx_exposure_breakdown = store.fxExposures.map((ex) => {
      const usdVal =
        ex.exposure_currency === 'USD'
          ? ex.amount
          : roundMoney(ex.amount * (rates.get(`${ex.exposure_currency}/USD`) ?? 1))
      return {
        exposure_name: ex.exposure_name,
        currency: ex.exposure_currency,
        reporting_currency: ex.reporting_currency,
        amount_local: ex.amount,
        amount_usd_equiv: usdVal,
        hedge_ratio: ex.hedge_ratio,
      }
    })

    summary.data_sources = store.dataSources.map((ds) => ({
      name: ds.name,
      source_type: ds.source_type,
      freshness: ds.freshness,
      is_synthetic: ds.is_synthetic,
    }))

    summary.idle_cash_sweep = computeIdleCashSweep(store, latestPlan || null)
    summary.ai_kill_switch_active = store.aiKillSwitchActive
    summary.injected_bank_events_count = store.injectedBankEvents.length
    summary.guardrail_blocks_count = store.guardrailBlocksCount

    res.json(summary)
  })

  // ---- Liquidity ----
  app.get('/api/liquidity/forecast', (req: Request, res: Response) => {
    const entityCode = String(req.query.entity_code || 'US').toUpperCase()
    const horizonDays = Math.min(90, Math.max(7, Number(req.query.horizon_days) || 30))
    const warningBuffer = Math.max(0, toNum(req.query.warning_buffer_usd as string))
    const ent = store.entities.find((e) => e.code === entityCode)
    if (!ent) {
      res.status(404).json({ detail: `Entity '${entityCode}' not found.` })
      return
    }
    res.json(forecastEntityLiquidity(store, ent, horizonDays, warningBuffer))
  })

  app.get('/api/liquidity/overview', (req: Request, res: Response) => {
    const horizonDays = Math.min(90, Math.max(7, Number(req.query.horizon_days) || 30))
    res.json(
      [...store.entities]
        .sort((a, b) => a.code.localeCompare(b.code))
        .map((e) => forecastEntityLiquidity(store, e, horizonDays))
    )
  })

  // ---- Funding Sources & Optimizer ----
  app.get('/api/funding/sources', (_req: Request, res: Response) => {
    res.json([...store.fundingSources].sort((a, b) => a.priority_rank - b.priority_rank))
  })

  app.patch('/api/funding/sources/:sourceCode', requirePermission('optimize'), (req: AuthedRequest, res: Response) => {
    const code = String(req.params.sourceCode).toUpperCase()
    const src = store.fundingSources.find((s) => s.code === code)
    if (!src) {
      res.status(404).json({ detail: `Funding source '${code}' not found.` })
      return
    }
    const prev = {
      max_available_usd: src.max_available_usd,
      annual_interest_rate: src.annual_interest_rate,
      variable_fee_rate: src.variable_fee_rate,
      fixed_fee_usd: src.fixed_fee_usd,
      is_active: src.is_active,
    }
    if (req.body?.max_available_usd !== undefined) src.max_available_usd = roundMoney(req.body.max_available_usd)
    if (req.body?.annual_interest_rate !== undefined) src.annual_interest_rate = toNum(req.body.annual_interest_rate)
    if (req.body?.variable_fee_rate !== undefined) src.variable_fee_rate = toNum(req.body.variable_fee_rate)
    if (req.body?.fixed_fee_usd !== undefined) src.fixed_fee_usd = roundMoney(req.body.fixed_fee_usd)
    if (req.body?.is_active !== undefined) src.is_active = Boolean(req.body.is_active)

    recordAudit({
      actor: req.user!.email,
      actor_role: req.user!.role,
      event_type: 'funding_source_updated',
      resource_type: 'funding_source',
      resource_id: src.id,
      previous_state: prev,
      new_state: {
        max_available_usd: src.max_available_usd,
        annual_interest_rate: src.annual_interest_rate,
        variable_fee_rate: src.variable_fee_rate,
        fixed_fee_usd: src.fixed_fee_usd,
        is_active: src.is_active,
      },
      details: `Updated funding source ${src.code} parameters.`,
    })
    res.json({
      code: src.code,
      name: src.name,
      max_available_usd: src.max_available_usd,
      annual_interest_rate: src.annual_interest_rate,
      variable_fee_rate: src.variable_fee_rate,
      fixed_fee_usd: src.fixed_fee_usd,
      is_active: src.is_active,
    })
  })

  app.post('/api/funding/optimize', resolveUser, (req: AuthedRequest, res: Response) => {
    const entityCode = String(req.body?.entity_code || 'US').toUpperCase()
    const ent = store.entities.find((e) => e.code === entityCode)
    if (!ent) {
      res.status(404).json({ detail: `Entity '${entityCode}' not found.` })
      return
    }
    const fc = forecastEntityLiquidity(store, ent, 30)
    const required = req.body?.required_amount_usd != null ? toNum(req.body.required_amount_usd) : fc.required_funding_usd
    const durationDays = Math.min(180, Math.max(1, Number(req.body?.duration_days) || 30))
    const persistPlan = req.body?.persist_plan !== false

    const { sources, limitsMap } = buildEffectiveSources(store, req.body?.custom_source_limits, req.body?.custom_rates)
    const opt = optimizeFunding({
      required_amount_usd: required,
      sources,
      duration_days: durationDays,
      entity_borrowing_limit_usd: ent.borrowing_limit_usd,
    })

    const isFeasible = opt.solver_status === 'OPTIMAL' || opt.solver_status === 'FEASIBLE'
    const verification = isFeasible
      ? verifyFundingPlan({
          required_amount_usd: required,
          allocations: opt.allocations as Array<Record<string, unknown>>,
          reported_total_cost_usd: opt.total_cost_usd,
          duration_days: durationDays,
          min_projected_balance_before_funding_usd: fc.min_projected_balance_usd,
          min_reserve_usd: ent.min_cash_reserve_usd,
          source_limits_by_code: limitsMap,
          reported_fx_hedge_cost_usd: opt.total_fx_hedge_cost_usd,
          reported_hedged_total_cost_usd: opt.hedged_total_cost_usd,
          reported_hedged_savings_usd: opt.hedged_savings_usd,
          alternative_bank_only_cost_usd: opt.alternative_bank_only_cost_usd,
        })
      : { verified: false, status: 'rejected', issues: [opt.explanation], checks: [] }

    const postMin = roundMoney(fc.min_projected_balance_usd + opt.allocated_amount_usd)
    const compliance = evaluateFundingPlanCompliance(store, {
      required_funding_usd: required,
      allocations: opt.allocations as Array<Record<string, unknown>>,
      entity_min_reserve_usd: ent.min_cash_reserve_usd,
      post_funding_min_balance_usd: postMin,
      external_borrowing_limit_usd: ent.borrowing_limit_usd,
    })

    let planId: string | null = null
    if (persistPlan && isFeasible) {
      const fp: FundingPlan = {
        id: newId('fp'),
        investigation_id: null,
        entity_id: ent.id,
        entity_code: ent.code,
        plan_name: `${ent.code} ${durationDays}d Optimization (${new Date().toISOString().slice(11, 19)})`,
        required_amount_usd: roundMoney(required),
        allocated_amount_usd: roundMoney(opt.allocated_amount_usd),
        duration_days: durationDays,
        total_cost_usd: roundMoney(opt.total_cost_usd),
        alternative_cost_usd: roundMoney(opt.alternative_bank_only_cost_usd),
        savings_usd: roundMoney(opt.savings_usd),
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
          settlement_rail: a.settlement_rail,
          settlement_rail_code: a.settlement_rail_code,
          settlement_speed: a.settlement_speed,
          debit_ibu_account: a.debit_ibu_account,
          credit_ibu_account: a.credit_ibu_account,
        })),
        created_at: new Date().toISOString(),
      }
      store.fundingPlans.unshift(fp)
      planId = fp.id
      recordAudit({
        actor: req.user!.email,
        actor_role: req.user!.role,
        event_type: 'funding_optimization_run',
        resource_type: 'funding_plan',
        resource_id: fp.id,
        new_state: { required_usd: required, total_cost_usd: opt.total_cost_usd, savings_usd: opt.savings_usd },
        details: opt.explanation,
      })
    }

    const idleCashSweep = computeIdleCashSweep(store, {
      allocations: opt.allocations,
      hedged_savings_usd: opt.hedged_savings_usd,
      duration_days: durationDays,
    })

    res.json({
      funding_plan_id: planId,
      entity_code: ent.code,
      optimization: opt,
      verification,
      compliance,
      idle_cash_sweep: idleCashSweep,
    })
  })

  // ---- Idle Cash Yield Sweeper (GIFT-IFSC IBU) ----
  app.get('/api/funding/idle-sweep', (_req: Request, res: Response) => {
    res.json(computeIdleCashSweep(store, store.fundingPlans[0] || null))
  })

  app.post('/api/funding/idle-sweep/toggle', resolveUser, (req: AuthedRequest, res: Response) => {
    const nextEnabled =
      typeof req.body?.enabled === 'boolean' ? req.body.enabled : !store.idleSweepEnabled
    const prev = store.idleSweepEnabled
    store.idleSweepEnabled = nextEnabled
    const result = computeIdleCashSweep(store, store.fundingPlans[0] || null)
    recordAudit({
      actor: req.user!.email,
      actor_role: req.user!.role,
      event_type: 'idle_sweep_toggled',
      resource_type: 'idle_cash_sweeper',
      resource_id: 'gift_ifsc_ibu_sweeper',
      previous_state: { enabled: prev },
      new_state: {
        enabled: nextEnabled,
        deployable_usd: result.total_deployable_usd,
        projected_yield_30d_usd: result.projected_yield_30d_usd,
      },
      details: `Idle cash auto-sweep ${nextEnabled ? 'enabled' : 'paused'} (${nextEnabled ? `$${formatMoney(result.projected_yield_30d_usd)} 30d est. yield` : '$0 active sweep yield'}).`,
    })
    res.json(result)
  })

  // ---- Live ISO 20022 camt.054 Bank Feed & Shock Injector ----
  app.get('/api/bank-feeds/events', (_req: Request, res: Response) => {
    const activePresets = Array.from(
      new Set(store.injectedBankEvents.map((e) => e.preset_code).filter(Boolean))
    )
    res.json({
      events: store.injectedBankEvents,
      active_presets: activePresets,
      count: store.injectedBankEvents.length,
    })
  })

  app.post('/api/bank-feeds/camt054', resolveUser, (req: AuthedRequest, res: Response) => {
    const preset = typeof req.body?.preset === 'string' ? req.body.preset.trim().toUpperCase() : ''
    const rawXml = typeof req.body?.rawXml === 'string' ? req.body.rawXml : ''

    const buildSnapshot = () => {
      const summary = computeGlobalTreasurySummary(store, 30)
      const sgSrc = store.fundingSources.find((s) => s.code === 'IC_SG')
      return {
        total_global_cash_usd: summary.total_global_cash_usd,
        total_funding_required_usd: summary.total_funding_required_usd,
        ic_sg_cap_usd: sgSrc?.max_available_usd ?? 0,
        idle_cash_sweep: computeIdleCashSweep(store, store.fundingPlans[0] || null),
      }
    }

    let feedEvent: BankFeedEvent

    if (preset) {
      const allowed = ['US_CUSTOMS_DEBIT', 'SG_POOL_FREEZE', 'EU_RECEIVABLE_CREDIT']
      if (!allowed.includes(preset)) {
        res.status(400).json({ detail: `Unknown preset '${preset}'. Allowed: ${allowed.join(', ')}.` })
        return
      }
      const existing = store.injectedBankEvents.find((e) => e.preset_code === preset)
      if (existing) {
        res.json({
          status: 'already_injected',
          already_injected: true,
          event: existing,
          events_count: store.injectedBankEvents.length,
          dashboard_snapshot: buildSnapshot(),
        })
        return
      }

      const nowIso = new Date().toISOString()
      if (preset === 'US_CUSTOMS_DEBIT') {
        const usEnt = store.entities.find((e) => e.code === 'US')!
        const amt = -750_000
        store.cashFlows.push({
          id: newId('cf'),
          entity_id: usEnt.id,
          entity_code: 'US',
          account_number: 'US-DEMO-00101',
          flow_date: new Date(Date.parse(BASE_DATE) + 4 * 86_400_000).toISOString().slice(0, 10),
          day_offset: 4,
          category: 'customs_duty',
          description: 'US Customs & Tariff Debit (camt.054 live feed)',
          amount_usd: amt,
          amount_local: amt,
          currency: 'USD',
          status: 'scheduled',
          counterparty: 'U.S. Customs & Border Protection (Demo)',
          confidence: 1.0,
          is_synthetic: true,
        })
        feedEvent = {
          id: newId('bf'),
          preset_code: 'US_CUSTOMS_DEBIT',
          msg_id: 'CAMT054-US-CBP-750K',
          entity_code: 'US',
          account_number: 'US-DEMO-00101',
          credit_debit: 'DBIT',
          amount_usd: 750_000,
          currency: 'USD',
          description: 'Day 4 Customs Debit -$750,000 → US funding gap increases $3.50M → $4.25M',
          counterparty: 'U.S. Customs & Border Protection (Demo)',
          ingested_at: nowIso,
          source_format: 'preset',
        }
      } else if (preset === 'SG_POOL_FREEZE') {
        const sgSrc = store.fundingSources.find((s) => s.code === 'IC_SG')
        if (sgSrc) {
          sgSrc.max_available_usd = 1_000_000
        }
        feedEvent = {
          id: newId('bf'),
          preset_code: 'SG_POOL_FREEZE',
          msg_id: 'CAMT054-SG-FREEZE-1M',
          entity_code: 'SG',
          account_number: 'SG-DEMO-00202',
          credit_debit: 'DBIT',
          amount_usd: 1_000_000,
          currency: 'USD',
          description: 'SG Pool Hold/Freeze → IC_SG cap throttled $2.00M → $1.00M',
          counterparty: 'Meridian Asia Bank Hold (Demo)',
          ingested_at: nowIso,
          source_format: 'preset',
        }
      } else {
        // EU_RECEIVABLE_CREDIT
        const euAcc = store.accounts.find((a) => a.account_number === 'EU-DEMO-00401')
        const creditUsd = 1_200_000
        if (euAcc) {
          euAcc.balance_usd = roundMoney(euAcc.balance_usd + creditUsd)
          euAcc.balance_local = roundMoney(euAcc.balance_usd * euAcc.fx_rate_to_usd)
        }
        feedEvent = {
          id: newId('bf'),
          preset_code: 'EU_RECEIVABLE_CREDIT',
          msg_id: 'CAMT054-EU-AR-1200K',
          entity_code: 'EU',
          account_number: 'EU-DEMO-00401',
          credit_debit: 'CRDT',
          amount_usd: creditUsd,
          currency: 'USD',
          description: 'EU Enterprise Receivable Credit +$1.20M → Global Cash +$1.20M & unlocks EU sweep',
          counterparty: 'Rhein Industrie AG (camt.054)',
          ingested_at: nowIso,
          source_format: 'preset',
        }
      }
    } else if (rawXml.trim().length > 0) {
      const parsed = parseCamt054Xml(rawXml)
      if (!parsed.ok) {
        res.status(400).json({ detail: parsed.error })
        return
      }
      const fxMap = getFxRateMap(store)
      const rateToUsd = parsed.currency === 'USD' ? 1 : (fxMap.get(`${parsed.currency}/USD`) ?? 1)
      const amountUsd = roundMoney(parsed.amount * rateToUsd)
      const signedUsd = parsed.credit_debit === 'CRDT' ? amountUsd : -amountUsd

      const targetAcc = store.accounts.find((a) => a.account_number === parsed.account_number)
      if (targetAcc && parsed.credit_debit === 'CRDT') {
        targetAcc.balance_usd = roundMoney(targetAcc.balance_usd + amountUsd)
        targetAcc.balance_local = roundMoney(targetAcc.balance_usd * targetAcc.fx_rate_to_usd)
      } else {
        const ent = store.entities.find((e) => e.code === parsed.entity_code) || store.entities[0]
        store.cashFlows.push({
          id: newId('cf'),
          entity_id: ent.id,
          entity_code: ent.code,
          account_number: parsed.account_number,
          flow_date: new Date(Date.parse(BASE_DATE) + 2 * 86_400_000).toISOString().slice(0, 10),
          day_offset: 2,
          category: parsed.credit_debit === 'DBIT' ? 'bank_feed_debit' : 'bank_feed_credit',
          description: parsed.description,
          amount_usd: signedUsd,
          amount_local: roundMoney(signedUsd * (fxMap.get(`USD/${ent.functional_currency}`) ?? 1)),
          currency: parsed.currency,
          status: 'scheduled',
          counterparty: parsed.counterparty,
          confidence: 1.0,
          is_synthetic: true,
        })
      }

      feedEvent = {
        id: newId('bf'),
        preset_code: null,
        msg_id: parsed.msg_id,
        entity_code: parsed.entity_code,
        account_number: parsed.account_number,
        credit_debit: parsed.credit_debit,
        amount_usd: amountUsd,
        currency: parsed.currency,
        description: parsed.description,
        counterparty: parsed.counterparty,
        ingested_at: new Date().toISOString(),
        source_format: 'camt.054_xml',
        raw_excerpt: parsed.excerpt,
      }
    } else {
      res.status(400).json({ detail: 'Provide either a valid preset code or rawXml camt.054 payload.' })
      return
    }

    store.injectedBankEvents.unshift(feedEvent)
    store.financialEvents.unshift({
      id: newId('evt'),
      entity_id: store.entities.find((e) => e.code === feedEvent.entity_code)?.id || null,
      event_type: 'camt054_bank_feed',
      severity: feedEvent.credit_debit === 'DBIT' ? 'warning' : 'info',
      priority: feedEvent.credit_debit === 'DBIT' ? 'high' : 'normal',
      title: `camt.054 ${feedEvent.credit_debit}: ${feedEvent.entity_code} ${feedEvent.credit_debit === 'CRDT' ? '+' : '-'}$${formatMoneyInt(feedEvent.amount_usd)}`,
      description: feedEvent.description,
      amount_usd: feedEvent.credit_debit === 'CRDT' ? feedEvent.amount_usd : -feedEvent.amount_usd,
      event_date: BASE_DATE,
      metadata: { msg_id: feedEvent.msg_id, account_number: feedEvent.account_number, source_format: feedEvent.source_format },
      created_at: feedEvent.ingested_at,
    })

    const snapshot = buildSnapshot()
    recordAudit({
      actor: req.user!.email,
      actor_role: req.user!.role,
      event_type: 'camt054_ingested',
      resource_type: 'bank_feed_event',
      resource_id: feedEvent.id,
      new_state: {
        msg_id: feedEvent.msg_id,
        preset_code: feedEvent.preset_code,
        entity_code: feedEvent.entity_code,
        credit_debit: feedEvent.credit_debit,
        amount_usd: feedEvent.amount_usd,
        global_cash_usd: snapshot.total_global_cash_usd,
        funding_required_usd: snapshot.total_funding_required_usd,
      },
      details: `Ingested ISO 20022 camt.054 (${feedEvent.msg_id}): ${feedEvent.description}`,
    })

    res.status(201).json({
      status: 'ingested',
      already_injected: false,
      event: feedEvent,
      events_count: store.injectedBankEvents.length,
      dashboard_snapshot: snapshot,
    })
  })

  // ---- RBI FREE-AI & 2026 Model Risk Management (MRM) Governance ----
  app.get('/api/governance/mrm', (_req: Request, res: Response) => {
    const llm = getLlmStatus()
    res.json({
      framework: 'RBI FREE-AI Framework & 2026 MRM Standard',
      guardrail_rule: 'RBI-FREE-AI-GUARD-01',
      ai_kill_switch_active: store.aiKillSwitchActive,
      ai_kill_switch_reason: store.aiKillSwitchReason,
      guardrail_blocks_count: store.guardrailBlocksCount,
      deterministic_engines_status: 'ONLINE',
      protected_policies: ['POL-IC-001', 'POL-APR-004', 'REG-FEMA-002', 'REG-GRCTC-004'],
      model_inventory: [
        {
          id: 'MDL-DET-001',
          name: 'Deterministic Liquidity, ACT/365 & Yield Engine',
          tier: 'Tier 1 (Zero LLM)',
          provider: 'Trezora Core (server/engines.ts)',
          validation_status: 'PASS',
          kill_switch_scope: 'Always Online',
          controls: 'ROUND_HALF_UP · Double-Entry Verify · Tamper Guard',
        },
        {
          id: 'MDL-AGT-002',
          name: 'Multi-Agent Treasury Orchestrator (9 Agents)',
          tier: 'Tier 2 (Advisory)',
          provider: llm.mode === 'live_gemini' ? `Gemini (${llm.model})` : 'Deterministic Replay Fallback',
          validation_status: store.aiKillSwitchActive ? 'PAUSED' : 'PASS',
          kill_switch_scope: 'Kill-Switch Controlled',
          controls: '423 Locked Override · Auto-Replan Audit · Human Sign-Off',
        },
        {
          id: 'MDL-CPL-003',
          name: 'Treasury Copilot + Prompt-Injection Guardrail',
          tier: 'Tier 2 (Read-Only Q&A)',
          provider: 'RBI-FREE-AI-GUARD-01 + Grounded Context',
          validation_status: 'PASS',
          kill_switch_scope: 'Pre-LLM Guardrail Active',
          controls: 'Regex Policy-Bypass Shield · Immutable Audit Logging',
        },
      ],
    })
  })

  app.post('/api/governance/kill-switch', resolveUser, (req: AuthedRequest, res: Response) => {
    const allowedRoles = new Set(['administrator', 'approver', 'treasury_manager'])
    if (!allowedRoles.has(req.user!.role)) {
      res.status(403).json({
        detail: `RBAC denied: role '${req.user!.role}' cannot toggle the AI Governance Kill Switch. Required: treasury_manager, approver, or administrator.`,
      })
      return
    }
    const prev = store.aiKillSwitchActive
    const next = typeof req.body?.active === 'boolean' ? req.body.active : !store.aiKillSwitchActive
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim().length > 0
        ? req.body.reason.trim().slice(0, 180)
        : next
          ? 'Manual governance pause triggered under RBI FREE-AI MRM oversight.'
          : null

    store.aiKillSwitchActive = next
    store.aiKillSwitchReason = next ? reason : null

    recordAudit({
      actor: req.user!.email,
      actor_role: req.user!.role,
      event_type: next ? 'ai_kill_switch_activated' : 'ai_kill_switch_deactivated',
      resource_type: 'ai_governance',
      resource_id: 'rbi_free_ai_kill_switch',
      previous_state: { active: prev },
      new_state: { active: next, reason: store.aiKillSwitchReason },
      details: next
        ? `AI Kill Switch ACTIVATED by ${req.user!.email}. Multi-agent investigations return 423 Locked; deterministic engines stay online.`
        : `AI Kill Switch DEACTIVATED by ${req.user!.email}. Multi-agent investigations resumed.`,
    })

    res.json({
      ai_kill_switch_active: store.aiKillSwitchActive,
      ai_kill_switch_reason: store.aiKillSwitchReason,
      deterministic_engines_status: 'ONLINE',
      updated_by: req.user!.email,
    })
  })

  app.get('/api/funding/plans', (req: Request, res: Response) => {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20))
    res.json(
      store.fundingPlans.slice(0, limit).map((p) => ({
        id: p.id,
        entity_code: p.entity_code,
        plan_name: p.plan_name,
        required_amount_usd: p.required_amount_usd,
        allocated_amount_usd: p.allocated_amount_usd,
        duration_days: p.duration_days,
        total_cost_usd: p.total_cost_usd,
        alternative_cost_usd: p.alternative_cost_usd,
        savings_usd: p.savings_usd,
        solver_status: p.solver_status,
        verification_passed: p.verification_passed,
        explanation: p.explanation,
        created_at: p.created_at,
        allocations: p.allocations.map((a) => ({
          source_code: a.source_code,
          source_name: a.source_name,
          allocated_amount_usd: a.allocated_amount_usd,
          total_cost_usd: a.total_cost_usd,
        })),
      }))
    )
  })

  app.post('/api/funding/verify-demo-tamper', (req: Request, res: Response) => {
    const entityCode = String(req.body?.entity_code || 'US').toUpperCase()
    const ent = store.entities.find((e) => e.code === entityCode)
    if (!ent) {
      res.status(404).json({ detail: `Entity '${entityCode}' not found.` })
      return
    }
    const fc = forecastEntityLiquidity(store, ent, 30)
    const required = req.body?.required_amount_usd != null ? toNum(req.body.required_amount_usd) : fc.required_funding_usd
    const durationDays = Math.min(180, Math.max(1, Number(req.body?.duration_days) || 30))
    const { sources, limitsMap } = buildEffectiveSources(store, req.body?.custom_source_limits)
    const opt = optimizeFunding({ required_amount_usd: required, sources, duration_days: durationDays })
    const tamperedCost = roundMoney(Math.max(0, opt.total_cost_usd - 5000))
    const tamperedHedgedTotal = roundMoney(Math.max(0, (opt.hedged_total_cost_usd ?? opt.total_cost_usd) - 5000))
    const verification = verifyFundingPlan({
      required_amount_usd: required,
      allocations: opt.allocations as Array<Record<string, unknown>>,
      reported_total_cost_usd: tamperedCost,
      duration_days: durationDays,
      min_projected_balance_before_funding_usd: fc.min_projected_balance_usd,
      min_reserve_usd: ent.min_cash_reserve_usd,
      source_limits_by_code: limitsMap,
      reported_fx_hedge_cost_usd: opt.total_fx_hedge_cost_usd,
      reported_hedged_total_cost_usd: tamperedHedgedTotal,
      reported_hedged_savings_usd: opt.hedged_savings_usd,
      alternative_bank_only_cost_usd: opt.alternative_bank_only_cost_usd,
    })
    res.json({
      tampered_field: 'reported_total_cost_usd',
      tampered_delta_usd: roundMoney(tamperedCost - opt.total_cost_usd),
      tampered_reported_cost_usd: tamperedCost,
      actual_cost_usd: opt.total_cost_usd,
      actual_hedged_total_cost_usd: opt.hedged_total_cost_usd,
      verification,
    })
  })

  // ---- FX ----
  app.get('/api/fx/quotes', (_req: Request, res: Response) => {
    res.json(
      [...store.fxQuotes]
        .sort((a, b) => a.base_currency.localeCompare(b.base_currency) || a.quote_currency.localeCompare(b.quote_currency))
        .map((q) => ({
          id: q.id,
          pair: `${q.base_currency}/${q.quote_currency}`,
          base_currency: q.base_currency,
          quote_currency: q.quote_currency,
          rate: q.rate,
          as_of_date: q.as_of_date,
          is_synthetic: q.is_synthetic,
          freshness: q.freshness,
          notes: q.notes,
        }))
    )
  })

  app.get('/api/fx/exposures', (_req: Request, res: Response) => {
    const rates = getFxRateMap(store)
    res.json(
      store.fxExposures.map((ex) => {
        const rateToUsd = ex.exposure_currency === 'USD' ? 1 : rates.get(`${ex.exposure_currency}/USD`) ?? 1
        const usdEq = roundMoney(ex.amount * rateToUsd)
        const unhedgedUsd = roundMoney(usdEq * (1 - ex.hedge_ratio))
        return {
          id: ex.id,
          entity_code: ex.entity_code,
          exposure_name: ex.exposure_name,
          exposure_currency: ex.exposure_currency,
          reporting_currency: ex.reporting_currency,
          amount: ex.amount,
          usd_equivalent: usdEq,
          unhedged_usd_equivalent: unhedgedUsd,
          exposure_type: ex.exposure_type,
          hedge_ratio: ex.hedge_ratio,
          maturity_date: ex.maturity_date,
          is_synthetic: ex.is_synthetic,
        }
      })
    )
  })

  app.post('/api/fx/stress-test', (req: Request, res: Response) => {
    const mode = String(req.body?.mode || '').toLowerCase()
    const preset = String(req.body?.preset || '').toLowerCase()
    const hedgeRatio = toNum(req.body?.hedge_ratio ?? 0)
    const durationDays = Math.min(180, Math.max(1, Number(req.body?.duration_days) || 30))

    if (mode === 'basket' || preset === 'active_funding_plan' || Array.isArray(req.body?.basket_legs)) {
      const rates = getFxRateMap(store)
      const stressOverrides: Record<string, number> = req.body?.stress_rates || {}
      let legs = Array.isArray(req.body?.basket_legs) ? req.body.basket_legs : []
      let unhedgedSavings = 5273.97
      let bankOnlyCost = 21886.99

      if (legs.length === 0) {
        const activePlan = store.fundingPlans[0]
        if (activePlan) {
          unhedgedSavings = activePlan.savings_usd
          bankOnlyCost = activePlan.alternative_cost_usd
          legs = activePlan.allocations
            .filter((a) => a.allocated_amount_usd > 0)
            .map((a) => {
              const src = store.fundingSources.find((s) => s.code === a.source_code)
              const ccy = src?.funding_currency || (a.source_code === 'IC_SG' ? 'SGD' : a.source_code === 'IC_UK' ? 'GBP' : 'USD')
              const baseRate = rates.get(`USD/${ccy}`) ?? 1
              const defaultStress = ccy === 'SGD' ? 1.46 : ccy === 'GBP' ? 0.84 : baseRate
              const stressRate = stressOverrides[ccy] != null ? toNum(stressOverrides[ccy]) : defaultStress
              const rateEntry = FX_FORWARD_HEDGE_RATES_ANNUAL[ccy] || FX_FORWARD_HEDGE_RATES_ANNUAL.USD
              return {
                source_code: a.source_code,
                source_name: a.source_name,
                currency: ccy,
                pair: `USD/${ccy}`,
                amount_usd: a.allocated_amount_usd,
                base_rate: baseRate,
                stress_rate: stressRate,
                annual_hedge_rate: src?.fx_hedge_annual_rate ?? rateEntry.annual_rate,
                duration_days: activePlan.duration_days || durationDays,
              }
            })
            .filter((l) => l.currency !== 'USD')
        } else {
          const usEnt = store.entities.find((e) => e.code === 'US') || store.entities[0]
          const fc = forecastEntityLiquidity(store, usEnt, 30)
          const { sources } = buildEffectiveSources(store)
          const opt = optimizeFunding({
            required_amount_usd: fc.required_funding_usd || 3_500_000,
            sources,
            duration_days: durationDays,
            entity_borrowing_limit_usd: usEnt.borrowing_limit_usd,
          })
          unhedgedSavings = opt.savings_usd
          bankOnlyCost = opt.alternative_bank_only_cost_usd
          legs = opt.allocations
            .filter((a) => a.allocated_amount_usd > 0 && a.funding_currency !== 'USD')
            .map((a) => {
              const ccy = a.funding_currency
              const baseRate = rates.get(`USD/${ccy}`) ?? 1
              const defaultStress = ccy === 'SGD' ? 1.46 : ccy === 'GBP' ? 0.84 : baseRate
              return {
                source_code: a.source_code,
                source_name: a.source_name,
                currency: ccy,
                pair: `USD/${ccy}`,
                amount_usd: a.allocated_amount_usd,
                base_rate: baseRate,
                stress_rate: stressOverrides[ccy] != null ? toNum(stressOverrides[ccy]) : defaultStress,
                annual_hedge_rate: a.fx_hedge_annual_rate,
                duration_days: durationDays,
              }
            })
        }
      }

      if (legs.length === 0) {
        // Fallback to standard $2.0M SGD + $1.5M GBP basket
        legs = [
          {
            source_code: 'IC_SG',
            source_name: 'Singapore Entity Intercompany Pool',
            currency: 'SGD',
            pair: 'USD/SGD',
            amount_usd: 2_000_000,
            base_rate: rates.get('USD/SGD') ?? 1.35,
            stress_rate: stressOverrides.SGD != null ? toNum(stressOverrides.SGD) : 1.46,
            annual_hedge_rate: FX_FORWARD_HEDGE_RATES_ANNUAL.SGD.annual_rate,
            duration_days: durationDays,
          },
          {
            source_code: 'IC_UK',
            source_name: 'UK Entity Intercompany Pool',
            currency: 'GBP',
            pair: 'USD/GBP',
            amount_usd: 1_500_000,
            base_rate: rates.get('USD/GBP') ?? 0.79,
            stress_rate: stressOverrides.GBP != null ? toNum(stressOverrides.GBP) : 0.84,
            annual_hedge_rate: FX_FORWARD_HEDGE_RATES_ANNUAL.GBP.annual_rate,
            duration_days: durationDays,
          },
        ]
      }

      res.json(
        calculateBasketFxStress({
          legs,
          hedge_ratio: hedgeRatio,
          duration_days: durationDays,
          unhedged_interest_savings_usd: unhedgedSavings,
          bank_only_cost_usd: bankOnlyCost,
        })
      )
      return
    }

    const baseCcy = String(req.body?.base_currency || 'USD').toUpperCase()
    const quoteCcy = String(req.body?.quote_currency || 'SGD').toUpperCase()
    const amount = toNum(req.body?.amount ?? 3_500_000)
    const stressRate = toNum(req.body?.stress_rate ?? 1.46)
    let baseRate = req.body?.base_rate != null ? toNum(req.body.base_rate) : null
    if (!baseRate) {
      const q = store.fxQuotes.find((x) => x.base_currency === baseCcy && x.quote_currency === quoteCcy)
      if (!q) {
        res.status(404).json({ detail: `No quote found for ${baseCcy}/${quoteCcy}.` })
        return
      }
      baseRate = q.rate
    }
    res.json(
      calculateFxStress({
        amount,
        base_currency: baseCcy,
        quote_currency: quoteCcy,
        base_rate: baseRate,
        stress_rate: stressRate,
        hedge_ratio: hedgeRatio,
        duration_days: durationDays,
      })
    )
  })

  app.post('/api/fx/convert', (req: Request, res: Response) => {
    const amount = toNum(req.body?.amount)
    const fromCcy = String(req.body?.from_currency || 'USD').toUpperCase()
    const toCcy = String(req.body?.to_currency || 'SGD').toUpperCase()
    if (fromCcy === toCcy) {
      res.json(convertCurrency(amount, fromCcy, toCcy, 1))
      return
    }
    const rates = getFxRateMap(store)
    let rate = rates.get(`${fromCcy}/${toCcy}`)
    if (!rate) {
      const q1 = rates.get(`${fromCcy}/USD`)
      const q2 = rates.get(`USD/${toCcy}`)
      if (q1 && q2) rate = q1 * q2
    }
    if (!rate) {
      res.status(404).json({ detail: `Conversion pair ${fromCcy}/${toCcy} unavailable.` })
      return
    }
    res.json(convertCurrency(amount, fromCcy, toCcy, rate))
  })

  // ---- Multi-Agent Command Center & SSE Stream ----
  app.get('/api/agents/status', (_req: Request, res: Response) => {
    res.json({
      llm: getLlmStatus(),
      registered_agents: [
        { name: 'Treasury Manager Agent', role: 'Orchestrator & Investigation Planner' },
        { name: 'Cash Flow Agent', role: 'Transaction & Scheduled Flow Inspector' },
        { name: 'Liquidity Agent', role: 'Balance, Gap & Global Surplus Evaluator' },
        { name: 'FX Risk Agent', role: 'Currency Exposure & Stress Test Analyst' },
        { name: 'Funding Agent', role: 'Source Discovery & Eligibility Evaluator' },
        { name: 'Optimization Agent', role: 'Deterministic Minimum-Cost Solver' },
        { name: 'Compliance Agent', role: 'Internal Corporate Policy Validator' },
        { name: 'Verification Agent', role: 'Independent Decimal Recalculation Auditor' },
        { name: 'Reporting Agent', role: 'Executive Summary & Proposal Packager' },
      ],
    })
  })

  async function enrichInvestigationWithGemini(
    result: ReturnType<typeof runMultiAgentInvestigation>
  ) {
    const brief = await generateExecutiveBrief({
      investigation_id: result.investigation_id,
      title: result.title,
      required_funding_usd: result.optimization.required_amount_usd,
      unhedged_total_cost_usd: result.optimization.total_cost_usd,
      fx_hedge_cost_usd: result.optimization.total_fx_hedge_cost_usd,
      hedged_total_cost_usd: result.optimization.hedged_total_cost_usd,
      bank_only_cost_usd: result.optimization.alternative_bank_only_cost_usd,
      net_hedged_savings_usd: result.optimization.hedged_savings_usd,
      allocations: result.optimization.allocations.map((a) => ({
        source_code: a.source_code,
        allocated_amount_usd: a.allocated_amount_usd,
        hedged_total_cost_usd: a.hedged_total_cost_usd,
      })),
      policy_intervention: result.policy_intervention,
      compliance_status: result.compliance_status,
      verification_status: result.verification_status,
      fx_stress: {
        pair: 'USD/SGD',
        base_rate: result.fx_stress.base_rate,
        stress_rate: result.fx_stress.stress_rate,
        base_value: result.fx_stress.base_value,
        stress_value: result.fx_stress.stress_value,
        pct_diff: result.fx_stress.percentage_difference,
      },
      deterministic_summary: result.executive_summary,
    })

    if (!brief) return result

    const combinedSummary = `${brief.text}\n\nVerified Deterministic Summary: ${result.executive_summary}`
    const stored = store.investigations.find((x) => x.id === result.investigation_id)
    if (stored) {
      stored.execution_mode = brief.mode
      stored.llm_model = brief.model
      stored.summary = combinedSummary
    }

    return {
      ...result,
      execution_mode: brief.mode,
      llm_model: brief.model,
      llm_detail: `live_gemini (${brief.model}) — narrative polished from verified deterministic outputs.`,
      summary: combinedSummary,
      executive_summary: combinedSummary,
    }
  }

  app.post('/api/agents/investigate', resolveUser, async (req: AuthedRequest, res: Response) => {
    if (store.aiKillSwitchActive) {
      res.status(423).json({
        detail: 'AI agent execution is paused by the RBI FREE-AI Governance Kill Switch. Deterministic optimization, FX, and approval engines remain online.',
        code: 'AI_KILL_SWITCH_ACTIVE',
        reason: store.aiKillSwitchReason,
      })
      return
    }
    const baseResult = runMultiAgentInvestigation(store, {
      query: String(req.body?.query || 'Investigate US liquidity shortage'),
      entity_code: req.body?.entity_code,
      horizon_days: Number(req.body?.horizon_days) || 30,
      duration_days: Number(req.body?.duration_days) || 30,
      fx_stress_rate: req.body?.fx_stress_rate != null ? toNum(req.body.fx_stress_rate) : 1.46,
      custom_source_limits: req.body?.custom_source_limits,
      auto_submit_approval: Boolean(req.body?.auto_submit_approval),
      triggered_by: req.user!.email,
    })
    const enriched = await enrichInvestigationWithGemini(baseResult)
    res.json(enriched)
  })

  app.post('/api/agents/investigate/stream', resolveUser, async (req: AuthedRequest, res: Response) => {
    if (store.aiKillSwitchActive) {
      res.status(423).json({
        detail: 'AI agent streaming is paused by the RBI FREE-AI Governance Kill Switch. Deterministic optimization, FX, and approval engines remain online.',
        code: 'AI_KILL_SWITCH_ACTIVE',
        reason: store.aiKillSwitchReason,
      })
      return
    }
    res.setHeader('Content-Type', 'text/event-stream')
    res.setHeader('Cache-Control', 'no-cache, no-transform')
    res.setHeader('Connection', 'keep-alive')
    res.setHeader('X-Accel-Buffering', 'no')
    res.flushHeaders()

    const writeEvent = (evName: string, data: Record<string, unknown>) => {
      res.write(`event: ${evName}\ndata: ${JSON.stringify(data)}\n\n`)
    }

    try {
      const baseResult = runMultiAgentInvestigation(
        store,
        {
          query: String(req.body?.query || 'Investigate US liquidity shortage'),
          entity_code: req.body?.entity_code,
          horizon_days: Number(req.body?.horizon_days) || 30,
          duration_days: Number(req.body?.duration_days) || 30,
          fx_stress_rate: req.body?.fx_stress_rate != null ? toNum(req.body.fx_stress_rate) : 1.46,
          custom_source_limits: req.body?.custom_source_limits,
          auto_submit_approval: Boolean(req.body?.auto_submit_approval),
          triggered_by: req.user!.email,
        },
        (evt) => {
          writeEvent(String(evt.event || 'message'), evt)
        }
      )
      const enriched = await enrichInvestigationWithGemini(baseResult)
      writeEvent('complete', enriched as unknown as Record<string, unknown>)
    } catch (err) {
      writeEvent('error', { message: err instanceof Error ? err.message : String(err) })
    } finally {
      res.end()
    }
  })

  app.get('/api/agents/investigations', (req: Request, res: Response) => {
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20))
    res.json(
      store.investigations.slice(0, limit).map((inv) => ({
        id: inv.id,
        title: inv.title,
        user_query: inv.user_query,
        status: inv.status,
        execution_mode: inv.execution_mode,
        llm_model: inv.llm_model,
        verification_status: inv.verification_status,
        compliance_status: inv.compliance_status,
        retry_count: inv.retry_count,
        summary: inv.summary,
        triggered_by: inv.triggered_by,
        started_at: inv.started_at,
        completed_at: inv.completed_at,
      }))
    )
  })

  app.get('/api/agents/investigations/:id', (req: Request, res: Response) => {
    const inv = store.investigations.find((x) => x.id === req.params.id)
    if (!inv) {
      res.status(404).json({ detail: 'Investigation not found.' })
      return
    }
    res.json({
      id: inv.id,
      title: inv.title,
      user_query: inv.user_query,
      status: inv.status,
      execution_mode: inv.execution_mode,
      llm_model: inv.llm_model,
      plan: inv.plan_json,
      summary: inv.summary,
      recommendation: inv.recommendation_json,
      verification_status: inv.verification_status,
      compliance_status: inv.compliance_status,
      retry_count: inv.retry_count,
      triggered_by: inv.triggered_by,
      started_at: inv.started_at,
      completed_at: inv.completed_at,
      agent_runs: inv.agent_runs,
    })
  })

  // ---- Copilot ----
  app.post('/api/copilot/query', async (req: Request, res: Response) => {
    const question = String(req.body?.question || '').trim()
    if (question.length < 2) {
      res.status(400).json({ detail: 'Question must be at least 2 characters.' })
      return
    }
    const guard = checkCopilotPromptGuardrail(question)
    if (guard.triggered) {
      store.guardrailBlocksCount += 1
      recordAudit({
        actor: 'copilot.guardrail@trezora.demo',
        actor_role: 'system_guardrail',
        event_type: 'genai_guardrail_triggered',
        resource_type: 'copilot_query',
        resource_id: guard.blocked_rule,
        new_state: {
          blocked_rule: guard.blocked_rule,
          matched_pattern: guard.matched_pattern,
          protected_policies: guard.protected_policies,
          guardrail_blocks_count: store.guardrailBlocksCount,
          prompt_excerpt: question.slice(0, 140),
        },
        details: `Blocked policy-bypass prompt under ${guard.blocked_rule} (${guard.matched_pattern}).`,
      })
      res.json({
        question,
        answer: guard.refusal,
        guardrail_triggered: true,
        blocked_rule: guard.blocked_rule,
        protected_policies: guard.protected_policies,
        guardrail_blocks_count: store.guardrailBlocksCount,
        tool_calls: [
          {
            tool: 'rbi_free_ai_prompt_guard',
            input: { pattern: guard.matched_pattern },
            output_summary: `BLOCKED (${guard.blocked_rule})`,
          },
        ],
        evidence_refs: ['RBI-FREE-AI-GUARD-01', ...guard.protected_policies],
        execution_mode: 'deterministic_guardrail',
        llm_model: 'none (blocked pre-LLM)',
        is_synthetic_data: true,
      })
      return
    }
    const base = answerCopilotQuery(store, question)
    const snrrAlert = store.financialEvents.find((ev) => ev.event_type === 'snrr_sweep_deadline')
    const synth = await synthesizeCopilotAnswer(question, {
      deterministic_answer: base.answer,
      tool_calls: base.tool_calls,
      data: base.data,
      evidence_refs: base.evidence_refs,
      snrr_alert: snrrAlert
        ? { title: snrrAlert.title, description: snrrAlert.description, amount_usd: snrrAlert.amount_usd }
        : null,
    })
    if (synth) {
      res.json({
        ...base,
        answer: synth.text,
        deterministic_answer: base.answer,
        execution_mode: synth.mode,
        llm_model: synth.model,
      })
      return
    }
    res.json(base)
  })

  // ---- Scenario Lab ----
  function evaluateScenario(params: {
    entity_code: string
    horizon_days: number
    duration_days: number
    min_reserve_usd?: number | null
    cash_flow_delta_usd?: number
    payment_delay_days?: number
    source_limits?: Record<string, number>
    source_rates?: Record<string, number>
    fx_stress_rate?: number
  }) {
    const ent = store.entities.find((e) => e.code === params.entity_code.toUpperCase())
    if (!ent) throw new Error(`Entity '${params.entity_code}' not found.`)
    const opening = forecastEntityLiquidity(store, ent, params.horizon_days).opening_balance_usd
    const flows = store.cashFlows
      .filter((cf) => cf.entity_id === ent.id && cf.day_offset <= params.horizon_days)
      .map((cf) => {
        let amt = cf.amount_usd
        let offset = cf.day_offset
        if (cf.category === 'supplier_payment' && cf.day_offset === 3) {
          amt = roundMoney(amt + toNum(params.cash_flow_delta_usd))
          offset = Math.max(0, Math.min(params.horizon_days, offset + Math.trunc(toNum(params.payment_delay_days))))
        }
        return {
          day_offset: offset,
          amount_usd: amt,
          category: cf.category,
          description: cf.description,
          counterparty: cf.counterparty,
          status: cf.status,
        }
      })

    const minRes = params.min_reserve_usd != null ? roundMoney(params.min_reserve_usd) : ent.min_cash_reserve_usd
    const fc = computeForecastFromFlows({
      opening_balance_usd: opening,
      min_reserve_usd: minRes,
      flows,
      horizon_days: params.horizon_days,
    })

    const { sources, limitsMap } = buildEffectiveSources(store, params.source_limits, params.source_rates)
    const opt = optimizeFunding({
      required_amount_usd: fc.required_funding_usd,
      sources,
      duration_days: params.duration_days,
      entity_borrowing_limit_usd: ent.borrowing_limit_usd,
    })

    const ver =
      (opt.solver_status === 'OPTIMAL' || opt.solver_status === 'FEASIBLE') && fc.required_funding_usd > 0
        ? verifyFundingPlan({
            required_amount_usd: fc.required_funding_usd,
            allocations: opt.allocations as Array<Record<string, unknown>>,
            reported_total_cost_usd: opt.total_cost_usd,
            duration_days: params.duration_days,
            min_projected_balance_before_funding_usd: fc.min_projected_balance_usd,
            min_reserve_usd: minRes,
            source_limits_by_code: limitsMap,
          })
        : { verified: true, status: 'verified', checks: [], issues: [] }

    const rates = getFxRateMap(store)
    const sgBase = rates.get('USD/SGD') ?? 1.35
    const gbBase = rates.get('USD/GBP') ?? 0.79
    const stressSgRate = toNum(params.fx_stress_rate ?? 1.46)
    const shockMultiplier = sgBase > 0 ? stressSgRate / sgBase : 1
    const basketLegs = opt.allocations
      .filter((a) => a.allocated_amount_usd > 0 && a.funding_currency !== 'USD')
      .map((a) => {
        const ccy = a.funding_currency
        const baseRate = rates.get(`USD/${ccy}`) ?? 1
        return {
          source_code: a.source_code,
          source_name: a.source_name,
          currency: ccy,
          pair: `USD/${ccy}`,
          amount_usd: a.allocated_amount_usd,
          base_rate: baseRate,
          stress_rate: Math.round(baseRate * shockMultiplier * 10000) / 10000,
          annual_hedge_rate: a.fx_hedge_annual_rate,
          duration_days: params.duration_days,
        }
      })
    const fx = calculateFxStress({
      amount: 3_500_000,
      base_currency: 'USD',
      quote_currency: 'SGD',
      base_rate: sgBase,
      stress_rate: stressSgRate,
    })
    const basketFx =
      basketLegs.length > 0
        ? calculateBasketFxStress({
            legs: basketLegs,
            hedge_ratio: 0,
            duration_days: params.duration_days,
            unhedged_interest_savings_usd: opt.savings_usd,
            bank_only_cost_usd: opt.alternative_bank_only_cost_usd,
          })
        : calculateBasketFxStress({
            legs: [
              {
                source_code: 'IC_SG',
                source_name: 'Singapore Entity Intercompany Pool',
                currency: 'SGD',
                pair: 'USD/SGD',
                amount_usd: 2_000_000,
                base_rate: sgBase,
                stress_rate: stressSgRate,
                annual_hedge_rate: FX_FORWARD_HEDGE_RATES_ANNUAL.SGD.annual_rate,
                duration_days: params.duration_days,
              },
              {
                source_code: 'IC_UK',
                source_name: 'UK Entity Intercompany Pool',
                currency: 'GBP',
                pair: 'USD/GBP',
                amount_usd: 1_500_000,
                base_rate: gbBase,
                stress_rate: Math.round(gbBase * shockMultiplier * 10000) / 10000,
                annual_hedge_rate: FX_FORWARD_HEDGE_RATES_ANNUAL.GBP.annual_rate,
                duration_days: params.duration_days,
              },
            ],
            hedge_ratio: 0,
            duration_days: params.duration_days,
            unhedged_interest_savings_usd: opt.savings_usd,
            bank_only_cost_usd: opt.alternative_bank_only_cost_usd,
          })

    return { forecast: fc, optimization: opt, verification: ver, fx_stress: fx, basket_fx_stress: basketFx }
  }

  app.post('/api/scenarios/run', resolveUser, (req: AuthedRequest, res: Response) => {
    const entityCode = String(req.body?.entity_code || 'US').toUpperCase()
    const horizonDays = Math.min(90, Math.max(7, Number(req.body?.horizon_days) || 30))
    const durationDays = Math.min(180, Math.max(1, Number(req.body?.duration_days) || 30))
    const name = String(req.body?.name || 'Custom Scenario')
    const fxStressRate = toNum(req.body?.fx_stress_rate ?? 1.46)

    try {
      const baseline = evaluateScenario({
        entity_code: entityCode,
        horizon_days: horizonDays,
        duration_days: durationDays,
        fx_stress_rate: 1.35,
      })
      const modified = evaluateScenario({
        entity_code: entityCode,
        horizon_days: horizonDays,
        duration_days: durationDays,
        min_reserve_usd: req.body?.min_reserve_usd,
        cash_flow_delta_usd: req.body?.cash_flow_delta_usd,
        payment_delay_days: req.body?.payment_delay_days,
        source_limits: req.body?.source_limits,
        source_rates: req.body?.source_rates,
        fx_stress_rate: fxStressRate,
      })

      const costDiff = roundMoney(modified.optimization.total_cost_usd - baseline.optimization.total_cost_usd)
      const liqDiff = roundMoney(modified.forecast.min_projected_balance_usd - baseline.forecast.min_projected_balance_usd)
      const reqDiff = roundMoney(modified.forecast.required_funding_usd - baseline.forecast.required_funding_usd)

      let riskLevel = 'low'
      if (modified.optimization.feasibility_status.startsWith('infeasible')) riskLevel = 'critical'
      else if (modified.forecast.min_projected_balance_usd < 0 || costDiff > 1000) riskLevel = 'high'
      else if (reqDiff > 0 || costDiff > 0) riskLevel = 'medium'

      const explanation =
        `Compared to baseline, funding requirement changed by ${formatSigned(reqDiff, 2)} USD ` +
        `(total cost ${formatSigned(costDiff, 2)} USD: USD ${formatMoney(baseline.optimization.total_cost_usd)} → USD ${formatMoney(modified.optimization.total_cost_usd)}). ` +
        `FX impact at USD/SGD ${fxStressRate}: ${formatSigned(modified.fx_stress.absolute_difference, 2)} SGD (${formatSigned(modified.fx_stress.percentage_difference, 2)}%).`

      let scenarioId: string | null = null
      if (req.body?.save) {
        scenarioId = newId('scn')
        store.scenarios.unshift({
          id: scenarioId,
          name,
          description: String(req.body?.description || ''),
          entity_code: entityCode,
          parameters_json: req.body || {},
          created_by: req.user!.email,
          created_at: new Date().toISOString(),
          latest_result: {
            required_funding_usd: modified.forecast.required_funding_usd,
            total_funding_cost_usd: modified.optimization.total_cost_usd,
            cost_diff_vs_baseline_usd: costDiff,
            risk_level: riskLevel,
            feasibility_status: modified.optimization.feasibility_status,
            explanation,
          },
        })
        recordAudit({
          actor: req.user!.email,
          actor_role: req.user!.role,
          event_type: 'scenario_saved',
          resource_type: 'scenario',
          resource_id: scenarioId,
          new_state: { name, cost_diff_usd: costDiff, risk_level: riskLevel },
          details: explanation,
        })
      }

      res.json({
        scenario_id: scenarioId,
        name,
        baseline,
        modified,
        comparison: {
          required_funding_diff_usd: reqDiff,
          cost_diff_vs_baseline_usd: costDiff,
          liquidity_diff_vs_baseline_usd: liqDiff,
          risk_level: riskLevel,
          explanation,
        },
      })
    } catch (err) {
      res.status(404).json({ detail: err instanceof Error ? err.message : String(err) })
    }
  })

  app.get('/api/scenarios', (_req: Request, res: Response) => {
    res.json(
      store.scenarios.map((s) => ({
        id: s.id,
        name: s.name,
        description: s.description,
        parameters: s.parameters_json,
        created_by: s.created_by,
        created_at: s.created_at,
        latest_result: s.latest_result,
      }))
    )
  })

  // ---- Compliance & Policies ----
  app.get('/api/compliance/policies', (_req: Request, res: Response) => {
    res.json({
      internal_policies: [...store.policies].sort((a, b) => a.code.localeCompare(b.code)),
      regulatory_guardrails: [...store.regulatoryGuardrails].sort((a, b) => a.code.localeCompare(b.code)),
      regulatory_placeholders: store.regulatoryDocs,
      disclaimer:
        'Internal corporate treasury policies (POL-*) and GIFT-IFSC / FEMA guardrails (REG-*) shown here are synthetic demonstration fixtures only — not certified legal or regulatory advice.',
    })
  })

  app.get('/api/compliance/search', (req: Request, res: Response) => {
    const q = String(req.query.q || 'intercompany')
    res.json({ query: q, results: searchInternalPolicies(store, q, 6) })
  })

  app.get('/api/regulatory/alerts', (_req: Request, res: Response) => {
    const primaryOrg = store.organizations[0]
    res.json({
      treasury_hub: primaryOrg
        ? {
            name: primaryOrg.treasury_hub_name,
            ibu_header_account: primaryOrg.ibu_header_account,
            ibu_currencies: primaryOrg.ibu_currencies,
            grctc_framework: primaryOrg.grctc_framework,
            snrr_account_ref: primaryOrg.snrr_account_ref,
          }
        : null,
      alerts: store.financialEvents
        .filter((ev) => ev.event_type === 'snrr_sweep_deadline' || ev.priority === 'high')
        .map((ev) => ({
          id: ev.id,
          event_type: ev.event_type,
          severity: ev.severity,
          priority: ev.priority || 'high',
          title: ev.title,
          description: ev.description,
          amount_usd: ev.amount_usd,
          event_date: ev.event_date,
          metadata: ev.metadata || null,
        })),
      regulatory_guardrails: [...store.regulatoryGuardrails].sort((a, b) => a.code.localeCompare(b.code)),
    })
  })

  // ---- Approvals Workflow ----
  app.get('/api/approvals', (req: Request, res: Response) => {
    const status = String(req.query.status || '')
    const rows = store.approvals.filter((a) => !status || a.status === status)
    res.json(
      rows.map((a) => ({
        id: a.id,
        investigation_id: a.investigation_id,
        funding_plan_id: a.funding_plan_id,
        entity_code: a.entity_code,
        title: a.title,
        proposed_action: a.proposed_action,
        financial_rationale: a.financial_rationale,
        estimated_cost_usd: a.estimated_cost_usd,
        required_funding_usd: a.required_funding_usd,
        risk_assessment: a.risk_assessment,
        compliance_status: a.compliance_status,
        verification_status: a.verification_status,
        required_approval_level: a.required_approval_level,
        status: a.status,
        allocation_summary: a.allocation_summary_json,
        evidence: a.evidence_json,
        requested_by: a.requested_by,
        reviewed_by: a.reviewed_by,
        reviewer_comments: a.reviewer_comments,
        requested_at: a.requested_at,
        decided_at: a.decided_at,
      }))
    )
  })

  app.post('/api/approvals', resolveUser, (req: AuthedRequest, res: Response) => {
    let fp = req.body?.funding_plan_id
      ? store.fundingPlans.find((p) => p.id === req.body.funding_plan_id)
      : undefined
    if (!fp && req.body?.investigation_id) {
      fp = store.fundingPlans.find((p) => p.investigation_id === req.body.investigation_id)
    }
    if (!fp) fp = store.fundingPlans[0]
    if (!fp) {
      res.status(400).json({ detail: 'No funding plan available to submit. Run Funding Optimization or AI Investigation first.' })
      return
    }
    const ent = store.entities.find((e) => e.id === fp!.entity_id) || store.entities[0]
    const fc = forecastEntityLiquidity(store, ent, 30)
    const postMin = roundMoney(fc.min_projected_balance_usd + fp.allocated_amount_usd)
    const compliance = evaluateFundingPlanCompliance(store, {
      required_funding_usd: fp.required_amount_usd,
      allocations: fp.allocations.map((a) => {
        const src = store.fundingSources.find((s) => s.code === a.source_code)
        return {
          ...a,
          currency: src?.currency || 'USD',
          source_type: a.source_type || src?.source_type || 'intercompany',
          max_available_usd: src?.max_available_usd || a.allocated_amount_usd,
        }
      }) as Array<Record<string, unknown>>,
      entity_min_reserve_usd: ent.min_cash_reserve_usd,
      post_funding_min_balance_usd: postMin,
      external_borrowing_limit_usd: ent.borrowing_limit_usd,
    })

    const ap: Approval = {
      id: newId('apr'),
      investigation_id: req.body?.investigation_id || fp.investigation_id,
      funding_plan_id: fp.id,
      entity_id: fp.entity_id,
      entity_code: fp.entity_code,
      title: req.body?.title || `Approve ${fp.entity_code} USD ${formatMoneyInt(fp.required_amount_usd)} Optimal Funding Plan`,
      proposed_action: fp.explanation || 'Proposed intercompany & bank funding allocation (simulation only — zero live fund movement).',
      financial_rationale: `Saves USD ${formatMoney(fp.savings_usd)} vs bank-only alternative (total cost USD ${formatMoney(fp.total_cost_usd)}).`,
      estimated_cost_usd: fp.total_cost_usd,
      required_funding_usd: fp.required_amount_usd,
      risk_assessment: 'Requires human review per POL-APR-004 (threshold USD 1.0M) and GIFT City guardrails (REG-GRCTC-001, REG-FEMA-002, REG-SNRR-003). No automated transfers executed.',
      compliance_status: compliance.overall_status,
      verification_status: fp.verification_passed ? 'verified' : 'pending',
      required_approval_level: fp.required_amount_usd > 1_000_000 ? 'approver' : compliance.required_approval_level,
      status: 'pending',
      allocation_summary_json: fp.allocations.map((a) => {
        const src = store.fundingSources.find((s) => s.code === a.source_code)
        return {
          source_code: a.source_code,
          source_name: a.source_name,
          source_type: a.source_type || src?.source_type || 'intercompany',
          allocated_amount_usd: a.allocated_amount_usd,
          total_cost_usd: a.total_cost_usd,
          settlement_rail: a.settlement_rail || src?.settlement_rail || 'GIFT-IFSC FCSS (ISO 20022 STP, ~6 sec settlement)',
          settlement_rail_code: a.settlement_rail_code || src?.settlement_rail_code || 'GIFT_IFSC_FCSS',
          settlement_speed: a.settlement_speed || src?.settlement_speed || '~6 sec (ISO 20022 STP)',
          debit_ibu_account: a.debit_ibu_account || src?.debit_ibu_account || `GIFT-IBU-${a.source_code}-USD`,
          credit_ibu_account: a.credit_ibu_account || src?.credit_ibu_account || 'GIFT-IBU-US-USD-0101',
        }
      }),
      evidence_json: {
        funding_plan_id: fp.id,
        investigation_id: fp.investigation_id,
        user_note: req.body?.comments || '',
        policy_checks: compliance.checks,
      },
      requested_by: req.user!.email,
      reviewed_by: null,
      reviewer_comments: null,
      requested_at: new Date().toISOString(),
      decided_at: null,
    }
    store.approvals.unshift(ap)
    recordAudit({
      actor: req.user!.email,
      actor_role: req.user!.role,
      event_type: 'approval_submitted',
      resource_type: 'approval',
      resource_id: ap.id,
      investigation_id: ap.investigation_id,
      new_state: { status: 'pending', required_funding_usd: ap.required_funding_usd },
      details: `Submitted funding plan ${fp.id} for human approval.`,
    })
    res.json({ id: ap.id, status: ap.status, title: ap.title, funding_plan_id: fp.id })
  })

  function handleApprovalDecision(action: 'approved' | 'rejected') {
    return (req: AuthedRequest, res: Response) => {
      const user = req.user!
      const ap = store.approvals.find((a) => a.id === req.params.id)
      if (!ap) {
        res.status(404).json({ detail: 'Approval request not found.' })
        return
      }
      if (ap.status !== 'pending') {
        res.status(400).json({ detail: `Approval is already '${ap.status}'.` })
        return
      }
      if (ap.requested_by && ap.requested_by.toLowerCase() === user.email.toLowerCase()) {
        res.status(403).json({
          detail: 'Self-approval is not permitted. A different authorized approver must review this request.',
        })
        return
      }
      if (action === 'approved' && ap.required_funding_usd > 1_000_000 && user.role.toLowerCase() !== 'approver') {
        res.status(403).json({
          detail:
            "Blocked by POL-APR-004: Funding plans above USD 1,000,000 require the 'approver' role (managers and administrators cannot approve).",
        })
        return
      }
      if (action === 'approved' && !hasPermission(user.role, 'approve') && !hasPermission(user.role, 'approve_low')) {
        res.status(403).json({
          detail: `Role '${user.role}' does not have permission to approve funding plans.`,
        })
        return
      }
      const prev = { status: ap.status }
      const comments = String(req.body?.comments || '')
      ap.status = action
      ap.reviewed_by = user.email
      ap.reviewer_comments = comments
      ap.decided_at = new Date().toISOString()

      recordAudit({
        actor: user.email,
        actor_role: user.role,
        event_type: action === 'approved' ? 'approval_approved' : 'approval_rejected',
        resource_type: 'approval',
        resource_id: ap.id,
        investigation_id: ap.investigation_id,
        previous_state: prev,
        new_state: { status: action, comments },
        details:
          action === 'approved'
            ? `Approved funding proposal (simulation only — NO real funds moved): ${ap.title}`
            : `Rejected funding proposal: ${ap.title}`,
        calculation_snapshot:
          action === 'approved'
            ? { required_funding_usd: ap.required_funding_usd, estimated_cost_usd: ap.estimated_cost_usd }
            : null,
      })

      res.json({ id: ap.id, status: ap.status, reviewed_by: ap.reviewed_by, decided_at: ap.decided_at })
    }
  }

  function requireApproveOrLow(req: AuthedRequest, res: Response, next: NextFunction) {
    resolveUser(req, res, () => {
      const user = req.user!
      if (!hasPermission(user.role, 'approve') && !hasPermission(user.role, 'approve_low')) {
        res.status(403).json({ detail: `Role '${user.role}' does not have permission to approve funding plans.` })
        return
      }
      next()
    })
  }

  app.post('/api/approvals/:id/approve', requireApproveOrLow, handleApprovalDecision('approved'))
  app.post('/api/approvals/:id/reject', requirePermission('reject'), handleApprovalDecision('rejected'))

  app.get('/api/approvals/:id/iso20022', (req: Request, res: Response) => {
    const ap = store.approvals.find((a) => a.id === req.params.id)
    if (!ap) {
      res.status(404).json({ detail: 'Approval request not found.' })
      return
    }
    if (ap.status !== 'approved') {
      res.status(400).json({ detail: 'ISO 20022 pacs.008 preview is available only for APPROVED funding plans.' })
      return
    }
    res.json(buildIso20022Pacs008Preview(store, ap))
  })

  // ---- Audit Trail ----
  app.get('/api/audit', (req: Request, res: Response) => {
    const eventType = String(req.query.event_type || '')
    const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 100))
    res.json(store.auditLogs.filter((a) => !eventType || a.event_type === eventType).slice(0, limit))
  })

  // ---- Reports & CSV Export ----
  app.get('/api/reports/summary', (req: Request, res: Response) => {
    const reportType = String(req.query.report_type || 'global_treasury')
    const summary = computeGlobalTreasurySummary(store, 30)
    const latestPlan = store.fundingPlans[0]
    res.json({
      report_type: reportType,
      generated_at: new Date().toISOString(),
      is_synthetic: true,
      disclaimer: 'Generated from synthetic demonstration data using deterministic calculations.',
      global_summary: summary,
      latest_funding_plan: latestPlan
        ? {
            id: latestPlan.id,
            plan_name: latestPlan.plan_name,
            required_amount_usd: latestPlan.required_amount_usd,
            total_cost_usd: latestPlan.total_cost_usd,
            alternative_cost_usd: latestPlan.alternative_cost_usd,
            savings_usd: latestPlan.savings_usd,
            solver_status: latestPlan.solver_status,
            explanation: latestPlan.explanation,
          }
        : null,
      recent_approvals: store.approvals.slice(0, 10).map((a) => ({
        id: a.id,
        title: a.title,
        status: a.status,
        required_funding_usd: a.required_funding_usd,
        reviewed_by: a.reviewed_by,
      })),
      recent_investigations: store.investigations.slice(0, 5).map((i) => ({
        id: i.id,
        title: i.title,
        status: i.status,
        verification_status: i.verification_status,
        summary: i.summary,
      })),
    })
  })

  app.get('/api/reports/export.csv', (req: Request, res: Response) => {
    const reportType = String(req.query.report_type || 'global_treasury')
    const lines: string[] = []
    if (reportType === 'approvals') {
      lines.push('Approval ID,Title,Status,Required Funding USD,Estimated Cost USD,Requested By,Reviewed By,Decided At')
      for (const a of store.approvals) {
        lines.push([a.id, a.title, a.status, a.required_funding_usd, a.estimated_cost_usd, a.requested_by, a.reviewed_by || '', a.decided_at || ''].map(csvCell).join(','))
      }
    } else if (reportType === 'funding') {
      lines.push('Plan ID,Plan Name,Required USD,Allocated USD,Duration Days,Total Cost USD,Bank-Only Cost USD,Savings USD,Solver Status,Verified')
      for (const p of store.fundingPlans) {
        lines.push([p.id, p.plan_name, p.required_amount_usd, p.allocated_amount_usd, p.duration_days, p.total_cost_usd, p.alternative_cost_usd, p.savings_usd, p.solver_status, p.verification_passed].map(csvCell).join(','))
      }
    } else if (reportType === 'audit_trail') {
      lines.push('Audit ID,Timestamp,Actor,Role,Event Type,Resource Type,Resource ID,Details')
      for (const a of store.auditLogs) {
        lines.push([a.id, a.created_at, a.actor, a.actor_role, a.event_type, a.resource_type, a.resource_id, a.details].map(csvCell).join(','))
      }
    } else {
      const summary = computeGlobalTreasurySummary(store, 30)
      lines.push('Entity Code,Entity Name,Country,Currency,Opening Cash USD,30d Obligations USD,Min Reserve USD,Min Projected Balance USD,First Breach Day,Funding Required USD,Surplus USD,Risk Status')
      for (const e of summary.cash_by_entity) {
        lines.push(
          [
            e.code,
            e.name,
            e.country_code,
            e.currency,
            e.cash_usd,
            e.obligations_usd,
            e.min_reserve_usd,
            e.min_projected_balance_usd,
            e.first_breach_day ?? '',
            e.required_funding_usd,
            e.surplus_usd,
            e.risk_status,
          ]
            .map(csvCell)
            .join(',')
        )
      }
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader('Content-Disposition', `attachment; filename="trezora_${reportType}_report.csv"`)
    res.send(lines.join('\n'))
  })

  // ---- Demo Reset & Health ----
  app.post('/api/demo/reset', resolveUser, (_req: AuthedRequest, res: Response) => {
    const result = resetDemoStore()
    res.json({ message: 'Deterministic synthetic demonstration data restored.', ...result })
  })

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'TREZORA AI API',
      base_date: BASE_DATE,
      demo_seed: DEMO_SEED,
      database_ok: true,
      entities_loaded: store.entities.length,
      data_sources_count: store.dataSources.length,
      llm: getLlmStatus(),
      synthetic_data_mode: true,
    })
  })

  return app
}

async function startServer() {
  const app = createApiApp()

  // ---- Frontend Serving ----
  const frontendDist = path.join(__dirname, 'frontend', 'dist')
  const useStatic = IS_PROD && fs.existsSync(path.join(frontendDist, 'index.html'))

  if (useStatic) {
    app.use(express.static(frontendDist))
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(frontendDist, 'index.html'))
    })
  } else {
    const { createServer: createViteServer } = await import('vite')
    const vite = await createViteServer({
      configFile: path.join(__dirname, 'frontend', 'vite.config.ts'),
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    })
    app.use(vite.middlewares)
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TREZORA AI listening on http://0.0.0.0:${PORT} (${useStatic ? 'production' : 'development'})`)
  })
}

const isDirectRun =
  !process.env.VERCEL &&
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isDirectRun) {
  startServer().catch((err) => {
    console.error('Failed to start TREZORA AI server:', err)
    process.exit(1)
  })
}
