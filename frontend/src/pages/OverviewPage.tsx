import React, { useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api } from '../services/api'
import {
  ErrorState,
  ExecutiveBanner,
  InfoTooltip,
  KpiTile,
  LoadingState,
  SectionCard,
  StatusPill,
} from '../components/ui'
import { useWorkspace } from '../context/WorkspaceContext'
import { formatUSD } from '../utils/format'

const CCY_COLORS: Record<string, string> = {
  USD: '#1D4ED8',
  SGD: '#059669',
  GBP: '#3B82F6',
  EUR: '#6366F1',
  INR: '#D97706',
  AED: '#0EA5E9',
}

const formatSignedShort = (n: number) => `${n >= 0 ? '+' : '-'}$${(Math.abs(n) / 1e6).toFixed(1)}M`

export const OverviewPage: React.FC = () => {
  const navigate = useNavigate()
  const alertsRef = useRef<HTMLDivElement>(null)
  const { entityCode } = useWorkspace()
  const [horizonDays, setHorizonDays] = useState(30)

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['dashboard', horizonDays, entityCode],
    queryFn: async () => {
      const params: Record<string, any> = { horizon_days: horizonDays }
      if (entityCode) params.entity_code = entityCode
      return (await api.get('/treasury/dashboard', { params })).data
    },
  })

  const accountsQ = useQuery({
    queryKey: ['accounts'],
    queryFn: async () => (await api.get('/accounts')).data,
    staleTime: 60_000,
  })

  const cashflowsQ = useQuery({
    queryKey: ['cashflows-7d', entityCode],
    queryFn: async () => {
      const params: Record<string, any> = { horizon_days: 7 }
      if (entityCode) params.entity_code = entityCode
      return (await api.get('/cashflows', { params })).data
    },
    staleTime: 30_000,
  })

  const currencyAllocation = useMemo(() => {
    const accounts: any[] = Array.isArray(accountsQ.data) ? accountsQ.data : []
    if (accounts.length > 0) {
      const map = new Map<string, number>()
      for (const a of accounts) {
        const ccy = String(a.currency || 'USD')
        map.set(ccy, (map.get(ccy) || 0) + Number(a.balance_usd || 0))
      }
      return Array.from(map.entries())
        .map(([currency, value]) => ({
          name: currency,
          value,
          color: CCY_COLORS[currency] || '#64748B',
        }))
        .sort((a, b) => b.value - a.value)
    }
    return [
      { name: 'USD', value: 9_500_000, color: CCY_COLORS.USD },
      { name: 'SGD', value: 5_000_000, color: CCY_COLORS.SGD },
      { name: 'GBP', value: 4_000_000, color: CCY_COLORS.GBP },
      { name: 'EUR', value: 3_500_000, color: CCY_COLORS.EUR },
      { name: 'INR', value: 2_200_000, color: CCY_COLORS.INR },
      { name: 'AED', value: 1_800_000, color: CCY_COLORS.AED },
    ]
  }, [accountsQ.data])

  if (isLoading) return <LoadingState label="Loading treasury position..." />
  if (error || !data) {
    return (
      <ErrorState
        message="Unable to load treasury data."
        onRetry={() => refetch()}
      />
    )
  }

  const entitiesAtRisk: any[] = data.entities_at_risk || []
  const regulatoryAlerts: any[] = data.regulatory_alerts || []
  const entities: any[] = data.filtered_entities || data.cash_by_entity || []
  const totalCash = Number(data.total_global_cash_usd || 0)
  const totalObligations = Number(data.total_obligations_usd || 0)
  const netLiquidity = totalCash - totalObligations
  const fundingReq = Number(data.total_funding_required_usd || 0)
  const availableSurplus = Number(data.available_surplus_usd || 0)
  const alertCount = entitiesAtRisk.length + regulatoryAlerts.length

  const primaryBreach = entitiesAtRisk[0]
  const primarySnrr = regulatoryAlerts[0]
  const snrrMeta = primarySnrr?.metadata || {}
  const snrrElapsed = Number(snrrMeta.working_day_elapsed || 26)
  const snrrLimit = Number(snrrMeta.working_day_limit || 30)
  const snrrInr = snrrMeta.amount_inr ? `INR ${(snrrMeta.amount_inr / 1e6).toFixed(1)}M` : 'INR 18.5M'

  const scrollToAlerts = () => {
    alertsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  const totalCcyVal = currencyAllocation.reduce((s, x) => s + x.value, 0) || 1

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Row 1: Executive Midnight Navy Hero Banner */}
      <ExecutiveBanner
        eyebrow="Aurelia Treasury IFSC · GIFT City GRCTC"
        label="Global Liquidity"
        heroValue={formatUSD(totalCash)}
        chips={[
          { label: `Net Surplus ${netLiquidity >= 0 ? '+' : ''}${formatUSD(netLiquidity, true)}`, tone: netLiquidity >= 0 ? 'pass' : 'warn' },
          { label: `${alertCount} Active Exception${alertCount === 1 ? '' : 's'}`, tone: alertCount > 0 ? 'warn' : 'pass' },
          { label: 'IBU Header Active · 5 Currencies', tone: 'info' },
        ]}
        action={
          <button
            type="button"
            onClick={() => navigate('/funding')}
            className="min-h-[44px] px-5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors shadow-sm whitespace-nowrap"
          >
            <span>Optimize US Gap</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        }
      />

      {/* Row 2: 4 Elevated KPI Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <KpiTile
          label="Global Cash"
          value={formatUSD(totalCash, true)}
          delta={`${entities.length} entities · ${data.accounts_count ?? (accountsQ.data?.length || 0)} accounts`}
          deltaTone="neutral"
          tooltip="Consolidated closing balances across all operating subsidiaries and IBU multi-currency accounts."
        />
        <KpiTile
          label="30d Obligations"
          value={formatUSD(totalObligations, true)}
          delta="Scheduled outflows"
          deltaTone="neutral"
          tooltip="Sum of scheduled payroll, supplier, tax, and debt-service outflows over the next 30 days."
        />
        <KpiTile
          label="Net Liquidity"
          value={`${netLiquidity >= 0 ? '+' : ''}${formatUSD(netLiquidity, true)}`}
          delta={netLiquidity >= 0 ? 'Group surplus' : 'Group deficit'}
          deltaTone={netLiquidity >= 0 ? 'pass' : 'block'}
          tooltip="Total global cash minus 30-day scheduled obligations."
        />
        <KpiTile
          label="Net 30d Benefit"
          value={
            data.idle_cash_sweep
              ? `+${formatUSD(Number(data.idle_cash_sweep.net_treasury_value_30d_usd || 0))}`
              : data.latest_funding_plan
                ? formatUSD(Number(data.latest_funding_plan.hedged_savings_usd ?? data.latest_funding_plan.savings_usd ?? 0))
                : '$0.00'
          }
          delta={
            data.idle_cash_sweep
              ? `${formatUSD(Number(data.idle_cash_sweep.hedged_borrowing_savings_usd || 0), true)} save · +${formatUSD(Number(data.idle_cash_sweep.projected_yield_30d_usd || 0), true)} yield`
              : data.latest_funding_plan
                ? `${Number(data.latest_funding_plan.hedged_savings_pct ?? 0).toFixed(1)}% vs bank facility`
                : 'Run optimizer'
          }
          deltaTone="pass"
          onClick={() => navigate('/funding')}
          tooltip="Combined 30-day Net Treasury Value: Hedged IC borrowing savings vs external bank facility plus non-double-counted GIFT-IFSC IBU Idle Cash Sweep yield (ACT/365)."
        />
      </div>

      {/* Row 3: 2-Column Action Alert Strip */}
      {(primaryBreach || primarySnrr) && (
        <div
          ref={alertsRef}
          className={`grid grid-cols-1 gap-3 ${primaryBreach && primarySnrr ? 'md:grid-cols-2' : ''}`}
        >
          {primaryBreach && (
            <div className="rounded-xl border border-rose-500/25 bg-[var(--bg-surface)] shadow-card px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <StatusPill variant="block" label="Reserve Breach" dot />
                <span className="num font-mono text-xs sm:text-[13px] font-semibold text-[var(--text-primary)] truncate">
                  {primaryBreach.code} Deficit · -{formatUSD(fundingReq || primaryBreach.required_funding_usd || 3500000, true)} in {primaryBreach.first_breach_day ?? 5}d
                </span>
              </div>
              <button
                type="button"
                onClick={() => navigate('/funding')}
                className="min-h-[40px] sm:min-h-[34px] px-3.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/25 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors shrink-0"
              >
                <span>Optimize</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {primarySnrr && (
            <div className="rounded-xl border border-amber-500/30 bg-[var(--bg-surface)] shadow-card px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <StatusPill variant="warn" label="SNRR Deadline" dot />
                <span className="num font-mono text-xs sm:text-[13px] font-semibold text-[var(--text-primary)] truncate">
                  Day {snrrElapsed}/{snrrLimit} · {snrrInr} Sweep
                </span>
              </div>
              <button
                type="button"
                onClick={() => navigate('/governance?tab=policies')}
                className="min-h-[40px] sm:min-h-[34px] px-3.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-500/25 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors shrink-0"
              >
                <span>Review</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Row 4: Primary Visual Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
        {/* Left: Global Cash Trajectory */}
        <SectionCard
          className="lg:col-span-7 h-full"
          title="Global Liquidity Trajectory"
          badge={<InfoTooltip content="Deterministic closing cash rollup across group entities plotted against aggregate minimum operating reserve." />}
          action={
            <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5">
              {[7, 30, 90].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setHorizonDays(d)}
                  className={`min-h-[30px] px-2.5 rounded-md text-xs font-mono font-medium transition-colors ${
                    horizonDays === d
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] shadow-card'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                  }`}
                >
                  {d}d
                </button>
              ))}
            </div>
          }
        >
          <div className="flex-1 min-h-[280px] lg:min-h-[330px] w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.liquidity_trend || []} margin={{ top: 10, right: 8, left: -8, bottom: 0 }}>
                <defs>
                  <linearGradient id="overviewCobaltGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1D4ED8" stopOpacity={0.26} />
                    <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="overviewReserveGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#059669" stopOpacity={0.1} />
                    <stop offset="95%" stopColor="#059669" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.12} />
                <XAxis
                  dataKey="day"
                  tickFormatter={(v) => `D${v}`}
                  tickLine={false}
                  axisLine={false}
                  stroke="#94A3B8"
                  fontSize={11}
                />
                <YAxis
                  tickFormatter={(v) => `$${(v / 1e6).toFixed(0)}M`}
                  tickLine={false}
                  axisLine={false}
                  stroke="#94A3B8"
                  fontSize={11}
                  width={48}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: 'var(--text-primary)',
                    fontFamily: 'JetBrains Mono, monospace',
                  }}
                  formatter={(val: any, name: string) => [
                    formatUSD(Number(val)),
                    name === 'total_balance_usd' ? 'Group Cash' : 'Min Reserve Floor',
                  ]}
                  labelFormatter={(v) => `Day ${v}`}
                />
                <Area
                  type="monotone"
                  dataKey="total_balance_usd"
                  stroke="#1D4ED8"
                  strokeWidth={2.5}
                  fill="url(#overviewCobaltGrad)"
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="total_min_reserve_usd"
                  stroke="#059669"
                  strokeWidth={1.75}
                  strokeDasharray="5 4"
                  fill="url(#overviewReserveGrad)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[var(--text-secondary)]">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 rounded bg-[#1D4ED8]" />
                <span>Consolidated Cash</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 rounded bg-[#059669]" />
                <span>Min Reserve Floor</span>
              </span>
            </div>
            <button
              type="button"
              onClick={scrollToAlerts}
              className="text-[var(--accent)] hover:underline font-sans font-medium"
            >
              Inspect {alertCount} exceptions →
            </button>
          </div>
        </SectionCard>

        {/* Right: Entity Cash Matrix (6 Entities with Reserve Health Bars) */}
        <SectionCard
          className="lg:col-span-5 h-full"
          title={`Entity Cash Matrix (${entities.length})`}
          action={
            <button
              type="button"
              onClick={() => navigate('/liquidity')}
              className="min-h-[34px] inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline whitespace-nowrap"
            >
              <span>Forecast</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          }
          noPadding
          bodyClassName="justify-between"
        >
          <div className="divide-y divide-[var(--border-subtle)] flex-1">
            {entities.map((e: any) => {
              const atRisk = entitiesAtRisk.some((r: any) => r.code === e.code)
              const cash = Number(e.cash_usd || 0)
              const minRes = Number(e.min_reserve_usd || 500_000)
              const healthPct = atRisk ? 24 : Math.min(100, Math.round((cash / Math.max(minRes * 4, 1)) * 100))
              let variant: 'block' | 'pass' | 'warn' = 'pass'
              let label = 'Healthy'
              let barColor = 'bg-[var(--state-pass)]'
              if (atRisk) {
                variant = 'block'
                label = 'Breach'
                barColor = 'bg-[var(--state-block)]'
              } else if (e.code === 'IN') {
                variant = 'warn'
                label = 'FEMA Gate'
                barColor = 'bg-[var(--state-warn)]'
              } else if (cash - minRes >= 4_000_000) {
                label = 'Surplus'
              }
              const ccy = e.functional_currency || e.currency || 'USD'

              return (
                <button
                  key={e.code}
                  type="button"
                  onClick={() => navigate(`/liquidity?tab=forecast&entity=${e.code}`)}
                  className="w-full text-left px-4 py-3 hover:bg-[var(--bg-subtle)]/60 transition-colors space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono text-[13px] font-bold text-[var(--text-primary)]">{e.code}</span>
                      <span className="text-[11px] font-mono text-[var(--text-muted)]">· {ccy}</span>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="num font-mono text-[13px] font-semibold text-[var(--text-primary)]">
                        {formatUSD(cash, true)}
                      </span>
                      <StatusPill variant={variant} label={label} />
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <div className="flex-1 h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                      <div className={`h-full rounded-full ${barColor}`} style={{ width: `${healthPct}%` }} />
                    </div>
                    <span className="num font-mono text-[11px] text-[var(--text-muted)] whitespace-nowrap">
                      Floor {formatUSD(minRes, true)}
                    </span>
                  </div>
                </button>
              )
            })}
          </div>
          <div className="px-4 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 flex items-center justify-between text-xs font-mono shrink-0">
            <span className="text-[var(--text-secondary)]">
              Group Total: <strong className="num text-[var(--text-primary)]">{formatUSD(totalCash, true)}</strong>
            </span>
            <span className="text-[var(--text-secondary)]">
              Floor: <strong className="num text-[var(--text-primary)]">
                {formatUSD(entities.reduce((s: number, e: any) => s + Number(e.min_reserve_usd || 0), 0), true)}
              </strong>
            </span>
          </div>
        </SectionCard>
      </div>

      {/* Row 5: Full Bottom Institutional Visual Row (3 Equal-Height Cards) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 items-stretch">
        {/* 1. Currency Allocation Donut Chart */}
        <SectionCard
          className="h-full"
          title="Currency Allocation"
          badge={<StatusPill variant="neutral" label={`${currencyAllocation.length} ccys`} />}
        >
          <div className="flex-1 flex flex-col sm:flex-row md:flex-col xl:flex-row items-center gap-4">
            <div className="w-36 h-36 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={currencyAllocation}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={42}
                    outerRadius={64}
                    paddingAngle={2}
                    strokeWidth={0}
                    isAnimationActive={false}
                  >
                    {currencyAllocation.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      borderRadius: '8px',
                      fontSize: '12px',
                      color: 'var(--text-primary)',
                      fontFamily: 'JetBrains Mono, monospace',
                    }}
                    formatter={(val: any) => [formatUSD(Number(val), true), 'USD eq.']}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex-1 w-full grid grid-cols-2 gap-x-3 gap-y-2 text-xs font-mono">
              {currencyAllocation.map((c) => (
                <div key={c.name} className="flex items-center justify-between gap-1.5 min-w-0">
                  <span className="inline-flex items-center gap-1.5 truncate">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: c.color }} />
                    <span className="font-semibold text-[var(--text-primary)]">{c.name}</span>
                  </span>
                  <span className="num text-[var(--text-secondary)] shrink-0">
                    {((c.value / totalCcyVal) * 100).toFixed(0)}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </SectionCard>

        {/* 2. Funding Pool Utilization */}
        <SectionCard
          className="h-full"
          bodyClassName="justify-between gap-4"
          title="Funding Pool Utilization"
          action={
            <button
              type="button"
              onClick={() => navigate('/funding')}
              className="min-h-[30px] inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] hover:underline whitespace-nowrap"
            >
              <span>Optimizer</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          }
        >
          <div className="space-y-3.5">
            {(Array.isArray(data.funding_utilization) ? data.funding_utilization : [])
              .filter((s: any) => s.code !== 'IC_IN')
              .slice(0, 3)
              .map((src: any) => {
                const utilized = Number(src.utilized_usd || 0)
                const max = Number(src.max_available_usd || 0)
                const pct = max > 0 ? Math.min(100, Math.round((utilized / max) * 100)) : 0
                const apr = `${(Number(src.annual_interest_rate || 0) * 100).toFixed(2)}%`
                const meta = src.source_type === 'external_bank' ? `${apr} RCF` : apr
                const tone =
                  utilized <= 0
                    ? 'bg-[var(--border-strong)]'
                    : src.code === 'IC_SG'
                      ? 'bg-[#1D4ED8] dark:bg-[#3B82F6]'
                      : 'bg-emerald-500'
                return (
                  <div key={src.code} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs font-mono">
                      <span className="font-semibold text-[var(--text-primary)]">
                        {src.code} <span className="text-[11px] font-normal text-[var(--text-muted)]">· {meta}</span>
                      </span>
                      <span className="num font-medium text-[var(--text-primary)] whitespace-nowrap">
                        {formatUSD(utilized, true)} / {formatUSD(max, true)}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                      <div className={`h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                )
              })}
          </div>
          <div className="flex items-center justify-between text-xs font-mono text-[var(--text-secondary)] pt-3 border-t border-[var(--border-subtle)]">
            <span className="num">Gap: <strong className="text-[var(--text-primary)]">{formatUSD(fundingReq, true)}</strong></span>
            <span className="num">Surplus: <strong className="text-emerald-600 dark:text-emerald-400">{formatUSD(availableSurplus, true)}</strong></span>
          </div>
        </SectionCard>

        {/* 3. Next 7-Day Key Cash Events */}
        <SectionCard
          className="h-full"
          title="Next 7-Day Cash Events"
          badge={
            primaryBreach ? (
              <StatusPill variant="warn" label={`${primaryBreach.code} Breach D${primaryBreach.first_breach_day ?? 5}`} />
            ) : (
              <StatusPill variant="pass" label="No Breach" />
            )
          }
          noPadding
        >
          <div className="divide-y divide-[var(--border-subtle)] flex-1">
            {(Array.isArray(cashflowsQ.data) ? cashflowsQ.data : []).slice(0, 4).map((ev: any) => {
              const amt = Number(ev.amount_usd || 0)
              const isBreachDay =
                primaryBreach &&
                ev.entity_code === primaryBreach.code &&
                ev.day_offset >= Number(primaryBreach.first_breach_day ?? 99) &&
                amt < 0
              const tone = amt >= 0 ? 'pass' : isBreachDay ? 'block' : 'neutral'
              return (
                <div key={ev.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[11px] font-mono text-[var(--text-muted)]">
                      <span className="font-semibold text-[var(--text-primary)]">Day {ev.day_offset}</span>
                      <span>· {ev.flow_date}</span>
                      <span className="px-1 rounded bg-[var(--bg-subtle)] text-[10px]">{ev.entity_code}</span>
                    </div>
                    <div className="text-[13px] font-medium text-[var(--text-primary)] truncate mt-0.5">
                      {ev.description}
                    </div>
                  </div>
                  <span
                    className={`num font-mono text-[13px] font-semibold whitespace-nowrap shrink-0 ${
                      tone === 'pass'
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : tone === 'block'
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {formatSignedShort(amt)}
                  </span>
                </div>
              )
            })}
            {(!cashflowsQ.data || cashflowsQ.data.length === 0) && (
              <div className="px-4 py-8 text-center text-xs text-[var(--text-muted)]">
                No scheduled events in the next 7 days.
              </div>
            )}
          </div>
        </SectionCard>
      </div>
    </div>
  )
}
