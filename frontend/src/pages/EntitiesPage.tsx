import React, { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Building2,
  ChevronRight,
  Landmark,
  Search,
  Wallet,
} from 'lucide-react'
import { api } from '../services/api'
import { formatUSD } from '../utils/format'
import {
  DataTableWrapper,
  KpiTile,
  LoadingState,
  SectionCard,
  StatusPill,
} from '../components/ui'

interface OrgRow {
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

interface EntityRow {
  id: string
  code: string
  name: string
  country_code: string
  functional_currency: string
  entity_type: string
  min_cash_reserve_usd: number
  borrowing_limit_usd: number
  opening_cash_usd: number
  obligations_30d_usd: number
  inflows_30d_usd: number
  required_funding_usd: number
  surplus_usd: number
  first_breach_day: number | null
  risk_status: string
  is_synthetic: boolean
}

interface AccountRow {
  id: string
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

interface TxnRow {
  id: string
  entity_code: string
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

const riskVariant = (status: string): 'pass' | 'warn' | 'block' | 'neutral' => {
  const s = (status || '').toLowerCase()
  if (s.includes('critical') || s.includes('breach') || s.includes('shortfall') || s.includes('high')) return 'block'
  if (s.includes('warn') || s.includes('watch') || s.includes('medium')) return 'warn'
  if (s.includes('healthy') || s.includes('ok') || s.includes('normal') || s.includes('low')) return 'pass'
  return 'neutral'
}

const formatLocalAmount = (amount: number, currency: string) => {
  const sign = amount < 0 ? '-' : ''
  return `${sign}${currency} ${Math.abs(amount).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export const EntitiesPage: React.FC = () => {
  const navigate = useNavigate()
  const [selectedCode, setSelectedCode] = useState<string>('US')
  const [currencyFilter, setCurrencyFilter] = useState<string>('ALL')
  const [txnSearch, setTxnSearch] = useState('')

  const orgQ = useQuery({
    queryKey: ['organizations'],
    queryFn: async () => (await api.get<OrgRow[]>('/organizations')).data,
  })

  const entitiesQ = useQuery({
    queryKey: ['entities'],
    queryFn: async () => (await api.get<EntityRow[]>('/entities')).data,
  })

  const accountsQ = useQuery({
    queryKey: ['accounts'],
    queryFn: async () => (await api.get<AccountRow[]>('/accounts')).data,
  })

  const txnsQ = useQuery({
    queryKey: ['transactions', selectedCode],
    queryFn: async () =>
      (
        await api.get<{ total: number; items: TxnRow[] }>('/transactions', {
          params: { entity_code: selectedCode, limit: 40 },
        })
      ).data,
    enabled: Boolean(selectedCode),
  })

  const org = orgQ.data?.[0]
  const entities = entitiesQ.data ?? []
  const accounts = accountsQ.data ?? []

  const currencies = useMemo(() => {
    const set = new Set<string>()
    entities.forEach((e) => set.add(e.functional_currency))
    return ['ALL', ...Array.from(set).sort()]
  }, [entities])

  const filteredEntities = useMemo(
    () => entities.filter((e) => currencyFilter === 'ALL' || e.functional_currency === currencyFilter),
    [entities, currencyFilter]
  )

  const activeEntity =
    entities.find((e) => e.code === selectedCode) ?? filteredEntities[0] ?? entities[0] ?? null

  const activeAccounts = useMemo(
    () => accounts.filter((a) => !activeEntity || a.entity_code === activeEntity.code),
    [accounts, activeEntity]
  )

  const totalCashUsd = useMemo(
    () => entities.reduce((sum, e) => sum + Number(e.opening_cash_usd || 0), 0),
    [entities]
  )
  const totalBorrowingLimitUsd = useMemo(
    () => entities.reduce((sum, e) => sum + Number(e.borrowing_limit_usd || 0), 0),
    [entities]
  )
  const atRiskCount = useMemo(
    () => entities.filter((e) => Number(e.required_funding_usd || 0) > 0 || e.first_breach_day !== null).length,
    [entities]
  )

  const filteredTxns = useMemo(() => {
    const q = txnSearch.trim().toLowerCase()
    const items = txnsQ.data?.items ?? []
    if (!q) return items
    return items.filter(
      (t) =>
        t.description.toLowerCase().includes(q) ||
        t.counterparty.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q)
    )
  }, [txnsQ.data, txnSearch])

  if (orgQ.isLoading || entitiesQ.isLoading || accountsQ.isLoading) {
    return <LoadingState label="Loading entity hierarchy & bank accounts…" />
  }

  return (
    <div className="space-y-5">
      {/* Header Summary Strip */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display font-bold text-lg text-[var(--text-primary)] truncate">
                {org?.name || 'Aurelia Global Holdings'}
              </h2>
              <StatusPill variant="warn" label="Synthetic Fixtures" dot />
            </div>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
              {org?.treasury_hub_name || 'Aurelia Treasury IFSC (GIFT City GRCTC)'} · IBU Header:{' '}
              <span className="font-mono text-[var(--text-primary)]">{org?.ibu_header_account || 'GIFT-IBU-HDR-USD-0001'}</span>
              {org?.snrr_account_ref ? (
                <>
                  {' '}
                  · SNRR: <span className="font-mono text-[var(--text-primary)]">{org.snrr_account_ref}</span>
                </>
              ) : null}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {currencies.map((cur) => (
            <button
              key={cur}
              type="button"
              onClick={() => setCurrencyFilter(cur)}
              className={`h-8 px-2.5 rounded-lg text-xs font-mono font-medium border transition-colors ${
                currencyFilter === cur
                  ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                  : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {cur}
            </button>
          ))}
        </div>
      </div>

      {/* Group KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <KpiTile
          label="Legal Entities"
          value={String(entities.length)}
          delta={`${atRiskCount} flagged for liquidity watch`}
          deltaTone={atRiskCount > 0 ? 'warn' : 'pass'}
        />
        <KpiTile label="Bank Accounts" value={String(accounts.length)} delta="Across multi-currency pools" />
        <KpiTile label="Consolidated Cash" value={formatUSD(totalCashUsd)} delta="Opening USD equivalent" />
        <KpiTile label="Total Credit Limits" value={formatUSD(totalBorrowingLimitUsd)} delta="Combined entity limits" />
      </div>

      {/* Master-Detail Hierarchy Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left: Subsidiary Hierarchy */}
        <SectionCard
          className="xl:col-span-4"
          title="Group Hierarchy"
          badge={<StatusPill variant="neutral" label={`${filteredEntities.length} entities`} />}
          noPadding
        >
          <div className="divide-y divide-[var(--border-subtle)]">
            {filteredEntities.map((ent) => {
              const selected = activeEntity?.code === ent.code
              const entAccts = accounts.filter((a) => a.entity_code === ent.code).length
              return (
                <button
                  key={ent.id}
                  type="button"
                  onClick={() => setSelectedCode(ent.code)}
                  className={`w-full text-left px-4 py-3.5 flex items-center justify-between gap-3 transition-colors ${
                    selected
                      ? 'bg-[var(--accent-soft)]/70 border-l-2 border-l-[var(--accent)]'
                      : 'hover:bg-[var(--bg-subtle)]/70 border-l-2 border-l-transparent'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[var(--accent)]">{ent.code}</span>
                      <span className="font-display text-sm font-semibold text-[var(--text-primary)] truncate">
                        {ent.name}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                      <span className="font-mono">{ent.functional_currency}</span>
                      <span>·</span>
                      <span>{entAccts} {entAccts === 1 ? 'account' : 'accounts'}</span>
                      <span>·</span>
                      <span className="num font-mono text-[var(--text-secondary)]">
                        {formatUSD(ent.opening_cash_usd)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <StatusPill
                      variant={riskVariant(ent.risk_status)}
                      label={ent.first_breach_day !== null ? `D${ent.first_breach_day}` : ent.risk_status}
                    />
                    <ChevronRight className={`w-4 h-4 ${selected ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'}`} />
                  </div>
                </button>
              )
            })}
          </div>
        </SectionCard>

        {/* Right: Selected Entity Dedicated Workspace */}
        {activeEntity && (
          <div className="xl:col-span-8 space-y-5 min-w-0">
            <SectionCard
              title={`${activeEntity.name} (${activeEntity.code})`}
              badge={
                <StatusPill
                  variant={riskVariant(activeEntity.risk_status)}
                  label={
                    activeEntity.first_breach_day !== null
                      ? `Breach Day ${activeEntity.first_breach_day}`
                      : activeEntity.risk_status
                  }
                  dot
                />
              }
              action={
                <button
                  type="button"
                  onClick={() => navigate(`/liquidity?entity=${activeEntity.code}`)}
                  className="h-8 px-3 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                >
                  <span>Cash Forecast</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              }
            >
              <div className="text-xs text-[var(--text-muted)] mb-3">
                {activeEntity.country_code} · {activeEntity.entity_type} · Functional Currency{' '}
                <span className="font-mono text-[var(--text-primary)]">{activeEntity.functional_currency}</span>
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
                  <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Opening Cash</div>
                  <div className="num font-mono font-semibold text-base text-[var(--text-primary)] mt-1">
                    {formatUSD(activeEntity.opening_cash_usd)}
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
                  <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Min Reserve</div>
                  <div className="num font-mono font-semibold text-base text-[var(--text-primary)] mt-1">
                    {formatUSD(activeEntity.min_cash_reserve_usd)}
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
                  <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">30d Obligations</div>
                  <div className="num font-mono font-semibold text-base text-[var(--text-primary)] mt-1">
                    {formatUSD(Math.abs(activeEntity.obligations_30d_usd))}
                  </div>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
                  <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">
                    {activeEntity.required_funding_usd > 0 ? 'Funding Gap' : 'Projected Surplus'}
                  </div>
                  <div
                    className={`num font-mono font-semibold text-base mt-1 ${
                      activeEntity.required_funding_usd > 0 ? 'text-[var(--state-block)]' : 'text-[var(--state-pass)]'
                    }`}
                  >
                    {activeEntity.required_funding_usd > 0
                      ? `-${formatUSD(activeEntity.required_funding_usd)}`
                      : formatUSD(activeEntity.surplus_usd)}
                  </div>
                </div>
              </div>
            </SectionCard>

            {/* Bank Account Registry */}
            <SectionCard
              title="Bank Account Registry"
              badge={<StatusPill variant="info" label={`${activeAccounts.length} accounts`} />}
              noPadding
            >
              <DataTableWrapper>
                <table className="w-full text-xs">
                  <thead className="bg-[var(--bg-subtle)]/70 text-[var(--text-muted)] uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="text-left px-4 py-2.5 font-semibold">Account</th>
                      <th className="text-left px-4 py-2.5 font-semibold">Bank &amp; Type</th>
                      <th className="text-left px-4 py-2.5 font-semibold">Currency</th>
                      <th className="text-right px-4 py-2.5 font-semibold">Local Balance</th>
                      <th className="text-right px-4 py-2.5 font-semibold">USD Eq.</th>
                      <th className="text-right px-4 py-2.5 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {activeAccounts.map((acc) => (
                      <tr key={acc.id} className="hover:bg-[var(--bg-subtle)]/40 transition-colors">
                        <td className="px-4 py-3">
                          <div className="font-medium text-[var(--text-primary)] flex items-center gap-1.5">
                            <Landmark className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                            <span>{acc.account_name}</span>
                          </div>
                          <div className="font-mono text-[10px] text-[var(--text-muted)] mt-0.5">{acc.account_number}</div>
                        </td>
                        <td className="px-4 py-3 text-[var(--text-secondary)]">
                          <div>{acc.bank_name}</div>
                          <div className="text-[10px] uppercase tracking-wide text-[var(--text-muted)] mt-0.5">
                            {acc.account_type.replace('_', ' ')}
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono font-medium text-[var(--text-primary)]">{acc.currency}</td>
                        <td className="px-4 py-3 text-right num font-mono text-[var(--text-secondary)]">
                          {formatLocalAmount(acc.balance_local, acc.currency)}
                        </td>
                        <td className="px-4 py-3 text-right num font-mono font-semibold text-[var(--text-primary)]">
                          {formatUSD(acc.balance_usd)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <StatusPill variant={acc.is_active ? 'pass' : 'neutral'} label={acc.is_active ? 'Active' : 'Inactive'} />
                        </td>
                      </tr>
                    ))}
                    {activeAccounts.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-[var(--text-muted)]">
                          <Wallet className="w-5 h-5 mx-auto mb-1.5 opacity-60" />
                          No registered bank accounts for this entity.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </DataTableWrapper>
            </SectionCard>

            {/* Recent Entity Transactions */}
            <SectionCard
              title="Recent Transactions"
              badge={<StatusPill variant="neutral" label={`${txnsQ.data?.total ?? 0} synthetic`} />}
              action={
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={txnSearch}
                    onChange={(e) => setTxnSearch(e.target.value)}
                    placeholder="Filter counterparty or category…"
                    className="h-8 pl-8 pr-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs w-52 sm:w-60 focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
              }
              noPadding
            >
              <DataTableWrapper>
                <table className="w-full text-xs">
                  <thead className="bg-[var(--bg-subtle)]/70 text-[var(--text-muted)] uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="text-left px-4 py-2.5 font-semibold">Date</th>
                      <th className="text-left px-4 py-2.5 font-semibold">Description &amp; Counterparty</th>
                      <th className="text-left px-4 py-2.5 font-semibold">Category</th>
                      <th className="text-right px-4 py-2.5 font-semibold">Amount (USD)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {filteredTxns.slice(0, 12).map((txn) => {
                      const isIn = txn.direction === 'inflow' || txn.amount_usd >= 0
                      return (
                        <tr key={txn.id} className="hover:bg-[var(--bg-subtle)]/40 transition-colors">
                          <td className="px-4 py-2.5 font-mono text-[var(--text-muted)] whitespace-nowrap">
                            {txn.txn_date}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                              {isIn ? (
                                <ArrowDownLeft className="w-3.5 h-3.5 text-[var(--state-pass)] shrink-0" />
                              ) : (
                                <ArrowUpRight className="w-3.5 h-3.5 text-[var(--state-block)] shrink-0" />
                              )}
                              <span className="truncate max-w-[280px]">{txn.description}</span>
                            </div>
                            <div className="text-[10px] text-[var(--text-muted)] mt-0.5">{txn.counterparty}</div>
                          </td>
                          <td className="px-4 py-2.5">
                            <span className="px-2 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] font-mono text-[10px] text-[var(--text-secondary)]">
                              {txn.category}
                            </span>
                          </td>
                          <td
                            className={`px-4 py-2.5 text-right num font-mono font-semibold whitespace-nowrap ${
                              isIn ? 'text-[var(--state-pass)]' : 'text-[var(--state-block)]'
                            }`}
                          >
                            {isIn ? '+' : '-'}
                            {formatUSD(Math.abs(txn.amount_usd))}
                          </td>
                        </tr>
                      )
                    })}
                    {!txnsQ.isLoading && filteredTxns.length === 0 && (
                      <tr>
                        <td colSpan={4} className="px-4 py-8 text-center text-[var(--text-muted)]">
                          No matching transactions for {activeEntity.code}.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </DataTableWrapper>
            </SectionCard>
          </div>
        )}
      </div>
    </div>
  )
}
