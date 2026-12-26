import React, { useDeferredValue, useEffect, useMemo, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Activity, ArrowRight } from 'lucide-react'
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api } from '../services/api'
import {
  DataTableWrapper,
  InfoTooltip,
  KpiTile,
  LoadingState,
  SectionCard,
  SegmentedTabs,
  SmoothSlider,
  StatusPill,
} from '../components/ui'
import { useWorkspace } from '../context/WorkspaceContext'
import { formatUSD } from '../utils/format'
import { FXPage } from './FXPage'

interface LiquidityCurveProps {
  data: any[]
  effectiveMinReserve: number
  effectiveWarnLine: number
  warningBuffer: number
  effectiveFundingGap: number
  yDomain: [number, number]
}

const LiquidityCurveChart = React.memo<LiquidityCurveProps>(
  ({ data, effectiveMinReserve, effectiveWarnLine, warningBuffer, effectiveFundingGap, yDomain }) => {
    const strokeColor = effectiveFundingGap > 0 ? '#DC2626' : '#1D4ED8'
    const gradEnd = effectiveFundingGap > 0 ? '#DC2626' : '#3B82F6'
    return (
      <div className="h-[260px] sm:h-[300px] lg:h-[340px] w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
            <defs>
              <linearGradient id="liqCurveGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={strokeColor} stopOpacity={0.26} />
                <stop offset="95%" stopColor={gradEnd} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.12} />
            <XAxis
              dataKey="day"
              tickFormatter={(d) => `D${d}`}
              tickLine={false}
              axisLine={false}
              stroke="#94A3B8"
              fontSize={11}
            />
            <YAxis
              domain={yDomain}
              allowDataOverflow={false}
              tickFormatter={(v) => `$${(v / 1e6).toFixed(1)}M`}
              tickLine={false}
              axisLine={false}
              stroke="#94A3B8"
              fontSize={11}
              width={54}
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
              formatter={(val: any) => [formatUSD(Number(val)), 'Closing Balance']}
              labelFormatter={(d) => `Day ${d}`}
            />
            <ReferenceLine
              y={effectiveMinReserve}
              stroke="#D97706"
              strokeDasharray="5 5"
              strokeWidth={1.75}
            />
            {warningBuffer > 0 && (
              <ReferenceLine
                y={effectiveWarnLine}
                stroke="#3B82F6"
                strokeDasharray="3 4"
                strokeWidth={1.25}
                strokeOpacity={0.75}
              />
            )}
            <ReferenceLine y={0} stroke="#64748B" strokeWidth={1} strokeOpacity={0.45} />
            <Area
              type="monotone"
              dataKey="closing_balance_usd"
              stroke={strokeColor}
              strokeWidth={2.5}
              fill="url(#liqCurveGrad)"
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    )
  }
)
LiquidityCurveChart.displayName = 'LiquidityCurveChart'

const ENTITIES = ['US', 'SG', 'UK', 'EU', 'IN', 'AE']
const HORIZONS = [7, 30, 90]

export const LiquidityPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const { setLiveFeedOpen } = useWorkspace()
  const activeTab = searchParams.get('tab') === 'fx' ? 'fx' : 'forecast'
  const urlEntity = searchParams.get('entity')
  const [entityCode, setEntityCode] = useState(
    urlEntity && ENTITIES.includes(urlEntity) ? urlEntity : 'US'
  )
  const [horizonDays, setHorizonDays] = useState(30)
  const [warningBuffer, setWarningBuffer] = useState(250000)
  const [customMinReserve, setCustomMinReserve] = useState<number | null>(null)

  useEffect(() => {
    if (urlEntity && ENTITIES.includes(urlEntity) && urlEntity !== entityCode) {
      setEntityCode(urlEntity)
      setCustomMinReserve(null)
    }
  }, [urlEntity])

  const setTab = (tabId: string) => {
    const next = new URLSearchParams(searchParams)
    if (tabId === 'fx') {
      next.set('tab', 'fx')
    } else {
      next.set('tab', 'forecast')
    }
    setSearchParams(next, { replace: true })
  }

  const selectEntity = (code: string) => {
    setEntityCode(code)
    setCustomMinReserve(null)
    const next = new URLSearchParams(searchParams)
    next.set('tab', 'forecast')
    next.set('entity', code)
    setSearchParams(next, { replace: true })
  }

  const { data: fc, isLoading } = useQuery({
    queryKey: ['liquidity-forecast', entityCode, horizonDays],
    enabled: activeTab === 'forecast',
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await api.get('/liquidity/forecast', {
          params: { entity_code: entityCode, horizon_days: horizonDays },
        })
      ).data,
  })

  const dashQ = useQuery({
    queryKey: ['dashboard', 30, null],
    enabled: activeTab === 'forecast',
    queryFn: async () => (await api.get('/treasury/dashboard', { params: { horizon_days: 30 } })).data,
    staleTime: 30_000,
  })

  const cushionRanking = useMemo(() => {
    const list: any[] = dashQ.data?.cash_by_entity || []
    return list
      .map((e) => {
        const cash = Number(e.cash_usd || 0)
        const floor = Number(e.min_reserve_usd || 500_000)
        const headroom = cash - floor
        const atRiskEntity = (dashQ.data?.entities_at_risk || []).find((r: any) => r.code === e.code)
        const atRisk = Boolean(atRiskEntity)
        const reqGap = Number(atRiskEntity?.required_funding_usd ?? e.required_funding_usd ?? 0)
        const breachDay = atRiskEntity?.first_breach_day ?? e.first_breach_day ?? null
        return { code: e.code, cash, floor, headroom, atRisk, reqGap, breachDay }
      })
      .sort((a, b) => (a.atRisk === b.atRisk ? b.headroom - a.headroom : a.atRisk ? -1 : 1))
  }, [dashQ.data])

  const tabBar = (
    <SegmentedTabs
      tabs={[
        { id: 'forecast', label: 'Cash Forecast' },
        { id: 'fx', label: 'FX & Stress' },
      ]}
      activeTab={activeTab}
      onChange={setTab}
    />
  )

  if (activeTab === 'fx') {
    return (
      <div className="space-y-4 sm:space-y-5">
        {tabBar}
        <FXPage embedded />
      </div>
    )
  }

  const baseMinReserve = Number(fc?.min_reserve_usd ?? 0)
  const effectiveMinReserve = customMinReserve !== null ? customMinReserve : baseMinReserve
  const effectiveWarnLine = effectiveMinReserve + warningBuffer
  const minProjected = Number(fc?.min_projected_balance_usd ?? 0)
  const effectiveFundingGap = fc ? Math.max(0, effectiveMinReserve - minProjected) : 0
  const maxReserveSlider = Math.max(
    5000000,
    Math.ceil(Math.max(Number(fc?.opening_balance_usd ?? 0), baseMinReserve) / 500000) * 500000
  )

  const deferredMinReserve = useDeferredValue(effectiveMinReserve)
  const deferredWarnLine = useDeferredValue(effectiveWarnLine)

  const timelineRaw: any[] = useMemo(() => fc?.timeline || [], [fc?.timeline])

  // Stabilized Y-axis domain covering both cash curve and entire reserve slider travel
  const stableYDomain = useMemo<[number, number]>(() => {
    const bals = timelineRaw.map((r: any) => Number(r.closing_balance_usd ?? 0))
    const rawMin = Math.min(0, ...bals)
    const rawMax = Math.max(maxReserveSlider, ...bals, baseMinReserve + 1_500_000)
    const minBound = Math.floor(rawMin / 1_000_000) * 1_000_000
    const maxBound = Math.ceil(rawMax / 1_000_000) * 1_000_000
    return [minBound, Math.max(minBound + 2_000_000, maxBound)]
  }, [timelineRaw, maxReserveSlider, baseMinReserve])

  const eventDays: any[] = useMemo(
    () =>
      timelineRaw
        .filter((t: any) => t.day === 0 || (t.events && t.events.length > 0))
        .map((row: any) => {
          const bal = Number(row.closing_balance_usd ?? 0)
          return {
            ...row,
            breached: bal < deferredMinReserve,
            warning: bal >= deferredMinReserve && bal < deferredWarnLine,
          }
        }),
    [timelineRaw, deferredMinReserve, deferredWarnLine]
  )

  const inOutData = useMemo(
    () =>
      timelineRaw
        .filter((d: any) => d.day > 0 && d.events && d.events.length > 0)
        .slice(0, 8)
        .map((row: any) => {
          const net = Number(row.net_flow_usd || 0)
          return {
            label: `D${row.day}`,
            inflow: net > 0 ? net : 0,
            outflow: net < 0 ? Math.abs(net) : 0,
          }
        }),
    [timelineRaw]
  )

  const maxHeadroom = Math.max(
    1,
    ...cushionRanking.map((c) => Math.max(0, c.headroom))
  )

  return (
    <div className="space-y-4 sm:space-y-5">
      {tabBar}

      {/* Compact Filter Bar: Entity Pills + Horizon Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="max-w-full overflow-x-auto no-scrollbar">
          <div className="inline-flex flex-nowrap items-center gap-1.5">
            {ENTITIES.map((code) => {
              const active = entityCode === code
              const hasBreach = (dashQ.data?.entities_at_risk || []).some((r: any) => r.code === code)
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => selectEntity(code)}
                  className={`min-h-[42px] sm:min-h-[38px] px-3.5 rounded-lg border text-xs font-mono font-semibold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[var(--accent)] border-[var(--accent)] text-white shadow-sm'
                      : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] shadow-card'
                  }`}
                >
                  {hasBreach && (
                    <span className={`w-1.5 h-1.5 rounded-full ${active ? 'bg-white' : 'bg-[var(--state-block)]'}`} />
                  )}
                  <span>{code}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setLiveFeedOpen(true)}
            className="min-h-[38px] sm:min-h-[36px] px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/50 text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 whitespace-nowrap shadow-card transition-colors"
          >
            <Activity className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Live Feed</span>
          </button>

          <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5">
            {HORIZONS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setHorizonDays(d)}
                className={`min-h-[38px] sm:min-h-[32px] px-3.5 rounded-md text-xs font-mono font-medium transition-colors ${
                  horizonDays === d
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] shadow-card'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                }`}
              >
                {d}d
              </button>
            ))}
          </div>
        </div>
      </div>

      {isLoading || !fc ? (
        <LoadingState label="Running cash-flow forecast..." />
      ) : (
        <>
          {/* 4 Elevated Metric Tiles */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <KpiTile
              label="Opening Cash"
              value={formatUSD(fc.opening_balance_usd, true)}
              delta={`${fc.entity_code} operating balance`}
              deltaTone="neutral"
            />
            <KpiTile
              label="Lowest Balance"
              value={formatUSD(minProjected, true)}
              delta={`Day ${fc.min_balance_day}`}
              deltaTone={minProjected < effectiveMinReserve ? 'block' : 'pass'}
            />
            <KpiTile
              label="Min Reserve"
              value={formatUSD(effectiveMinReserve, true)}
              delta={customMinReserve !== null && customMinReserve !== baseMinReserve ? 'Custom floor active' : 'Policy floor'}
              deltaTone={customMinReserve !== null && customMinReserve !== baseMinReserve ? 'warn' : 'neutral'}
            />
            <KpiTile
              label="Funding Gap"
              value={formatUSD(effectiveFundingGap, true)}
              delta={effectiveFundingGap > 0 ? 'Resolve in Funding →' : 'Reserve intact'}
              deltaTone={effectiveFundingGap > 0 ? 'block' : 'pass'}
              onClick={effectiveFundingGap > 0 ? () => navigate('/funding') : undefined}
            />
          </div>

          {/* Interactive Reserve Controls + Cash Curve */}
          <SectionCard
            title={`${fc.entity_code} Cash Curve & Reserve Floor`}
            badge={
              <InfoTooltip
                content={`Drag Min Reserve Floor or Warning Buffer sliders to test breach sensitivity across ${horizonDays} days.`}
              />
            }
            action={
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill variant="info" label="Projected Cash" dot />
                <StatusPill variant="warn" label="Min Reserve" dot />
              </div>
            }
          >
            <div className="mb-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 px-4 py-3 grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
              <SmoothSlider
                label={`Min Reserve Floor (${fc.entity_code})`}
                ariaLabel="Minimum reserve floor"
                value={effectiveMinReserve}
                min={0}
                max={maxReserveSlider}
                step={50000}
                formattedValue={formatUSD(effectiveMinReserve, true)}
                minLabel="$0"
                maxLabel={formatUSD(maxReserveSlider, true)}
                accentColor="#D97706"
                glowColor="rgba(217, 119, 6, 0.2)"
                valueClassName="text-amber-700 dark:text-amber-300"
                onChange={(v) => setCustomMinReserve(v)}
                actionSlot={
                  customMinReserve !== null && customMinReserve !== baseMinReserve ? (
                    <button
                      type="button"
                      onClick={() => setCustomMinReserve(null)}
                      className="text-[11px] font-semibold text-[var(--accent)] hover:underline whitespace-nowrap"
                    >
                      Reset
                    </button>
                  ) : undefined
                }
              />

              <SmoothSlider
                label="Warning Buffer"
                ariaLabel="Warning buffer"
                value={warningBuffer}
                min={0}
                max={1500000}
                step={50000}
                formattedValue={`+${formatUSD(warningBuffer, true)}`}
                minLabel="$0"
                maxLabel="+$1.5M"
                onChange={(v) => setWarningBuffer(v)}
              />
            </div>

            <LiquidityCurveChart
              data={timelineRaw}
              effectiveMinReserve={effectiveMinReserve}
              effectiveWarnLine={effectiveWarnLine}
              warningBuffer={warningBuffer}
              effectiveFundingGap={effectiveFundingGap}
              yDomain={stableYDomain}
            />
          </SectionCard>

          {/* Bottom 2-Column Rich Visual Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
            {/* Left: Cash Flow Schedule */}
            <SectionCard
              className="lg:col-span-7 h-full"
              title="Cash Flow Schedule"
              badge={<StatusPill variant="neutral" label={`${eventDays.length} events`} />}
              action={
                fc.required_funding_usd > 0 ? (
                  <button
                    type="button"
                    onClick={() => navigate('/funding')}
                    className="min-h-[34px] px-3 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <span>Optimize {formatUSD(fc.required_funding_usd, true)}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : undefined
              }
              noPadding
            >
              {/* Desktop Table */}
              <div className="hidden md:block flex-1">
                <DataTableWrapper>
                  <table className="w-full text-[13px]">
                    <thead>
                      <tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60">
                        <th className="py-2.5 px-4 font-semibold">Day / Date</th>
                        <th className="py-2.5 px-3 font-semibold">Event</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Amount</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Ending Bal</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {eventDays.map((row: any) => {
                        const netAmt = row.net_flow_usd ?? 0
                        return (
                          <tr
                            key={row.day}
                            className={row.breached ? 'bg-rose-500/5' : 'hover:bg-[var(--bg-subtle)]/40'}
                          >
                            <td className="py-3 px-4 font-mono text-xs text-[var(--text-primary)] whitespace-nowrap">
                              <span className="font-semibold">D{row.day}</span>
                              <span className="text-[var(--text-muted)] ml-1.5">{row.date}</span>
                            </td>
                            <td className="py-3 px-3 text-[var(--text-primary)]">
                              {row.events && row.events.length > 0
                                ? row.events.map((item: any) => item.description).join(' · ')
                                : 'Opening balance'}
                            </td>
                            <td
                              className={`py-3 px-3 text-right num font-mono font-semibold whitespace-nowrap ${
                                netAmt > 0
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : netAmt < 0
                                    ? 'text-rose-600 dark:text-rose-400'
                                    : 'text-[var(--text-muted)]'
                              }`}
                            >
                              {netAmt > 0 ? '+' : ''}
                              {formatUSD(netAmt, true)}
                            </td>
                            <td className="py-3 px-3 text-right num font-mono font-medium text-[var(--text-primary)] whitespace-nowrap">
                              {formatUSD(row.closing_balance_usd, true)}
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              {row.breached ? (
                                <StatusPill variant="block" label="Breach" />
                              ) : row.warning ? (
                                <StatusPill variant="warn" label="Warn" />
                              ) : (
                                <StatusPill variant="pass" label="OK" />
                              )}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </DataTableWrapper>
              </div>

              {/* Mobile Stacked List Rows */}
              <div className="md:hidden divide-y divide-[var(--border-subtle)]">
                {eventDays.map((row: any) => {
                  const netAmt = row.net_flow_usd ?? 0
                  const label =
                    row.events && row.events.length > 0
                      ? row.events[0].description
                      : 'Opening balance'
                  return (
                    <div
                      key={row.day}
                      className={`px-4 py-3 flex items-start justify-between gap-3 ${
                        row.breached ? 'bg-rose-500/5' : ''
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs text-[var(--text-muted)]">
                            D{row.day} · {row.date}
                          </span>
                          {row.breached && <StatusPill variant="block" label="Breach" />}
                        </div>
                        <div className="text-[13px] font-medium text-[var(--text-primary)] leading-snug">
                          {label}
                        </div>
                      </div>
                      <div className="text-right shrink-0 space-y-0.5">
                        <div
                          className={`num font-mono text-[13px] font-semibold ${
                            netAmt > 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : netAmt < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {netAmt > 0 ? '+' : ''}
                          {formatUSD(netAmt, true)}
                        </div>
                        <div className="num font-mono text-xs text-[var(--text-secondary)]">
                          Bal {formatUSD(row.closing_balance_usd, true)}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </SectionCard>

            {/* Right: Daily Inflows vs Outflows + Entity Reserve Cushion Ranking */}
            <div className="lg:col-span-5 flex flex-col gap-4 h-full">
              <SectionCard
                title="Daily Inflows vs. Outflows"
                badge={<StatusPill variant="neutral" label={fc.entity_code} />}
              >
                <div className="h-[200px] w-full min-w-0">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={inOutData} margin={{ top: 8, right: 4, left: -12, bottom: 0 }}>
                      <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.12} />
                      <XAxis dataKey="label" tickLine={false} axisLine={false} stroke="#94A3B8" fontSize={11} />
                      <YAxis
                        tickFormatter={(v) => `$${(v / 1e6).toFixed(1)}M`}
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
                          borderRadius: '8px',
                          fontSize: '12px',
                          color: 'var(--text-primary)',
                          fontFamily: 'JetBrains Mono, monospace',
                        }}
                        formatter={(val: any, name: string) => [
                          formatUSD(Number(val), true),
                          name === 'inflow' ? 'Inflow' : 'Outflow',
                        ]}
                      />
                      <Bar dataKey="inflow" fill="#059669" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                      <Bar dataKey="outflow" fill="#DC2626" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </SectionCard>

              <SectionCard
                className="flex-1"
                title="Entity Reserve Cushion Ranking"
                badge={<StatusPill variant="neutral" label="6 entities" />}
              >
                <div className="space-y-3">
                  {cushionRanking.map((item) => {
                    const pct = item.atRisk
                      ? 12
                      : Math.max(14, Math.min(100, Math.round((Math.max(0, item.headroom) / maxHeadroom) * 100)))
                    return (
                      <button
                        key={item.code}
                        type="button"
                        onClick={() => selectEntity(item.code)}
                        className="w-full text-left space-y-1 group"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-mono">
                          <span className="font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent)]">
                            {item.code}
                            {item.atRisk && (
                              <span className="ml-1.5 text-[11px] font-sans font-semibold text-rose-600 dark:text-rose-400">
                                {item.breachDay != null ? `Breach D${item.breachDay}` : 'Breach'}
                              </span>
                            )}
                          </span>
                          <span className={`num font-semibold ${item.atRisk ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                            {item.atRisk ? `-${formatUSD(item.reqGap, true)} gap` : `+${formatUSD(item.headroom, true)}`}
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${item.atRisk ? 'bg-[var(--state-block)]' : 'bg-[#1D4ED8] dark:bg-[#3B82F6]'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </button>
                    )
                  })}
                </div>
              </SectionCard>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
