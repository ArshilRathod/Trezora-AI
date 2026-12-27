import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { addDaysISO, roundMoney } from './money.ts'
import { hashPassword } from './security.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const POLICIES_PATH = path.resolve(__dirname, '..', 'data', 'policies', 'internal_treasury_policies.json')

export const BASE_DATE = process.env.DEMO_BASE_DATE || '2026-04-01'
export const DEMO_SEED = Number(process.env.DEMO_SEED) || 20260401

export const BASE_FX_PER_USD: Record<string, number> = {
  USD: 1.0,
  SGD: 1.35,
  GBP: 0.79,
  EUR: 0.92,
  INR: 83.5,
  AED: 3.6725,
}

// Deterministic synthetic 30-day FX forward/swap hedge cost rates (annualized)
// USD/SGD: 0.45% annualized (~3.7 bps for 30 days)
// USD/GBP: 0.65% annualized (~5.3 bps for 30 days)
export const FX_FORWARD_HEDGE_RATES_ANNUAL: Record<
  string,
  { pair: string; annual_rate: number; annual_bps: number }
> = {
  USD: { pair: 'USD/USD', annual_rate: 0, annual_bps: 0 },
  SGD: { pair: 'USD/SGD', annual_rate: 0.0045, annual_bps: 45 },
  GBP: { pair: 'USD/GBP', annual_rate: 0.0065, annual_bps: 65 },
  EUR: { pair: 'USD/EUR', annual_rate: 0.0055, annual_bps: 55 },
  INR: { pair: 'USD/INR', annual_rate: 0.0225, annual_bps: 225 },
  AED: { pair: 'USD/AED', annual_rate: 0.0015, annual_bps: 15 },
}

export interface Organization {
  id: string
  name: string
  code: string
  base_currency: string
  description: string
  treasury_hub_name: string
  ibu_header_account: string
  ibu_currencies: string[]
  grctc_framework: string
  snrr_account_ref: string
  is_synthetic: boolean
}

export interface User {
  id: string
  organization_id: string
  email: string
  full_name: string
  role: string
  title: string
  password_hash: string
  is_active: boolean
}

export interface DataSource {
  id: string
  name: string
  source_type: string
  provider_class: string
  is_synthetic: boolean
  freshness: string
  provenance: string
  status: string
}

export interface LegalEntity {
  id: string
  organization_id: string
  code: string
  name: string
  country_code: string
  functional_currency: string
  entity_type: string
  min_cash_reserve_usd: number
  borrowing_limit_usd: number
  is_synthetic: boolean
}

export interface BankAccount {
  id: string
  entity_id: string
  entity_code: string
  entity_name: string
  account_number: string
  account_name: string
  bank_name: string
  currency: string
  account_type: string
  balance_local: number
  balance_usd: number
  fx_rate_to_usd: number
  as_of_date: string
  is_active: boolean
  is_synthetic: boolean
}

export interface Transaction {
  id: string
  entity_id: string
  entity_code: string
  account_number: string
  txn_date: string
  category: string
  description: string
  amount_local: number
  amount_usd: number
  currency: string
  counterparty: string
  direction: string
  is_synthetic: boolean
}

export interface CashFlow {
  id: string
  entity_id: string
  entity_code: string
  account_number: string
  flow_date: string
  day_offset: number
  category: string
  description: string
  amount_usd: number
  amount_local: number
  currency: string
  status: string
  counterparty: string
  confidence: number
  is_synthetic: boolean
}

export interface FXQuote {
  id: string
  base_currency: string
  quote_currency: string
  rate: number
  as_of_date: string
  is_synthetic: boolean
  freshness: string
  notes: string
}

export interface FXExposure {
  id: string
  entity_id: string
  entity_code: string
  exposure_name: string
  exposure_currency: string
  reporting_currency: string
  amount: number
  exposure_type: string
  maturity_date: string
  hedge_ratio: number
  is_synthetic: boolean
}

export interface FundingSource {
  id: string
  code: string
  provider_entity_code: string | null
  name: string
  source_type: string
  currency: string
  max_available_usd: number
  annual_interest_rate: number
  variable_fee_rate: number
  fixed_fee_usd: number
  max_duration_days: number
  priority_rank: number
  policy_notes: string
  settlement_rail: string
  settlement_rail_code: string
  settlement_speed: string
  debit_ibu_account: string
  credit_ibu_account: string
  funding_currency: string
  fx_pair: string | null
  fx_hedge_annual_rate: number
  fx_hedge_annual_bps: number
  is_active: boolean
  is_synthetic: boolean
}

export interface TreasuryPolicy {
  id: string
  code: string
  name: string
  category: string
  rule_key: string
  threshold_value: number
  threshold_unit: string
  approval_level: string
  summary: string
  policy_text: string
  version: string
  effective_date: string
  authority?: string
  citation?: string
  jurisdiction?: string
  is_internal_policy: boolean
  is_regulatory_guardrail?: boolean
  is_synthetic: boolean
}

export interface RegulatoryDocument {
  id: string
  jurisdiction: string
  title: string
  authority: string
  doc_status: string
  summary: string
  is_authoritative: boolean
}

export interface FinancialEvent {
  id: string
  entity_id: string
  event_type: string
  severity: string
  priority?: string
  title: string
  description: string
  amount_usd: number
  event_date: string
  metadata?: Record<string, unknown>
  created_at: string
}

export interface FundingPlanAllocation {
  funding_source_id?: string | null
  source_code: string
  source_name: string
  source_type?: string
  allocated_amount_usd: number
  annual_interest_rate: number
  variable_fee_rate: number
  fixed_fee_usd: number
  interest_cost_usd: number
  variable_fee_cost_usd: number
  total_cost_usd: number
  settlement_rail?: string
  settlement_rail_code?: string
  settlement_speed?: string
  debit_ibu_account?: string
  credit_ibu_account?: string
}

export interface FundingPlan {
  id: string
  investigation_id: string | null
  entity_id: string
  entity_code: string
  plan_name: string
  required_amount_usd: number
  allocated_amount_usd: number
  duration_days: number
  total_cost_usd: number
  alternative_cost_usd: number
  savings_usd: number
  solver_status: string
  feasibility_status: string
  assumptions_json: Record<string, unknown>
  constraints_json: string[]
  explanation: string
  verification_passed: boolean
  allocations: FundingPlanAllocation[]
  created_at: string
}

export interface AgentToolLog {
  id: string
  agent_run_id: string
  tool_name: string
  tool_input: Record<string, unknown>
  tool_output: Record<string, unknown>
  status: string
  duration_ms: number
  error_message: string | null
  executed_at: string
}

export interface AgentRun {
  id: string
  investigation_id: string
  agent_name: string
  status: string
  attempt: number
  reasoning_summary: string
  structured_output: Record<string, unknown>
  evidence_refs: string[]
  error_message: string | null
  started_at: string
  completed_at: string | null
  tool_logs: AgentToolLog[]
}

export interface Investigation {
  id: string
  title: string
  user_query: string
  entity_code: string
  status: string
  execution_mode: string
  llm_model: string | null
  plan_json: Record<string, unknown> | null
  summary: string | null
  recommendation_json: Record<string, unknown> | null
  verification_status: string | null
  compliance_status: string | null
  retry_count: number
  triggered_by: string
  started_at: string
  completed_at: string | null
  agent_runs: AgentRun[]
}

export interface Scenario {
  id: string
  name: string
  description: string
  entity_code: string
  parameters_json: Record<string, unknown>
  created_by: string
  created_at: string
  latest_result: {
    required_funding_usd: number
    total_funding_cost_usd: number
    cost_diff_vs_baseline_usd: number
    risk_level: string
    feasibility_status: string
    explanation: string
  } | null
}

export interface Approval {
  id: string
  investigation_id: string | null
  funding_plan_id: string | null
  entity_id: string
  entity_code: string
  title: string
  proposed_action: string
  financial_rationale: string
  estimated_cost_usd: number
  required_funding_usd: number
  risk_assessment: string
  compliance_status: string
  verification_status: string
  required_approval_level: string
  status: string
  allocation_summary_json: Array<Record<string, unknown>>
  evidence_json: Record<string, unknown>
  requested_by: string
  reviewed_by: string | null
  reviewer_comments: string | null
  requested_at: string
  decided_at: string | null
}

export interface AuditLog {
  id: string
  actor: string
  actor_role: string
  event_type: string
  resource_type: string
  resource_id: string
  investigation_id: string | null
  previous_state: Record<string, unknown> | null
  new_state: Record<string, unknown> | null
  details: string
  calculation_snapshot: Record<string, unknown> | null
  created_at: string
}

export interface BankFeedEvent {
  id: string
  preset_code: string | null
  msg_id: string
  entity_code: string
  account_number: string
  credit_debit: 'DBIT' | 'CRDT'
  amount_usd: number
  currency: string
  description: string
  counterparty: string
  ingested_at: string
  source_format: 'preset' | 'camt.054_xml'
  raw_excerpt?: string
}

export interface Store {
  organizations: Organization[]
  users: User[]
  dataSources: DataSource[]
  entities: LegalEntity[]
  accounts: BankAccount[]
  transactions: Transaction[]
  cashFlows: CashFlow[]
  fxQuotes: FXQuote[]
  fxExposures: FXExposure[]
  fundingSources: FundingSource[]
  policies: TreasuryPolicy[]
  regulatoryGuardrails: TreasuryPolicy[]
  regulatoryDocs: RegulatoryDocument[]
  financialEvents: FinancialEvent[]
  fundingPlans: FundingPlan[]
  investigations: Investigation[]
  scenarios: Scenario[]
  approvals: Approval[]
  auditLogs: AuditLog[]
  injectedBankEvents: BankFeedEvent[]
  aiKillSwitchActive: boolean
  aiKillSwitchReason: string | null
  guardrailBlocksCount: number
  idleSweepEnabled: boolean
}

function makeRng(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function newId(prefix = 'id'): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`
}

function mapPolicyEntry(p: Record<string, unknown>, isGuardrail: boolean): TreasuryPolicy {
  return {
    id: newId(isGuardrail ? 'regp' : 'pol'),
    code: String(p.code),
    name: String(p.name),
    category: String(p.category),
    rule_key: String(p.rule_key),
    threshold_value: Number(p.threshold_value ?? 0),
    threshold_unit: String(p.threshold_unit ?? 'USD'),
    approval_level: String(p.approval_level ?? 'treasury_manager'),
    summary: String(p.summary ?? ''),
    policy_text: String(p.policy_text ?? ''),
    version: String(p.version ?? '1.0'),
    effective_date: String(p.effective_date ?? '2026-01-01'),
    authority: p.authority ? String(p.authority) : undefined,
    citation: p.citation ? String(p.citation) : undefined,
    jurisdiction: p.jurisdiction ? String(p.jurisdiction) : undefined,
    is_internal_policy: !isGuardrail,
    is_regulatory_guardrail: isGuardrail,
    is_synthetic: true,
  }
}

function loadPoliciesFromDisk(): { internal: TreasuryPolicy[]; guardrails: TreasuryPolicy[] } {
  const candidates = [
    POLICIES_PATH,
    path.resolve(process.cwd(), 'data', 'policies', 'internal_treasury_policies.json'),
  ]
  for (const candidate of candidates) {
    try {
      if (!fs.existsSync(candidate)) continue
      const parsed = JSON.parse(fs.readFileSync(candidate, 'utf8')) as
        | Array<Record<string, unknown>>
        | { internal_policies?: Array<Record<string, unknown>>; regulatory_guardrails?: Array<Record<string, unknown>> }
      if (Array.isArray(parsed)) {
        return { internal: parsed.map((p) => mapPolicyEntry(p, false)), guardrails: [] }
      }
      return {
        internal: (parsed.internal_policies || []).map((p) => mapPolicyEntry(p, false)),
        guardrails: (parsed.regulatory_guardrails || []).map((p) => mapPolicyEntry(p, true)),
      }
    } catch {
      // Try next candidate path
    }
  }
  return { internal: [], guardrails: [] }
}

function buildSeedStore(isReset: boolean): Store {
  const nowIso = new Date().toISOString()
  const org: Organization = {
    id: newId('org'),
    name: 'Aurelia Global Holdings',
    code: 'AURELIA_GLOBAL',
    base_currency: 'USD',
    description: 'Fictional multinational enterprise group operating its central treasury hub at Aurelia Treasury IFSC (GIFT City GRCTC) (synthetic data only).',
    treasury_hub_name: 'Aurelia Treasury IFSC (GIFT City GRCTC)',
    ibu_header_account: 'GIFT-IBU-HDR-USD-0001',
    ibu_currencies: ['USD', 'SGD', 'GBP', 'EUR', 'AED'],
    grctc_framework: 'IFSCA GRCTC Framework (April 2025)',
    snrr_account_ref: 'IN-SNRR-ONSHORE-0091',
    is_synthetic: true,
  }

  const demoUserDefs: Array<[string, string, string, string, string]> = [
    ['admin@trezora.demo', 'Arjun Mehta', 'administrator', 'Group Treasury Administrator', 'demo1234'],
    ['manager@trezora.demo', 'Priya Nair', 'treasury_manager', 'Global Treasury Manager', 'demo1234'],
    ['analyst@trezora.demo', 'David Chen', 'treasury_analyst', 'Senior Liquidity Analyst', 'demo1234'],
    ['approver@trezora.demo', 'Elena Rostova', 'approver', 'VP Treasury & CFO Delegate', 'demo1234'],
    ['viewer@trezora.demo', 'Liam Brooks', 'viewer', 'Internal Audit Observer', 'demo1234'],
  ]

  const users: User[] = demoUserDefs.map(([email, full_name, role, title, pwd]) => ({
    id: newId('usr'),
    organization_id: org.id,
    email,
    full_name,
    role,
    title,
    password_hash: hashPassword(pwd),
    is_active: true,
  }))

  const dataSources: DataSource[] = [
    {
      id: newId('ds'),
      name: 'SyntheticEntityProvider',
      source_type: 'entities',
      provider_class: 'server.store.SyntheticEntityProvider',
      is_synthetic: true,
      freshness: 'synthetic_fixture',
      provenance: 'Static deterministic group hierarchy (6 entities, 6 currencies)',
      status: 'active',
    },
    {
      id: newId('ds'),
      name: 'SyntheticAccountBalanceProvider',
      source_type: 'balances',
      provider_class: 'server.store.SyntheticAccountBalanceProvider',
      is_synthetic: true,
      freshness: 'synthetic_fixture',
      provenance: 'Deterministic opening bank balances totaling USD 26.0M',
      status: 'active',
    },
    {
      id: newId('ds'),
      name: 'SyntheticCashFlowProvider',
      source_type: 'cash_flow',
      provider_class: 'server.store.SyntheticCashFlowProvider',
      is_synthetic: true,
      freshness: 'synthetic_fixture',
      provenance: 'Seeded 12-month history + 90-day schedule (USD 23.0M 30d obligations)',
      status: 'active',
    },
    {
      id: newId('ds'),
      name: 'SyntheticFXProvider',
      source_type: 'fx',
      provider_class: 'server.store.SyntheticFXProvider',
      is_synthetic: true,
      freshness: 'synthetic_fixture',
      provenance: 'Illustrative synthetic FX spot rates (NOT live market quotes)',
      status: 'active',
    },
    {
      id: newId('ds'),
      name: 'SyntheticFundingProvider',
      source_type: 'funding',
      provider_class: 'server.store.SyntheticFundingProvider',
      is_synthetic: true,
      freshness: 'synthetic_fixture',
      provenance: 'Illustrative intercompany pools and external bank facility',
      status: 'active',
    },
    {
      id: newId('ds'),
      name: 'SyntheticPolicyProvider',
      source_type: 'policy',
      provider_class: 'server.store.SyntheticPolicyProvider',
      is_synthetic: true,
      freshness: 'synthetic_fixture',
      provenance: 'Internal corporate policy JSON fixtures (NOT external regulation)',
      status: 'active',
    },
  ]

  const entities: LegalEntity[] = [
    {
      id: newId('ent'),
      organization_id: org.id,
      code: 'US',
      name: 'Trezora US Holdings Corp.',
      country_code: 'US',
      functional_currency: 'USD',
      entity_type: 'subsidiary',
      min_cash_reserve_usd: 1_000_000,
      borrowing_limit_usd: 5_000_000,
      is_synthetic: true,
    },
    {
      id: newId('ent'),
      organization_id: org.id,
      code: 'SG',
      name: 'Trezora APAC Pte. Ltd.',
      country_code: 'SG',
      functional_currency: 'SGD',
      entity_type: 'regional_treasury_center',
      min_cash_reserve_usd: 1_500_000,
      borrowing_limit_usd: 3_500_000,
      is_synthetic: true,
    },
    {
      id: newId('ent'),
      organization_id: org.id,
      code: 'UK',
      name: 'Trezora UK Limited',
      country_code: 'GB',
      functional_currency: 'GBP',
      entity_type: 'subsidiary',
      min_cash_reserve_usd: 1_000_000,
      borrowing_limit_usd: 3_000_000,
      is_synthetic: true,
    },
    {
      id: newId('ent'),
      organization_id: org.id,
      code: 'EU',
      name: 'Trezora Europe GmbH',
      country_code: 'DE',
      functional_currency: 'EUR',
      entity_type: 'subsidiary',
      min_cash_reserve_usd: 750_000,
      borrowing_limit_usd: 2_500_000,
      is_synthetic: true,
    },
    {
      id: newId('ent'),
      organization_id: org.id,
      code: 'IN',
      name: 'Trezora GIFT IFSC Pvt. Ltd.',
      country_code: 'IN',
      functional_currency: 'INR',
      entity_type: 'treasury_subsidiary',
      min_cash_reserve_usd: 500_000,
      borrowing_limit_usd: 2_000_000,
      is_synthetic: true,
    },
    {
      id: newId('ent'),
      organization_id: org.id,
      code: 'AE',
      name: 'Trezora MENA FZ-LLC',
      country_code: 'AE',
      functional_currency: 'AED',
      entity_type: 'subsidiary',
      min_cash_reserve_usd: 400_000,
      borrowing_limit_usd: 1_500_000,
      is_synthetic: true,
    },
  ]

  const entByCode = new Map(entities.map((e) => [e.code, e]))

  const accountDefs = [
    ['US', 'US-DEMO-00101', 'US Operating Checking (USD)', 'First Atlantic Commercial Bank (Demo)', 'USD', 'operating', 4_000_000],
    ['US', 'US-DEMO-00102', 'US Liquidity Reserve (USD)', 'First Atlantic Commercial Bank (Demo)', 'USD', 'reserve', 1_000_000],
    ['SG', 'SG-DEMO-00201', 'APAC Operating Account (SGD)', 'Meridian Asia Bank (Demo)', 'SGD', 'operating', 5_000_000],
    ['SG', 'SG-DEMO-00202', 'APAC Treasury Surplus Pool (USD)', 'Meridian Asia Bank (Demo)', 'USD', 'treasury', 2_500_000],
    ['UK', 'UK-DEMO-00301', 'UK Operating Account (GBP)', 'Thames Corporate Bank (Demo)', 'GBP', 'operating', 4_000_000],
    ['UK', 'UK-DEMO-00302', 'UK Treasury USD Account (USD)', 'Thames Corporate Bank (Demo)', 'USD', 'treasury', 2_000_000],
    ['EU', 'EU-DEMO-00401', 'Europe Main Operating (EUR)', 'Nordic Union Bank (Demo)', 'EUR', 'operating', 3_500_000],
    ['IN', 'IN-DEMO-00501', 'GIFT IFSC Operating (INR)', 'Bharat Global Bank (Demo)', 'INR', 'operating', 2_200_000],
    ['AE', 'AE-DEMO-00601', 'MENA Operating Account (AED)', 'Gulf Enterprise Bank (Demo)', 'AED', 'operating', 1_800_000],
  ] as const

  const accounts: BankAccount[] = accountDefs.map(([entityCode, num, name, bank, ccy, type, balUsd]) => {
    const ent = entByCode.get(entityCode)!
    const rate = BASE_FX_PER_USD[ccy]
    return {
      id: newId('acc'),
      entity_id: ent.id,
      entity_code: entityCode,
      entity_name: ent.name,
      account_number: num,
      account_name: name,
      bank_name: bank,
      currency: ccy,
      account_type: type,
      balance_local: roundMoney(balUsd * rate),
      balance_usd: roundMoney(balUsd),
      fx_rate_to_usd: rate,
      as_of_date: BASE_DATE,
      is_active: true,
      is_synthetic: true,
    }
  })

  // Historical 12-month transactions (deterministic PRNG)
  const rng = makeRng(DEMO_SEED)
  const profiles: Array<[string, string, string, number, number, string, string]> = [
    ['US', 'US-DEMO-00101', 'USD', 1_650_000, 1_550_000, 'NorthStar Retail', 'Apex Logistics'],
    ['SG', 'SG-DEMO-00201', 'SGD', 1_200_000, 880_000, 'Pacific Tech Corp', 'Straits Manufacturing'],
    ['UK', 'UK-DEMO-00301', 'GBP', 980_000, 740_000, 'Crown Commerce', 'Albion Freight'],
    ['EU', 'EU-DEMO-00401', 'EUR', 780_000, 690_000, 'Rhein Industrie', 'EuroComponents GmbH'],
    ['IN', 'IN-DEMO-00501', 'INR', 540_000, 480_000, 'Horizon IT Services', 'Deccan Cloud Pvt'],
    ['AE', 'AE-DEMO-00601', 'AED', 420_000, 380_000, 'Crescent Trading', 'Oasis Energy Supply'],
  ]
  const randRange = (min: number, max: number) => min + (max - min) * rng()
  const randInt = (min: number, max: number) => Math.floor(randRange(min, max + 1))

  const transactions: Transaction[] = []
  for (let m = 12; m >= 1; m--) {
    const baseOffset = -m * 30
    for (const [entityCode, accNum, ccy, baseIn, baseOut, cust, supp] of profiles) {
      const ent = entByCode.get(entityCode)!
      const rate = BASE_FX_PER_USD[ccy]

      const inUsd = roundMoney(baseIn * randRange(0.88, 1.16))
      transactions.push({
        id: newId('txn'),
        entity_id: ent.id,
        entity_code: entityCode,
        account_number: accNum,
        txn_date: addDaysISO(BASE_DATE, baseOffset + randInt(1, 7)),
        category: 'customer_receipt',
        description: `Monthly enterprise collections - ${cust}`,
        amount_usd: inUsd,
        amount_local: roundMoney(inUsd * rate),
        currency: ccy,
        counterparty: cust,
        direction: 'inflow',
        is_synthetic: true,
      })

      const supUsd = roundMoney(baseOut * 0.58 * randRange(0.9, 1.12))
      transactions.push({
        id: newId('txn'),
        entity_id: ent.id,
        entity_code: entityCode,
        account_number: accNum,
        txn_date: addDaysISO(BASE_DATE, baseOffset + randInt(8, 14)),
        category: 'supplier_payment',
        description: `Vendor settlement - ${supp}`,
        amount_usd: -supUsd,
        amount_local: -roundMoney(supUsd * rate),
        currency: ccy,
        counterparty: supp,
        direction: 'outflow',
        is_synthetic: true,
      })

      const payUsd = roundMoney(baseOut * 0.28 * randRange(0.97, 1.03))
      transactions.push({
        id: newId('txn'),
        entity_id: ent.id,
        entity_code: entityCode,
        account_number: accNum,
        txn_date: addDaysISO(BASE_DATE, baseOffset + randInt(18, 22)),
        category: 'payroll',
        description: `${entityCode} subsidiary payroll run`,
        amount_usd: -payUsd,
        amount_local: -roundMoney(payUsd * rate),
        currency: ccy,
        counterparty: `${entityCode} Payroll Services`,
        direction: 'outflow',
        is_synthetic: true,
      })

      const taxUsd = roundMoney(baseOut * 0.14 * randRange(0.85, 1.15))
      transactions.push({
        id: newId('txn'),
        entity_id: ent.id,
        entity_code: entityCode,
        account_number: accNum,
        txn_date: addDaysISO(BASE_DATE, baseOffset + randInt(23, 27)),
        category: 'tax',
        description: `Periodic corporate tax & statutory remittance (${entityCode})`,
        amount_usd: -taxUsd,
        amount_local: -roundMoney(taxUsd * rate),
        currency: ccy,
        counterparty: `${entityCode} Tax Authority (Synthetic)`,
        direction: 'outflow',
        is_synthetic: true,
      })
    }
  }

  const cf = (
    entityCode: string,
    accNum: string,
    ccy: string,
    offset: number,
    category: string,
    description: string,
    amtUsd: number,
    counterparty: string,
    status = 'scheduled',
    confidence = 1.0
  ): CashFlow => {
    const ent = entByCode.get(entityCode)!
    const rate = BASE_FX_PER_USD[ccy]
    return {
      id: newId('cf'),
      entity_id: ent.id,
      entity_code: entityCode,
      account_number: accNum,
      flow_date: addDaysISO(BASE_DATE, offset),
      day_offset: offset,
      category,
      description,
      amount_usd: amtUsd,
      amount_local: roundMoney(amtUsd * rate),
      currency: ccy,
      status,
      counterparty,
      confidence,
      is_synthetic: true,
    }
  }

  const cashFlows: CashFlow[] = [
    // US Subsidiary
    cf('US', 'US-DEMO-00101', 'USD', 1, 'customer_receipt', 'Enterprise customer receipt (Q2 retainer)', 500_000, 'NorthStar Retail Group'),
    cf('US', 'US-DEMO-00101', 'USD', 3, 'supplier_payment', 'Major tier-1 supplier batch settlement', -4_000_000, 'Apex Global Logistics'),
    cf('US', 'US-DEMO-00101', 'USD', 5, 'payroll', 'US bi-weekly corporate payroll run', -1_000_000, 'ADP Demo Payroll'),
    cf('US', 'US-DEMO-00101', 'USD', 7, 'debt_repayment', 'Quarterly term-loan principal & coupon repayment', -3_000_000, 'Continental Syndicate Bank (Demo)'),
    cf('US', 'US-DEMO-00101', 'USD', 35, 'customer_receipt', 'Projected customer receivables batch', 3_800_000, 'NorthStar Retail Group', 'projected', 0.9),
    cf('US', 'US-DEMO-00101', 'USD', 45, 'supplier_payment', 'Projected supplier settlement', -1_900_000, 'Apex Global Logistics', 'projected', 0.9),
    cf('US', 'US-DEMO-00101', 'USD', 60, 'payroll', 'Projected monthly payroll', -1_000_000, 'ADP Demo Payroll', 'projected', 0.95),
    cf('US', 'US-DEMO-00101', 'USD', 68, 'customer_receipt', 'Projected US enterprise billing', 2_600_000, 'Veridian Health Systems', 'projected', 0.85),
    cf('US', 'US-DEMO-00101', 'USD', 80, 'tax', 'Projected quarterly estimated tax', -850_000, 'IRS Demo Remittance', 'projected', 0.95),

    // SG
    cf('SG', 'SG-DEMO-00201', 'SGD', 12, 'supplier_payment', 'APAC regional logistics & cloud infrastructure', -2_000_000, 'Straits Manufacturing'),
    cf('SG', 'SG-DEMO-00201', 'SGD', 22, 'payroll', 'APAC payroll & contractor disbursements', -1_500_000, 'SG Payroll Services'),
    cf('SG', 'SG-DEMO-00201', 'SGD', 18, 'customer_receipt', 'APAC enterprise SaaS renewals', 1_400_000, 'Pacific Tech Corp'),
    cf('SG', 'SG-DEMO-00201', 'SGD', 45, 'customer_receipt', 'Projected APAC receipts', 1_800_000, 'Pacific Tech Corp', 'projected', 0.9),
    cf('SG', 'SG-DEMO-00201', 'SGD', 58, 'supplier_payment', 'Projected APAC vendor cycle', -1_100_000, 'Straits Manufacturing', 'projected', 0.9),

    // UK
    cf('UK', 'UK-DEMO-00301', 'GBP', 14, 'supplier_payment', 'UK supply chain & fulfillment settlement', -1_800_000, 'Albion Freight Ltd'),
    cf('UK', 'UK-DEMO-00301', 'GBP', 24, 'tax', 'UK VAT & payroll remittance', -1_200_000, 'HMRC Demo Remittance'),
    cf('UK', 'UK-DEMO-00301', 'GBP', 16, 'customer_receipt', 'UK enterprise collections', 1_100_000, 'Crown Commerce plc'),
    cf('UK', 'UK-DEMO-00301', 'GBP', 50, 'customer_receipt', 'Projected UK collections', 1_500_000, 'Crown Commerce plc', 'projected', 0.88),
    cf('UK', 'UK-DEMO-00301', 'GBP', 62, 'supplier_payment', 'Projected UK operating payments', -900_000, 'Albion Freight Ltd', 'projected', 0.88),

    // EU
    cf('EU', 'EU-DEMO-00401', 'EUR', 10, 'customer_receipt', 'EU enterprise customer collections', 1_500_000, 'Rhein Industrie AG'),
    cf('EU', 'EU-DEMO-00401', 'EUR', 15, 'supplier_payment', 'Continental parts & manufacturing invoice', -2_000_000, 'EuroComponents GmbH'),
    cf('EU', 'EU-DEMO-00401', 'EUR', 25, 'payroll', 'Germany & EU payroll disbursement', -1_500_000, 'EU Payroll Hub'),
    cf('EU', 'EU-DEMO-00401', 'EUR', 48, 'customer_receipt', 'Projected EU receivables', 1_700_000, 'Rhein Industrie AG', 'projected', 0.88),
    cf('EU', 'EU-DEMO-00401', 'EUR', 65, 'supplier_payment', 'Projected EU vendor run', -1_200_000, 'EuroComponents GmbH', 'projected', 0.88),

    // IN
    cf('IN', 'IN-DEMO-00501', 'INR', 11, 'customer_receipt', 'India & export billing settlement', 1_400_000, 'Horizon IT Services'),
    cf('IN', 'IN-DEMO-00501', 'INR', 16, 'supplier_payment', 'Data center & engineering vendor settlement', -1_800_000, 'Deccan Cloud Pvt Ltd'),
    cf('IN', 'IN-DEMO-00501', 'INR', 26, 'payroll', 'India engineering payroll', -1_000_000, 'IN Payroll Services'),
    cf('IN', 'IN-DEMO-00501', 'INR', 52, 'customer_receipt', 'Projected India collections', 1_300_000, 'Horizon IT Services', 'projected', 0.85),
    cf('IN', 'IN-DEMO-00501', 'INR', 70, 'tax', 'Projected TDS / GST remittance', -700_000, 'IN Tax Authority (Synthetic)', 'projected', 0.9),

    // AE
    cf('AE', 'AE-DEMO-00601', 'AED', 12, 'customer_receipt', 'MENA regional distributor receipts', 1_100_000, 'Crescent Trading LLC'),
    cf('AE', 'AE-DEMO-00601', 'AED', 18, 'supplier_payment', 'Regional operations & vendor invoice', -1_200_000, 'Oasis Energy Supply'),
    cf('AE', 'AE-DEMO-00601', 'AED', 28, 'intercompany', 'Scheduled shared-services settlement', -1_000_000, 'Trezora APAC Pte. Ltd.'),
    cf('AE', 'AE-DEMO-00601', 'AED', 55, 'customer_receipt', 'Projected MENA receipts', 1_200_000, 'Crescent Trading LLC', 'projected', 0.85),
    cf('AE', 'AE-DEMO-00601', 'AED', 75, 'supplier_payment', 'Projected MENA vendor costs', -650_000, 'Oasis Energy Supply', 'projected', 0.85),
  ]

  const fxQuotes: FXQuote[] = []
  for (const [quoteCcy, rate] of Object.entries(BASE_FX_PER_USD)) {
    if (quoteCcy === 'USD') continue
    fxQuotes.push({
      id: newId('fxq'),
      base_currency: 'USD',
      quote_currency: quoteCcy,
      rate,
      as_of_date: BASE_DATE,
      is_synthetic: true,
      freshness: 'illustrative_synthetic',
      notes: 'Illustrative synthetic reference rate — NOT a live market quote',
    })
    fxQuotes.push({
      id: newId('fxq'),
      base_currency: quoteCcy,
      quote_currency: 'USD',
      rate: Number((1 / rate).toFixed(6)),
      as_of_date: BASE_DATE,
      is_synthetic: true,
      freshness: 'illustrative_synthetic',
      notes: 'Illustrative synthetic inverse rate — NOT a live market quote',
    })
  }

  const fxExposures: FXExposure[] = [
    {
      id: newId('fxe'),
      entity_id: entByCode.get('US')!.id,
      entity_code: 'US',
      exposure_name: 'US–SG Funding / Trade USD→SGD Exposure',
      exposure_currency: 'USD',
      reporting_currency: 'SGD',
      amount: 3_500_000,
      exposure_type: 'intercompany',
      maturity_date: addDaysISO(BASE_DATE, 30),
      hedge_ratio: 0,
      is_synthetic: true,
    },
    {
      id: newId('fxe'),
      entity_id: entByCode.get('SG')!.id,
      entity_code: 'SG',
      exposure_name: 'APAC SGD Net Operating Balance',
      exposure_currency: 'SGD',
      reporting_currency: 'USD',
      amount: 6_750_000,
      exposure_type: 'net_position',
      maturity_date: addDaysISO(BASE_DATE, 90),
      hedge_ratio: 0.2,
      is_synthetic: true,
    },
    {
      id: newId('fxe'),
      entity_id: entByCode.get('UK')!.id,
      entity_code: 'UK',
      exposure_name: 'UK GBP Operating & Supplier Exposure',
      exposure_currency: 'GBP',
      reporting_currency: 'USD',
      amount: 3_160_000,
      exposure_type: 'net_position',
      maturity_date: addDaysISO(BASE_DATE, 60),
      hedge_ratio: 0.25,
      is_synthetic: true,
    },
    {
      id: newId('fxe'),
      entity_id: entByCode.get('EU')!.id,
      entity_code: 'EU',
      exposure_name: 'EU EUR Net Receivables & Operating',
      exposure_currency: 'EUR',
      reporting_currency: 'USD',
      amount: 3_220_000,
      exposure_type: 'net_position',
      maturity_date: addDaysISO(BASE_DATE, 45),
      hedge_ratio: 0.15,
      is_synthetic: true,
    },
    {
      id: newId('fxe'),
      entity_id: entByCode.get('IN')!.id,
      entity_code: 'IN',
      exposure_name: 'India GIFT IFSC INR Exposure',
      exposure_currency: 'INR',
      reporting_currency: 'USD',
      amount: 183_700_000,
      exposure_type: 'net_position',
      maturity_date: addDaysISO(BASE_DATE, 60),
      hedge_ratio: 0.1,
      is_synthetic: true,
    },
    {
      id: newId('fxe'),
      entity_id: entByCode.get('AE')!.id,
      entity_code: 'AE',
      exposure_name: 'MENA AED Regional Balance Exposure',
      exposure_currency: 'AED',
      reporting_currency: 'USD',
      amount: 6_610_500,
      exposure_type: 'net_position',
      maturity_date: addDaysISO(BASE_DATE, 60),
      hedge_ratio: 0,
      is_synthetic: true,
    },
  ]

  const fundingSources: FundingSource[] = [
    {
      id: newId('fsrc'),
      code: 'IC_SG',
      provider_entity_code: 'SG',
      name: 'Singapore Entity Intercompany Pool',
      source_type: 'intercompany',
      currency: 'USD',
      max_available_usd: 2_000_000,
      annual_interest_rate: 0.03,
      variable_fee_rate: 0.0015,
      fixed_fee_usd: 0,
      max_duration_days: 90,
      priority_rank: 1,
      policy_notes: 'Subject to POL-IC-001 (max USD 2.0M IC lender cap) & REG-GRCTC-001 (inter-IBU USD sweep via GIFT-IFSC FCSS).',
      settlement_rail: 'GIFT-IFSC FCSS (ISO 20022 STP, ~6 sec settlement)',
      settlement_rail_code: 'GIFT_IFSC_FCSS',
      settlement_speed: '~6 sec (ISO 20022 STP)',
      debit_ibu_account: 'GIFT-IBU-SG-USD-0202',
      credit_ibu_account: 'GIFT-IBU-US-USD-0101',
      funding_currency: 'SGD',
      fx_pair: FX_FORWARD_HEDGE_RATES_ANNUAL.SGD.pair,
      fx_hedge_annual_rate: FX_FORWARD_HEDGE_RATES_ANNUAL.SGD.annual_rate,
      fx_hedge_annual_bps: FX_FORWARD_HEDGE_RATES_ANNUAL.SGD.annual_bps,
      is_active: true,
      is_synthetic: true,
    },
    {
      id: newId('fsrc'),
      code: 'IC_UK',
      provider_entity_code: 'UK',
      name: 'UK Entity Intercompany Pool',
      source_type: 'intercompany',
      currency: 'USD',
      max_available_usd: 2_000_000,
      annual_interest_rate: 0.04,
      variable_fee_rate: 0.0025,
      fixed_fee_usd: 0,
      max_duration_days: 90,
      priority_rank: 2,
      policy_notes: 'Subject to POL-IC-001 (max USD 2.0M IC lender cap) & REG-GRCTC-001 (inter-IBU USD sweep via GIFT-IFSC FCSS).',
      settlement_rail: 'GIFT-IFSC FCSS (ISO 20022 STP, ~6 sec settlement)',
      settlement_rail_code: 'GIFT_IFSC_FCSS',
      settlement_speed: '~6 sec (ISO 20022 STP)',
      debit_ibu_account: 'GIFT-IBU-UK-USD-0302',
      credit_ibu_account: 'GIFT-IBU-US-USD-0101',
      funding_currency: 'GBP',
      fx_pair: FX_FORWARD_HEDGE_RATES_ANNUAL.GBP.pair,
      fx_hedge_annual_rate: FX_FORWARD_HEDGE_RATES_ANNUAL.GBP.annual_rate,
      fx_hedge_annual_bps: FX_FORWARD_HEDGE_RATES_ANNUAL.GBP.annual_bps,
      is_active: true,
      is_synthetic: true,
    },
    {
      id: newId('fsrc'),
      code: 'EXT_BANK',
      provider_entity_code: null,
      name: 'External Bank Revolving Credit Facility',
      source_type: 'external_bank',
      currency: 'USD',
      max_available_usd: 5_000_000,
      annual_interest_rate: 0.07,
      variable_fee_rate: 0.0005,
      fixed_fee_usd: 0,
      max_duration_days: 180,
      priority_rank: 3,
      policy_notes: 'Subject to POL-FND-003 & POL-LMT-006: last-resort funding after internal pools. Includes 0.05% drawdown fee.',
      settlement_rail: 'SWIFT T+1/T+2 (Correspondent Wire)',
      settlement_rail_code: 'SWIFT_CORRESPONDENT',
      settlement_speed: 'T+1 / T+2 business days',
      debit_ibu_account: 'EXT-BANK-RCF-USD-0901',
      credit_ibu_account: 'GIFT-IBU-US-USD-0101',
      funding_currency: 'USD',
      fx_pair: null,
      fx_hedge_annual_rate: FX_FORWARD_HEDGE_RATES_ANNUAL.USD.annual_rate,
      fx_hedge_annual_bps: FX_FORWARD_HEDGE_RATES_ANNUAL.USD.annual_bps,
      is_active: true,
      is_synthetic: true,
    },
  ]

  const loadedPolicies = loadPoliciesFromDisk()
  const policies = loadedPolicies.internal
  const regulatoryGuardrails = loadedPolicies.guardrails

  const regulatoryDocs: RegulatoryDocument[] = [
    {
      id: newId('reg'),
      jurisdiction: 'GIFT IFSC (India)',
      title: 'IFSCA Foreign Exchange & Treasury Center Framework (Placeholder Slot)',
      authority: 'International Financial Services Centres Authority (Future Integration)',
      doc_status: 'placeholder_not_ingested',
      summary: 'Architectural slot reserved for future ingestion of verified authoritative IFSCA circulars. Active rules in demo are labeled synthetic demonstration guardrails.',
      is_authoritative: false,
    },
    {
      id: newId('reg'),
      jurisdiction: 'India',
      title: 'RBI Overseas Investment & FEMA Guidelines (Placeholder Slot)',
      authority: 'Reserve Bank of India (Future Integration)',
      doc_status: 'placeholder_not_ingested',
      summary: 'Architectural slot reserved for future authoritative regulatory document feeds. Prototype compliance checks evaluate synthetic corporate policies and GIFT City demonstration guardrails only.',
      is_authoritative: false,
    },
  ]

  const usId = entByCode.get('US')!.id
  const inId = entByCode.get('IN')!.id
  const financialEvents: FinancialEvent[] = [
    {
      id: newId('evt'),
      entity_id: inId,
      event_type: 'snrr_sweep_deadline',
      severity: 'warning',
      priority: 'high',
      title: 'SNRR 30-Working-Day Sweep Deadline',
      description: 'INR 18.5M (~$220K eq.) non-administrative business receipt sitting in the onshore SNRR account at Working Day 26 of 30 (4 working days remaining to remit into IBU USD account per IFSCA June 2026 circular).',
      amount_usd: 221556.89,
      event_date: addDaysISO(BASE_DATE, 4),
      metadata: {
        policy_code: 'REG-SNRR-003',
        citation: 'IFSCA SNRR Circular dated 19 June 2026',
        amount_inr: 18_500_000,
        amount_usd_approx: 220_000,
        working_day_elapsed: 26,
        working_day_limit: 30,
        working_days_remaining: 4,
        receipt_type: 'non_administrative_business_receipt',
        source_account: 'IN-SNRR-ONSHORE-0091',
        target_account: 'GIFT-IBU-HDR-USD-0001',
        settlement_rail: 'GIFT-IFSC FCSS (ISO 20022 STP, ~6 sec settlement)',
      },
      created_at: nowIso,
    },
    {
      id: newId('evt'),
      entity_id: usId,
      event_type: 'reserve_breach',
      severity: 'warning',
      title: 'US Subsidiary Reserve Breach Projected (Day 5)',
      description: 'Scheduled US payroll (-USD 1.0M) drops projected closing balance to USD 0.5M, breaching the USD 1.0M minimum reserve policy by USD 0.5M.',
      amount_usd: -500_000,
      event_date: addDaysISO(BASE_DATE, 5),
      created_at: nowIso,
    },
    {
      id: newId('evt'),
      entity_id: usId,
      event_type: 'liquidity_shortage',
      severity: 'critical',
      title: 'US Cumulative Liquidity Deficit Projected (Day 7)',
      description: 'Debt repayment (-USD 3.0M) pushes projected US balance to -USD 2.5M. Total funding required to restore USD 1.0M minimum reserve is USD 3.5M.',
      amount_usd: -3_500_000,
      event_date: addDaysISO(BASE_DATE, 7),
      created_at: nowIso,
    },
    {
      id: newId('evt'),
      entity_id: usId,
      event_type: 'fx_alert',
      severity: 'info',
      title: 'USD/SGD Exposure Under Watch (USD 3.5M)',
      description: 'Illustrative synthetic FX spot rate is 1 USD = 1.35 SGD. Run FX stress testing to inspect SGD valuation impact under adverse volatility.',
      amount_usd: 3_500_000,
      event_date: BASE_DATE,
      created_at: nowIso,
    },
  ]

  const usEntity = entByCode.get('US')!
  const euEntity = entByCode.get('EU')!
  const seedInvId = 'inv_seed_us_20260401'
  const seedUsPlanId = 'fp_seed_us_3500k'
  const seedEuPlanId = 'fp_seed_eu_1250k'

  const seededUsFundingPlan: FundingPlan = {
    id: seedUsPlanId,
    investigation_id: seedInvId,
    entity_id: usEntity.id,
    entity_code: 'US',
    plan_name: 'US Liquidity Deficit — Hedged IC Pool ($2.0M SG + $1.5M UK + 30d Swap)',
    required_amount_usd: 3_500_000,
    allocated_amount_usd: 3_500_000,
    duration_days: 30,
    total_cost_usd: 18_154.12,
    alternative_cost_usd: 21_886.99,
    savings_usd: 3_732.87,
    solver_status: 'OPTIMAL',
    feasibility_status: 'feasible',
    assumptions_json: {
      day_count: 'ACT/365',
      rounding: 'ROUND_HALF_UP',
      fx_hedge_included: true,
      fx_hedge_cost_usd: 1_541.1,
      unhedged_cost_usd: 16_613.02,
      hedged_all_in_cost_usd: 18_154.12,
      external_bank_cost_usd: 21_886.99,
    },
    constraints_json: [
      'POL-IC-001: Per-lender IC cap $2.0M enforced (IC_SG capped at $2.0M)',
      'REG-FEMA-002: Onshore IN INR balance excluded from offshore USD deficit',
      'POL-FX-005: 100% 30-day FX forward/swap hedge locked (USD/SGD 45 bps, USD/GBP 65 bps)',
    ],
    explanation:
      'Optimal compliant plan draws $2.0M from IC_SG and $1.5M from IC_UK via GIFT-IFSC FCSS (~6s ISO 20022 STP) with 100% 30-day FX forward hedging, saving $3,732.87 (17.1%) versus the 7.00% external USD bank facility.',
    verification_passed: true,
    allocations: [
      {
        funding_source_id: fundingSources[0].id,
        source_code: 'IC_SG',
        source_name: 'Singapore Entity Intercompany Pool',
        source_type: 'intercompany',
        allocated_amount_usd: 2_000_000,
        annual_interest_rate: 0.03,
        variable_fee_rate: 0.0015,
        fixed_fee_usd: 0,
        interest_cost_usd: 4_931.51,
        variable_fee_cost_usd: 3_000,
        total_cost_usd: 8_671.24,
        settlement_rail: fundingSources[0].settlement_rail,
        settlement_rail_code: fundingSources[0].settlement_rail_code,
        settlement_speed: fundingSources[0].settlement_speed,
        debit_ibu_account: fundingSources[0].debit_ibu_account,
        credit_ibu_account: fundingSources[0].credit_ibu_account,
      },
      {
        funding_source_id: fundingSources[1].id,
        source_code: 'IC_UK',
        source_name: 'UK Entity Intercompany Pool',
        source_type: 'intercompany',
        allocated_amount_usd: 1_500_000,
        annual_interest_rate: 0.04,
        variable_fee_rate: 0.0025,
        fixed_fee_usd: 0,
        interest_cost_usd: 4_931.51,
        variable_fee_cost_usd: 3_750,
        total_cost_usd: 9_482.88,
        settlement_rail: fundingSources[1].settlement_rail,
        settlement_rail_code: fundingSources[1].settlement_rail_code,
        settlement_speed: fundingSources[1].settlement_speed,
        debit_ibu_account: fundingSources[1].debit_ibu_account,
        credit_ibu_account: fundingSources[1].credit_ibu_account,
      },
    ],
    created_at: '2026-04-01T08:42:00.000Z',
  }

  const seededEuFundingPlan: FundingPlan = {
    id: seedEuPlanId,
    investigation_id: null,
    entity_id: euEntity.id,
    entity_code: 'EU',
    plan_name: 'EU Subsidiary Quarterly EUR/USD Forward Rollover',
    required_amount_usd: 1_250_000,
    allocated_amount_usd: 1_250_000,
    duration_days: 90,
    total_cost_usd: 14_315.07,
    alternative_cost_usd: 16_980.0,
    savings_usd: 2_664.93,
    solver_status: 'OPTIMAL',
    feasibility_status: 'feasible',
    assumptions_json: {
      day_count: 'ACT/365',
      rounding: 'ROUND_HALF_UP',
      fx_pair: 'USD/EUR',
      fx_hedge_annual_bps: 55,
    },
    constraints_json: [
      'POL-FX-005: Quarterly EUR/USD forward hedge roll within counterparty limit',
      'POL-APR-004: Approved by VP Treasury (Approver role >$1.0M threshold)',
    ],
    explanation:
      'Rolls $1.25M EUR/USD working-capital hedge leg via GIFT-IFSC IBU header pool at 55 bps annualized forward points, locking Q2 payables rate.',
    verification_passed: true,
    allocations: [
      {
        funding_source_id: fundingSources[1].id,
        source_code: 'IC_UK',
        source_name: 'UK Entity Intercompany Pool',
        source_type: 'intercompany',
        allocated_amount_usd: 1_250_000,
        annual_interest_rate: 0.04,
        variable_fee_rate: 0.001,
        fixed_fee_usd: 0,
        interest_cost_usd: 12_328.77,
        variable_fee_cost_usd: 1_250.0,
        total_cost_usd: 14_315.07,
        settlement_rail: 'GIFT-IFSC FCSS (ISO 20022 STP, ~6 sec settlement)',
        settlement_rail_code: 'GIFT_IFSC_FCSS',
        settlement_speed: '~6 sec (ISO 20022 STP)',
        debit_ibu_account: 'GIFT-IBU-UK-EUR-0304',
        credit_ibu_account: 'GIFT-IBU-EU-EUR-0401',
      },
    ],
    created_at: '2026-03-31T14:20:00.000Z',
  }

  const seededIntervention = {
    intercepted: true,
    status: 'RE_PLANNED',
    badge: 'POL-IC-001 & REG-FEMA-002 Intercepted',
    blocked_rules: [
      {
        policy_code: 'POL-IC-001',
        policy_name: 'Single-Lender Intercompany Exposure Cap',
        status: 'BLOCKED',
        reason: 'Draft v1 allocated $2.5M from IC_SG, exceeding the $2.0M per-lender cap by $500K.',
        citation: 'Internal Treasury Policy POL-IC-001',
      },
      {
        policy_code: 'REG-FEMA-002',
        policy_name: 'Onshore India FEMA Capital Outflow Restriction',
        status: 'BLOCKED',
        reason: 'Blocked candidate INR 183.7M ($2.2M) onshore IN pool from funding offshore US deficit.',
        citation: 'FEMA / IFSCA GRCTC Framework',
      },
    ],
    attempt_blocked: 1,
    attempt_resolved: 2,
    replan_reason:
      'Compliance Agent blocked v1 ($2.5M IC_SG breach + IN FEMA restriction). Optimization Agent re-planned v2 with $2.0M IC_SG + $1.5M IC_UK + 100% 30d FX forward hedge.',
    before_plan: {
      version: 'v1',
      ic_sg_usd: 2_500_000,
      ic_uk_usd: 1_000_000,
      ic_in_inr_candidate_usd: 2_200_000,
      fx_hedge_status: 'UNHEDGED',
      fx_hedge_cost_usd: 0,
      compliance_status: 'BLOCKED',
      violations: ['POL-IC-001: IC_SG $2.5M > $2.0M cap', 'REG-FEMA-002: IN onshore INR restricted'],
    },
    after_plan: {
      version: 'v2',
      ic_sg_usd: 2_000_000,
      ic_uk_usd: 1_500_000,
      ext_bank_usd: 0,
      ic_in_inr_candidate_usd: 0,
      fx_hedge_status: '100% HEDGED (30d Forward)',
      fx_hedge_cost_usd: 1_541.1,
      hedged_all_in_cost_usd: 18_154.12,
      net_savings_vs_bank_usd: 3_732.87,
      compliance_status: 'PASS',
    },
  }

  const seededAgentRuns: AgentRun[] = [
    {
      id: newId('ar'),
      investigation_id: seedInvId,
      agent_name: 'Treasury Manager Orchestrator',
      status: 'completed',
      attempt: 1,
      reasoning_summary: 'Scoped US 30-day liquidity breach and dispatched 8 specialist deterministic agents.',
      structured_output: { target_entity: 'US', horizon_days: 30, workflow: 'policy_gated_replan' },
      evidence_refs: ['ORG:AURELIA_GLOBAL', 'ENT:US'],
      error_message: null,
      started_at: '2026-04-01T08:40:01.000Z',
      completed_at: '2026-04-01T08:40:01.180Z',
      tool_logs: [],
    },
    {
      id: newId('ar'),
      investigation_id: seedInvId,
      agent_name: 'Cash Flow Forecasting Agent',
      status: 'completed',
      attempt: 1,
      reasoning_summary: 'Mapped $8.0M scheduled outflows (Day 3 -$4.0M supplier, Day 5 -$1.0M payroll, Day 7 -$3.0M debt).',
      structured_output: { opening_usd: 5_000_000, outflows_7d_usd: -8_000_000, inflows_7d_usd: 500_000 },
      evidence_refs: ['CF:US:D1-D7'],
      error_message: null,
      started_at: '2026-04-01T08:40:01.200Z',
      completed_at: '2026-04-01T08:40:01.410Z',
      tool_logs: [],
    },
    {
      id: newId('ar'),
      investigation_id: seedInvId,
      agent_name: 'Liquidity Risk Agent',
      status: 'completed',
      attempt: 1,
      reasoning_summary: 'Detected Day 5 reserve breach ($0.5M vs $1.0M floor) and Day 7 -$2.5M trough ($3.5M funding gap).',
      structured_output: { first_breach_day: 5, min_balance_usd: -2_500_000, required_funding_usd: 3_500_000 },
      evidence_refs: ['EVT:US:RESERVE_BREACH', 'EVT:US:SHORTAGE'],
      error_message: null,
      started_at: '2026-04-01T08:40:01.430Z',
      completed_at: '2026-04-01T08:40:01.640Z',
      tool_logs: [],
    },
    {
      id: newId('ar'),
      investigation_id: seedInvId,
      agent_name: 'FX Risk Agent',
      status: 'completed',
      attempt: 1,
      reasoning_summary: 'Priced 30d FX forward swaps (USD/SGD 45 bps, USD/GBP 65 bps); total hedge cost $1,541.10.',
      structured_output: { sgd_swap_cost_usd: 739.73, gbp_swap_cost_usd: 801.37, total_hedge_usd: 1_541.1 },
      evidence_refs: ['FX:USD/SGD:1.35', 'FX:USD/GBP:0.79'],
      error_message: null,
      started_at: '2026-04-01T08:40:01.660Z',
      completed_at: '2026-04-01T08:40:01.890Z',
      tool_logs: [],
    },
    {
      id: newId('ar'),
      investigation_id: seedInvId,
      agent_name: 'Funding Discovery Agent',
      status: 'completed',
      attempt: 1,
      reasoning_summary: 'Cataloged IC_SG ($2.0M cap), IC_UK ($2.0M cap), and EXT_BANK ($5.0M @ 7.00%); flagged IN as FEMA-gated.',
      structured_output: { eligible_sources: ['IC_SG', 'IC_UK', 'EXT_BANK'], blocked_sources: ['IN_ONSHORE_INR'] },
      evidence_refs: ['FSRC:IC_SG', 'FSRC:IC_UK', 'FSRC:EXT_BANK'],
      error_message: null,
      started_at: '2026-04-01T08:40:01.910Z',
      completed_at: '2026-04-01T08:40:02.120Z',
      tool_logs: [],
    },
    {
      id: newId('ar'),
      investigation_id: seedInvId,
      agent_name: 'Optimization Agent',
      status: 'completed',
      attempt: 2,
      reasoning_summary: 'Re-planned compliant v2: $2.0M IC_SG + $1.5M IC_UK + 100% 30d FX hedge ($18,154.12 all-in vs $21,886.99 bank).',
      structured_output: { version: 'v2', ic_sg_usd: 2_000_000, ic_uk_usd: 1_500_000, all_in_cost_usd: 18_154.12 },
      evidence_refs: ['PLAN:fp_seed_us_3500k'],
      error_message: null,
      started_at: '2026-04-01T08:40:02.150Z',
      completed_at: '2026-04-01T08:40:02.620Z',
      tool_logs: [],
    },
    {
      id: newId('ar'),
      investigation_id: seedInvId,
      agent_name: 'Compliance & Policy Agent',
      status: 'completed',
      attempt: 2,
      reasoning_summary: 'Blocked v1 (POL-IC-001 $2.5M SG cap + REG-FEMA-002 INR), then passed v2 with SNRR Day 26/30 warning.',
      structured_output: { v1_status: 'BLOCKED', v2_status: 'PASS_WITH_WARNING', snrr_day: '26/30' },
      evidence_refs: ['POL-IC-001', 'REG-FEMA-002', 'REG-SNRR-003'],
      error_message: null,
      started_at: '2026-04-01T08:40:02.650Z',
      completed_at: '2026-04-01T08:40:02.980Z',
      tool_logs: [],
    },
    {
      id: newId('ar'),
      investigation_id: seedInvId,
      agent_name: 'Independent Verification Agent',
      status: 'completed',
      attempt: 1,
      reasoning_summary: 'Recalculated all 7 deterministic checks (ACT/365, caps, sum, fees, swaps, savings, reserve floor): 7/7 PASS.',
      structured_output: { verified: true, checks_passed: 7, checks_total: 7 },
      evidence_refs: ['VERIFY:ACT365:ROUND_HALF_UP'],
      error_message: null,
      started_at: '2026-04-01T08:40:03.000Z',
      completed_at: '2026-04-01T08:40:03.240Z',
      tool_logs: [],
    },
    {
      id: newId('ar'),
      investigation_id: seedInvId,
      agent_name: 'Reporting & Approval Agent',
      status: 'completed',
      attempt: 1,
      reasoning_summary: 'Packaged executive brief and routed $3.50M plan to Approver queue (POL-APR-004 >$1.0M gate).',
      structured_output: { approval_status: 'pending', required_role: 'approver', savings_usd: 3_732.87 },
      evidence_refs: ['APR:apr_seed_us_pending'],
      error_message: null,
      started_at: '2026-04-01T08:40:03.260Z',
      completed_at: '2026-04-01T08:40:03.490Z',
      tool_logs: [],
    },
  ]

  const seededInvestigation: Investigation = {
    id: seedInvId,
    title: 'US Subsidiary Liquidity Shortfall — Hedged IC Plan',
    user_query: 'Why is the US subsidiary facing a liquidity shortfall and what is the optimal hedged funding plan?',
    entity_code: 'US',
    status: 'completed',
    execution_mode: 'deterministic_baseline',
    llm_model: null,
    plan_json: { steps: seededAgentRuns.map((r) => r.agent_name) },
    summary:
      'US breaches its $1.0M reserve on Day 5 and bottoms at -$2.5M on Day 7 ($3.5M gap). Compliance blocked draft v1 (POL-IC-001 SG cap & REG-FEMA-002 INR), auto-replanning to $2.0M IC_SG + $1.5M IC_UK + 100% 30d FX forward hedge ($18,154.12 all-in, saving $3,732.87 / 17.1% vs bank).',
    recommendation_json: {
      optimization: {
        required_amount_usd: 3_500_000,
        allocated_amount_usd: 3_500_000,
        total_cost_usd: 16_613.02,
        hedged_total_cost_usd: 18_154.12,
        hedged_all_in_cost_usd: 18_154.12,
        alternative_cost_usd: 21_886.99,
        savings_usd: 5_273.97,
        hedged_savings_usd: 3_732.87,
        hedged_savings_pct: 17.06,
        fx_hedge_cost_usd: 1_541.1,
        allocations: seededUsFundingPlan.allocations,
      },
      verification: {
        verified: true,
        checks_passed: 7,
        checks_total: 7,
      },
      policy_intervention: seededIntervention,
    },
    verification_status: 'PASS',
    compliance_status: 'PASS',
    retry_count: 1,
    triggered_by: 'manager@trezora.demo',
    started_at: '2026-04-01T08:40:01.000Z',
    completed_at: '2026-04-01T08:40:03.490Z',
    agent_runs: seededAgentRuns,
  }

  const approvals: Approval[] = [
    {
      id: 'apr_seed_us_pending',
      investigation_id: seedInvId,
      funding_plan_id: seedUsPlanId,
      entity_id: usEntity.id,
      entity_code: 'US',
      title: 'US Liquidity Deficit — Hedged IC Pool ($2.0M SG + $1.5M UK + 30d Swap)',
      proposed_action:
        'Execute inter-IBU sweep of $2.0M from IC_SG and $1.5M from IC_UK via GIFT-IFSC FCSS (~6s ISO 20022 STP) with 100% locked 30-day FX forward swaps.',
      financial_rationale:
        'Restores US reserve above $1.0M floor through Day 30. All-in hedged cost is $18,154.12 vs $21,886.99 external USD bank facility (saves $3,732.87 / 17.1%).',
      estimated_cost_usd: 18_154.12,
      required_funding_usd: 3_500_000,
      risk_assessment: 'Low — 100% FX forward hedged, POL-IC-001 & REG-FEMA-002 compliant, 7/7 deterministic checks passed.',
      compliance_status: 'warning',
      verification_status: 'verified',
      required_approval_level: 'approver',
      status: 'pending',
      allocation_summary_json: seededUsFundingPlan.allocations as unknown as Array<Record<string, unknown>>,
      evidence_json: {
        policy_checks: [
          { policy_code: 'POL-IC-001', status: 'PASS' },
          { policy_code: 'REG-GRCTC-001', status: 'PASS' },
          { policy_code: 'REG-FEMA-002', status: 'PASS' },
          { policy_code: 'REG-SNRR-003', status: 'WARN' },
          { policy_code: 'POL-FX-005', status: 'PASS' },
          { policy_code: 'POL-APR-004', status: 'PENDING_APPROVER' },
        ],
      },
      requested_by: 'manager@trezora.demo',
      reviewed_by: null,
      reviewer_comments: null,
      requested_at: '2026-04-01T08:45:00.000Z',
      decided_at: null,
    },
    {
      id: 'apr_seed_eu_approved',
      investigation_id: null,
      funding_plan_id: seedEuPlanId,
      entity_id: euEntity.id,
      entity_code: 'EU',
      title: 'EU Subsidiary Quarterly EUR/USD Forward Rollover',
      proposed_action:
        'Roll $1.25M quarterly EUR/USD forward hedge via GIFT-IFSC IBU header pool to lock Q2 continental payables rate.',
      financial_rationale:
        'Locks 55 bps annualized forward swap points across 90 days ($14,315.07 all-in), saving $2,664.93 vs unhedged spot bank desk quote.',
      estimated_cost_usd: 14_315.07,
      required_funding_usd: 1_250_000,
      risk_assessment: 'Low — Approved quarterly Treasury hedge rollover within EU counterparty limit.',
      compliance_status: 'pass',
      verification_status: 'verified',
      required_approval_level: 'approver',
      status: 'approved',
      allocation_summary_json: seededEuFundingPlan.allocations as unknown as Array<Record<string, unknown>>,
      evidence_json: {
        policy_checks: [
          { policy_code: 'REG-GRCTC-001', status: 'PASS' },
          { policy_code: 'POL-FX-005', status: 'PASS' },
          { policy_code: 'POL-APR-004', status: 'PASS' },
        ],
      },
      requested_by: 'manager@trezora.demo',
      reviewed_by: 'approver@trezora.demo',
      reviewer_comments: 'Verified 55 bps forward points and Q2 payables coverage. Approved for FCSS preview.',
      requested_at: '2026-03-31T14:22:00.000Z',
      decided_at: '2026-03-31T15:05:00.000Z',
    },
  ]

  // 12 realistic chronological treasury audit events (newest first to match recordAudit.unshift)
  const auditLogs: AuditLog[] = [
    {
      id: 'aud_seed_12',
      actor: 'manager@trezora.demo',
      actor_role: 'treasury_manager',
      event_type: 'approval_submitted',
      resource_type: 'approval',
      resource_id: 'apr_seed_us_pending',
      investigation_id: seedInvId,
      previous_state: null,
      new_state: { status: 'pending', required_funding_usd: 3_500_000, required_role: 'approver' },
      details: 'Priya Nair submitted US Hedged IC Pool Plan ($3.50M) pending Approver sign-off (POL-APR-004 >$1M gate).',
      calculation_snapshot: { required_funding_usd: 3_500_000, hedged_all_in_cost_usd: 18_154.12 },
      created_at: '2026-04-01T08:45:00.000Z',
    },
    {
      id: 'aud_seed_11',
      actor: 'verifier_engine',
      actor_role: 'system',
      event_type: 'verifier_passed',
      resource_type: 'funding_plan',
      resource_id: seedUsPlanId,
      investigation_id: seedInvId,
      previous_state: null,
      new_state: { checks_passed: 7, checks_total: 7, status: 'PASS' },
      details: 'Independent deterministic verifier confirmed sum, caps, 30d FX swaps, savings, and reserve restoration (7/7 PASS).',
      calculation_snapshot: { day_count: 'ACT/365', rounding: 'ROUND_HALF_UP' },
      created_at: '2026-04-01T08:42:30.000Z',
    },
    {
      id: 'aud_seed_10',
      actor: 'optimizer_engine',
      actor_role: 'system',
      event_type: 'funding_optimization_run',
      resource_type: 'funding_plan',
      resource_id: seedUsPlanId,
      investigation_id: seedInvId,
      previous_state: null,
      new_state: { ic_sg_usd: 2_000_000, ic_uk_usd: 1_500_000, hedged_cost_usd: 18_154.12, bank_cost_usd: 21_886.99 },
      details: 'Computed exact ACT/365 + 30d FX hedge ($18,154.12 vs $21,886.99 bank facility; saves $3,732.87 / 17.1%).',
      calculation_snapshot: { savings_usd: 3_732.87, fx_hedge_cost_usd: 1_541.1 },
      created_at: '2026-04-01T08:42:00.000Z',
    },
    {
      id: 'aud_seed_09',
      actor: 'ai_orchestrator',
      actor_role: 'system',
      event_type: 'ai_investigation_completed',
      resource_type: 'investigation',
      resource_id: seedInvId,
      investigation_id: seedInvId,
      previous_state: { v1: 'BLOCKED' },
      new_state: { v2: 'PASS', blocked_rules: ['POL-IC-001', 'REG-FEMA-002'] },
      details: '9-Agent pipeline blocked v1 ($2.5M SG cap / IN FEMA) and auto-replanned compliant v2 ($2.0M SG + $1.5M UK + hedge).',
      calculation_snapshot: { retry_count: 1, agents_completed: 9 },
      created_at: '2026-04-01T08:40:03.000Z',
    },
    {
      id: 'aud_seed_08',
      actor: 'fcss_gateway',
      actor_role: 'system',
      event_type: 'fcss_instruction',
      resource_type: 'iso20022_preview',
      resource_id: 'apr_seed_eu_approved',
      investigation_id: null,
      previous_state: null,
      new_state: { message_type: 'pacs.008', settlement_rail: 'GIFT-IFSC FCSS (~6s)' },
      details: 'Generated simulated ISO 20022 pacs.008 instruction for GIFT-IFSC FCSS (~6s STP preview — no live transfer).',
      calculation_snapshot: { amount_usd: 1_250_000 },
      created_at: '2026-03-31T15:06:10.000Z',
    },
    {
      id: 'aud_seed_07',
      actor: 'approver@trezora.demo',
      actor_role: 'approver',
      event_type: 'approval_approved',
      resource_type: 'approval',
      resource_id: 'apr_seed_eu_approved',
      investigation_id: null,
      previous_state: { status: 'pending' },
      new_state: { status: 'approved' },
      details: 'Elena Rostova approved EU Quarterly EUR/USD Forward Rollover ($1.25M) via POL-APR-004.',
      calculation_snapshot: { required_funding_usd: 1_250_000, estimated_cost_usd: 14_315.07 },
      created_at: '2026-03-31T15:05:00.000Z',
    },
    {
      id: 'aud_seed_06',
      actor: 'manager@trezora.demo',
      actor_role: 'treasury_manager',
      event_type: 'approval_submitted',
      resource_type: 'approval',
      resource_id: 'apr_seed_eu_approved',
      investigation_id: null,
      previous_state: null,
      new_state: { status: 'pending', required_funding_usd: 1_250_000 },
      details: 'Priya Nair submitted EU Subsidiary Quarterly EUR/USD Forward Rollover ($1.25M).',
      calculation_snapshot: { required_funding_usd: 1_250_000 },
      created_at: '2026-03-31T14:22:00.000Z',
    },
    {
      id: 'aud_seed_05',
      actor: 'liquidity_engine',
      actor_role: 'system',
      event_type: 'liquidity_forecast',
      resource_type: 'entity',
      resource_id: usEntity.id,
      investigation_id: null,
      previous_state: null,
      new_state: { breach_day: 5, trough_usd: -2_500_000, funding_gap_usd: 3_500_000 },
      details: 'Detected US subsidiary Day 5 reserve breach (-$0.5M) & Day 7 deficit (-$2.5M trough; $3.5M funding gap).',
      calculation_snapshot: { min_reserve_usd: 1_000_000, trough_day: 7 },
      created_at: '2026-03-31T11:30:00.000Z',
    },
    {
      id: 'aud_seed_04',
      actor: 'snrr_monitor',
      actor_role: 'system',
      event_type: 'snrr_monitor',
      resource_type: 'policy',
      resource_id: 'REG-SNRR-003',
      investigation_id: null,
      previous_state: null,
      new_state: { working_day_elapsed: 26, working_day_limit: 30, amount_inr: 18_500_000 },
      details: 'Flagged REG-SNRR-003 Working Day 26/30 deadline on INR 18.5M (~$220K) onshore receipt (4 working days remaining).',
      calculation_snapshot: null,
      created_at: '2026-03-31T09:15:00.000Z',
    },
    {
      id: 'aud_seed_03',
      actor: 'compliance_engine',
      actor_role: 'system',
      event_type: 'compliance_scan',
      resource_type: 'policy_registry',
      resource_id: org.id,
      investigation_id: null,
      previous_state: null,
      new_state: { internal_rules: policies.length, gift_ifsc_guardrails: regulatoryGuardrails.length },
      details: 'Evaluated 6 Internal + 3 GIFT-IFSC rules (REG-GRCTC-001 PASS, REG-FEMA-002 ACTIVE, REG-SNRR-003 WARN).',
      calculation_snapshot: null,
      created_at: '2026-03-31T08:00:00.000Z',
    },
    {
      id: 'aud_seed_02',
      actor: 'fx_feed_sync',
      actor_role: 'system',
      event_type: 'fx_feed_sync',
      resource_type: 'fx_curves',
      resource_id: org.id,
      investigation_id: null,
      previous_state: null,
      new_state: { pairs: 6, curves: ['USD/SGD', 'USD/GBP', 'USD/EUR', 'USD/INR', 'USD/AED'] },
      details: 'Loaded 6 spot pairs & 30d forward swap curves (USD/SGD 45 bps, USD/GBP 65 bps, USD/EUR 55 bps).',
      calculation_snapshot: null,
      created_at: '2026-03-31T07:30:00.000Z',
    },
    {
      id: 'aud_seed_01',
      actor: 'system_seed',
      actor_role: 'system',
      event_type: isReset ? 'demo_data_reset' : 'system_seed',
      resource_type: 'organization',
      resource_id: org.id,
      investigation_id: null,
      previous_state: null,
      new_state: {
        organization: org.name,
        entities: entities.length,
        accounts: accounts.length,
        total_cash_usd: 26_000_000,
        base_date: BASE_DATE,
        seed: DEMO_SEED,
        is_synthetic: true,
      },
      details: 'Initialized Aurelia Treasury IFSC (GIFT City GRCTC) ledger ($26.0M across 6 entities, 9 accounts).',
      calculation_snapshot: null,
      created_at: '2026-03-31T07:00:00.000Z',
    },
  ]

  return {
    organizations: [org],
    users,
    dataSources,
    entities,
    accounts,
    transactions,
    cashFlows,
    fxQuotes,
    fxExposures,
    fundingSources,
    policies,
    regulatoryGuardrails,
    regulatoryDocs,
    financialEvents,
    fundingPlans: [seededUsFundingPlan, seededEuFundingPlan],
    investigations: [seededInvestigation],
    scenarios: [],
    approvals,
    auditLogs,
    injectedBankEvents: [],
    aiKillSwitchActive: false,
    aiKillSwitchReason: null,
    guardrailBlocksCount: 0,
    idleSweepEnabled: true,
  }
}

export let store: Store = buildSeedStore(false)

export function resetDemoStore(): {
  status: string
  organization_id: string
  entities_count: number
  accounts_count: number
  base_date: string
} {
  store = buildSeedStore(true)
  return {
    status: 'reset_complete',
    organization_id: store.organizations[0].id,
    entities_count: store.entities.length,
    accounts_count: store.accounts.length,
    base_date: BASE_DATE,
  }
}

export function recordAudit(params: {
  actor: string
  actor_role?: string
  event_type: string
  resource_type: string
  resource_id: string
  investigation_id?: string | null
  previous_state?: Record<string, unknown> | null
  new_state?: Record<string, unknown> | null
  details?: string
  calculation_snapshot?: Record<string, unknown> | null
}): AuditLog {
  const entry: AuditLog = {
    id: newId('aud'),
    actor: params.actor,
    actor_role: params.actor_role || 'system',
    event_type: params.event_type,
    resource_type: params.resource_type,
    resource_id: params.resource_id,
    investigation_id: params.investigation_id ?? null,
    previous_state: params.previous_state ?? null,
    new_state: params.new_state ?? null,
    details: params.details || '',
    calculation_snapshot: params.calculation_snapshot ?? null,
    created_at: new Date().toISOString(),
  }
  store.auditLogs.unshift(entry)
  return entry
}
