import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Bot,
  CheckCircle2,
  Coins,
  LogOut,
  Moon,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  XCircle,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api } from '../services/api'
import { TrezoraLogo } from '../components/ui'
import { useTheme } from '../context/ThemeContext'
import { formatUSD } from '../utils/format'

interface GuidedExperiencePageProps {
  onExitHome: () => void
  onOpenWorkspace: () => void
}

const STAGES = [
  { id: 1, label: 'Position' },
  { id: 2, label: 'Detect' },
  { id: 3, label: 'Investigate' },
  { id: 4, label: 'Simulate' },
  { id: 5, label: 'Optimize' },
  { id: 6, label: 'Verify' },
  { id: 7, label: 'Approve' },
]

export const GuidedExperiencePage: React.FC<GuidedExperiencePageProps> = ({
  onExitHome,
  onOpenWorkspace,
}) => {
  const { theme, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const [stage, setStage] = useState(1)

  // Real backend states
  const [dashboard, setDashboard] = useState<any>(null)
  const [forecast, setForecast] = useState<any>(null)
  const [loadingInit, setLoadingInit] = useState(true)
  const [initError, setInitError] = useState<string | null>(null)

  // Stage 3: AI investigation
  const [investigation, setInvestigation] = useState<any>(null)
  const [invLoading, setInvLoading] = useState(false)
  const [invError, setInvError] = useState<string | null>(null)

  // Stage 4: Live Scenario Simulation
  const [paymentDelayDays, setPaymentDelayDays] = useState(0)
  const [supplierDeltaUsd, setSupplierDeltaUsd] = useState(0)
  const [sgLimitUsd, setSgLimitUsd] = useState(2000000)
  const [bankRatePct, setBankRatePct] = useState(8.5)
  const [fxStressRate, setFxStressRate] = useState(1.35)
  const [scenarioResult, setScenarioResult] = useState<any>(null)
  const [scnLoading, setScnLoading] = useState(false)
  const [scnError, setScnError] = useState<string | null>(null)

  // Stage 5 & 6: Optimization & Verification
  const [optResult, setOptResult] = useState<any>(null)
  const [optLoading, setOptLoading] = useState(false)
  const [optError, setOptError] = useState<string | null>(null)
  const [policies, setPolicies] = useState<any[]>([])

  const loadInitialData = async () => {
    setLoadingInit(true)
    setInitError(null)
    try {
      const [dashRes, fcRes, polRes] = await Promise.all([
        api.get('/treasury/dashboard', { params: { horizon_days: 30 } }),
        api.get('/liquidity/forecast', { params: { entity_code: 'US', horizon_days: 30 } }),
        api.get('/compliance/policies').catch(() => ({ data: [] })),
      ])
      setDashboard(dashRes.data)
      setForecast(fcRes.data)
      setPolicies(Array.isArray(polRes.data) ? polRes.data : [])
    } catch (err: any) {
      setInitError(err?.response?.data?.detail || 'Unable to reach backend API. Ensure the server is running.')
    } finally {
      setLoadingInit(false)
    }
  }

  useEffect(() => {
    loadInitialData()
  }, [])

  const runInvestigation = async () => {
    setInvLoading(true)
    setInvError(null)
    try {
      const { data } = await api.post('/agents/investigate', {
        entity_code: 'US',
        horizon_days: 30,
        duration_days: 30,
        query: 'Why is the US subsidiary facing a projected liquidity shortfall?',
      })
      setInvestigation(data)
    } catch (err: any) {
      setInvError(err?.response?.data?.detail || 'Investigation request failed.')
    } finally {
      setInvLoading(false)
    }
  }

  const runScenario = async () => {
    setScnLoading(true)
    setScnError(null)
    try {
      const { data } = await api.post('/scenarios/run', {
        name: 'Guided Walkthrough Scenario',
        entity_code: 'US',
        horizon_days: 30,
        duration_days: 30,
        payment_delay_days: paymentDelayDays,
        cash_flow_delta_usd: supplierDeltaUsd,
        source_limits: { IC_SG: sgLimitUsd },
        source_rates: { EXT_BANK: bankRatePct / 100 },
        fx_stress_rate: fxStressRate,
        save: false,
      })
      setScenarioResult(data)
    } catch (err: any) {
      setScnError(err?.response?.data?.detail || 'Scenario calculation failed.')
    } finally {
      setScnLoading(false)
    }
  }

  const runOptimization = async () => {
    setOptLoading(true)
    setOptError(null)
    try {
      const { data } = await api.post('/funding/optimize', {
        entity_code: 'US',
        duration_days: 30,
      })
      setOptResult(data)
    } catch (err: any) {
      setOptError(err?.response?.data?.detail || 'Optimization failed.')
    } finally {
      setOptLoading(false)
    }
  }

  // Trigger live backend calls automatically when entering Stages 4/5 if not yet loaded
  useEffect(() => {
    if (stage === 4 && !scenarioResult && !scnLoading) {
      runScenario()
    }
    if ((stage === 5 || stage === 6 || stage === 7) && !optResult && !optLoading) {
      runOptimization()
    }
  }, [stage])

  const entities = dashboard?.cash_by_entity || []
  const dailySeries = forecast?.daily_balances || forecast?.series || []
  const minReserve = forecast?.min_cash_reserve_usd ?? forecast?.min_reserve_usd ?? 0
  const reqFunding = forecast?.required_funding_usd ?? dashboard?.total_funding_required_usd ?? 3500000
  const opt = optResult?.optimization
  const verification = optResult?.verification
  const allocs = opt?.allocations || []

  const goNext = () => setStage((s) => Math.min(7, s + 1))
  const goBack = () => setStage((s) => Math.max(1, s - 1))

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 h-16 px-5 lg:px-8 border-b border-line bg-surface/90 backdrop-blur-md flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button onClick={onExitHome} className="flex items-center gap-2 text-left">
            <TrezoraLogo size={28} />
            <span className="hidden sm:inline text-sm font-bold tracking-wider text-ink">TREZORA AI</span>
          </button>
          <span className="text-line">|</span>
          <span className="text-xs sm:text-sm font-semibold text-ink truncate">
            Experience Treasury Intelligence
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden md:inline text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-700 dark:text-amber-300">
            Synthetic Demo Data
          </span>
          <button
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="p-2 rounded-lg border border-line bg-surface-2 hover:bg-navy-750 text-ink-muted hover:text-ink transition-colors"
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>
          <button
            onClick={onExitHome}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface-2 hover:bg-navy-750 text-xs font-medium text-ink transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Exit</span>
          </button>
        </div>
      </header>

      {/* Progress Indicator */}
      <div className="border-b border-line bg-surface px-5 lg:px-8 py-3 overflow-x-auto">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-2 min-w-[600px]">
          {STAGES.map((st) => {
            const active = st.id === stage
            const done = st.id < stage
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setStage(st.id)}
                className="flex items-center gap-2 text-left group"
              >
                <span
                  className={`w-6 h-6 rounded-full text-[11px] font-bold flex items-center justify-center transition-colors ${
                    active
                      ? 'bg-brand text-white'
                      : done
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30'
                      : 'bg-surface-2 text-ink-muted border border-line'
                  }`}
                >
                  {done ? '✓' : st.id}
                </span>
                <span
                  className={`text-xs font-medium transition-colors ${
                    active ? 'text-ink font-bold' : done ? 'text-ink' : 'text-ink-muted group-hover:text-ink'
                  }`}
                >
                  {st.label}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-5 lg:px-8 py-8">
        {loadingInit ? (
          <div className="py-20 text-center text-sm text-ink-muted animate-pulse">
            Loading live treasury scenario from backend…
          </div>
        ) : initError ? (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
            <div className="text-sm font-semibold text-rose-700 dark:text-rose-200">{initError}</div>
            <button
              onClick={loadInitialData}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand text-white text-xs font-semibold"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Retry
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* STAGE 1 */}
            {stage === 1 && (
              <section className="space-y-6">
                <div>
                  <div className="text-xs font-bold uppercase tracking-widest text-brand">Stage 1 of 7</div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-ink mt-1">
                    One company. Multiple entities. Different liquidity positions.
                  </h1>
                  <p className="text-sm text-ink-muted mt-2 max-w-2xl">
                    A group-level cash balance alone does not tell the full liquidity story. Funds sit in separate legal entities with local reserve rules and transfer limits.
                  </p>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div className="p-4 rounded-xl border border-line bg-surface shadow-card">
                    <div className="text-[11px] font-medium text-ink-muted">Total Group Cash</div>
                    <div className="text-xl font-bold font-mono text-ink mt-1">
                      {formatUSD(dashboard?.total_global_cash_usd || 0, true)}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl border border-line bg-surface shadow-card">
                    <div className="text-[11px] font-medium text-ink-muted">30d Obligations</div>
                    <div className="text-xl font-bold font-mono text-ink mt-1">
                      {formatUSD(dashboard?.total_obligations_usd || 0, true)}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl border border-line bg-surface shadow-card">
                    <div className="text-[11px] font-medium text-ink-muted">Net Group Surplus</div>
                    <div className="text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">
                      {formatUSD(dashboard?.available_surplus_usd || 0, true)}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl border border-line bg-surface shadow-card">
                    <div className="text-[11px] font-medium text-ink-muted">Entities</div>
                    <div className="text-xl font-bold font-mono text-ink mt-1">{entities.length}</div>
                  </div>
                </div>

                <div className="rounded-xl border border-line bg-surface overflow-x-auto shadow-card">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-left text-ink-muted bg-surface-2 border-b border-line">
                        <th className="py-2.5 px-4 font-medium">Entity</th>
                        <th className="py-2.5 px-4 font-medium">Currency</th>
                        <th className="py-2.5 px-4 font-medium text-right">Available Cash</th>
                        <th className="py-2.5 px-4 font-medium text-right">Obligations</th>
                        <th className="py-2.5 px-4 font-medium text-right">Min Reserve</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {entities.map((e: any) => (
                        <tr key={e.code}>
                          <td className="py-2.5 px-4 font-semibold text-ink">{e.code} • {e.name}</td>
                          <td className="py-2.5 px-4 font-mono text-ink-muted">{e.currency}</td>
                          <td className="py-2.5 px-4 text-right font-mono text-ink">{formatUSD(e.cash_usd, true)}</td>
                          <td className="py-2.5 px-4 text-right font-mono text-ink-muted">{formatUSD(e.obligations_usd || 0, true)}</td>
                          <td className="py-2.5 px-4 text-right font-mono text-ink-muted">{formatUSD(e.min_reserve_usd || 0, true)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* STAGE 2 */}
            {stage === 2 && (
              <section className="space-y-6">
                <div>
                  <div className="text-xs font-bold uppercase tracking-widest text-rose-600 dark:text-rose-400">
                    Stage 2 of 7
                  </div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-ink mt-1">
                    A shortage is approaching.
                  </h1>
                  <p className="text-sm text-ink-muted mt-2 max-w-2xl">
                    Deterministic Python forecasting projects that the <strong>US subsidiary</strong> dips below its minimum reserve — requiring{' '}
                    <strong className="text-rose-600 dark:text-rose-400">{formatUSD(reqFunding, true)}</strong> in funding.
                  </p>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div className="p-4 rounded-xl border border-line bg-surface shadow-card">
                    <div className="text-[11px] text-ink-muted">Opening Cash (US)</div>
                    <div className="text-xl font-bold font-mono text-ink mt-1">
                      {formatUSD(forecast?.opening_balance_usd || 0, true)}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl border border-line bg-surface shadow-card">
                    <div className="text-[11px] text-ink-muted">Min Reserve</div>
                    <div className="text-xl font-bold font-mono text-amber-600 dark:text-amber-400 mt-1">
                      {formatUSD(minReserve, true)}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl border border-line bg-surface shadow-card">
                    <div className="text-[11px] text-ink-muted">Lowest Projected Cash</div>
                    <div className="text-xl font-bold font-mono text-rose-600 dark:text-rose-400 mt-1">
                      {formatUSD(forecast?.min_projected_balance_usd || 0, true)}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/5 shadow-card">
                    <div className="text-[11px] text-rose-600 dark:text-rose-300 font-semibold">Funding Required</div>
                    <div className="text-xl font-bold font-mono text-rose-600 dark:text-rose-400 mt-1">
                      {formatUSD(reqFunding, true)}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-line bg-surface p-5 shadow-card">
                  <div className="text-xs font-bold text-ink mb-3">US Subsidiary 30-Day Cash Trajectory vs Reserve Threshold</div>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={dailySeries}>
                        <defs>
                          <linearGradient id="guidedCashGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#1d4ed8" stopOpacity={0.25} />
                            <stop offset="95%" stopColor="#1d4ed8" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-line)" />
                        <XAxis dataKey="day" tickFormatter={(v) => `D${v}`} stroke="var(--slate-500)" fontSize={11} />
                        <YAxis tickFormatter={(v) => `$${(v / 1e6).toFixed(1)}M`} stroke="var(--slate-500)" fontSize={11} />
                        <Tooltip formatter={(val: any) => formatUSD(Number(val))} labelFormatter={(v) => `Day ${v}`} />
                        <ReferenceLine y={minReserve} stroke="#d97706" strokeDasharray="5 5" label="Min Reserve" />
                        <Area type="monotone" dataKey="closing_balance_usd" stroke="#1d4ed8" strokeWidth={2} fill="url(#guidedCashGrad)" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </section>
            )}

            {/* STAGE 3 */}
            {stage === 3 && (
              <section className="space-y-6">
                <div>
                  <div className="text-xs font-bold uppercase tracking-widest text-brand">Stage 3 of 7</div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-ink mt-1">
                    Why is the shortage happening?
                  </h1>
                  <p className="text-sm text-ink-muted mt-2 max-w-2xl">
                    Run the backend investigation engine to inspect cash-flow events, obligations, and entity positions. Deterministic tool outputs are clearly separated from optional LLM summaries.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    onClick={runInvestigation}
                    disabled={invLoading}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-sm font-semibold transition-colors disabled:opacity-60"
                  >
                    <Bot className="w-4 h-4" />
                    {invLoading ? 'Running Backend Investigation…' : 'Run Real Investigation'}
                  </button>
                  {investigation && (
                    <span className="text-xs font-mono px-2.5 py-1 rounded-md border border-line bg-surface-2 text-ink-muted">
                      Mode: {investigation.llm_mode || 'deterministic_fallback'}
                    </span>
                  )}
                </div>

                {invError && (
                  <div className="p-3 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-200">
                    {invError}
                  </div>
                )}

                {investigation ? (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-line bg-surface p-5 shadow-card space-y-2">
                      <div className="text-xs font-bold uppercase tracking-wider text-brand">Executive Summary</div>
                      <p className="text-sm text-ink leading-relaxed">
                        {investigation.executive_summary || investigation.summary || 'Investigation completed using deterministic treasury tools.'}
                      </p>
                    </div>
                    {Array.isArray(investigation.agent_runs) && investigation.agent_runs.length > 0 && (
                      <div className="rounded-xl border border-line bg-surface p-5 shadow-card">
                        <div className="text-xs font-bold text-ink mb-3">Executed Agent &amp; Tool Steps</div>
                        <div className="divide-y divide-line text-xs">
                          {investigation.agent_runs.map((run: any, idx: number) => (
                            <div key={run.id || idx} className="py-2.5 flex items-center justify-between gap-3">
                              <span className="font-semibold text-ink">{run.agent_name || run.role}</span>
                              <span className="font-mono text-[11px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                                {run.status || 'completed'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-line bg-surface p-8 text-center text-xs text-ink-muted">
                    Click <strong>Run Real Investigation</strong> above to execute the live multi-agent backend workflow.
                  </div>
                )}
              </section>
            )}

            {/* STAGE 4 */}
            {stage === 4 && (
              <section className="space-y-6">
                <div>
                  <div className="text-xs font-bold uppercase tracking-widest text-brand">Stage 4 of 7</div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-ink mt-1">
                    What if the financial situation changes?
                  </h1>
                  <p className="text-sm text-ink-muted mt-2 max-w-2xl">
                    Adjust any assumption below and recalculate live via <code className="font-mono text-xs">/api/scenarios/run</code> — real Python engine, zero static numbers.
                  </p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                  <div className="lg:col-span-5 rounded-xl border border-line bg-surface p-5 shadow-card space-y-4 text-xs">
                    <div className="flex items-center gap-2 font-bold text-ink">
                      <SlidersHorizontal className="w-4 h-4 text-brand" />
                      Scenario Assumptions
                    </div>

                    <label className="block space-y-1">
                      <div className="flex justify-between">
                        <span className="text-ink-muted">Payment Delay (days)</span>
                        <span className="font-mono font-semibold text-ink">{paymentDelayDays}d</span>
                      </div>
                      <input type="range" min={-5} max={15} step={1} value={paymentDelayDays} onChange={(e) => setPaymentDelayDays(Number(e.target.value))} className="w-full" />
                    </label>

                    <label className="block space-y-1">
                      <div className="flex justify-between">
                        <span className="text-ink-muted">Supplier Outflow Shift</span>
                        <span className="font-mono font-semibold text-ink">{formatUSD(supplierDeltaUsd, true)}</span>
                      </div>
                      <input type="range" min={-500000} max={1500000} step={250000} value={supplierDeltaUsd} onChange={(e) => setSupplierDeltaUsd(Number(e.target.value))} className="w-full" />
                    </label>

                    <label className="block space-y-1">
                      <div className="flex justify-between">
                        <span className="text-ink-muted">Singapore Intercompany Cap</span>
                        <span className="font-mono font-semibold text-ink">{formatUSD(sgLimitUsd, true)}</span>
                      </div>
                      <input type="range" min={500000} max={3000000} step={250000} value={sgLimitUsd} onChange={(e) => setSgLimitUsd(Number(e.target.value))} className="w-full" />
                    </label>

                    <label className="block space-y-1">
                      <div className="flex justify-between">
                        <span className="text-ink-muted">External Bank Rate (APR)</span>
                        <span className="font-mono font-semibold text-ink">{bankRatePct.toFixed(1)}%</span>
                      </div>
                      <input type="range" min={5} max={12} step={0.5} value={bankRatePct} onChange={(e) => setBankRatePct(Number(e.target.value))} className="w-full" />
                    </label>

                    <label className="block space-y-1">
                      <div className="flex justify-between">
                        <span className="text-ink-muted">USD/SGD FX Stress Rate</span>
                        <span className="font-mono font-semibold text-ink">{fxStressRate.toFixed(2)}</span>
                      </div>
                      <input type="range" min={1.25} max={1.55} step={0.01} value={fxStressRate} onChange={(e) => setFxStressRate(Number(e.target.value))} className="w-full" />
                    </label>

                    <button
                      onClick={runScenario}
                      disabled={scnLoading}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white font-semibold transition-colors disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${scnLoading ? 'animate-spin' : ''}`} />
                      {scnLoading ? 'Recalculating…' : 'Recalculate Scenario'}
                    </button>
                  </div>

                  <div className="lg:col-span-7 space-y-4">
                    {scnError && (
                      <div className="p-3 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-200">
                        {scnError}
                      </div>
                    )}
                    {scenarioResult && (
                      <div className="rounded-xl border border-line bg-surface p-5 shadow-card space-y-4">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold uppercase tracking-wider text-ink">Baseline vs Modified</span>
                          <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300">
                            Risk: {scenarioResult.risk_level}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-3 text-xs">
                          <div className="p-3 rounded-lg bg-surface-2 border border-line">
                            <div className="text-ink-muted">Baseline Funding Need</div>
                            <div className="text-base font-bold font-mono text-ink mt-0.5">
                              {formatUSD(scenarioResult.baseline?.forecast?.required_funding_usd || 0, true)}
                            </div>
                          </div>
                          <div className="p-3 rounded-lg bg-surface-2 border border-line">
                            <div className="text-ink-muted">Modified Funding Need</div>
                            <div className="text-base font-bold font-mono text-brand mt-0.5">
                              {formatUSD(scenarioResult.modified?.forecast?.required_funding_usd || 0, true)}
                            </div>
                          </div>
                          <div className="p-3 rounded-lg bg-surface-2 border border-line">
                            <div className="text-ink-muted">Baseline Cost</div>
                            <div className="text-base font-bold font-mono text-ink mt-0.5">
                              {formatUSD(scenarioResult.baseline?.optimization?.total_cost_usd || 0)}
                            </div>
                          </div>
                          <div className="p-3 rounded-lg bg-surface-2 border border-line">
                            <div className="text-ink-muted">Modified Cost</div>
                            <div className="text-base font-bold font-mono text-rose-600 dark:text-rose-400 mt-0.5">
                              {formatUSD(scenarioResult.modified?.optimization?.total_cost_usd || 0)}
                            </div>
                          </div>
                        </div>
                        <p className="text-xs text-ink-muted leading-relaxed">{scenarioResult.explanation}</p>
                      </div>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* STAGE 5 */}
            {stage === 5 && (
              <section className="space-y-6">
                <div>
                  <div className="text-xs font-bold uppercase tracking-widest text-brand">Stage 5 of 7</div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-ink mt-1">
                    Find a better way to fund the shortage.
                  </h1>
                  <p className="text-sm text-ink-muted mt-2 max-w-2xl">
                    Google OR-Tools evaluates intercompany capacity, interest rates, fees, and limits to minimize financing cost.
                  </p>
                </div>

                {optError && (
                  <div className="p-3 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs text-rose-700 dark:text-rose-200">
                    {optError}
                  </div>
                )}

                {optLoading || !opt ? (
                  <div className="py-12 text-center text-sm text-ink-muted animate-pulse">Solving optimal funding mix…</div>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                      <div className="p-4 rounded-xl border border-line bg-surface shadow-card">
                        <div className="text-[11px] text-ink-muted">Required Funding</div>
                        <div className="text-xl font-bold font-mono text-ink mt-1">{formatUSD(opt.required_amount_usd, true)}</div>
                      </div>
                      <div className="p-4 rounded-xl border border-line bg-surface shadow-card">
                        <div className="text-[11px] text-ink-muted">Optimized Cost</div>
                        <div className="text-xl font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-1">{formatUSD(opt.total_cost_usd)}</div>
                      </div>
                      <div className="p-4 rounded-xl border border-line bg-surface shadow-card">
                        <div className="text-[11px] text-ink-muted">Bank-Only Cost</div>
                        <div className="text-xl font-bold font-mono text-ink-muted mt-1">{formatUSD(opt.alternative_bank_only_cost_usd)}</div>
                      </div>
                      <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 shadow-card">
                        <div className="text-[11px] text-emerald-700 dark:text-emerald-300 font-semibold">Savings</div>
                        <div className="text-xl font-bold font-mono text-emerald-700 dark:text-emerald-400 mt-1">
                          {formatUSD(opt.savings_usd)} ({opt.savings_pct?.toFixed(1)}%)
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-line bg-surface overflow-x-auto shadow-card">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="text-left text-ink-muted bg-surface-2 border-b border-line">
                            <th className="py-2.5 px-4 font-medium">Source</th>
                            <th className="py-2.5 px-4 font-medium text-right">Allocated</th>
                            <th className="py-2.5 px-4 font-medium text-right">Interest</th>
                            <th className="py-2.5 px-4 font-medium text-right">Total Cost</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {allocs.map((a: any) => (
                            <tr key={a.source_code}>
                              <td className="py-2.5 px-4 font-semibold text-ink">{a.source_name || a.source_code}</td>
                              <td className="py-2.5 px-4 text-right font-mono text-ink">{formatUSD(a.amount_usd, true)}</td>
                              <td className="py-2.5 px-4 text-right font-mono text-ink-muted">{formatUSD(a.interest_cost_usd || 0)}</td>
                              <td className="py-2.5 px-4 text-right font-mono font-semibold text-ink">{formatUSD(a.total_cost_usd || 0)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* STAGE 6 */}
            {stage === 6 && (
              <section className="space-y-6">
                <div>
                  <div className="text-xs font-bold uppercase tracking-widest text-brand">Stage 6 of 7</div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-ink mt-1">
                    A recommendation is not enough. It must be verified.
                  </h1>
                  <p className="text-sm text-ink-muted mt-2 max-w-2xl">
                    Every proposed plan passes independent Python validation checks and internal treasury policy review.
                  </p>
                </div>

                <div className="rounded-xl border border-line bg-surface p-5 shadow-card space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-ink">Independent Verification Checks</span>
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        verification?.verified
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                      }`}
                    >
                      {verification?.verified ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                      {verification?.verified ? 'VERIFIED' : 'PENDING / FAILED'}
                    </span>
                  </div>

                  <div className="divide-y divide-line text-xs">
                    {(verification?.checks || []).map((chk: any, idx: number) => (
                      <div key={idx} className="py-2.5 flex items-center justify-between gap-3">
                        <span className="text-ink font-medium">{chk.name || chk.check || chk.description}</span>
                        <span
                          className={`inline-flex items-center gap-1 font-mono text-[11px] ${
                            chk.passed ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {chk.passed ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                          {chk.passed ? 'PASS' : 'FAIL'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {policies.length > 0 && (
                  <div className="rounded-xl border border-line bg-surface p-5 shadow-card space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-ink">Applicable Treasury Policies ({policies.length})</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      {policies.slice(0, 4).map((p: any) => (
                        <div key={p.id || p.code} className="p-3 rounded-lg bg-surface-2 border border-line">
                          <div className="font-semibold text-ink">{p.title || p.name}</div>
                          <div className="text-[11px] text-ink-muted mt-0.5 line-clamp-2">{p.description || p.summary}</div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* STAGE 7 */}
            {stage === 7 && (
              <section className="space-y-6">
                <div>
                  <div className="text-xs font-bold uppercase tracking-widest text-brand">Stage 7 of 7</div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-ink mt-1">
                    Intelligence supports decisions. People authorize them.
                  </h1>
                  <p className="text-sm text-ink-muted mt-2 max-w-2xl">
                    Trezora never executes autonomous transfers. Authorized approver roles review cost, verification, and compliance status before sign-off.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="p-4 rounded-xl border border-line bg-surface shadow-card">
                    <div className="flex items-center gap-2 text-xs text-ink-muted mb-1">
                      <Coins className="w-4 h-4 text-brand" /> Estimated Cost
                    </div>
                    <div className="text-lg font-bold font-mono text-ink">
                      {opt ? formatUSD(opt.total_cost_usd) : '—'}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl border border-line bg-surface shadow-card">
                    <div className="flex items-center gap-2 text-xs text-ink-muted mb-1">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" /> Verification Status
                    </div>
                    <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                      {verification?.verified ? 'Verified' : 'Pending'}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl border border-line bg-surface shadow-card">
                    <div className="flex items-center gap-2 text-xs text-ink-muted mb-1">
                      <ShieldAlert className="w-4 h-4 text-amber-600" /> Approval Required
                    </div>
                    <div className="text-lg font-bold text-ink">Human Sign-Off</div>
                  </div>
                </div>

                <div className="rounded-2xl border border-brand/30 bg-brand-soft/40 p-6 space-y-4">
                  <p className="text-sm font-medium text-ink leading-relaxed">
                    &ldquo;Trezora transforms treasury management from monitoring financial positions into proactive, explainable and verifiable decision-making.&rdquo;
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <button
                      onClick={() => {
                        onOpenWorkspace()
                        navigate('/')
                      }}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-sm font-semibold transition-colors"
                    >
                      Explore Treasury Workspace
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      onClick={onExitHome}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-line bg-surface hover:bg-surface-2 text-ink text-sm font-semibold transition-colors"
                    >
                      Return to Home
                    </button>
                  </div>
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      {/* Bottom Step Navigation */}
      <footer className="sticky bottom-0 z-20 border-t border-line bg-surface/95 backdrop-blur px-5 lg:px-8 py-3">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <button
            onClick={goBack}
            disabled={stage === 1}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-line bg-surface-2 hover:bg-navy-750 text-xs font-semibold text-ink disabled:opacity-40 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>

          <span className="text-xs font-mono text-ink-muted">
            Stage {stage} / 7
          </span>

          {stage < 7 ? (
            <button
              onClick={goNext}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold transition-colors"
            >
              Continue
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          ) : (
            <button
              onClick={onOpenWorkspace}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold transition-colors"
            >
              Open Workspace
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </footer>
    </div>
  )
}
