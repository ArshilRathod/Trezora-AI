import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowLeftRight, Play } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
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
  ResponsiveDrawer,
  SectionCard,
  SmoothSlider,
  StatusPill,
} from '../components/ui'
import { formatMoney, formatUSD } from '../utils/format'

type StressMode = 'basket' | 'single_pair'

const LADDER_SHOCKS = [-10, -5, 0, 5, 8.15, 10, 15]

interface SensitivityChartProps {
  data: Array<{ shock: string; unhedged: number; hedged: number }>
  yDomain: [number, number]
  isBasket: boolean
  currency: string
}

const SensitivityLadderChart = React.memo<SensitivityChartProps>(
  ({ data, yDomain, isBasket, currency }) => (
    <div className="h-[240px] sm:h-[260px] lg:h-[275px] w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: -6, bottom: 0 }}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.12} />
          <XAxis dataKey="shock" tickLine={false} axisLine={false} stroke="#94A3B8" fontSize={11} />
          <YAxis
            domain={yDomain}
            tickFormatter={(v) => `${(v / 1e3).toFixed(0)}K`}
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
            formatter={(val: any, name: string) => [
              isBasket ? formatUSD(Number(val)) : formatMoney(Number(val), currency, 0),
              name === 'unhedged' ? 'Unhedged' : 'Effective (post-hedge)',
            ]}
          />
          <ReferenceLine y={0} stroke="#64748B" strokeOpacity={0.45} />
          <Bar dataKey="unhedged" fill="#DC2626" radius={[4, 4, 0, 0]} isAnimationActive={false} />
          <Bar dataKey="hedged" fill="#059669" radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
)
SensitivityLadderChart.displayName = 'SensitivityLadderChart'

interface FxRatesTableProps {
  usdQuotes: any[]
  exposures: any[]
  onStressPair: (ccy: string) => void
}

const FxRatesTable = React.memo<FxRatesTableProps>(({ usdQuotes, exposures, onStressPair }) => (
  <SectionCard
    className="flex-1"
    bodyClassName="justify-between"
    title="Spot & 30d Forward Rates"
    badge={<StatusPill variant="neutral" label={`${usdQuotes.length} pairs`} />}
    noPadding
  >
    <DataTableWrapper className="flex-1">
      <table className="w-full text-[13px]">
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60">
            <th className="py-2.5 px-4 font-semibold">Pair</th>
            <th className="py-2.5 px-3 font-semibold text-right">Spot</th>
            <th className="py-2.5 px-3 font-semibold text-right">30d Swap</th>
            <th className="py-2.5 px-3 font-semibold text-right">Exposure</th>
            <th className="py-2.5 px-4 font-semibold text-right">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border-subtle)]">
          {usdQuotes.map((q: any) => {
            const ccy = q.quote_currency
            const totalExp = exposures
              .filter((ex: any) => ex.exposure_currency === ccy)
              .reduce((acc: number, ex: any) => acc + Number(ex.usd_equivalent || 0), 0)
            const hedgeBps =
              ccy === 'SGD' ? '45 bps' : ccy === 'GBP' ? '65 bps' : ccy === 'EUR' ? '55 bps' : ccy === 'INR' ? '225 bps' : '15 bps'
            return (
              <tr key={q.pair} className="hover:bg-[var(--bg-subtle)]/40">
                <td className="py-3 px-4 font-mono font-semibold text-[var(--text-primary)] whitespace-nowrap">
                  {q.pair}
                </td>
                <td className="py-3 px-3 text-right num font-mono text-[var(--text-primary)] whitespace-nowrap">
                  {Number(q.rate).toFixed(4)}
                </td>
                <td className="py-3 px-3 text-right num font-mono text-[var(--text-secondary)] whitespace-nowrap">
                  {hedgeBps}
                </td>
                <td className="py-3 px-3 text-right num font-mono text-[var(--text-primary)] whitespace-nowrap">
                  {totalExp > 0 ? formatUSD(totalExp, true) : '—'}
                </td>
                <td className="py-3 px-4 text-right whitespace-nowrap">
                  <button
                    type="button"
                    onClick={() => onStressPair(ccy)}
                    className="min-h-[32px] px-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] text-xs font-medium text-[var(--text-primary)] transition-colors"
                  >
                    Stress
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </DataTableWrapper>
    <div className="px-4 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 flex items-center justify-between text-[11px] font-mono text-[var(--text-secondary)] shrink-0">
      <span>Synthetic Ref · USD Base</span>
      <span className="num text-[var(--text-primary)]">30d Forward Swap Curves</span>
    </div>
  </SectionCard>
))
FxRatesTable.displayName = 'FxRatesTable'

export const FXPage: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const [stressMode, setStressMode] = useState<StressMode>('basket')
  const [quoteCcy, setQuoteCcy] = useState('SGD')
  const [amount, setAmount] = useState(3500000)
  const [shockPct, setShockPct] = useState(8.15)
  const [hedgeRatio, setHedgeRatio] = useState(0)
  const [stressResult, setStressResult] = useState<any>(null)
  const [syncedKey, setSyncedKey] = useState<string>('')
  const [isSyncing, setIsSyncing] = useState(false)
  const [converterOpen, setConverterOpen] = useState(false)

  const abortRef = useRef<AbortController | null>(null)
  const reqIdRef = useRef(0)
  const timerRef = useRef<number | null>(null)

  const [convAmt, setConvAmt] = useState(1000000)
  const [convFrom, setConvFrom] = useState('USD')
  const [convTo, setConvTo] = useState('SGD')
  const [convRes, setConvRes] = useState<any>(null)

  const quotesQ = useQuery({
    queryKey: ['fx-quotes'],
    queryFn: async () => (await api.get('/fx/quotes')).data,
  })
  const exposuresQ = useQuery({
    queryKey: ['fx-exposures'],
    queryFn: async () => (await api.get('/fx/exposures')).data,
  })

  const usdQuotes = useMemo<any[]>(
    () => (quotesQ.data || []).filter((q: any) => q.base_currency === 'USD'),
    [quotesQ.data]
  )
  const exposures = useMemo<any[]>(() => exposuresQ.data || [], [exposuresQ.data])

  const rateFor = useCallback(
    (ccy: string) => {
      const found = usdQuotes.find((q) => q.quote_currency === ccy)
      if (found?.rate) return Number(found.rate)
      if (ccy === 'SGD') return 1.35
      if (ccy === 'GBP') return 0.79
      if (ccy === 'EUR') return 0.92
      if (ccy === 'INR') return 83.5
      if (ccy === 'AED') return 3.67
      return 1.0
    },
    [usdQuotes]
  )

  const runStressSync = useCallback(
    async (opts?: { mode?: StressMode; shock?: number; pair?: string; ratio?: number; amt?: number }) => {
      const m = opts?.mode ?? stressMode
      const sh = opts?.shock ?? shockPct
      const hr = opts?.ratio ?? hedgeRatio
      const qCcy = opts?.pair ?? quoteCcy
      const amtVal = opts?.amt ?? amount
      const mult = 1 + sh / 100

      if (abortRef.current) abortRef.current.abort()
      const controller = new AbortController()
      abortRef.current = controller
      const myReqId = ++reqIdRef.current
      setIsSyncing(true)

      try {
        const body =
          m === 'basket'
            ? {
                mode: 'basket',
                preset: 'active_funding_plan',
                hedge_ratio: hr,
                duration_days: 30,
                stress_rates: {
                  SGD: Number((1.35 * mult).toFixed(4)),
                  GBP: Number((0.79 * mult).toFixed(4)),
                },
              }
            : {
                base_currency: 'USD',
                quote_currency: qCcy,
                amount: amtVal,
                stress_rate: Number((rateFor(qCcy) * mult).toFixed(4)),
                hedge_ratio: hr,
                duration_days: 30,
              }

        const res = await api.post('/fx/stress-test', body, { signal: controller.signal })
        if (myReqId === reqIdRef.current) {
          setStressResult(res.data)
          setSyncedKey(`${m}|${sh}|${hr}|${qCcy}|${amtVal}`)
        }
      } catch (err: any) {
        if (err?.name === 'CanceledError' || err?.name === 'AbortError' || err?.code === 'ERR_CANCELED') return
      } finally {
        if (myReqId === reqIdRef.current) setIsSyncing(false)
      }
    },
    [stressMode, shockPct, hedgeRatio, quoteCcy, amount, rateFor]
  )

  const scheduleStressSync = useCallback(
    (opts?: { mode?: StressMode; shock?: number; pair?: string; ratio?: number; amt?: number }, immediate = false) => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
      if (immediate) {
        void runStressSync(opts)
        return
      }
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null
        void runStressSync(opts)
      }, 90)
    },
    [runStressSync]
  )

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      if (abortRef.current) abortRef.current.abort()
    }
  }, [])

  const convMut = useMutation({
    mutationFn: async () => {
      const cleanAmt = Number.isFinite(convAmt) && convAmt >= 0 ? convAmt : 0
      return (await api.post('/fx/convert', { amount: cleanAmt, from_currency: convFrom, to_currency: convTo })).data
    },
    onSuccess: (d) => setConvRes(d),
  })

  useEffect(() => {
    if (!stressResult) {
      void runStressSync({ mode: 'basket', shock: 8.15, ratio: 0 })
    }
    if (!convRes && !convMut.isPending) {
      convMut.mutate()
    }
  }, [])

  const applyPreset = useCallback(
    (mode: StressMode, shock: number, pair = 'SGD') => {
      setStressMode(mode)
      setShockPct(shock)
      setQuoteCcy(pair)
      scheduleStressSync({ mode, shock, pair }, true)
    },
    [scheduleStressSync]
  )

  const handleStressPair = useCallback(
    (ccy: string) => applyPreset('single_pair', 8.15, ccy),
    [applyPreset]
  )

  const isBasket = stressMode === 'basket'
  const activeCurrency = isBasket ? 'USD' : quoteCcy

  // Layer A: Instant 0ms local visual calculation matching deterministic server math
  const liveCalc = useMemo(() => {
    const notional = isBasket ? 3_500_000 : amount
    const baseSpot = rateFor(quoteCcy)
    const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100
    const round4 = (n: number) => Math.round((n + Number.EPSILON) * 10000) / 10000
    const impactAtShock = (shPct: number) => {
      const m = 1 + shPct / 100
      if (isBasket) {
        const sgRate = round4(1.35 * m)
        const sgDiff = round2(2_000_000 * sgRate) - round2(2_000_000 * 1.35)
        const sgPnl = round2(sgDiff / 1.35)
        const gbRate = round4(0.79 * m)
        const gbDiff = round2(1_500_000 * gbRate) - round2(1_500_000 * 0.79)
        const gbPnl = round2(gbDiff / 0.79)
        return round2(sgPnl + gbPnl)
      }
      const sRate = round4(baseSpot * m)
      return round2(round2(notional * sRate) - round2(notional * baseSpot))
    }

    const activeUnhedged = impactAtShock(shockPct)
    const activeHedged = Math.round(activeUnhedged * (1 - hedgeRatio) * 100) / 100
    const ladder = LADDER_SHOCKS.map((sh) => {
      const un = impactAtShock(sh)
      return {
        shock: `${sh >= 0 ? '+' : ''}${sh}%`,
        unhedged: un,
        hedged: Math.round(un * (1 - hedgeRatio) * 100) / 100,
      }
    })

    const currentKey = `${stressMode}|${shockPct}|${hedgeRatio}|${quoteCcy}|${amount}`
    const serverMatchesCurrent =
      stressResult && syncedKey === currentKey && (stressResult.mode === 'basket') === isBasket && !isSyncing
    const absMax = Math.max(
      isBasket ? 600_000 : Math.max(100_000, Math.abs(notional * baseSpot * 0.16)),
      ...ladder.map((r) => Math.max(Math.abs(r.unhedged), Math.abs(r.hedged)))
    )
    const stepSize = isBasket ? 200_000 : Math.pow(10, Math.max(4, Math.floor(Math.log10(absMax)) - 1)) * 2
    const bound = Math.ceil(absMax / stepSize) * stepSize

    return {
      ladder,
      yDomain: [-bound, bound] as [number, number],
      activeUnhedged: serverMatchesCurrent
        ? isBasket
          ? Number(stressResult.unhedged_pnl_impact_usd ?? activeUnhedged)
          : Number(stressResult.absolute_difference ?? activeUnhedged)
        : activeUnhedged,
      activeHedged: serverMatchesCurrent
        ? isBasket
          ? Number(stressResult.effective_pnl_impact_usd ?? activeHedged)
          : Number(stressResult.effective_pnl_impact ?? activeHedged)
        : activeHedged,
    }
  }, [isBasket, stressMode, amount, quoteCcy, rateFor, shockPct, hedgeRatio, stressResult, syncedKey, isSyncing])

  if (quotesQ.isLoading) return <LoadingState label="Loading FX rates..." />

  const unhedgedHeadline = isBasket
    ? `${liveCalc.activeUnhedged >= 0 ? '+' : ''}${formatUSD(liveCalc.activeUnhedged)}`
    : `${liveCalc.activeUnhedged >= 0 ? '+' : ''}${formatMoney(liveCalc.activeUnhedged, activeCurrency, 0)}`

  const hedgedHeadline = isBasket
    ? `${liveCalc.activeHedged >= 0 ? '+' : ''}${formatUSD(liveCalc.activeHedged)}`
    : `${liveCalc.activeHedged >= 0 ? '+' : ''}${formatMoney(liveCalc.activeHedged, activeCurrency, 0)}`

  const unhedgedSub = isBasket
    ? `${shockPct >= 0 ? '+' : ''}${shockPct.toFixed(2)}% basket`
    : `${shockPct >= 0 ? '+' : ''}${shockPct.toFixed(2)}% spot`

  return (
    <div className="space-y-4 sm:space-y-5">
      {!embedded && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="font-display text-lg font-semibold text-[var(--text-primary)]">
            FX & Stress Testing
          </h1>
          <button
            type="button"
            onClick={() => setConverterOpen(true)}
            className="min-h-[42px] px-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 shadow-card transition-colors"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Converter Drawer</span>
          </button>
        </div>
      )}

      {/* Top 4 FX Telemetry KPI Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <KpiTile
          label={isBasket ? 'Active Basket' : 'Single Exposure'}
          value={
            isBasket
              ? formatUSD(Number(stressResult?.total_notional_usd ?? 3_500_000), true)
              : formatUSD(amount, true)
          }
          delta={
            isBasket
              ? (() => {
                  const legs: any[] = Array.isArray(stressResult?.legs) ? stressResult.legs : []
                  const total = Number(stressResult?.total_notional_usd ?? 0)
                  if (legs.length > 0 && total > 0) {
                    return legs
                      .map((l) => `${Math.round((Number(l.amount_usd || 0) / total) * 100)}% ${l.currency}`)
                      .join(' · ')
                  }
                  return '57% SGD · 43% GBP'
                })()
              : `USD/${quoteCcy} spot sim`
          }
          deltaTone="neutral"
        />
        <KpiTile
          label="Hedge Coverage"
          value={`${Math.round(hedgeRatio * 100)}%`}
          delta={hedgeRatio === 0 ? 'Unhedged stress sim' : hedgeRatio === 1 ? '100% forward locked' : 'Partial hedge'}
          deltaTone={hedgeRatio === 0 ? 'warn' : 'pass'}
        />
        <KpiTile
          label="30d Swap Cost"
          value={
            isBasket
              ? formatUSD(
                  Number(
                    stressResult?.total_fx_hedge_cost_usd ??
                      stressResult?.hedge_cost_usd ??
                      stressResult?.total_hedge_cost_usd ??
                      1541.1
                  )
                )
              : stressResult?.fx_hedge_cost_usd != null
                ? formatUSD(Number(stressResult.fx_hedge_cost_usd))
                : 'Spot Pair'
          }
          delta={
            isBasket
              ? '45 bps SG · 65 bps UK'
              : `USD/${quoteCcy} base ${rateFor(quoteCcy).toFixed(4)}`
          }
          deltaTone="neutral"
        />
        <KpiTile
          label="Unhedged Stress VaR"
          value={unhedgedHeadline}
          delta={unhedgedSub || '+8.15% shock'}
          deltaTone="block"
        />
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
        {/* Left: Interactive FX Stress Simulator */}
        <SectionCard
          className="lg:col-span-5 h-full"
          bodyClassName="justify-between gap-4"
          title="FX Stress Simulator"
          badge={<InfoTooltip content="Simulates unhedged spot shock vs 100% locked 30-day FX forward/swap hedge using synthetic reference rates." />}
          action={
            embedded ? (
              <button
                type="button"
                onClick={() => setConverterOpen(true)}
                className="min-h-[34px] px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>Converter</span>
              </button>
            ) : undefined
          }
        >
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => applyPreset('basket', 8.15)}
                className={`min-h-[38px] px-3 rounded-lg border text-xs font-semibold transition-colors ${
                  stressMode === 'basket'
                    ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                    : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                Active Plan ($2M SG + $1.5M UK)
              </button>
              <button
                type="button"
                onClick={() => applyPreset('single_pair', 8.15, 'SGD')}
                className={`min-h-[38px] px-3 rounded-lg border text-xs font-semibold transition-colors ${
                  stressMode === 'single_pair'
                    ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                    : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                USD/SGD (+8.15%)
              </button>
            </div>

            {stressMode === 'single_pair' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    Pair
                  </label>
                  <select
                    value={quoteCcy}
                    onChange={(e) => {
                      const next = e.target.value
                      setQuoteCcy(next)
                      scheduleStressSync({ pair: next }, true)
                    }}
                    className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs font-mono text-[var(--text-primary)]"
                  >
                    {['SGD', 'GBP', 'EUR', 'INR', 'AED'].map((c) => (
                      <option key={c} value={c}>USD/{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1">
                    Exposure (USD)
                  </label>
                  <input
                    type="number"
                    step={100000}
                    value={amount}
                    onChange={(e) => {
                      const next = Number(e.target.value)
                      setAmount(next)
                      scheduleStressSync({ amt: next })
                    }}
                    className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs num font-mono text-[var(--text-primary)]"
                  />
                </div>
              </div>
            )}

            <SmoothSlider
              label="Spot Shock"
              ariaLabel="FX spot shock percentage"
              value={shockPct}
              min={-15}
              max={15}
              step={0.25}
              formattedValue={`${shockPct >= 0 ? '+' : ''}${shockPct.toFixed(2)}%`}
              minLabel="-15%"
              maxLabel="+15%"
              accentColor="#D97706"
              glowColor="rgba(217, 119, 6, 0.2)"
              valueClassName="text-amber-700 dark:text-amber-300"
              onChange={(v) => {
                setShockPct(v)
                scheduleStressSync({ shock: v })
              }}
              onCommit={(v) => scheduleStressSync({ shock: v }, true)}
            />

            <SmoothSlider
              label="Hedge Ratio"
              ariaLabel="FX hedge ratio"
              value={hedgeRatio}
              min={0}
              max={1}
              step={0.05}
              formattedValue={`${Math.round(hedgeRatio * 100)}%`}
              minLabel="0% Open"
              maxLabel="100% Locked"
              accentColor="#059669"
              glowColor="rgba(5, 150, 105, 0.2)"
              valueClassName="text-emerald-700 dark:text-emerald-300"
              onChange={(v) => {
                setHedgeRatio(v)
                scheduleStressSync({ ratio: v })
              }}
              onCommit={(v) => scheduleStressSync({ ratio: v }, true)}
            />

            <button
              type="button"
              onClick={() => scheduleStressSync(undefined, true)}
              className="w-full min-h-[44px] rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Run Stress Test</span>
            </button>
          </div>

          {/* Live Basket Exposure & Stressed Rate Readout */}
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3.5 space-y-3">
            <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
              <span>{stressMode === 'basket' ? 'Active Basket Weights' : 'Simulated Exposure'}</span>
              <span>Spot → Stressed</span>
            </div>
            {(stressMode === 'basket'
              ? [
                  { pair: 'USD/SGD', leg: 'IC_SG · 45 bps', amt: '$2.0M', pct: 57, base: rateFor('SGD'), color: 'bg-[#1D4ED8] dark:bg-[#3B82F6]' },
                  { pair: 'USD/GBP', leg: 'IC_UK · 65 bps', amt: '$1.5M', pct: 43, base: rateFor('GBP'), color: 'bg-emerald-500' },
                ]
              : [
                  { pair: `USD/${quoteCcy}`, leg: 'Single Pair', amt: formatUSD(amount, true), pct: 100, base: rateFor(quoteCcy), color: 'bg-[#1D4ED8] dark:bg-[#3B82F6]' },
                ]
            ).map((row) => {
              const stressed = row.base * (1 + shockPct / 100)
              return (
                <div key={row.pair} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs font-mono">
                    <div className="min-w-0 truncate">
                      <span className="font-semibold text-[var(--text-primary)]">{row.pair}</span>
                      <span className="ml-1.5 text-[var(--text-muted)]">{row.amt}</span>
                    </div>
                    <span className="num text-[var(--text-secondary)] shrink-0">
                      {row.base.toFixed(4)} → <strong className="text-[var(--text-primary)]">{stressed.toFixed(4)}</strong>
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[var(--bg-surface)] overflow-hidden">
                    <div className={`h-full rounded-full ${row.color}`} style={{ width: `${row.pct}%` }} />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-[var(--text-muted)]">
                    <span>{row.leg}</span>
                    <span>{row.pct}% share</span>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="space-y-2.5 pt-4 border-t border-[var(--border-subtle)]">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-rose-500/25 bg-rose-500/5 p-3 space-y-1 min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                  Unhedged P&L
                </div>
                <div className="num font-mono font-bold text-base sm:text-lg text-rose-700 dark:text-rose-300 truncate">
                  {unhedgedHeadline}
                </div>
                <div className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                  {unhedgedSub || 'Open spot risk'}
                </div>
              </div>

              <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3 space-y-1 min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                  {Math.round(hedgeRatio * 100)}% Hedged P&L
                </div>
                <div className="num font-mono font-bold text-base sm:text-lg text-emerald-700 dark:text-emerald-300 truncate">
                  {hedgedHeadline}
                </div>
                <div className="text-[11px] font-mono text-[var(--text-muted)] truncate">
                  {hedgeRatio === 1 ? 'Locked via forward' : `${Math.round((1 - hedgeRatio) * 100)}% open spot`}
                </div>
              </div>
            </div>
          </div>
        </SectionCard>

        {/* Right: Sensitivity Ladder + Spot & Exposure Table */}
        <div className="lg:col-span-7 flex flex-col gap-4 h-full">
          <SectionCard
            title="Sensitivity Ladder"
            badge={<StatusPill variant="neutral" label={isBasket ? 'Active Basket' : `USD/${quoteCcy}`} />}
            action={
              <div className="flex items-center gap-3 text-[11px] font-medium text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-2 h-2 rounded-sm bg-[#DC2626]" />
                  Unhedged
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-2 h-2 rounded-sm bg-[#059669]" />
                  Effective ({Math.round(hedgeRatio * 100)}% hedged)
                </span>
              </div>
            }
          >
            <SensitivityLadderChart
              data={liveCalc.ladder}
              yDomain={liveCalc.yDomain}
              isBasket={isBasket}
              currency={activeCurrency}
            />
          </SectionCard>

          <FxRatesTable
            usdQuotes={usdQuotes}
            exposures={exposures}
            onStressPair={handleStressPair}
          />
        </div>
      </div>

      {/* Bottom Full-Width Quick Currency Converter Card */}
      <SectionCard
        title="Quick Currency Converter"
        badge={<StatusPill variant="info" label="Live Spot Reference" />}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
          <div className="lg:col-span-3">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1">
              Amount
            </label>
            <input
              type="number"
              min={0}
              step="any"
              value={convAmt}
              onChange={(e) => {
                const v = Number(e.target.value)
                setConvAmt(Number.isFinite(v) && v >= 0 ? v : 0)
              }}
              className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm num font-mono text-[var(--text-primary)]"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1">
              From
            </label>
            <select
              value={convFrom}
              onChange={(e) => setConvFrom(e.target.value)}
              className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs font-mono text-[var(--text-primary)]"
            >
              {['USD', 'SGD', 'GBP', 'EUR', 'INR', 'AED'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1">
              To
            </label>
            <select
              value={convTo}
              onChange={(e) => setConvTo(e.target.value)}
              className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs font-mono text-[var(--text-primary)]"
            >
              {['SGD', 'USD', 'GBP', 'EUR', 'INR', 'AED'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-2">
            <button
              type="button"
              onClick={() => convMut.mutate()}
              disabled={convMut.isPending || !Number.isFinite(convAmt) || convAmt <= 0}
              className="w-full min-h-[42px] rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-60"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>Convert</span>
            </button>
          </div>
          <div className="sm:col-span-2 lg:col-span-3 rounded-lg border border-blue-500/25 bg-[var(--accent-soft)] px-4 min-h-[42px] flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono text-[var(--text-secondary)]">
              {convRes ? `1=${Number(convRes.rate).toFixed(4)}` : 'Output'}
            </span>
            <span className="num font-mono font-bold text-sm sm:text-base text-[var(--text-primary)]">
              {convRes ? formatMoney(convRes.converted_amount, convRes.to_currency) : '—'}
            </span>
          </div>
        </div>
      </SectionCard>

      {/* Quick Currency Converter Drawer */}
      <ResponsiveDrawer
        open={converterOpen}
        onClose={() => setConverterOpen(false)}
        title="Quick Currency Converter"
        subtitle="Synthetic spot reference rates"
      >
        <div className="space-y-4">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
              Amount
            </label>
            <input
              type="number"
              min={0}
              step="any"
              value={convAmt}
              onChange={(e) => {
                const v = Number(e.target.value)
                setConvAmt(Number.isFinite(v) && v >= 0 ? v : 0)
              }}
              className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm num font-mono text-[var(--text-primary)]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                From
              </label>
              <select
                value={convFrom}
                onChange={(e) => setConvFrom(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs font-mono text-[var(--text-primary)]"
              >
                {['USD', 'SGD', 'GBP', 'EUR', 'INR', 'AED'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                To
              </label>
              <select
                value={convTo}
                onChange={(e) => setConvTo(e.target.value)}
                className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs font-mono text-[var(--text-primary)]"
              >
                {['SGD', 'USD', 'GBP', 'EUR', 'INR', 'AED'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          </div>
          <button
            type="button"
            onClick={() => convMut.mutate()}
            disabled={convMut.isPending}
            className="w-full min-h-[44px] rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            <ArrowLeftRight className="w-4 h-4" />
            <span>Convert</span>
          </button>
          {convRes && (
            <div className="rounded-xl border border-blue-500/25 bg-[var(--accent-soft)] p-4 text-center space-y-1">
              <div className="text-[11px] font-mono text-[var(--text-muted)]">
                1 {convRes.from_currency} = {Number(convRes.rate).toFixed(4)} {convRes.to_currency}
              </div>
              <div className="num font-mono font-bold text-xl text-[var(--text-primary)]">
                {formatMoney(convRes.converted_amount, convRes.to_currency)}
              </div>
            </div>
          )}
        </div>
      </ResponsiveDrawer>
    </div>
  )
}
