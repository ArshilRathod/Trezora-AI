import React, { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Play,
  RotateCcw,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api } from '../services/api'
import { formatDateTime, formatUSD } from '../utils/format'

interface PresetConfig {
  id: string
  label: string
  name: string
  sgLimit: number
  ukLimit: number
  bankRatePct: number
  supplierShift: number
  paymentDelayDays: number
  minReserve: number
  fxStress: number
}

const PRESETS: PresetConfig[] = [
  {
    id: 'delay',
    label: 'Customer Delay',
    name: 'Customer Payment Delay (+10 Days)',
    sgLimit: 2000000,
    ukLimit: 2000000,
    bankRatePct: 7.0,
    supplierShift: 0,
    paymentDelayDays: 10,
    minReserve: 1000000,
    fxStress: 1.35,
  },
  {
    id: 'supplier',
    label: 'Supplier Shock',
    name: 'Supplier Payment Shock (+$1M)',
    sgLimit: 2000000,
    ukLimit: 2000000,
    bankRatePct: 7.0,
    supplierShift: -1000000,
    paymentDelayDays: 0,
    minReserve: 1000000,
    fxStress: 1.35,
  },
  {
    id: 'ic_cut',
    label: 'IC Reduction',
    name: 'Singapore IC Halved ($2M → $1M)',
    sgLimit: 1000000,
    ukLimit: 2000000,
    bankRatePct: 7.0,
    supplierShift: 0,
    paymentDelayDays: 0,
    minReserve: 1000000,
    fxStress: 1.35,
  },
  {
    id: 'rate',
    label: 'Rate Shock',
    name: 'External Bank Rate Spike (9.5%)',
    sgLimit: 1000000,
    ukLimit: 2000000,
    bankRatePct: 9.5,
    supplierShift: 0,
    paymentDelayDays: 0,
    minReserve: 1000000,
    fxStress: 1.35,
  },
  {
    id: 'fx',
    label: 'FX Shock',
    name: 'USD/SGD FX Stress (1.48)',
    sgLimit: 2000000,
    ukLimit: 2000000,
    bankRatePct: 7.0,
    supplierShift: 0,
    paymentDelayDays: 0,
    minReserve: 1000000,
    fxStress: 1.48,
  },
  {
    id: 'combined',
    label: 'Combined Stress',
    name: 'Combined Stress (Delay + IC Cut + Rate + FX)',
    sgLimit: 1000000,
    ukLimit: 1500000,
    bankRatePct: 9.5,
    supplierShift: -500000,
    paymentDelayDays: 7,
    minReserve: 1000000,
    fxStress: 1.48,
  },
]

export const ScenarioLabPage: React.FC = () => {
  const qc = useQueryClient()
  const navigate = useNavigate()

  const [entityCode, setEntityCode] = useState('US')
  const [name, setName] = useState(PRESETS[2].name)
  const [sgLimit, setSgLimit] = useState(1000000)
  const [ukLimit, setUkLimit] = useState(2000000)
  const [bankRatePct, setBankRatePct] = useState(7.0)
  const [supplierShift, setSupplierShift] = useState(0)
  const [paymentDelayDays, setPaymentDelayDays] = useState(0)
  const [minReserve, setMinReserve] = useState(1000000)
  const [fxStress, setFxStress] = useState(1.35)
  const [durationDays] = useState(30)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [activePreset, setActivePreset] = useState<string>('ic_cut')
  const [result, setResult] = useState<any>(null)
  const [saveMsg, setSaveMsg] = useState<string | null>(null)

  const entitiesQ = useQuery({
    queryKey: ['entities'],
    queryFn: async () => (await api.get('/entities')).data,
  })
  const savedQ = useQuery({
    queryKey: ['scenarios'],
    queryFn: async () => (await api.get('/scenarios')).data,
  })

  const runMut = useMutation({
    mutationFn: async (args: { save: boolean; overrides?: Partial<PresetConfig> & { entityCode?: string } }) => {
      const o = args.overrides || {}
      return (
        await api.post('/scenarios/run', {
          name: o.name ?? name,
          description: `Entity ${o.entityCode ?? entityCode} | SG ${formatUSD(o.sgLimit ?? sgLimit, true)} | UK ${formatUSD(o.ukLimit ?? ukLimit, true)} | Bank ${o.bankRatePct ?? bankRatePct}% | Delay ${o.paymentDelayDays ?? paymentDelayDays}d | FX ${o.fxStress ?? fxStress}`,
          entity_code: o.entityCode ?? entityCode,
          duration_days: durationDays,
          min_reserve_usd: o.minReserve ?? minReserve,
          cash_flow_delta_usd: o.supplierShift ?? supplierShift,
          payment_delay_days: o.paymentDelayDays ?? paymentDelayDays,
          source_limits: { IC_SG: o.sgLimit ?? sgLimit, IC_UK: o.ukLimit ?? ukLimit },
          source_rates: { EXT_BANK: (o.bankRatePct ?? bankRatePct) / 100 },
          fx_stress_rate: o.fxStress ?? fxStress,
          save: args.save,
        })
      ).data
    },
    onSuccess: (d, vars) => {
      setResult(d)
      if (vars.save) {
        setSaveMsg('Scenario saved to database.')
        setTimeout(() => setSaveMsg(null), 3000)
        qc.invalidateQueries({ queryKey: ['scenarios'] })
      }
    },
  })

  useEffect(() => {
    if (!result && !runMut.isPending) {
      runMut.mutate({ save: false })
    }
  }, [])

  const applyPreset = (p: PresetConfig) => {
    setActivePreset(p.id)
    setName(p.name)
    setSgLimit(p.sgLimit)
    setUkLimit(p.ukLimit)
    setBankRatePct(p.bankRatePct)
    setSupplierShift(p.supplierShift)
    setPaymentDelayDays(p.paymentDelayDays)
    setMinReserve(p.minReserve)
    setFxStress(p.fxStress)
    runMut.mutate({ save: false, overrides: p })
  }

  const resetToBaseline = () => {
    const base = {
      name: 'Baseline',
      sgLimit: 2000000,
      ukLimit: 2000000,
      bankRatePct: 7.0,
      supplierShift: 0,
      paymentDelayDays: 0,
      minReserve: 1000000,
      fxStress: 1.35,
    }
    setActivePreset('')
    setName(base.name)
    setSgLimit(base.sgLimit)
    setUkLimit(base.ukLimit)
    setBankRatePct(base.bankRatePct)
    setSupplierShift(base.supplierShift)
    setPaymentDelayDays(base.paymentDelayDays)
    setMinReserve(base.minReserve)
    setFxStress(base.fxStress)
    runMut.mutate({ save: false, overrides: base })
  }

  // Build trajectory comparison from real backend daily balances if returned
  const trajectoryData = useMemo(() => {
    const baseSeries: any[] = result?.baseline?.forecast?.daily_balances || result?.baseline?.forecast?.series || []
    const modSeries: any[] = result?.modified?.forecast?.daily_balances || result?.modified?.forecast?.series || []
    if (baseSeries.length === 0) return []
    return baseSeries.map((b, idx) => ({
      day: `D${b.day}`,
      Baseline: b.closing_balance_usd ?? b.balance_usd ?? 0,
      Modified: modSeries[idx]?.closing_balance_usd ?? modSeries[idx]?.balance_usd ?? 0,
    }))
  }, [result])

  // Build funding allocation comparison from real OR-Tools output
  const allocChart = useMemo(() => {
    const baseAllocs: any[] = result?.baseline?.optimization?.allocations || []
    const modAllocs: any[] = result?.modified?.optimization?.allocations || []
    const codes = Array.from(
      new Set([...baseAllocs.map((a) => a.source_code), ...modAllocs.map((a) => a.source_code)])
    )
    return codes.map((code) => ({
      source: code,
      Baseline: baseAllocs.find((a) => a.source_code === code)?.allocated_amount_usd ?? baseAllocs.find((a) => a.source_code === code)?.amount_usd ?? 0,
      Modified: modAllocs.find((a) => a.source_code === code)?.allocated_amount_usd ?? modAllocs.find((a) => a.source_code === code)?.amount_usd ?? 0,
    }))
  }, [result])

  const baseReq = result?.baseline?.forecast?.required_funding_usd ?? 0
  const modReq = result?.modified?.forecast?.required_funding_usd ?? 0
  const reqDelta = modReq - baseReq
  const baseCost = result?.baseline?.optimization?.total_cost_usd ?? 0
  const modCost = result?.modified?.optimization?.total_cost_usd ?? 0
  const costDelta = modCost - baseCost
  const modMinCash = result?.modified?.forecast?.min_projected_balance_usd ?? 0
  const modFeasible = !String(result?.modified?.optimization?.feasibility_status || '').startsWith('infeasible')
  const riskLevel = result?.risk_level || 'low'

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-widest text-brand">
            Treasury Scenario Lab
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-ink tracking-tight">
            What happens if your financial assumptions change?
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Simulate disruptions, compare against baseline, and evaluate OR-Tools funding responses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={resetToBaseline}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface hover:bg-surface-2 text-xs font-medium text-ink transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset
          </button>
          <button
            onClick={() => runMut.mutate({ save: true })}
            disabled={runMut.isPending}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface hover:bg-surface-2 text-xs font-medium text-ink transition-colors disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" /> Save Run
          </button>
          <button
            onClick={() => runMut.mutate({ save: false })}
            disabled={runMut.isPending}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold transition-colors disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" /> {runMut.isPending ? 'Running…' : 'Run Simulation'}
          </button>
        </div>
      </div>

      {saveMsg && (
        <div className="px-3.5 py-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-3.5 h-3.5" /> {saveMsg}
        </div>
      )}

      {runMut.isError && (
        <div className="px-3.5 py-2 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5" /> Simulation failed. Verify backend API is running.
        </div>
      )}

      {/* 1. Scenario Presets */}
      <div className="flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.id}
            onClick={() => applyPreset(p)}
            className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
              activePreset === p.id
                ? 'bg-brand-soft border-brand/50 text-brand'
                : 'bg-surface border-line text-ink-muted hover:text-ink hover:border-brand/30'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Main Two-Column Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* 2. Assumption Controls */}
        <div className="lg:col-span-4 rounded-2xl border border-line bg-surface p-5 shadow-card space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 font-bold text-ink">
              <SlidersHorizontal className="w-4 h-4 text-brand" /> Assumptions
            </span>
            <select
              value={entityCode}
              onChange={(e) => setEntityCode(e.target.value)}
              className="rounded-md border border-line bg-surface-2 px-2 py-1 text-[11px] font-medium text-ink"
            >
              {(entitiesQ.data || [{ code: 'US', name: 'US' }]).map((e: any) => (
                <option key={e.code} value={e.code}>
                  {e.code}
                </option>
              ))}
            </select>
          </div>

          <label className="block space-y-1">
            <div className="flex justify-between">
              <span className="text-ink-muted">Customer Payment Delay</span>
              <span className="font-mono font-semibold text-ink">{paymentDelayDays}d</span>
            </div>
            <input type="range" min={-5} max={20} step={1} value={paymentDelayDays} onChange={(e) => setPaymentDelayDays(Number(e.target.value))} className="w-full" />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between">
              <span className="text-ink-muted">Singapore IC Limit</span>
              <span className="font-mono font-semibold text-ink">{formatUSD(sgLimit, true)}</span>
            </div>
            <input type="range" min={0} max={3000000} step={250000} value={sgLimit} onChange={(e) => setSgLimit(Number(e.target.value))} className="w-full" />
          </label>

          <label className="block space-y-1">
            <div className="flex justify-between">
              <span className="text-ink-muted">External Bank APR</span>
              <span className="font-mono font-semibold text-ink">{bankRatePct.toFixed(1)}%</span>
            </div>
            <input type="range" min={4} max={14} step={0.5} value={bankRatePct} onChange={(e) => setBankRatePct(Number(e.target.value))} className="w-full" />
          </label>

          <button
            type="button"
            onClick={() => setShowAdvanced((v) => !v)}
            className="text-[11px] font-semibold text-brand hover:underline"
          >
            {showAdvanced ? 'Hide Advanced Parameters' : 'Show Advanced Parameters'}
          </button>

          {showAdvanced && (
            <div className="space-y-3 pt-2 border-t border-line">
              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span className="text-ink-muted">UK IC Limit</span>
                  <span className="font-mono font-semibold text-ink">{formatUSD(ukLimit, true)}</span>
                </div>
                <input type="range" min={0} max={3000000} step={250000} value={ukLimit} onChange={(e) => setUkLimit(Number(e.target.value))} className="w-full" />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span className="text-ink-muted">Supplier Outflow Shift</span>
                  <span className="font-mono font-semibold text-ink">{formatUSD(supplierShift, true)}</span>
                </div>
                <input type="range" min={-2000000} max={1000000} step={250000} value={supplierShift} onChange={(e) => setSupplierShift(Number(e.target.value))} className="w-full" />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span className="text-ink-muted">USD/SGD FX Stress Rate</span>
                  <span className="font-mono font-semibold text-ink">{fxStress.toFixed(2)}</span>
                </div>
                <input type="range" min={1.2} max={1.6} step={0.01} value={fxStress} onChange={(e) => setFxStress(Number(e.target.value))} className="w-full" />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span className="text-ink-muted">Min Reserve Threshold</span>
                  <span className="font-mono font-semibold text-ink">{formatUSD(minReserve, true)}</span>
                </div>
                <input type="range" min={500000} max={2500000} step={250000} value={minReserve} onChange={(e) => setMinReserve(Number(e.target.value))} className="w-full" />
              </label>
            </div>
          )}
        </div>

        {/* 3. Simulation Results & 4. Recommended Response */}
        <div className="lg:col-span-8 space-y-4">
          {!result ? (
            <div className="rounded-2xl border border-line bg-surface p-10 text-center text-sm text-ink-muted animate-pulse">
              Running scenario simulation…
            </div>
          ) : (
            <>
              {/* 4 Delta KPIs */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3.5 rounded-xl border border-line bg-surface shadow-card">
                  <div className="text-ink-muted">Funding Need</div>
                  <div className="text-lg font-bold font-mono text-ink mt-0.5">{formatUSD(modReq, true)}</div>
                  <div className={`text-[10px] font-mono ${reqDelta > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                    {reqDelta >= 0 ? '+' : ''}{formatUSD(reqDelta, true)} vs base
                  </div>
                </div>
                <div className="p-3.5 rounded-xl border border-line bg-surface shadow-card">
                  <div className="text-ink-muted">Min Projected Cash</div>
                  <div className={`text-lg font-bold font-mono mt-0.5 ${modMinCash < minReserve ? 'text-rose-600 dark:text-rose-400' : 'text-ink'}`}>
                    {formatUSD(modMinCash, true)}
                  </div>
                  <div className="text-[10px] font-mono text-ink-muted">Reserve: {formatUSD(minReserve, true)}</div>
                </div>
                <div className="p-3.5 rounded-xl border border-line bg-surface shadow-card">
                  <div className="text-ink-muted">Financing Cost</div>
                  <div className="text-lg font-bold font-mono text-ink mt-0.5">{formatUSD(modCost)}</div>
                  <div className={`text-[10px] font-mono ${costDelta > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                    {costDelta >= 0 ? '+' : ''}{formatUSD(costDelta)} vs base
                  </div>
                </div>
                <div className="p-3.5 rounded-xl border border-line bg-surface shadow-card">
                  <div className="text-ink-muted">Risk / Feasibility</div>
                  <div className="text-lg font-bold uppercase text-ink mt-0.5">{riskLevel}</div>
                  <div className={`text-[10px] font-semibold ${modFeasible ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                    {modFeasible ? 'Feasible plan' : 'Infeasible'}
                  </div>
                </div>
              </div>

              {/* Trajectory Chart */}
              {trajectoryData.length > 0 && (
                <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
                  <div className="text-xs font-bold text-ink mb-3">
                    Baseline vs Stressed Cash Trajectory ({entityCode})
                  </div>
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={trajectoryData}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-line)" />
                        <XAxis dataKey="day" stroke="var(--slate-500)" fontSize={11} />
                        <YAxis tickFormatter={(v) => `$${(v / 1e6).toFixed(1)}M`} stroke="var(--slate-500)" fontSize={11} />
                        <Tooltip formatter={(val: any) => formatUSD(Number(val))} />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        <ReferenceLine y={minReserve} stroke="#d97706" strokeDasharray="5 5" label="Min Reserve" />
                        <Line type="monotone" dataKey="Baseline" stroke="#64748b" strokeWidth={2} dot={false} />
                        <Line type="monotone" dataKey="Modified" stroke="#1d4ed8" strokeWidth={2.5} dot={false} />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* Funding Strategy Comparison Chart */}
              {allocChart.length > 0 && (
                <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
                  <div className="text-xs font-bold text-ink mb-3">
                    Funding Allocation Comparison (OR-Tools)
                  </div>
                  <div className="h-48">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={allocChart}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-line)" />
                        <XAxis dataKey="source" stroke="var(--slate-500)" fontSize={11} />
                        <YAxis tickFormatter={(v) => `$${(v / 1e6).toFixed(1)}M`} stroke="var(--slate-500)" fontSize={11} />
                        <Tooltip formatter={(val: any) => formatUSD(Number(val))} />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        <Bar dataKey="Baseline" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="Modified" fill="#1d4ed8" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* Recommended Treasury Response */}
              <div className="rounded-2xl border border-line bg-surface p-5 shadow-card space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-brand">
                    <ShieldCheck className="w-4 h-4" /> Recommended Treasury Response
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-2 border border-line text-ink-muted">
                    Deterministic Output
                  </span>
                </div>
                <p className="text-xs text-ink-muted leading-relaxed">{result.explanation}</p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    onClick={() => navigate('/funding')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold transition-colors"
                  >
                    Open Funding Optimizer <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => navigate('/intelligence')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface-2 hover:border-brand/50 text-ink text-xs font-semibold transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-brand" /> Explain in Intelligence
                  </button>
                  <button
                    onClick={() => navigate('/approvals')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface-2 hover:border-brand/50 text-ink text-xs font-semibold transition-colors"
                  >
                    Approvals
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Saved Scenarios Comparison */}
      {Array.isArray(savedQ.data) && savedQ.data.length > 0 && (
        <div className="rounded-2xl border border-line bg-surface p-5 shadow-card space-y-3">
          <div className="text-xs font-bold uppercase tracking-wider text-ink">
            Saved Scenario Runs ({savedQ.data.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-ink-muted border-b border-line">
                  <th className="py-2 pr-3 font-medium">Scenario</th>
                  <th className="py-2 pr-3 font-medium">Saved At</th>
                  <th className="py-2 pr-3 font-medium text-right">Funding Need</th>
                  <th className="py-2 pr-3 font-medium text-right">Total Cost</th>
                  <th className="py-2 font-medium text-right">Risk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {savedQ.data.slice(0, 6).map((s: any) => {
                  const res = s.latest_result || s
                  return (
                    <tr key={s.id}>
                      <td className="py-2 pr-3 font-semibold text-ink">{s.name}</td>
                      <td className="py-2 pr-3 font-mono text-ink-muted">{formatDateTime(s.created_at)}</td>
                      <td className="py-2 pr-3 text-right font-mono text-ink">{formatUSD(res.required_funding_usd || 0, true)}</td>
                      <td className="py-2 pr-3 text-right font-mono text-ink">{formatUSD(res.total_funding_cost_usd ?? res.total_cost_usd ?? 0)}</td>
                      <td className="py-2 text-right uppercase font-bold text-[10px] text-amber-600 dark:text-amber-300">
                        {res.risk_level || 'n/a'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
