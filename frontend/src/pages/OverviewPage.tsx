import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  Coins,
  Landmark,
  ShieldAlert,
  TrendingUp,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api } from '../services/api'
import { ErrorState, LoadingState, MetricCard } from '../components/ui'
import { useWorkspace } from '../context/WorkspaceContext'
import { formatUSD } from '../utils/format'

export const OverviewPage: React.FC = () => {
  const navigate = useNavigate()
  const { entityCode, setEntityCode, reportingCurrency, setReportingCurrency } = useWorkspace()
  const [horizonDays, setHorizonDays] = useState(30)

  const { data, isLoading, error, refetch, dataUpdatedAt } = useQuery({
    queryKey: ['dashboard', horizonDays, entityCode],
    queryFn: async () => {
      const params: Record<string, any> = { horizon_days: horizonDays }
      if (entityCode) params.entity_code = entityCode
      return (await api.get('/treasury/dashboard', { params })).data
    },
  })

  if (isLoading) return <LoadingState label="Loading treasury position..." />
  if (error || !data) {
    return (
      <ErrorState
        message="Unable to load treasury data. Ensure the backend API is running."
        onRetry={() => refetch()}
      />
    )
  }

  const entitiesAtRisk = data.entities_at_risk || []
  const topAlerts = entitiesAtRisk.slice(0, 2)
  const entities = data.filtered_entities || data.cash_by_entity || []
  const obligations = (data.upcoming_obligations || []).slice(0, 5)
  const netCashFlow =
    (data.total_scheduled_inflows_usd || 0) - (data.total_obligations_usd || 0)
  const updatedTime = dataUpdatedAt
    ? new Date(dataUpdatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : 'Live'

  return (
    <div className="space-y-5">
      {/* Compact Dashboard Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink tracking-tight">Treasury Overview</h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Consolidated cash position, liquidity risk, and upcoming obligations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={entityCode}
            onChange={(e) => setEntityCode(e.target.value)}
            aria-label="Filter by entity"
            className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink focus:outline-none focus:border-brand"
          >
            <option value="">All Entities</option>
            {(data.cash_by_entity || []).map((e: any) => (
              <option key={e.code} value={e.code}>
                {e.code} — {e.name}
              </option>
            ))}
          </select>

          <select
            value={reportingCurrency}
            onChange={(e) => setReportingCurrency(e.target.value)}
            aria-label="Reporting currency"
            className="rounded-lg border border-line bg-surface px-2 py-1.5 text-xs font-mono font-medium text-ink focus:outline-none focus:border-brand"
          >
            {['USD', 'EUR', 'GBP', 'INR', 'SGD'].map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={horizonDays}
            onChange={(e) => setHorizonDays(Number(e.target.value))}
            aria-label="Forecast horizon"
            className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-medium text-ink focus:outline-none focus:border-brand"
          >
            <option value={7}>7 Days</option>
            <option value={30}>30 Days</option>
            <option value={90}>90 Days</option>
          </select>

          <span className="text-[11px] font-mono text-ink-muted px-2 py-1 rounded-md border border-line bg-surface">
            Updated {updatedTime}
          </span>
        </div>
      </div>

      {/* 4 Primary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <MetricCard
          label="Total Available Cash"
          value={formatUSD(data.total_global_cash_usd, true)}
          subtext={`${entities.length} entity(ies) • ${reportingCurrency}`}
          icon={<Landmark className="w-4 h-4" />}
          tone="teal"
        />
        <MetricCard
          label={`${horizonDays}-Day Net Cash Flow`}
          value={`${netCashFlow >= 0 ? '+' : ''}${formatUSD(netCashFlow, true)}`}
          subtext={`In: ${formatUSD(data.total_scheduled_inflows_usd, true)} • Out: ${formatUSD(data.total_obligations_usd, true)}`}
          icon={<TrendingUp className="w-4 h-4" />}
          tone={netCashFlow >= 0 ? 'emerald' : 'rose'}
        />
        <MetricCard
          label="Funding Requirement"
          value={formatUSD(data.total_funding_required_usd, true)}
          subtext={
            data.total_funding_required_usd > 0
              ? `Surplus elsewhere: ${formatUSD(data.available_surplus_usd, true)}`
              : 'No external funding needed'
          }
          icon={<Coins className="w-4 h-4" />}
          tone={data.total_funding_required_usd > 0 ? 'rose' : 'emerald'}
        />
        <MetricCard
          label="Active Risk Alerts"
          value={String(entitiesAtRisk.length)}
          subtext={
            entitiesAtRisk.length > 0
              ? `Earliest breach: Day ${entitiesAtRisk[0].first_breach_day}`
              : 'All reserves satisfied'
          }
          icon={<ShieldAlert className="w-4 h-4" />}
          tone={entitiesAtRisk.length > 0 ? 'rose' : 'emerald'}
        />
      </div>

      {/* Balanced 2-Column Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Column: Cash Position Chart + Entity-wise Table */}
        <div className="lg:col-span-7 space-y-4">
          <div className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h2 className="text-sm font-bold text-ink">Cash Position vs Minimum Reserve</h2>
                <p className="text-[11px] text-ink-muted">
                  Projected {horizonDays}-day closing cash balance ({reportingCurrency} eq.)
                </p>
              </div>
              <button
                onClick={() => navigate('/liquidity')}
                className="text-xs font-semibold text-brand hover:underline"
              >
                Full Forecast →
              </button>
            </div>
            <div className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.liquidity_trend || []}>
                  <defs>
                    <linearGradient id="overviewCashGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1d4ed8" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#1d4ed8" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-line)" />
                  <XAxis dataKey="day" tickFormatter={(v) => `D${v}`} stroke="var(--slate-500)" fontSize={11} />
                  <YAxis tickFormatter={(v) => `$${(v / 1e6).toFixed(0)}M`} stroke="var(--slate-500)" fontSize={11} />
                  <Tooltip
                    formatter={(val: any, name: string) => [
                      formatUSD(Number(val)),
                      name === 'total_balance_usd' ? 'Projected Cash' : 'Min Reserve',
                    ]}
                    labelFormatter={(v) => `Day ${v}`}
                  />
                  <Area
                    type="monotone"
                    dataKey="total_balance_usd"
                    stroke="#1d4ed8"
                    strokeWidth={2}
                    fill="url(#overviewCashGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="total_min_reserve_usd"
                    stroke="#d97706"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                    fill="none"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Entity-wise Liquidity Table */}
          <div className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-bold text-ink">Entity-wise Liquidity</h2>
              <button
                onClick={() => navigate('/global-treasury')}
                className="text-xs font-semibold text-brand hover:underline"
              >
                All Accounts →
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-ink-muted border-b border-line">
                    <th className="py-2 pr-2 font-medium">Entity</th>
                    <th className="py-2 pr-2 font-medium text-right">Cash</th>
                    <th className="py-2 pr-2 font-medium text-right">Outflows</th>
                    <th className="py-2 pr-2 font-medium text-right">Min Reserve</th>
                    <th className="py-2 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {entities.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-ink-muted">
                        No entity data available.
                      </td>
                    </tr>
                  ) : (
                    entities.map((e: any) => {
                      const atRisk = entitiesAtRisk.some((r: any) => r.code === e.code)
                      return (
                        <tr
                          key={e.code}
                          onClick={() => navigate(`/liquidity?entity=${e.code}`)}
                          className="hover:bg-surface-2 cursor-pointer transition-colors"
                        >
                          <td className="py-2.5 pr-2 font-semibold text-ink">
                            {e.code}
                            <span className="hidden sm:inline font-normal text-ink-muted"> • {e.name}</span>
                          </td>
                          <td className="py-2.5 pr-2 text-right font-mono tabular-nums text-ink">
                            {formatUSD(e.cash_usd, true)}
                          </td>
                          <td className="py-2.5 pr-2 text-right font-mono tabular-nums text-ink-muted">
                            {formatUSD(e.obligations_usd, true)}
                          </td>
                          <td className="py-2.5 pr-2 text-right font-mono tabular-nums text-ink-muted">
                            {formatUSD(e.min_reserve_usd ?? 0, true)}
                          </td>
                          <td className="py-2.5 text-right">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                atRisk
                                  ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                                  : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              {atRisk ? 'At Risk' : 'Healthy'}
                            </span>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Right Column: Treasury Intelligence + Funding Summary + Upcoming Obligations */}
        <div className="lg:col-span-5 space-y-4">
          {/* Treasury Intelligence (max 2 alerts) */}
          <div className="rounded-xl border border-line bg-surface p-5 shadow-card space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-ink">Treasury Intelligence</h2>
              <button
                onClick={() => navigate('/ai')}
                className="text-xs font-semibold text-brand hover:underline"
              >
                AI Copilot →
              </button>
            </div>
            {topAlerts.length === 0 ? (
              <div className="text-xs text-ink-muted py-2">
                No high-priority liquidity alerts for the selected horizon.
              </div>
            ) : (
              <div className="space-y-2.5">
                {topAlerts.map((alert: any) => (
                  <div
                    key={alert.code}
                    className="p-3 rounded-lg border border-rose-500/25 bg-rose-500/5 space-y-1.5"
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold text-rose-600 dark:text-rose-300">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      {alert.code} Reserve Breach • Day {alert.first_breach_day}
                    </div>
                    <p className="text-[11px] text-ink-muted leading-relaxed">
                      Projected cash dips below minimum reserve despite group-wide surplus. Review funding options.
                    </p>
                    <button
                      onClick={() => navigate(`/liquidity?entity=${alert.code}`)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand hover:underline"
                    >
                      Investigate <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Funding Requirement Summary */}
          <div className="rounded-xl border border-line bg-surface p-5 shadow-card space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-ink">Funding Summary</h2>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-ink-muted">Required Funding</span>
              <span className="text-lg font-bold font-mono tabular-nums text-ink">
                {formatUSD(data.total_funding_required_usd, true)}
              </span>
            </div>
            <div className="flex items-baseline justify-between text-xs">
              <span className="text-ink-muted">Available Group Surplus</span>
              <span className="font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                {formatUSD(data.available_surplus_usd, true)}
              </span>
            </div>
            <button
              onClick={() => navigate('/funding')}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold transition-colors"
            >
              Open Funding Optimizer
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Upcoming Obligations */}
          <div className="rounded-xl border border-line bg-surface p-5 shadow-card space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-ink">Upcoming Obligations</h2>
              <span className="text-[10px] text-ink-muted">Next {horizonDays}d</span>
            </div>
            {obligations.length === 0 ? (
              <div className="text-xs text-ink-muted py-2">No upcoming obligations found.</div>
            ) : (
              <div className="divide-y divide-line text-xs">
                {obligations.map((ob: any) => (
                  <div key={ob.id} className="py-2 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-medium text-ink truncate">{ob.description}</div>
                      <div className="text-[10px] text-ink-muted font-mono">
                        D{ob.day_offset} • {ob.entity_code}
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-rose-600 dark:text-rose-400 shrink-0">
                      {formatUSD(ob.amount_usd, true)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
