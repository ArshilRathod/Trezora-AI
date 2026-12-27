import React, { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { CalendarClock, Landmark, ShieldAlert } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api } from '../services/api'
import { formatUSD } from '../utils/format'
import {
  DataTableWrapper,
  KpiTile,
  LoadingState,
  SectionCard,
  StatusPill,
} from './ui'

interface CashFlowRow {
  id: string
  entity_code: string
  account_number: string
  flow_date: string
  day_offset: number
  category: string
  description: string
  amount_local: number
  amount_usd: number
  currency: string
  counterparty: string
  is_synthetic: boolean
}

interface SourceRow {
  id: string
  code: string
  name: string
  source_type: string
  currency: string
  max_available_usd: number
  annual_interest_rate: number
  variable_fee_rate?: number
  fixed_fee_usd?: number
  max_duration_days?: number
  settlement_rail?: string
  is_active?: boolean
}

interface EntityRow {
  code: string
  name: string
  borrowing_limit_usd: number
}

const MATURITY_BUCKETS = [
  { label: '0–7d', min: 0, max: 7, color: 'var(--state-block)' },
  { label: '8–30d', min: 8, max: 30, color: 'var(--state-warn)' },
  { label: '31–60d', min: 31, max: 60, color: 'var(--accent)' },
  { label: '61–90d', min: 61, max: 90, color: 'var(--accent)' },
  { label: '91–180d', min: 91, max: 180, color: 'var(--state-pass)' },
]

export const DebtPortfolioView: React.FC = () => {
  const debtQ = useQuery({
    queryKey: ['debt-repayments'],
    queryFn: async () =>
      (
        await api.get<CashFlowRow[]>('/cashflows', {
          params: { category: 'debt_repayment', horizon_days: 180 },
        })
      ).data,
  })

  const sourcesQ = useQuery({
    queryKey: ['funding-sources'],
    queryFn: async () => (await api.get<SourceRow[]>('/funding/sources')).data,
  })

  const entitiesQ = useQuery({
    queryKey: ['entities'],
    queryFn: async () => (await api.get<EntityRow[]>('/entities')).data,
  })

  const debtRows = useMemo(
    () => (debtQ.data ?? []).slice().sort((a, b) => a.day_offset - b.day_offset),
    [debtQ.data]
  )
  const sources = sourcesQ.data ?? []
  const entities = entitiesQ.data ?? []

  const totalDebtDue = useMemo(
    () => debtRows.reduce((sum, r) => sum + Math.abs(Number(r.amount_usd || 0)), 0),
    [debtRows]
  )

  const nearest = debtRows[0] ?? null

  const totalFacilityCapacity = useMemo(
    () =>
      sources
        .filter((s) => s.is_active !== false)
        .reduce((sum, s) => sum + Number(s.max_available_usd || 0), 0),
    [sources]
  )

  const totalBorrowingLimits = useMemo(
    () => entities.reduce((sum, e) => sum + Number(e.borrowing_limit_usd || 0), 0),
    [entities]
  )

  const ladderData = useMemo(
    () =>
      MATURITY_BUCKETS.map((bucket) => {
        const amount = debtRows
          .filter((r) => r.day_offset >= bucket.min && r.day_offset <= bucket.max)
          .reduce((sum, r) => sum + Math.abs(Number(r.amount_usd || 0)), 0)
        return { bucket: bucket.label, amount_usd: amount, color: bucket.color }
      }),
    [debtRows]
  )

  if (debtQ.isLoading || sourcesQ.isLoading || entitiesQ.isLoading) {
    return <LoadingState label="Loading debt portfolio & maturity calendar…" />
  }

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <KpiTile
          label="Scheduled Debt Due (180d)"
          value={formatUSD(totalDebtDue)}
          delta={`${debtRows.length} repayment ${debtRows.length === 1 ? 'event' : 'events'}`}
          deltaTone={totalDebtDue > 0 ? 'warn' : 'pass'}
        />
        <KpiTile
          label="Nearest Maturity"
          value={nearest ? `Day ${nearest.day_offset}` : 'None'}
          delta={nearest ? `${nearest.entity_code} · ${nearest.flow_date}` : 'No upcoming debt'}
          deltaTone={nearest && nearest.day_offset <= 7 ? 'block' : 'neutral'}
        />
        <KpiTile
          label="Active Facility Capacity"
          value={formatUSD(totalFacilityCapacity)}
          delta={`${sources.filter((s) => s.is_active !== false).length} active funding lines`}
        />
        <KpiTile
          label="Entity Borrowing Limits"
          value={formatUSD(totalBorrowingLimits)}
          delta={`Across ${entities.length} legal entities`}
        />
      </div>

      {/* Maturity Concentration Chart + Callout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        <SectionCard
          className="xl:col-span-8"
          title="Debt Maturity Ladder (180-Day Horizon)"
          badge={<StatusPill variant="warn" label="Synthetic Fixtures" dot />}
        >
          <div className="h-[240px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ladderData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                <XAxis
                  dataKey="bucket"
                  tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                  axisLine={{ stroke: 'var(--border-subtle)' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: 'var(--text-muted)', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `$${(Number(v) / 1_000_000).toFixed(1)}M`}
                />
                <Tooltip
                  formatter={(v: any) => [formatUSD(Number(v)), 'Scheduled Repayment']}
                  contentStyle={{
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 10,
                    fontSize: 12,
                    color: 'var(--text-primary)',
                  }}
                  itemStyle={{ color: 'var(--text-primary)' }}
                  labelStyle={{ color: 'var(--text-secondary)' }}
                />
                <Bar dataKey="amount_usd" radius={[6, 6, 0, 0]} maxBarSize={56}>
                  {ladderData.map((entry) => (
                    <Cell key={entry.bucket} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard
          className="xl:col-span-4"
          title="Refinancing & Risk Watch"
          badge={<StatusPill variant={nearest && nearest.day_offset <= 7 ? 'block' : 'pass'} label={nearest && nearest.day_offset <= 7 ? 'Action Needed' : 'Monitored'} />}
        >
          <div className="space-y-3 text-xs text-[var(--text-secondary)] leading-relaxed">
            {nearest ? (
              <div className="p-3.5 rounded-xl border border-rose-500/25 bg-rose-500/[0.04] flex items-start gap-2.5">
                <ShieldAlert className="w-4 h-4 text-[var(--state-block)] shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-[var(--text-primary)]">
                    {nearest.entity_code} · {formatUSD(Math.abs(nearest.amount_usd))} due Day {nearest.day_offset}
                  </div>
                  <div className="mt-1">
                    {nearest.description} ({nearest.flow_date}) — counterparty {nearest.counterparty}.
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                No scheduled debt repayments inside the 180-day window.
              </div>
            )}

            <div className="p-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] flex items-start gap-2.5">
              <CalendarClock className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold text-[var(--text-primary)]">Source Transparency</div>
                <div className="mt-1">
                  Repayment rows derive directly from <code className="font-mono text-[10px]">cashflows (debt_repayment)</code> and active limits from <code className="font-mono text-[10px]">/api/funding/sources</code>. No external financing offers are fabricated.
                </div>
              </div>
            </div>
          </div>
        </SectionCard>
      </div>

      {/* Upcoming Repayments Table */}
      <SectionCard
        title="Upcoming Debt Maturity Calendar"
        badge={<StatusPill variant="neutral" label={`${debtRows.length} scheduled`} />}
        noPadding
      >
        <DataTableWrapper>
          <table className="w-full text-xs">
            <thead className="bg-[var(--bg-subtle)]/70 text-[var(--text-muted)] uppercase tracking-wider text-[10px]">
              <tr>
                <th className="text-left px-4 py-2.5 font-semibold">Maturity Date</th>
                <th className="text-left px-4 py-2.5 font-semibold">Entity</th>
                <th className="text-left px-4 py-2.5 font-semibold">Instrument / Description</th>
                <th className="text-left px-4 py-2.5 font-semibold">Lender / Counterparty</th>
                <th className="text-right px-4 py-2.5 font-semibold">Amount (USD)</th>
                <th className="text-right px-4 py-2.5 font-semibold">Urgency</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {debtRows.map((row) => (
                <tr key={row.id} className="hover:bg-[var(--bg-subtle)]/40">
                  <td className="px-4 py-3 font-mono text-[var(--text-primary)] whitespace-nowrap">
                    {row.flow_date}
                    <span className="ml-1.5 text-[10px] text-[var(--text-muted)]">(D+{row.day_offset})</span>
                  </td>
                  <td className="px-4 py-3 font-mono font-bold text-[var(--accent)]">{row.entity_code}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-[var(--text-primary)]">{row.description}</div>
                    <div className="font-mono text-[10px] text-[var(--text-muted)] mt-0.5">{row.account_number}</div>
                  </td>
                  <td className="px-4 py-3 text-[var(--text-secondary)]">{row.counterparty}</td>
                  <td className="px-4 py-3 text-right num font-mono font-semibold text-[var(--state-block)] whitespace-nowrap">
                    {formatUSD(Math.abs(row.amount_usd))}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <StatusPill
                      variant={row.day_offset <= 7 ? 'block' : row.day_offset <= 30 ? 'warn' : 'info'}
                      label={row.day_offset <= 7 ? 'Due ≤ 7d' : row.day_offset <= 30 ? 'Due ≤ 30d' : 'Longer'}
                    />
                  </td>
                </tr>
              ))}
              {debtRows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[var(--text-muted)]">
                    No scheduled debt maturities in the 180-day horizon.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </DataTableWrapper>
      </SectionCard>

      {/* Credit Facilities & Funding Headroom */}
      <SectionCard
        title="Credit Facilities & Intercompany Pools"
        badge={<StatusPill variant="info" label={`${sources.length} sources`} />}
        noPadding
      >
        <DataTableWrapper>
          <table className="w-full text-xs">
            <thead className="bg-[var(--bg-subtle)]/70 text-[var(--text-muted)] uppercase tracking-wider text-[10px]">
              <tr>
                <th className="text-left px-4 py-2.5 font-semibold">Facility</th>
                <th className="text-left px-4 py-2.5 font-semibold">Type &amp; Rail</th>
                <th className="text-right px-4 py-2.5 font-semibold">APR</th>
                <th className="text-right px-4 py-2.5 font-semibold">Max Tenor</th>
                <th className="text-right px-4 py-2.5 font-semibold">Available Cap (USD)</th>
                <th className="text-right px-4 py-2.5 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {sources.map((s) => (
                <tr key={s.id} className="hover:bg-[var(--bg-subtle)]/40">
                  <td className="px-4 py-3">
                    <div className="font-medium text-[var(--text-primary)] flex items-center gap-1.5">
                      <Landmark className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                      <span>{s.name}</span>
                    </div>
                    <div className="font-mono text-[10px] text-[var(--text-muted)] mt-0.5">
                      {s.code} · {s.currency}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-[var(--text-secondary)]">
                    <div className="capitalize">{s.source_type.replace('_', ' ')}</div>
                    {s.settlement_rail && (
                      <div className="text-[10px] font-mono text-[var(--text-muted)] mt-0.5">{s.settlement_rail}</div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right num font-mono text-[var(--text-primary)]">
                    {(Number(s.annual_interest_rate || 0) * 100).toFixed(2)}%
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-[var(--text-muted)]">
                    {s.max_duration_days ? `${s.max_duration_days}d` : '—'}
                  </td>
                  <td className="px-4 py-3 text-right num font-mono font-semibold text-[var(--text-primary)]">
                    {formatUSD(s.max_available_usd)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <StatusPill variant={s.is_active !== false ? 'pass' : 'neutral'} label={s.is_active !== false ? 'Active' : 'Paused'} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </DataTableWrapper>
      </SectionCard>
    </div>
  )
}
