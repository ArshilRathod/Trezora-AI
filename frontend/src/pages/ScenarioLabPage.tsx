import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { History, Play, RotateCcw, Save } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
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
  ResponsiveDrawer,
  SectionCard,
  SmoothSlider,
  StatusPill,
} from '../components/ui'
import { formatDateTime, formatUSD } from '../utils/format'

interface ScenarioChartProps {
  data: Array<{ source: string; Baseline: number; Simulated: number }>
  minReserve: number
  yDomain: [number, number]
}

const ScenarioAllocationChart = React.memo<ScenarioChartProps>(
  ({ data, minReserve, yDomain }) => (
    <div className="flex-1 min-h-[260px] w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 12, left: -4, bottom: 0 }}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.12} />
          <XAxis dataKey="source" tickLine={false} axisLine={false} stroke="#94A3B8" fontSize={11} />
          <YAxis
            domain={yDomain}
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
            formatter={(val: any) => formatUSD(Number(val))}
          />
          <Legend wrapperStyle={{ fontSize: '11px' }} />
          <ReferenceLine
            y={minReserve}
            stroke="#D97706"
            strokeDasharray="5 5"
            strokeWidth={1.75}
            label={{
              value: `Reserve ${formatUSD(minReserve, true)}`,
              position: 'insideTopRight',
              fill: '#D97706',
              fontSize: 10,
              fontFamily: 'JetBrains Mono, monospace',
            }}
          />
          <Bar dataKey="Baseline" fill="#94A3B8" radius={[4, 4, 0, 0]} isAnimationActive={false} />
          <Bar dataKey="Simulated" fill="#1D4ED8" radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
)
ScenarioAllocationChart.displayName = 'ScenarioAllocationChart'

interface PresetConfig {
  id: string
  label: string
  name: string
  sgLimit: number
  ukLimit: number
  bankRatePct: number
  paymentDelayDays: number
  minReserve: number
  fxStress: number
}

const PRESETS: PresetConfig[] = [
  {
    id: 'delay',
    label: 'Supplier Deferral',
    name: 'Supplier Deferral (+10d)',
    sgLimit: 2000000,
    ukLimit: 2000000,
    bankRatePct: 7.0,
    paymentDelayDays: 10,
    minReserve: 1000000,
    fxStress: 1.35,
  },
  {
    id: 'rate',
    label: 'Rate Hike +100bps',
    name: 'Bank Rate Hike (8.0%)',
    sgLimit: 2000000,
    ukLimit: 2000000,
    bankRatePct: 8.0,
    paymentDelayDays: 0,
    minReserve: 1000000,
    fxStress: 1.35,
  },
  {
    id: 'fx',
    label: 'FX Shock +10%',
    name: 'USD/SGD FX Shock (+10%)',
    sgLimit: 2000000,
    ukLimit: 2000000,
    bankRatePct: 7.0,
    paymentDelayDays: 0,
    minReserve: 1000000,
    fxStress: 1.49,
  },
  {
    id: 'reserve',
    label: 'Higher US Reserve',
    name: 'Higher US Reserve ($1.5M)',
    sgLimit: 2000000,
    ukLimit: 2000000,
    bankRatePct: 7.0,
    paymentDelayDays: 0,
    minReserve: 1500000,
    fxStress: 1.35,
  },
  {
    id: 'ic_cut',
    label: 'IC Cut ($1M)',
    name: 'SG IC Halved ($1M)',
    sgLimit: 1000000,
    ukLimit: 2000000,
    bankRatePct: 7.0,
    paymentDelayDays: 0,
    minReserve: 1000000,
    fxStress: 1.35,
  },
]

export const ScenarioLabPage: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const qc = useQueryClient()

  const [name, setName] = useState(PRESETS[4].name)
  const [sgLimit, setSgLimit] = useState(1000000)
  const [ukLimit, setUkLimit] = useState(2000000)
  const [cashFlowDelta, setCashFlowDelta] = useState(0)
  const [bankRatePct, setBankRatePct] = useState(7.0)
  const [paymentDelayDays, setPaymentDelayDays] = useState(0)
  const [minReserve, setMinReserve] = useState(1000000)
  const [fxStress, setFxStress] = useState(1.35)
  const [activePreset, setActivePreset] = useState('ic_cut')
  const [result, setResult] = useState<any>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [isSyncing, setIsSyncing] = useState(false)
  const [savedOpen, setSavedOpen] = useState(false)
  const [savedToast, setSavedToast] = useState(false)

  const abortRef = useRef<AbortController | null>(null)
  const reqIdRef = useRef(0)
  const timerRef = useRef<number | null>(null)

  const savedQ = useQuery({
    queryKey: ['scenarios'],
    queryFn: async () => (await api.get('/scenarios')).data,
  })

  type SimParams = {
    name?: string
    sgLimit?: number
    ukLimit?: number
    cashFlowDelta?: number
    bankRatePct?: number
    paymentDelayDays?: number
    minReserve?: number
    fxStress?: number
  }

  const runScenarioSync = useCallback(
    async (save: boolean, overrides?: SimParams) => {
      const o = overrides || {}
      const effName = o.name ?? name
      const effSg = o.sgLimit ?? sgLimit
      const effUk = o.ukLimit ?? ukLimit
      const effDelta = o.cashFlowDelta ?? cashFlowDelta
      const effRate = o.bankRatePct ?? bankRatePct
      const effDelay = o.paymentDelayDays ?? paymentDelayDays
      const effReserve = o.minReserve ?? minReserve
      const effFx = o.fxStress ?? fxStress

      if (!save && abortRef.current) abortRef.current.abort()
      const controller = new AbortController()
      if (!save) abortRef.current = controller
      const myReqId = ++reqIdRef.current
      if (save) setIsSaving(true)
      else setIsSyncing(true)

      try {
        const res = await api.post(
          '/scenarios/run',
          {
            name: effName,
            description: `SG ${formatUSD(effSg, true)} | Bank ${effRate}% | Delay ${effDelay}d`,
            entity_code: 'US',
            duration_days: 30,
            min_reserve_usd: effReserve,
            cash_flow_delta_usd: effDelta,
            payment_delay_days: effDelay,
            source_limits: { IC_SG: effSg, IC_UK: effUk },
            source_rates: { EXT_BANK: effRate / 100 },
            fx_stress_rate: effFx,
            save,
          },
          save ? undefined : { signal: controller.signal }
        )
        if (save || myReqId === reqIdRef.current) {
          setResult(res.data)
        }
        if (save) {
          setSavedToast(true)
          setTimeout(() => setSavedToast(false), 2500)
          qc.invalidateQueries({ queryKey: ['scenarios'] })
        }
      } catch (err: any) {
        if (err?.name === 'CanceledError' || err?.name === 'AbortError' || err?.code === 'ERR_CANCELED') return
      } finally {
        if (save) setIsSaving(false)
        else if (myReqId === reqIdRef.current) setIsSyncing(false)
      }
    },
    [name, sgLimit, ukLimit, cashFlowDelta, bankRatePct, paymentDelayDays, minReserve, fxStress, qc]
  )

  const scheduleSync = useCallback(
    (overrides?: SimParams, immediate = false) => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current)
        timerRef.current = null
      }
      if (immediate) {
        void runScenarioSync(false, overrides)
        return
      }
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null
        void runScenarioSync(false, overrides)
      }, 90)
    },
    [runScenarioSync]
  )

  useEffect(() => {
    void runScenarioSync(false)
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      if (abortRef.current) abortRef.current.abort()
    }
  }, [])

  const applyPreset = (p: PresetConfig) => {
    setActivePreset(p.id)
    setName(p.name)
    setSgLimit(p.sgLimit)
    setUkLimit(p.ukLimit)
    setCashFlowDelta(0)
    setBankRatePct(p.bankRatePct)
    setPaymentDelayDays(p.paymentDelayDays)
    setMinReserve(p.minReserve)
    setFxStress(p.fxStress)
    scheduleSync({ ...p, cashFlowDelta: 0 }, true)
  }

  const resetControls = () => {
    const base = {
      name: 'Baseline',
      sgLimit: 2000000,
      ukLimit: 2000000,
      cashFlowDelta: 0,
      bankRatePct: 7.0,
      paymentDelayDays: 0,
      minReserve: 1000000,
      fxStress: 1.35,
    }
    setActivePreset('')
    setName(base.name)
    setSgLimit(base.sgLimit)
    setUkLimit(base.ukLimit)
    setCashFlowDelta(0)
    setBankRatePct(base.bankRatePct)
    setPaymentDelayDays(base.paymentDelayDays)
    setMinReserve(base.minReserve)
    setFxStress(base.fxStress)
    scheduleSync(base, true)
  }

  // Layer A: Instant 0ms local visual preview while dragging sliders
  const livePreview = useMemo(() => {
    const baseReqVal = Number(result?.baseline?.forecast?.required_funding_usd ?? 3_500_000)
    const baseCostVal = Number(result?.baseline?.optimization?.total_cost_usd ?? 16_613.02)
    const baseSaveVal = Number(result?.baseline?.optimization?.savings_usd ?? 5_273.97)
    const baseAllocs: any[] = result?.baseline?.optimization?.allocations || [
      { source_code: 'IC_SG', allocated_amount_usd: 2_000_000 },
      { source_code: 'IC_UK', allocated_amount_usd: 1_500_000 },
    ]

    if (!isSyncing && result?.modified) {
      const modAllocs: any[] = result.modified.optimization?.allocations || []
      const codes = Array.from(
        new Set([...baseAllocs.map((a) => a.source_code), ...modAllocs.map((a) => a.source_code)])
      )
      return {
        baseReq: baseReqVal,
        modReq: Number(result.modified.forecast?.required_funding_usd ?? baseReqVal),
        baseCost: baseCostVal,
        modCost: Number(result.modified.optimization?.total_cost_usd ?? baseCostVal),
        baseSave: baseSaveVal,
        modSave: Number(result.modified.optimization?.savings_usd ?? baseSaveVal),
        chart: codes.map((code) => ({
          source: code,
          Baseline: baseAllocs.find((a) => a.source_code === code)?.allocated_amount_usd ?? 0,
          Simulated: modAllocs.find((a) => a.source_code === code)?.allocated_amount_usd ?? 0,
        })),
      }
    }

    // Deterministic Layer A preview matching backend US Day 3 supplier outflow shift + reserve math
    const d3Offset = Math.max(0, Math.min(30, 3 + Math.trunc(paymentDelayDays)))
    const shiftedOutflowInWindow = d3Offset <= 30 ? -4_000_000 + cashFlowDelta : 0
    const cumulativeMin = Math.min(
      5_500_000,
      5_500_000 + (d3Offset <= 7 ? shiftedOutflowInWindow : 0) - 4_000_000,
      5_500_000 + shiftedOutflowInWindow - 4_000_000
    )
    const estReq = Math.max(0, Math.round(minReserve - cumulativeMin))
    const drawSg = Math.min(sgLimit, estReq)
    const drawUk = Math.min(ukLimit, Math.max(0, estReq - drawSg))
    const drawBank = Math.max(0, estReq - drawSg - drawUk)
    const sgCost = drawSg * (0.03 * (30 / 365) + 0.0015)
    const ukCost = drawUk * (0.04 * (30 / 365) + 0.0025)
    const bankCost = drawBank * ((bankRatePct / 100) * (30 / 365) + 0.0005)
    const estCost = Math.round((sgCost + ukCost + bankCost) * 100) / 100
    const allBankCost = Math.round(estReq * ((bankRatePct / 100) * (30 / 365) + 0.0005) * 100) / 100
    const estSave = Math.round((allBankCost - estCost) * 100) / 100

    const simMap: Record<string, number> = { IC_SG: drawSg, IC_UK: drawUk, EXT_BANK: drawBank }
    const codes = ['IC_SG', 'IC_UK', ...(drawBank > 0 || baseAllocs.some((a) => a.source_code === 'EXT_BANK') ? ['EXT_BANK'] : [])]

    return {
      baseReq: baseReqVal,
      modReq: estReq,
      baseCost: baseCostVal,
      modCost: estCost,
      baseSave: baseSaveVal,
      modSave: estSave,
      chart: codes.map((code) => ({
        source: code,
        Baseline: baseAllocs.find((a) => a.source_code === code)?.allocated_amount_usd ?? 0,
        Simulated: simMap[code] ?? 0,
      })),
    }
  }, [result, isSyncing, minReserve, cashFlowDelta, paymentDelayDays, sgLimit, ukLimit, bankRatePct])

  // Stabilized Y-axis domain so bars & Min Reserve ReferenceLine glide without vertical shake
  const stableYDomain = useMemo<[number, number]>(() => {
    const maxVal = Math.max(
      3_500_000,
      minReserve,
      ...livePreview.chart.map((d) => Math.max(d.Baseline, d.Simulated))
    )
    const top = Math.ceil(maxVal / 1_000_000) * 1_000_000
    return [0, Math.max(4_000_000, top)]
  }, [livePreview.chart, minReserve])

  const reqDelta = livePreview.modReq - livePreview.baseReq
  const costDelta = livePreview.modCost - livePreview.baseCost
  const saveDelta = livePreview.modSave - livePreview.baseSave

  const deferredComparisonRows = useDeferredValue(
    useMemo(
      () => [
        { label: 'Funding Gap', base: formatUSD(livePreview.baseReq, true), sim: formatUSD(livePreview.modReq, true), delta: reqDelta, fmt: (v: number) => `${v >= 0 ? '+' : ''}${formatUSD(v, true)}`, badUp: true },
        { label: 'All-In Cost', base: formatUSD(livePreview.baseCost), sim: formatUSD(livePreview.modCost), delta: costDelta, fmt: (v: number) => `${v >= 0 ? '+' : ''}${formatUSD(v)}`, badUp: true },
        { label: 'Savings vs Bank', base: formatUSD(livePreview.baseSave), sim: formatUSD(livePreview.modSave), delta: saveDelta, fmt: (v: number) => `${v >= 0 ? '+' : ''}${formatUSD(v)}`, badUp: false },
      ],
      [livePreview, reqDelta, costDelta, saveDelta]
    )
  )

  const savedRuns: any[] = Array.isArray(savedQ.data) ? savedQ.data : []

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Compact Header Action Bar (no duplicate H1 when embedded) */}
      <div className={`flex flex-wrap items-center gap-2 ${embedded ? 'justify-end' : 'justify-between'}`}>
        {!embedded && (
          <h1 className="font-display text-lg font-semibold text-[var(--text-primary)]">
            Scenario Lab
          </h1>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {savedToast && <StatusPill variant="pass" label="Saved" dot />}
          <button
            type="button"
            onClick={() => setSavedOpen(true)}
            className="min-h-[42px] sm:min-h-[38px] px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors"
          >
            <History className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            <span>Saved ({savedRuns.length})</span>
          </button>
          <button
            type="button"
            onClick={() => void runScenarioSync(true)}
            disabled={isSaving}
            className="min-h-[42px] sm:min-h-[38px] px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            <span>{isSaving ? 'Saving…' : 'Save Run'}</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
        {/* Left: What-If Controls */}
        <SectionCard
          className="lg:col-span-5 h-full"
          bodyClassName="justify-between gap-4"
          title="What-If Controls"
          badge={<InfoTooltip content="Adjust assumptions and re-run the deterministic optimizer to compare funding cost and allocation against baseline." />}
        >
          <div className="space-y-4">
            {/* 1-Tap Presets */}
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className={`min-h-[38px] px-3 rounded-lg border text-xs font-medium whitespace-nowrap transition-colors ${
                    activePreset === p.id
                      ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                      : 'bg-[var(--bg-canvas)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <label className="block space-y-1">
              <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                Scenario Name
              </span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[38px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs text-[var(--text-primary)]"
              />
            </label>

            <SmoothSlider
              label="US Min Reserve"
              ariaLabel="US minimum reserve"
              value={minReserve}
              min={0}
              max={3000000}
              step={50000}
              formattedValue={formatUSD(minReserve, true)}
              minLabel="$0"
              maxLabel="$3.0M"
              accentColor="#D97706"
              glowColor="rgba(217, 119, 6, 0.2)"
              valueClassName="text-amber-700 dark:text-amber-300"
              onChange={(v) => {
                setMinReserve(v)
                scheduleSync({ minReserve: v })
              }}
              onCommit={(v) => scheduleSync({ minReserve: v }, true)}
            />

            <SmoothSlider
              label="Payment Shift (D3)"
              ariaLabel="Day 3 supplier payment timing shift"
              value={paymentDelayDays}
              min={-5}
              max={20}
              step={1}
              formattedValue={`${paymentDelayDays}d`}
              minLabel="-5d"
              maxLabel="+20d"
              onChange={(v) => {
                setPaymentDelayDays(v)
                scheduleSync({ paymentDelayDays: v })
              }}
              onCommit={(v) => scheduleSync({ paymentDelayDays: v }, true)}
            />

            <SmoothSlider
              label="Cash Flow Shift"
              ariaLabel="Cash flow shift USD"
              value={cashFlowDelta}
              min={-1500000}
              max={1500000}
              step={50000}
              formattedValue={`${cashFlowDelta >= 0 ? '+' : ''}${formatUSD(cashFlowDelta, true)}`}
              minLabel="-$1.5M"
              maxLabel="+$1.5M"
              onChange={(v) => {
                setCashFlowDelta(v)
                scheduleSync({ cashFlowDelta: v })
              }}
              onCommit={(v) => scheduleSync({ cashFlowDelta: v }, true)}
            />

            <SmoothSlider
              label="Singapore IC Cap"
              ariaLabel="Singapore intercompany cap"
              value={sgLimit}
              min={0}
              max={3000000}
              step={50000}
              formattedValue={formatUSD(sgLimit, true)}
              minLabel="$0"
              maxLabel="$3.0M"
              onChange={(v) => {
                setSgLimit(v)
                scheduleSync({ sgLimit: v })
              }}
              onCommit={(v) => scheduleSync({ sgLimit: v }, true)}
            />

            <SmoothSlider
              label="UK IC Cap"
              ariaLabel="UK intercompany cap"
              value={ukLimit}
              min={0}
              max={3000000}
              step={50000}
              formattedValue={formatUSD(ukLimit, true)}
              minLabel="$0"
              maxLabel="$3.0M"
              onChange={(v) => {
                setUkLimit(v)
                scheduleSync({ ukLimit: v })
              }}
              onCommit={(v) => scheduleSync({ ukLimit: v }, true)}
            />

            <SmoothSlider
              label="External Bank APR"
              ariaLabel="External bank APR"
              value={bankRatePct}
              min={4}
              max={12}
              step={0.05}
              formattedValue={`${bankRatePct.toFixed(2)}%`}
              minLabel="4.00%"
              maxLabel="12.00%"
              onChange={(v) => {
                setBankRatePct(v)
                scheduleSync({ bankRatePct: v })
              }}
              onCommit={(v) => scheduleSync({ bankRatePct: v }, true)}
            />

            <SmoothSlider
              label="USD/SGD FX Stress"
              ariaLabel="USD/SGD FX stress rate"
              value={fxStress}
              min={1.2}
              max={1.6}
              step={0.005}
              formattedValue={fxStress.toFixed(3)}
              minLabel="1.20"
              maxLabel="1.60"
              onChange={(v) => {
                setFxStress(v)
                scheduleSync({ fxStress: v })
              }}
              onCommit={(v) => scheduleSync({ fxStress: v }, true)}
            />
          </div>
          <div className="flex items-center gap-2 mt-auto pt-4 border-t border-[var(--border-subtle)]">
            <button
              type="button"
              onClick={() => scheduleSync(undefined, true)}
              className="flex-1 min-h-[44px] rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Run Simulation</span>
            </button>
            <button
              type="button"
              onClick={resetControls}
              className="min-h-[44px] px-3.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-secondary)] inline-flex items-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </SectionCard>

        {/* Right: Delta Results */}
        <div className="lg:col-span-7 flex flex-col gap-4 h-full">
          {/* Top 3-Tile Delta Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 shrink-0">
            <KpiTile
              label="Funding Gap Δ"
              value={`${reqDelta >= 0 ? '+' : ''}${formatUSD(reqDelta, true)}`}
              delta={reqDelta > 0 ? 'Higher need' : reqDelta < 0 ? 'Lower need' : 'No change'}
              deltaTone={reqDelta > 0 ? 'block' : reqDelta < 0 ? 'pass' : 'neutral'}
            />
            <KpiTile
              label="All-In Cost Δ"
              value={`${costDelta >= 0 ? '+' : ''}${formatUSD(costDelta)}`}
              delta={costDelta > 0 ? 'Higher cost' : costDelta < 0 ? 'Lower cost' : 'Unchanged'}
              deltaTone={costDelta > 0 ? 'block' : costDelta < 0 ? 'pass' : 'neutral'}
            />
            <KpiTile
              label="Savings Δ"
              value={`${saveDelta >= 0 ? '+' : ''}${formatUSD(saveDelta)}`}
              delta={saveDelta >= 0 ? 'vs baseline' : 'Lower savings'}
              deltaTone={saveDelta >= 0 ? 'pass' : 'warn'}
            />
          </div>

          {/* Grouped Bar Chart */}
          <SectionCard className="flex-1" title="Baseline vs Simulated Allocation">
            <ScenarioAllocationChart
              data={livePreview.chart}
              minReserve={minReserve}
              yDomain={stableYDomain}
            />
          </SectionCard>

          {/* Compact Comparison Table */}
          <SectionCard title="Baseline vs Scenario" noPadding>
            <DataTableWrapper>
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[10px] uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50">
                    <th className="py-2.5 px-4 font-medium">Metric</th>
                    <th className="py-2.5 px-3 font-medium text-right">Baseline</th>
                    <th className="py-2.5 px-3 font-medium text-right">Simulated</th>
                    <th className="py-2.5 px-4 font-medium text-right">Delta</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {deferredComparisonRows.map((row) => {
                    const tone =
                      row.delta === 0
                        ? 'text-[var(--text-muted)]'
                        : row.badUp
                          ? row.delta > 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                          : row.delta >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                    return (
                      <tr key={row.label}>
                        <td className="py-3 px-4 font-medium text-[var(--text-primary)] whitespace-nowrap">
                          {row.label}
                        </td>
                        <td className="py-3 px-3 text-right num font-mono text-[var(--text-secondary)] whitespace-nowrap">
                          {row.base}
                        </td>
                        <td className="py-3 px-3 text-right num font-mono font-medium text-[var(--text-primary)] whitespace-nowrap">
                          {row.sim}
                        </td>
                        <td className={`py-3 px-4 text-right num font-mono font-semibold whitespace-nowrap ${tone}`}>
                          {row.fmt(row.delta)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </DataTableWrapper>
          </SectionCard>
        </div>
      </div>

      {/* Saved Scenarios Drawer */}
      <ResponsiveDrawer
        open={savedOpen}
        onClose={() => setSavedOpen(false)}
        title={`Saved Scenarios (${savedRuns.length})`}
        subtitle="Deterministic run archive"
      >
        {savedRuns.length === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--text-muted)]">
            No saved runs yet. Click Save Run to capture a snapshot.
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-subtle)]">
            {savedRuns.map((s: any) => {
              const res = s.latest_result || s
              const risk = String(res.risk_level || 'low').toLowerCase()
              const variant = risk === 'high' ? 'block' : risk === 'medium' ? 'warn' : 'pass'
              return (
                <div key={s.id} className="py-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                      {s.name}
                    </span>
                    <StatusPill variant={variant} label={risk} />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-[var(--text-muted)]">
                    <span>{formatDateTime(s.created_at)}</span>
                    <span className="num text-[var(--text-primary)]">
                      {formatUSD(res.total_funding_cost_usd ?? res.total_cost_usd ?? 0)}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </ResponsiveDrawer>
    </div>
  )
}
