import React, { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertOctagon,
  CheckCircle2,
  Lock,
  Pencil,
  Play,
  RotateCcw,
  Send,
  ShieldCheck,
  Zap,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api } from '../services/api'
import {
  DataTableWrapper,
  InfoTooltip,
  LoadingState,
  ResponsiveDrawer,
  SectionCard,
  SegmentedTabs,
  SmoothSlider,
  StatusPill,
} from '../components/ui'
import { formatUSD } from '../utils/format'
import { ScenarioLabPage } from './ScenarioLabPage'

export const FundingPage: React.FC = () => {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = searchParams.get('tab') === 'scenarios' ? 'scenarios' : 'optimizer'
  const qc = useQueryClient()

  const [entityCode, setEntityCode] = useState('US')
  const [durationDays, setDurationDays] = useState(30)
  const [customRequired, setCustomRequired] = useState<string>('')
  const [limits, setLimits] = useState<Record<string, number>>({})
  const [result, setResult] = useState<any>(null)
  const [tamperResult, setTamperResult] = useState<any>(null)
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null)

  const [editingSource, setEditingSource] = useState<any>(null)
  const [editCap, setEditCap] = useState<number>(0)
  const [editAprPct, setEditAprPct] = useState<number>(0)
  const [editVarFeePct, setEditVarFeePct] = useState<number>(0)
  const [editFixedFee, setEditFixedFee] = useState<number>(0)
  const [editActive, setEditActive] = useState<boolean>(true)

  const sourcesQ = useQuery({
    queryKey: ['funding-sources'],
    queryFn: async () => (await api.get('/funding/sources')).data,
  })
  const entitiesQ = useQuery({
    queryKey: ['entities'],
    queryFn: async () => (await api.get('/entities')).data,
  })
  const idleSweepQ = useQuery({
    queryKey: ['idle-sweep'],
    queryFn: async () => (await api.get('/funding/idle-sweep')).data,
  })
  const toggleSweepMut = useMutation({
    mutationFn: async (enabled: boolean) =>
      (await api.post('/funding/idle-sweep/toggle', { enabled })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['idle-sweep'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
      qc.invalidateQueries({ queryKey: ['audit'] })
    },
  })

  useEffect(() => {
    if (sourcesQ.data && Object.keys(limits).length === 0) {
      const init: Record<string, number> = {}
      for (const s of sourcesQ.data) init[s.code] = s.max_available_usd
      setLimits(init)
    }
  }, [sourcesQ.data])

  const optimizeMut = useMutation({
    mutationFn: async (args?: { overrideLimits?: Record<string, number>; ent?: string; days?: number; req?: string }) => {
      const reqStr = args?.req !== undefined ? args.req : customRequired
      const parsedReq = reqStr.trim() !== '' ? Number(reqStr) : undefined
      return (
        await api.post('/funding/optimize', {
          entity_code: args?.ent || entityCode,
          duration_days: args?.days ?? durationDays,
          required_amount_usd: parsedReq !== undefined && Number.isFinite(parsedReq) && parsedReq >= 0 ? parsedReq : undefined,
          custom_source_limits: args?.overrideLimits || limits,
          persist_plan: true,
        })
      ).data
    },
    onSuccess: (data) => {
      setResult(data)
      setTamperResult(null)
      qc.invalidateQueries({ queryKey: ['funding-plans'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
      qc.invalidateQueries({ queryKey: ['idle-sweep'] })
    },
  })

  const saveSourceMut = useMutation({
    mutationFn: async (payload: {
      code: string
      max_available_usd: number
      annual_interest_rate: number
      variable_fee_rate: number
      fixed_fee_usd: number
      is_active: boolean
    }) => {
      await api.patch(`/funding/sources/${payload.code}`, {
        max_available_usd: payload.max_available_usd,
        annual_interest_rate: payload.annual_interest_rate,
        variable_fee_rate: payload.variable_fee_rate,
        fixed_fee_usd: payload.fixed_fee_usd,
        is_active: payload.is_active,
      })
      return payload
    },
    onSuccess: (payload) => {
      const next = { ...limits, [payload.code]: payload.max_available_usd }
      setLimits(next)
      setEditingSource(null)
      qc.invalidateQueries({ queryKey: ['funding-sources'] })
      qc.invalidateQueries({ queryKey: ['audit'] })
      setToast({ type: 'ok', msg: `${payload.code} updated. Re-optimizing plan.` })
      optimizeMut.mutate({ overrideLimits: next })
    },
    onError: () => setToast({ type: 'err', msg: 'Failed to update source.' }),
  })

  const tamperMut = useMutation({
    mutationFn: async () => {
      const payload: Record<string, any> = {
        entity_code: entityCode,
        duration_days: durationDays,
        custom_source_limits: limits,
        persist_plan: false,
      }
      if (customRequired.trim() !== '') {
        payload.required_amount_usd = Number(customRequired)
      }
      return (await api.post('/funding/verify-demo-tamper', payload)).data
    },
    onSuccess: (d) => setTamperResult(d),
  })

  const submitMut = useMutation({
    mutationFn: async () =>
      (
        await api.post('/approvals', {
          funding_plan_id: result?.funding_plan_id,
          comments: 'Submitted from Funding Optimizer for human sign-off.',
        })
      ).data,
    onSuccess: (data) => {
      setToast({ type: 'ok', msg: `Approval ${data.id} queued.` })
      qc.invalidateQueries({ queryKey: ['approvals'] })
      qc.invalidateQueries({ queryKey: ['shell-badges'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })

  useEffect(() => {
    if (sourcesQ.data && !result && !optimizeMut.isPending) {
      const init: Record<string, number> = {}
      for (const s of sourcesQ.data) init[s.code] = s.max_available_usd
      optimizeMut.mutate({ overrideLimits: init })
    }
  }, [sourcesQ.data])

  const setTab = (tabId: string) => {
    const next = new URLSearchParams(searchParams)
    if (tabId === 'scenarios') {
      next.set('tab', 'scenarios')
    } else {
      next.set('tab', 'optimizer')
    }
    setSearchParams(next, { replace: true })
  }

  const openEditDrawer = (s: any) => {
    setEditingSource(s)
    setEditCap(limits[s.code] ?? s.max_available_usd)
    setEditAprPct(Number((s.annual_interest_rate * 100).toFixed(2)))
    setEditVarFeePct(Number(((s.variable_fee_rate ?? 0) * 100).toFixed(2)))
    setEditFixedFee(Number(s.fixed_fee_usd ?? 0))
    setEditActive(s.is_active !== false)
  }

  const tabBar = (
    <SegmentedTabs
      tabs={[
        { id: 'optimizer', label: 'Funding Optimizer' },
        { id: 'scenarios', label: 'Scenario Lab' },
      ]}
      activeTab={activeTab}
      onChange={setTab}
    />
  )

  if (activeTab === 'scenarios') {
    return (
      <div className="space-y-4 sm:space-y-5">
        {tabBar}
        <ScenarioLabPage embedded />
      </div>
    )
  }

  if (sourcesQ.isLoading) {
    return (
      <div className="space-y-4 sm:space-y-5">
        {tabBar}
        <LoadingState label="Loading funding sources..." />
      </div>
    )
  }

  const opt = result?.optimization
  const ver = result?.verification
  const strategies: any[] = Array.isArray(opt?.strategy_comparison) ? opt.strategy_comparison : []
  const allocs: any[] = opt?.allocations || []
  const isTampered = Boolean(tamperResult)
  const sources: any[] = sourcesQ.data || []

  const costAnatomyData = strategies.map((st: any) => ({
    name: String(st.short_label || st.key).replace(' (Recommended)', '').replace('Intercompany ', 'IC '),
    Interest: Number((st.interest_cost_usd || 0).toFixed(2)),
    Fees: Number((st.fee_cost_usd || 0).toFixed(2)),
    'FX Hedge': Number((st.fx_hedge_cost_usd || 0).toFixed(2)),
    total: Number((st.all_in_cost_usd || 0).toFixed(2)),
  }))

  const SOURCE_COLORS: Record<string, string> = {
    IC_SG: '#1D4ED8',
    IC_UK: '#0F766E',
    EXT_BANK: '#64748B',
    IC_EU: '#0284C7',
    IC_ME: '#D97706',
  }

  const totalAllocated = allocs.reduce((sum: number, a: any) => sum + Number(a.allocated_amount_usd || 0), 0)
  const allocPieData = allocs
    .filter((a: any) => Number(a.allocated_amount_usd || 0) > 0)
    .map((a: any) => ({
      name: a.source_code,
      value: Number(a.allocated_amount_usd || 0),
      pct: totalAllocated > 0 ? (Number(a.allocated_amount_usd || 0) / totalAllocated) * 100 : 0,
      color: SOURCE_COLORS[a.source_code] || '#1D4ED8',
    }))

  const recStrategy = strategies.find((s: any) => s.recommended)
  const bankStrategy = strategies.find((s: any) => !s.recommended && s.badge_tone !== 'warning')
  const totalSavingsUsd = Number(recStrategy?.savings_vs_bank_usd ?? opt?.hedged_savings_usd ?? opt?.savings_usd ?? 0)
  const totalSavingsPct = Number(recStrategy?.savings_vs_bank_pct ?? 0)

  return (
    <div className="space-y-4 sm:space-y-5">
      {tabBar}

      {/* 1. Compact Run Controls Strip */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-card p-3 sm:px-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={entityCode}
            onChange={(e) => {
              const code = e.target.value
              setEntityCode(code)
              setCustomRequired('')
              setTamperResult(null)
              optimizeMut.mutate({ ent: code, req: '' })
            }}
            aria-label="Target entity"
            className="min-h-[42px] sm:min-h-[38px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs font-mono font-medium text-[var(--text-primary)]"
          >
            {(entitiesQ.data || [{ code: 'US', name: 'US' }]).map((e: any) => (
              <option key={e.code} value={e.code}>
                {e.code}
              </option>
            ))}
          </select>

          <div className="min-h-[42px] sm:min-h-[38px] px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] inline-flex items-center gap-2">
            <span className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
              Gap
            </span>
            <input
              type="number"
              min={0}
              step={100000}
              aria-label="Custom funding gap USD"
              value={customRequired}
              placeholder={opt ? String(Math.round(opt.required_amount_usd)) : '3500000'}
              onChange={(e) => setCustomRequired(e.target.value)}
              className="w-28 bg-transparent num font-mono text-xs font-semibold text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none"
            />
            {customRequired.trim() !== '' && (
              <button
                type="button"
                onClick={() => {
                  setCustomRequired('')
                  optimizeMut.mutate({ req: '' })
                }}
                aria-label="Reset gap to forecast"
                className="text-[10px] text-[var(--accent)] hover:underline"
              >
                Auto
              </button>
            )}
          </div>

          <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5">
            {[15, 30, 60].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setDurationDays(d)
                  optimizeMut.mutate({ days: d })
                }}
                className={`min-h-[36px] sm:min-h-[32px] px-2.5 rounded-md text-xs font-mono font-medium transition-colors ${
                  durationDays === d
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] shadow-card'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                }`}
              >
                {d}d
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => optimizeMut.mutate(undefined)}
          disabled={optimizeMut.isPending}
          className="w-full sm:w-auto min-h-[42px] px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
        >
          <Play className="w-3.5 h-3.5" />
          <span>{optimizeMut.isPending ? 'Solving…' : 'Run Optimizer'}</span>
        </button>
      </div>

      {toast && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            toast.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/25 text-rose-700 dark:text-rose-300'
          }`}
        >
          <span>{toast.msg}</span>
          {toast.msg.includes('queued') && (
            <button
              type="button"
              onClick={() => navigate('/governance?tab=approvals')}
              className="underline font-medium whitespace-nowrap"
            >
              Open Approvals
            </button>
          )}
        </div>
      )}

      {/* 2. 3-Strategy Comparison Grid */}
      {strategies.length === 3 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 sm:gap-4 items-stretch">
          {strategies.map((st: any) => {
            const isRec = Boolean(st.recommended)
            const isWarn = st.badge_tone === 'warning'
            const isBank = !isRec && !isWarn
            const pillVariant = isRec ? 'pass' : isWarn ? 'warn' : 'neutral'
            const pillLabel = isRec ? 'Recommended' : isWarn ? 'FX Unhedged' : 'High Cost'
            const borderCls = isRec
              ? 'border-[1.5px] border-emerald-500/60 bg-[var(--bg-surface)]'
              : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)]'
            const railLabel = isBank ? 'SWIFT T+1/T+2' : 'GIFT-IFSC FCSS ~6s'

            return (
              <div
                key={st.key}
                className={`h-full rounded-xl ${borderCls} shadow-card p-4 sm:p-5 flex flex-col justify-between gap-4`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display font-semibold text-sm sm:text-[15px] text-[var(--text-primary)] leading-snug">
                      {st.short_label}
                    </h3>
                    <StatusPill variant={pillVariant} label={pillLabel} dot={isRec} />
                  </div>

                  <div className="space-y-1.5">
                    <div className="num font-mono font-bold text-2xl sm:text-[26px] text-[var(--text-primary)] tracking-tight">
                      {formatUSD(st.all_in_cost_usd)}
                    </div>
                    <StatusPill
                      variant={st.savings_vs_bank_usd > 0 ? 'pass' : 'neutral'}
                      label={
                        st.savings_vs_bank_usd > 0
                          ? `Save ${formatUSD(st.savings_vs_bank_usd)} (${st.savings_vs_bank_pct.toFixed(1)}%)`
                          : 'Baseline'
                      }
                    />
                  </div>
                </div>

                {/* Aligned 5-Row Hairline Table */}
                <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] text-xs">
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-[var(--text-secondary)]">Interest (ACT/365)</span>
                    <span className="num font-mono text-[var(--text-primary)]">
                      {formatUSD(st.interest_cost_usd)}
                    </span>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-[var(--text-secondary)]">Drawdown / Fee</span>
                    <span className="num font-mono text-[var(--text-primary)]">
                      {formatUSD(st.fee_cost_usd)}
                    </span>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-[var(--text-secondary)]">30d FX Hedge</span>
                    <span className="num font-mono text-[var(--text-primary)]">
                      {formatUSD(st.fx_hedge_cost_usd)}
                    </span>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-[var(--text-secondary)]">Net FX Exposure</span>
                    <span
                      className={`num font-mono font-medium ${
                        st.fx_exposure_usd > 0
                          ? 'text-amber-700 dark:text-amber-300'
                          : 'text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      {st.fx_exposure_usd > 0 ? formatUSD(st.fx_exposure_usd, true) : '$0'}
                    </span>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-[var(--text-secondary)]">Settlement Rail</span>
                    <span className="font-mono text-[11px] text-[var(--text-primary)] whitespace-nowrap">
                      {railLabel}
                    </span>
                  </div>
                </div>

                {isRec && (
                  <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 text-[10px] font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                      <span>Tax Safe Harbor · s. 2(40)(v)</span>
                      <InfoTooltip content="Income-tax Act 2025 s. 2(40)(v) / Finance Act 2026: Aurelia GIFT-IFSC GRCTC ($1.50M Owned Fund · 7 IFSC Staff) satisfies REG-GRCTC-004 substance rules for offshore intra-group treasury funding (illustrative demo metadata)." />
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-blue-500/30 bg-blue-500/10 text-[10px] font-mono font-semibold text-blue-700 dark:text-blue-300">
                      <span>FCSS Cutoff · 4:30 PM IST</span>
                      <InfoTooltip content="GIFT-IFSC FCSS (CCIL IFSC) operates 08:00–20:00 IST with 16:30 IST (4:30 PM IST) branch cutoff and <= 60 min customer credit SLA." />
                    </span>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* 3. Deterministic Verifier & AI Hallucination Shield Action Bar */}
      {opt && opt.required_amount_usd > 0 && (
        <div
          className={`rounded-xl border p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
            isTampered
              ? 'border-rose-500/40 bg-rose-500/10'
              : 'border-emerald-500/30 bg-emerald-500/5'
          }`}
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {isTampered ? (
              <AlertOctagon className="w-4 h-4 text-[var(--state-block)] shrink-0" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-[var(--state-pass)] shrink-0" />
            )}
            <span
              className={`text-xs font-semibold ${
                isTampered
                  ? 'text-rose-700 dark:text-rose-300'
                  : 'text-emerald-700 dark:text-emerald-300'
              }`}
            >
              {isTampered
                ? 'Hallucination / Tamper Blocked'
                : 'Deterministic Verifier: PASSED'}
            </span>

            {isTampered ? (
              <StatusPill
                variant="block"
                label={`${tamperResult.tampered_field || 'Cost mismatch'} (${formatUSD(tamperResult.tampered_delta_usd ?? -5000)})`}
              />
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                <StatusPill variant="pass" label="Sum Exact" />
                <StatusPill variant="pass" label="Caps OK" />
                <StatusPill variant="pass" label="Reserve Restored" />
                <InfoTooltip
                  content={`Independent verifier recomputed all ${ver?.checks?.length || 7} checks (allocation sum, lender caps, reserve restoration, interest, fees, FX swaps, net savings).`}
                />
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
            {isTampered ? (
              <button
                type="button"
                onClick={() => setTamperResult(null)}
                className="min-h-[42px] px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restore Verified Plan</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => tamperMut.mutate()}
                disabled={tamperMut.isPending}
                className="min-h-[42px] px-3.5 rounded-lg border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <AlertOctagon className="w-3.5 h-3.5" />
                <span>{tamperMut.isPending ? 'Simulating…' : 'Simulate Hallucination'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => submitMut.mutate()}
              disabled={!result?.funding_plan_id || submitMut.isPending || isTampered}
              className="min-h-[42px] px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {isTampered ? <Lock className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5" />}
              <span>{submitMut.isPending ? 'Submitting…' : 'Submit for Approval'}</span>
            </button>
          </div>
        </div>
      )}

      {/* 3b. Visual Cost Anatomy & Settlement Rail Analytics */}
      {costAnatomyData.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
          {/* Left: Stacked All-In Cost Breakdown */}
          <SectionCard
            className="lg:col-span-7 h-full"
            title="All-In Cost Anatomy"
            badge={<StatusPill variant="info" label={`${durationDays}d ACT/365`} />}
          >
            <div className="flex-1 min-h-[250px] lg:min-h-[270px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={costAnatomyData} margin={{ top: 10, right: 12, left: -4, bottom: 4 }}>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.12} />
                  <XAxis dataKey="name" tickLine={false} axisLine={false} stroke="#64748B" fontSize={11} />
                  <YAxis
                    tickFormatter={(v) => `$${(v / 1000).toFixed(0)}K`}
                    tickLine={false}
                    axisLine={false}
                    stroke="#64748B"
                    fontSize={11}
                    width={46}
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
                  <Bar dataKey="Interest" stackId="a" fill="#1D4ED8" radius={[0, 0, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="Fees" stackId="a" fill="#0F766E" radius={[0, 0, 0, 0]} isAnimationActive={false} />
                  <Bar dataKey="FX Hedge" stackId="a" fill="#F59E0B" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-3 pt-3 border-t border-[var(--border-subtle)] grid grid-cols-3 gap-2 text-xs">
              <div>
                <div className="text-[11px] text-[var(--text-muted)]">Hedged IC</div>
                <div className="num font-mono font-semibold text-[var(--text-primary)]">
                  {formatUSD(recStrategy?.all_in_cost_usd ?? opt?.hedged_total_cost_usd ?? 0)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[var(--text-muted)]">Bank Facility</div>
                <div className="num font-mono font-semibold text-[var(--text-primary)]">
                  {formatUSD(bankStrategy?.all_in_cost_usd ?? opt?.alternative_cost_usd ?? 0)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-[var(--text-muted)]">Net Savings</div>
                <div className="num font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                  +{formatUSD(totalSavingsUsd)}{totalSavingsPct > 0 ? ` (${totalSavingsPct.toFixed(1)}%)` : ''}
                </div>
              </div>
            </div>
          </SectionCard>

          {/* Right: Allocation Split Donut + Settlement Rail Comparison */}
          <div className="lg:col-span-5 flex flex-col gap-4 h-full">
            <SectionCard
              className="flex-1"
              title="Allocation Split"
              badge={<StatusPill variant="pass" label={formatUSD(totalAllocated, true)} />}
            >
              {allocPieData.length > 0 ? (
                <div className="flex flex-col sm:flex-row items-center gap-4 flex-1">
                  <div className="w-36 h-36 shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={allocPieData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={42}
                          outerRadius={64}
                          paddingAngle={2}
                          isAnimationActive={false}
                        >
                          {allocPieData.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} stroke="none" />
                          ))}
                        </Pie>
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
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex-1 w-full space-y-2.5 text-xs">
                    {allocPieData.map((item) => (
                      <div key={item.name} className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 font-mono font-semibold text-[var(--text-primary)]">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: item.color }}
                            />
                            {item.name}
                          </span>
                          <span className="num font-mono text-[var(--text-secondary)]">
                            {item.pct.toFixed(1)}% · {formatUSD(item.value, true)}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${Math.min(100, item.pct)}%`, backgroundColor: item.color }}
                          />
                        </div>
                      </div>
                    ))}
                    {!allocPieData.some((d) => d.name === 'EXT_BANK') && (
                      <div className="flex items-center justify-between gap-2 text-[var(--text-muted)] pt-0.5">
                        <span className="inline-flex items-center gap-2 font-mono">
                          <span className="w-2.5 h-2.5 rounded-full bg-slate-400/50 shrink-0" />
                          EXT_BANK
                        </span>
                        <span className="num font-mono">0.0% · $0</span>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="flex-1 flex items-center justify-center text-xs text-[var(--text-muted)]">
                  No external funding draw required for this horizon.
                </div>
              )}
            </SectionCard>

            <SectionCard
              title="Settlement Rail Comparison"
              badge={<StatusPill variant="info" label="ISO 20022" />}
              noPadding
            >
              <div className="divide-y divide-[var(--border-subtle)] text-xs">
                <div className="px-4 py-3 flex items-center justify-between gap-3 bg-blue-500/5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-blue-500/15 text-[var(--accent)] flex items-center justify-center shrink-0">
                      <Zap className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0">
                      <div className="font-semibold text-[var(--text-primary)] truncate">GIFT-IFSC FCSS</div>
                      <div className="text-[11px] text-[var(--text-muted)]">ISO 20022 pacs.008 STP</div>
                    </div>
                  </div>
                  <StatusPill variant="pass" label="~6 sec" dot />
                </div>
                <div className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-[var(--bg-subtle)] text-[var(--text-muted)] flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0">
                      <div className="font-medium text-[var(--text-secondary)] truncate">Legacy SWIFT</div>
                      <div className="text-[11px] text-[var(--text-muted)]">Correspondent MT103</div>
                    </div>
                  </div>
                  <StatusPill variant="neutral" label="T+1 / T+2" />
                </div>
                <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-subtle)]/50 text-[11px]">
                  <span className="font-mono text-[var(--text-secondary)]">
                    FCSS Window: <strong className="text-[var(--text-primary)]">08:00–20:00 IST</strong>
                  </span>
                  <span className="font-mono text-[var(--accent)] font-semibold">
                    Cutoff 4:30 PM IST · SLA ≤ 60m
                  </span>
                </div>
              </div>
            </SectionCard>
          </div>
        </div>
      )}

      {/* 3b. Deterministic Idle Cash Yield Sweeper (GIFT-IFSC IBU) */}
      {(() => {
        const sweep = result?.idle_cash_sweep || idleSweepQ.data
        if (!sweep) return null
        const enabled = Boolean(sweep.enabled)
        const rows: any[] = sweep.entities || []
        return (
          <SectionCard
            title="Idle Cash Yield Sweeper (GIFT-IFSC IBU)"
            badge={
              <div className="inline-flex items-center gap-1">
                <StatusPill variant={enabled ? 'pass' : 'neutral'} label={enabled ? 'Auto-Sweep ON' : 'Paused'} dot size="sm" />
                <InfoTooltip content={sweep.methodology || 'ACT/365 ROUND_HALF_UP non-double-counted surplus sweep.'} />
              </div>
            }
            action={
              <button
                type="button"
                disabled={toggleSweepMut.isPending}
                onClick={() => toggleSweepMut.mutate(!enabled)}
                className={`inline-flex items-center gap-1.5 px-3 min-h-[34px] rounded-lg border text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap ${
                  enabled
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--accent)]'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>{enabled ? 'Auto-Sweep: ON' : 'Auto-Sweep: OFF'}</span>
              </button>
            }
            noPadding
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-subtle)] border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40">
              <div className="px-4 py-3">
                <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Deployable Idle Cash</div>
                <div className="num font-mono text-lg font-bold text-[var(--text-primary)] mt-0.5">
                  {formatUSD(sweep.total_deployable_usd, true)}
                </div>
                <div className="text-[11px] font-mono text-[var(--text-secondary)] num">
                  {formatUSD(sweep.core_term_deployable_usd, true)} Term · {formatUSD(sweep.overnight_mmf_deployable_usd, true)} MMF
                </div>
              </div>
              <div className="px-4 py-3">
                <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">30d Yield (ACT/365)</div>
                <div className={`num font-mono text-lg font-bold mt-0.5 ${enabled ? 'text-[var(--state-pass)]' : 'text-[var(--text-muted)]'}`}>
                  +{formatUSD(sweep.projected_yield_30d_usd)}
                </div>
                <div className="text-[11px] font-mono text-[var(--text-secondary)] num">
                  {sweep.weighted_avg_yield_pct?.toFixed(2)}% wtd avg APR
                </div>
              </div>
              <div className="px-4 py-3">
                <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">Net 30d Treasury Value</div>
                <div className="num font-mono text-lg font-bold text-[var(--state-pass)] mt-0.5">
                  +{formatUSD(sweep.net_treasury_value_30d_usd)}
                </div>
                <div className="text-[11px] font-mono text-[var(--text-secondary)] num">
                  {formatUSD(sweep.hedged_borrowing_savings_usd)} borrow + {formatUSD(sweep.projected_yield_30d_usd)} yield
                </div>
              </div>
            </div>

            <DataTableWrapper>
              <table className="w-full text-[12px]">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60">
                    <th className="py-2 px-4 font-medium">Entity</th>
                    <th className="py-2 px-3 font-medium text-right">Cash</th>
                    <th className="py-2 px-3 font-medium text-right">Active IC Loan</th>
                    <th className="py-2 px-3 font-medium text-right">Core 30d Term</th>
                    <th className="py-2 px-3 font-medium text-right">Overnight MMF</th>
                    <th className="py-2 px-3 font-medium text-right">30d Yield</th>
                    <th className="py-2 px-4 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {rows
                    .filter((r) => ['SG', 'UK', 'EU', 'IN'].includes(r.entity_code))
                    .map((r) => (
                      <tr key={r.entity_code} className="hover:bg-[var(--bg-subtle)]/50">
                        <td className="py-2.5 px-4">
                          <div className="font-mono font-semibold text-[var(--text-primary)]">{r.entity_code}</div>
                          <div className="text-[10px] text-[var(--text-muted)] truncate max-w-[200px]">{r.reason}</div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono num text-[var(--text-secondary)]">
                          {formatUSD(r.cash_usd, true)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono num text-[var(--text-secondary)]">
                          {r.active_ic_lending_usd > 0 ? formatUSD(r.active_ic_lending_usd, true) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono num text-[var(--text-primary)]">
                          {r.core_term_deployable_usd > 0 ? formatUSD(r.core_term_deployable_usd, true) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono num text-[var(--text-primary)]">
                          {r.overnight_mmf_float_usd > 0 ? formatUSD(r.overnight_mmf_float_usd, true) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono num font-semibold text-[var(--state-pass)]">
                          {r.projected_yield_30d_usd > 0 && enabled ? `+${formatUSD(r.projected_yield_30d_usd)}` : '$0.00'}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <StatusPill
                            variant={
                              r.status === 'SWEPT'
                                ? enabled ? 'pass' : 'neutral'
                                : r.status === 'BLOCKED'
                                  ? 'block'
                                  : 'neutral'
                            }
                            label={
                              r.status === 'SWEPT'
                                ? enabled ? 'SWEPT' : 'PAUSED'
                                : r.status === 'BLOCKED'
                                  ? 'REG-FEMA-002'
                                  : 'EXCLUDED'
                            }
                            size="sm"
                            dot={r.status === 'SWEPT' && enabled}
                          />
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </DataTableWrapper>
          </SectionCard>
        )
      })()}

      {/* 4. Funding Sources & Allocation Matrix */}
      <SectionCard
        title="Funding Sources & Allocation"
        badge={<StatusPill variant="neutral" label={`${sources.length} sources`} />}
        noPadding
      >
        {/* Desktop Table */}
        <div className="hidden md:block">
          <DataTableWrapper>
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60">
                  <th className="py-2.5 px-4 font-medium">Source</th>
                  <th className="py-2.5 px-3 font-medium text-right">Capacity</th>
                  <th className="py-2.5 px-3 font-medium text-right">APR</th>
                  <th className="py-2.5 px-3 font-medium text-right">Fee</th>
                  <th className="py-2.5 px-3 font-medium w-[170px]">Utilization</th>
                  <th className="py-2.5 px-3 font-medium text-right">Allocated</th>
                  <th className="py-2.5 px-4 font-medium text-right">Edit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {sources.map((s: any) => {
                  const alloc = allocs.find((a) => a.source_code === s.code)
                  const cap = limits[s.code] ?? s.max_available_usd
                  const allocAmt = alloc ? Number(alloc.allocated_amount_usd || 0) : 0
                  const utilPct = cap > 0 ? Math.min(100, (allocAmt / cap) * 100) : 0
                  return (
                    <tr key={s.code} className="hover:bg-[var(--bg-subtle)]/50 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="font-mono font-semibold text-[var(--text-primary)]">{s.code}</span>
                        <span className="ml-2 text-xs text-[var(--text-muted)]">{s.name}</span>
                      </td>
                      <td className="py-3 px-3 text-right num font-mono text-[var(--text-secondary)] whitespace-nowrap">
                        {formatUSD(cap, true)}
                      </td>
                      <td className="py-3 px-3 text-right num font-mono text-[var(--text-secondary)] whitespace-nowrap">
                        {(s.annual_interest_rate * 100).toFixed(2)}%
                      </td>
                      <td className="py-3 px-3 text-right num font-mono text-[var(--text-secondary)] whitespace-nowrap">
                        {(s.variable_fee_rate * 100).toFixed(2)}%
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${utilPct}%`,
                                backgroundColor: utilPct >= 95 ? '#D97706' : SOURCE_COLORS[s.code] || '#1D4ED8',
                              }}
                            />
                          </div>
                          <span className="num font-mono text-[11px] text-[var(--text-muted)] w-10 text-right">
                            {utilPct.toFixed(0)}%
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right num font-mono font-semibold text-[var(--text-primary)] whitespace-nowrap">
                        {alloc ? formatUSD(alloc.allocated_amount_usd) : '$0.00'}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditDrawer(s)}
                          className="min-h-[32px] px-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--accent)] text-[11px] font-medium text-[var(--text-primary)] inline-flex items-center gap-1 transition-colors"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>Edit</span>
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </DataTableWrapper>
        </div>

        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-[var(--border-subtle)]">
          {sources.map((s: any) => {
            const alloc = allocs.find((a) => a.source_code === s.code)
            const cap = limits[s.code] ?? s.max_available_usd
            return (
              <div key={s.code} className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                      {s.code}
                    </span>
                    <span className="num font-mono text-[10px] text-[var(--text-muted)]">
                      {(s.annual_interest_rate * 100).toFixed(2)}% APR
                    </span>
                  </div>
                  <div className="num font-mono text-[11px] text-[var(--text-secondary)]">
                    Cap {formatUSD(cap, true)} · Alloc{' '}
                    <strong className="text-[var(--text-primary)]">
                      {alloc ? formatUSD(alloc.allocated_amount_usd, true) : '$0'}
                    </strong>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openEditDrawer(s)}
                  className="min-h-[44px] px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 shrink-0"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
              </div>
            )
          })}
        </div>
      </SectionCard>

      {/* Edit Source Drawer */}
      <ResponsiveDrawer
        open={Boolean(editingSource)}
        onClose={() => setEditingSource(null)}
        title={editingSource ? `Edit ${editingSource.code}` : 'Edit Source'}
        subtitle={editingSource?.name}
        footer={
          <button
            type="button"
            disabled={saveSourceMut.isPending || !editingSource}
            onClick={() => {
              if (!editingSource) return
              saveSourceMut.mutate({
                code: editingSource.code,
                max_available_usd: editCap,
                annual_interest_rate: editAprPct / 100,
                variable_fee_rate: editVarFeePct / 100,
                fixed_fee_usd: editFixedFee,
                is_active: editActive,
              })
            }}
            className="w-full min-h-[44px] rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-medium transition-colors disabled:opacity-60"
          >
            {saveSourceMut.isPending ? 'Saving…' : 'Save & Re-Optimize'}
          </button>
        }
      >
        {editingSource && (
          <div className="space-y-4">
            <div className="space-y-2">
              <SmoothSlider
                label="Max Available (USD)"
                ariaLabel="Max available USD"
                value={editCap}
                min={0}
                max={Math.max(10000000, editCap)}
                step={50000}
                formattedValue={formatUSD(editCap, true)}
                minLabel="$0"
                maxLabel={formatUSD(Math.max(10000000, editCap), true)}
                onChange={(v) => setEditCap(v)}
              />
              <input
                type="number"
                min={0}
                step={50000}
                value={editCap}
                onChange={(e) => setEditCap(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm num font-mono text-[var(--text-primary)]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                  APR (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={20}
                  step={0.1}
                  value={editAprPct}
                  onChange={(e) => setEditAprPct(Number(e.target.value))}
                  className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm num font-mono text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                  Variable Fee (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={10}
                  step={0.05}
                  value={editVarFeePct}
                  onChange={(e) => setEditVarFeePct(Number(e.target.value))}
                  className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm num font-mono text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                Fixed Fee (USD)
              </label>
              <input
                type="number"
                min={0}
                step={250}
                value={editFixedFee}
                onChange={(e) => setEditFixedFee(Number(e.target.value))}
                className="w-full min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm num font-mono text-[var(--text-primary)]"
              />
            </div>

            <label className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 px-3 py-2.5 text-xs cursor-pointer">
              <span className="font-medium text-[var(--text-primary)]">Source Active in Optimizer</span>
              <input
                type="checkbox"
                checked={editActive}
                onChange={(e) => setEditActive(e.target.checked)}
                className="w-4 h-4 accent-blue-600"
              />
            </label>
          </div>
        )}
      </ResponsiveDrawer>
    </div>
  )
}
