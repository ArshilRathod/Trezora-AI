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

export interface Organization {
  id: string
  name: string
  code: string
  base_currency: string
  description: string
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
  is_internal_policy: boolean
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
  title: string
  description: string
  amount_usd: number
  event_date: string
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
  regulatoryDocs: RegulatoryDocument[]
  financialEvents: FinancialEvent[]
  fundingPlans: FundingPlan[]
  investigations: Investigation[]
  scenarios: Scenario[]
  approvals: Approval[]
  auditLogs: AuditLog[]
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

function loadPoliciesFromDisk(): TreasuryPolicy[] {
  try {
    const raw = JSON.parse(fs.readFileSync(POLICIES_PATH, 'utf8')) as Array<Record<string, unknown>>
    return raw.map((p) => ({
      id: newId('pol'),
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
      is_internal_policy: true,
      is_synthetic: true,
    }))
  } catch {
    return []
  }
}

function buildSeedStore(isReset: boolean): Store {
  const nowIso = new Date().toISOString()
  const org: Organization = {
    id: newId('org'),
    name: 'Aurelia Global Holdings',
    code: 'AURELIA_GLOBAL',
    base_currency: 'USD',
    description: 'Fictional multinational enterprise group for TREZORA AI demonstration (synthetic data only).',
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
      policy_notes: 'Subject to POL-IC-001: max USD 2.0M intercompany lending per lender entity.',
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
      policy_notes: 'Subject to POL-IC-001: max USD 2.0M intercompany lending per lender entity.',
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
      policy_notes: 'Subject to POL-FND-003 & POL-LMT-006: last-resort funding after internal pools. Includes 0.05% facility drawdown fee.',
      is_active: true,
      is_synthetic: true,
    },
  ]

  const policies = loadPoliciesFromDisk()

  const regulatoryDocs: RegulatoryDocument[] = [
    {
      id: newId('reg'),
      jurisdiction: 'GIFT IFSC (India)',
      title: 'IFSCA Foreign Exchange & Treasury Center Framework (Placeholder Slot)',
      authority: 'International Financial Services Centres Authority (Future Integration)',
      doc_status: 'placeholder_not_ingested',
      summary: 'Architectural slot reserved for future ingestion of verified authoritative IFSCA circulars. No regulatory citations are asserted or fabricated in this prototype.',
      is_authoritative: false,
    },
    {
      id: newId('reg'),
      jurisdiction: 'India',
      title: 'RBI Overseas Investment & FEMA Guidelines (Placeholder Slot)',
      authority: 'Reserve Bank of India (Future Integration)',
      doc_status: 'placeholder_not_ingested',
      summary: 'Architectural slot reserved for future authoritative regulatory document feeds. Prototype compliance checks evaluate synthetic internal corporate policies only.',
      is_authoritative: false,
    },
  ]

  const usId = entByCode.get('US')!.id
  const financialEvents: FinancialEvent[] = [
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

  const auditLogs: AuditLog[] = [
    {
      id: newId('aud'),
      actor: 'system_seed',
      actor_role: 'system',
      event_type: isReset ? 'demo_data_reset' : 'demo_data_initialized',
      resource_type: 'organization',
      resource_id: org.id,
      investigation_id: null,
      previous_state: null,
      new_state: {
        organization: org.name,
        entities: entities.length,
        accounts: accounts.length,
        base_date: BASE_DATE,
        seed: DEMO_SEED,
        is_synthetic: true,
      },
      details: 'Initialized deterministic synthetic demonstration fixtures for TREZORA AI.',
      calculation_snapshot: null,
      created_at: nowIso,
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
    regulatoryDocs,
    financialEvents,
    fundingPlans: [],
    investigations: [],
    scenarios: [],
    approvals: [],
    auditLogs,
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
