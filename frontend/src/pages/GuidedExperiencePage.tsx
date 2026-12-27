import React, { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileCode2,
  Lock,
  Moon,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sun,
  UserCheck,
} from 'lucide-react'
import { api, getSSEUrl } from '../services/api'
import { useTheme } from '../context/ThemeContext'
import { useAuth } from '../context/AuthContext'
import { KpiTile, ResponsiveDrawer, SectionCard, StatusPill } from '../components/ui'
import { formatUSD } from '../utils/format'

interface GuidedExperiencePageProps {
  onExitHome: () => void
  onOpenWorkspace: () => void
}

const STEPS = [
  { id: 1, title: 'Cash & Alerts' },
  { id: 2, title: 'Hedged Funding' },
  { id: 3, title: 'Tamper Shield' },
  { id: 4, title: 'Self-Correcting AI' },
  { id: 5, title: 'RBAC & ISO 20022' },
]

export const GuidedExperiencePage: React.FC<GuidedExperiencePageProps> = ({
  onExitHome,
  onOpenWorkspace,
}) => {
  const { theme, toggleTheme } = useTheme()
  const { user, isAuthenticated, switchDemoUser } = useAuth()
  const navigate = useNavigate()

  const [step, setStep] = useState(1)
  const [resetting, setResetting] = useState(false)
  const [resetDone, setResetDone] = useState(false)

  // Step 1 live summary
  const [dashboard, setDashboard] = useState<any>(null)
  const [snrrAlert, setSnrrAlert] = useState<any>(null)

  // Step 2 optimizer
  const [optData, setOptData] = useState<any>(null)
  const [optLoading, setOptLoading] = useState(false)

  // Step 3 tamper shield
  const [tamperData, setTamperData] = useState<any>(null)
  const [tamperLoading, setTamperLoading] = useState(false)

  // Step 4 SSE pipeline
  const [pipeRunning, setPipeRunning] = useState(false)
  const [pipeResult, setPipeResult] = useState<any>(null)
  const [pipeIntervention, setPipeIntervention] = useState<any>(null)
  const [pipeCount, setPipeCount] = useState(0)

  // Step 5 RBAC & ISO 20022
  const [pendingApproval, setPendingApproval] = useState<any>(null)
  const [rbacStatus, setRbacStatus] = useState<'idle' | 'blocked_403' | 'approved'>('idle')
  const [rbacBusy, setRbacBusy] = useState(false)
  const [rbacMsg, setRbacMsg] = useState<string | null>(null)
  const [isoPreview, setIsoPreview] = useState<any>(null)

  const loadBaseline = async () => {
    try {
      const [dashRes, regRes] = await Promise.all([
        api.get('/treasury/dashboard', { params: { horizon_days: 30 } }),
        api.get('/regulatory/alerts').catch(() => ({ data: { alerts: [] } })),
      ])
      setDashboard(dashRes.data)
      setSnrrAlert(regRes.data?.alerts?.[0] || null)
    } catch {
      // Keep UI responsive even during reset
    }
  }

  const loadApprovals = async () => {
    try {
      const { data } = await api.get('/approvals')
      const list: any[] = Array.isArray(data) ? data : []
      const target = list.find((a) => a.status === 'pending') || list[0] || null
      setPendingApproval(target)
      if (target?.status === 'approved') {
        setRbacStatus('approved')
      }
    } catch {
      setPendingApproval(null)
    }
  }

  useEffect(() => {
    loadBaseline()
  }, [])

  useEffect(() => {
    if (step === 5 && isAuthenticated) {
      loadApprovals()
    }
  }, [step, isAuthenticated])

  const handleResetDemo = async () => {
    setResetting(true)
    setResetDone(false)
    try {
      await api.post('/demo/reset')
      setOptData(null)
      setTamperData(null)
      setPipeResult(null)
      setPipeIntervention(null)
      setPipeCount(0)
      setRbacStatus('idle')
      setRbacMsg(null)
      setIsoPreview(null)
      await loadBaseline()
      if (isAuthenticated) await loadApprovals()
      setResetDone(true)
      setTimeout(() => setResetDone(false), 2000)
    } finally {
      setResetting(false)
    }
  }

  const runOptimizer = async () => {
    setOptLoading(true)
    try {
      const { data } = await api.post('/funding/optimize', {
        entity_code: 'US',
        duration_days: 30,
      })
      setOptData(data)
    } finally {
      setOptLoading(false)
    }
  }

  const toggleTamper = async () => {
    if (tamperData) {
      setTamperData(null)
      return
    }
    setTamperLoading(true)
    try {
      const { data } = await api.post('/funding/verify-demo-tamper', {
        entity_code: 'US',
        duration_days: 30,
      })
      setTamperData(data)
    } finally {
      setTamperLoading(false)
    }
  }

  const triggerPipeline = async () => {
    setPipeRunning(true)
    setPipeResult(null)
    setPipeIntervention(null)
    setPipeCount(0)
    try {
      const token = localStorage.getItem('trezora_token')
      const res = await fetch(getSSEUrl('/agents/investigate/stream'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          entity_code: 'US',
          horizon_days: 30,
          duration_days: 30,
          query: 'Optimize US deficit with full GIFT-IFSC compliance checks.',
        }),
      })
      if (!res.ok || !res.body) return
      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      const seen = new Set<string>()
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const chunks = buffer.split('\n\n')
        buffer = chunks.pop() ?? ''
        for (const chunk of chunks) {
          const lines = chunk.split('\n')
          let event = 'message'
          const dataLines: string[] = []
          for (const l of lines) {
            if (l.startsWith('event:')) event = l.slice(6).trim()
            else if (l.startsWith('data:')) dataLines.push(l.slice(5).trim())
          }
          if (!dataLines.length) continue
          try {
            const payload = JSON.parse(dataLines.join('\n'))
            if (event === 'agent_completed' && payload.agent_name) {
              seen.add(payload.agent_name)
              setPipeCount(seen.size)
            } else if (event === 'policy_intervention' && payload.policy_intervention) {
              setPipeIntervention(payload.policy_intervention)
            } else if (event === 'complete') {
              setPipeResult(payload)
              if (payload.policy_intervention) setPipeIntervention(payload.policy_intervention)
              setPipeCount(9)
            }
          } catch {
            // ignore partial frame
          }
        }
      }
    } finally {
      setPipeRunning(false)
    }
  }

  const ensureDemoApproval = async (): Promise<any | null> => {
    const { data } = await api.get('/approvals')
    const list: any[] = Array.isArray(data) ? data : []
    const existing = list.find((a) => a.status === 'pending') || list[0]
    if (existing) {
      setPendingApproval(existing)
      return existing
    }
    // Create one via approvals endpoint if queue is empty
    const optRes = await api.post('/funding/optimize', { entity_code: 'US', duration_days: 30 })
    const created = await api.post('/approvals', {
      funding_plan_id: optRes.data?.funding_plan_id || optRes.data?.id,
      title: 'US $3.5M Hedged Pool Plan',
    })
    setPendingApproval(created.data)
    return created.data
  }

  const demoRbacBlock = async () => {
    setRbacBusy(true)
    setRbacMsg(null)
    try {
      await switchDemoUser('manager@trezora.demo')
      const target = await ensureDemoApproval()
      if (!target) {
        setRbacMsg('No approval record available.')
        return
      }
      if (target.status === 'approved') {
        setRbacStatus('approved')
        setRbacMsg('Plan already approved. Reset demo to replay the 403 gate.')
        return
      }
      await api.post(`/approvals/${target.id}/approve`, { comments: 'Manager attempt' })
      setRbacStatus('approved')
    } catch (err: any) {
      if (err?.response?.status === 403) {
        setRbacStatus('blocked_403')
        setRbacMsg('HTTP 403 · Blocked by POL-APR-004: Manager cannot approve >$1M plans.')
      } else {
        setRbacMsg(err?.response?.data?.detail || 'Unable to test approval gate.')
      }
    } finally {
      setRbacBusy(false)
    }
  }

  const switchElenaAndApprove = async () => {
    setRbacBusy(true)
    setRbacMsg(null)
    try {
      await switchDemoUser('approver@trezora.demo')
      const target = pendingApproval || (await ensureDemoApproval())
      if (!target) return
      if (target.status !== 'approved') {
        const res = await api.post(`/approvals/${target.id}/approve`, {
          comments: 'Approved under POL-APR-004',
        })
        setPendingApproval(res.data)
      }
      setRbacStatus('approved')
      setRbacMsg('Approved by Elena Rostova (Approver). Ready to preview ISO 20022.')
      const iso = await api.get(`/approvals/${target.id}/iso20022`)
      setIsoPreview(iso.data)
    } catch (err: any) {
      setRbacMsg(err?.response?.data?.detail || 'Unable to complete approval.')
    } finally {
      setRbacBusy(false)
    }
  }

  const currentStep = STEPS[step - 1]
  const opt = optData?.optimization
  const strategy = opt?.strategy_comparison
  const snrrMeta = snrrAlert?.metadata || {}

  return (
    <div className="min-h-[100dvh] bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col justify-between">
      {/* Minimal Top Bar */}
      <header className="sticky top-0 z-30 h-14 px-4 sm:px-6 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onExitHome}
            className="inline-flex items-center gap-1.5 min-h-[40px] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Exit to Workspace</span>
            <span className="sm:hidden">Exit</span>
          </button>
          <span className="text-[var(--border-strong)]">·</span>
          <span className="font-display text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate">
            TREZORA · Guided Tour
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] transition-colors"
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={handleResetDemo}
            disabled={resetting}
            aria-label="Reset demo state"
            title="Reset Demo"
            className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${resetting ? 'animate-spin' : ''} ${resetDone ? 'text-emerald-500' : ''}`} />
          </button>
        </div>
      </header>

      {/* 5-Step Progress Indicator */}
      <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 sm:px-6 py-3">
        {/* Desktop clickable pills */}
        <div className="hidden md:flex max-w-5xl mx-auto items-center justify-between gap-2">
          {STEPS.map((st) => {
            const active = st.id === step
            const done = st.id < step
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => setStep(st.id)}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 min-h-[38px] rounded-lg border text-xs font-medium whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-indigo-500/10 border-indigo-500/30 text-[var(--brand-ink)] font-semibold'
                    : done
                    ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                    : 'bg-[var(--bg-subtle)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span className="num font-mono text-[11px]">{done ? '✓' : `${st.id}.`}</span>
                <span>{st.title}</span>
              </button>
            )
          })}
        </div>

        {/* Mobile thin bar + label */}
        <div className="md:hidden space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--text-primary)]">
              Step {step} of 5 · {currentStep.title}
            </span>
            <span className="num font-mono text-[var(--text-muted)]">{step * 20}%</span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
            <div
              className="h-full bg-[var(--accent)] transition-all duration-200"
              style={{ width: `${step * 20}%` }}
            />
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 flex items-center max-w-[1200px] w-full mx-auto px-4 sm:px-6 pt-6 sm:pt-8 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))]">
        {/* STEP 1: Global Cash & GIFT-IFSC Alerts */}
        {step === 1 && (
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-center space-y-3">
              <StatusPill variant="info" label="Step 1 of 5" />
              <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
                Global Cash &amp; GIFT-IFSC Alerts
              </h1>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Group cash hides entity-level shortages. Trezora flags the US Day 5 breach and the onshore SNRR sweep clock automatically.
              </p>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onOpenWorkspace()
                    navigate('/')
                  }}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--text-primary)] transition-colors"
                >
                  <span>Open Live Overview</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <KpiTile
                label="Group Cash"
                value={formatUSD(dashboard?.total_global_cash_usd ?? 26000000, true)}
                delta="6 Entities"
                deltaTone="neutral"
              />
              <KpiTile
                label="US Shortfall"
                value="-$3.5M"
                delta="Day 5 Breach"
                deltaTone="block"
              />
              <KpiTile
                label="SNRR Clock"
                value={`Day ${snrrMeta.working_day_elapsed ?? 26}/30`}
                delta={`${snrrMeta.working_days_remaining ?? 4}d left`}
                deltaTone="warn"
              />
            </div>
          </div>
        )}

        {/* STEP 2: FX-Hedged Optimization */}
        {step === 2 && (
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-center space-y-3">
              <StatusPill variant="info" label="Step 2 of 5" />
              <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
                FX-Hedged Optimization
              </h1>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Deterministic ACT/365 pricing compares external USD debt against unhedged and 30-day forward-hedged intercompany pools.
              </p>
              <button
                type="button"
                onClick={runOptimizer}
                disabled={optLoading}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 min-h-[44px] rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold transition-colors disabled:opacity-60"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{optLoading ? 'Optimizing…' : 'Run Optimizer'}</span>
              </button>
            </div>

            <SectionCard
              className="lg:col-span-7"
              title="3-Strategy Comparison ($3.5M · 30d)"
              badge={opt ? <StatusPill variant="pass" label="Computed" /> : undefined}
              noPadding
            >
              {!opt ? (
                <div className="py-12 px-5 text-center text-xs text-[var(--text-muted)]">
                  Click <strong>Run Optimizer</strong> to solve the exact deterministic cost table.
                </div>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)] text-xs">
                  {(Array.isArray(strategy) && strategy.length > 0
                    ? strategy
                    : [
                        {
                          label: 'External USD Bank Only',
                          total_cost_usd: opt.alternative_bank_only_cost_usd ?? 21886.99,
                          badge: 'High Cost',
                          tone: 'neutral',
                        },
                        {
                          label: 'Unhedged IC Pool',
                          total_cost_usd: opt.total_cost_usd ?? 16613.02,
                          badge: 'FX Exposed',
                          tone: 'warn',
                        },
                        {
                          label: 'Hedged IC Pool',
                          total_cost_usd: opt.hedged_total_cost_usd ?? 18154.12,
                          badge: 'Recommended',
                          tone: 'pass',
                        },
                      ]
                  ).map((row: any, idx: number) => {
                    const isRec =
                      String(row.label || row.name || '').toLowerCase().includes('hedged ic') ||
                      idx === 2
                    return (
                      <div
                        key={idx}
                        className={`px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 ${
                          isRec ? 'bg-emerald-500/5' : ''
                        }`}
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="font-medium text-[var(--text-primary)] truncate">
                            {row.label || row.name || `Strategy ${idx + 1}`}
                          </div>
                          <StatusPill
                            variant={isRec ? 'pass' : idx === 1 ? 'warn' : 'neutral'}
                            label={isRec ? 'Recommended' : idx === 1 ? 'FX Exposed' : 'Bank Baseline'}
                          />
                        </div>
                        <div className="num font-mono font-semibold text-base text-[var(--text-primary)] shrink-0">
                          {formatUSD(row.total_cost_usd ?? row.all_in_cost_usd ?? 0)}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </SectionCard>
          </div>
        )}

        {/* STEP 3: AI Hallucination Shield */}
        {step === 3 && (
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-center space-y-3">
              <StatusPill variant="info" label="Step 3 of 5" />
              <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
                AI Hallucination Shield
              </h1>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Every plan passes independent decimal recalculation before submission. Any tampered figure is caught and locked instantly.
              </p>
              <button
                type="button"
                onClick={toggleTamper}
                disabled={tamperLoading}
                className={`w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 min-h-[44px] rounded-lg text-xs font-semibold transition-colors disabled:opacity-60 ${
                  tamperData
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    : 'bg-rose-600 hover:bg-rose-500 text-white'
                }`}
              >
                {tamperData ? (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Restore Verified Plan</span>
                  </>
                ) : (
                  <>
                    <ShieldAlert className="w-4 h-4" />
                    <span>{tamperLoading ? 'Testing…' : 'Simulate Tamper'}</span>
                  </>
                )}
              </button>
            </div>

            <SectionCard
              className="lg:col-span-7"
              title="Deterministic Verifier Gate"
              badge={
                <StatusPill
                  variant={tamperData ? 'block' : 'pass'}
                  label={tamperData ? 'BLOCKED' : 'VERIFIED'}
                />
              }
            >
              {tamperData ? (
                <div className="space-y-3 text-xs">
                  <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 p-3.5 flex items-start gap-2.5">
                    <Lock className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="font-semibold text-[var(--text-primary)]">
                        Submission Locked — Discrepancy Caught
                      </div>
                      <div className="num font-mono text-[var(--text-secondary)]">
                        {tamperData.tampered_field}: {formatUSD(tamperData.tampered_delta_usd)} mismatch
                        (reported {formatUSD(tamperData.tampered_reported_cost_usd)} vs exact{' '}
                        {formatUSD(tamperData.actual_cost_usd)})
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="py-6 flex items-center gap-3 text-xs text-[var(--text-secondary)]">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>
                    All ACT/365 interest, fee, FX hedge, and lender cap checks passed. Click <strong>Simulate Tamper</strong> to inject a -$5,000 error.
                  </span>
                </div>
              )}
            </SectionCard>
          </div>
        )}

        {/* STEP 4: Self-Correcting 9-Agent Pipeline */}
        {step === 4 && (
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-center space-y-3">
              <StatusPill variant="info" label="Step 4 of 5" />
              <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
                Self-Correcting 9-Agent Pipeline
              </h1>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Compliance intercepts the unconstrained draft, flags breaches, and forces the optimizer to emit a FEMA-safe hedged plan.
              </p>
              <button
                type="button"
                onClick={triggerPipeline}
                disabled={pipeRunning}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 min-h-[44px] rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold transition-colors disabled:opacity-60"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>{pipeRunning ? `Streaming (${pipeCount}/9)…` : 'Trigger Investigation'}</span>
              </button>
            </div>

            <SectionCard
              className="lg:col-span-7"
              title="Policy Intercept → Auto Re-Plan"
              badge={
                <StatusPill
                  variant={pipeRunning ? 'info' : pipeIntervention ? 'warn' : 'neutral'}
                  label={
                    pipeRunning
                      ? `${pipeCount}/9 Running`
                      : pipeIntervention
                      ? 'Re-Planned v2'
                      : 'Standby'
                  }
                  dot={pipeRunning}
                />
              }
            >
              {pipeIntervention?.before_plan && pipeIntervention?.after_plan ? (
                <div className="space-y-3 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusPill variant="warn" label="POL-IC-001 / REG-FEMA-002 Block → Auto Re-Plan v2" />
                  </div>
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 font-mono num space-y-1.5">
                    <div className="text-[var(--text-muted)]">
                      <strong className="text-rose-600 dark:text-rose-400">v1 Blocked:</strong>{' '}
                      <span className="line-through">
                        {formatUSD(pipeIntervention.before_plan.ic_sg_usd, true)} SG +{' '}
                        {formatUSD(pipeIntervention.before_plan.ic_uk_usd, true)} UK
                      </span>
                    </div>
                    <div className="text-[var(--text-primary)]">
                      <strong className="text-emerald-600 dark:text-emerald-400">v2 Compliant:</strong>{' '}
                      {formatUSD(pipeIntervention.after_plan.ic_sg_usd, true)} SG +{' '}
                      {formatUSD(pipeIntervention.after_plan.ic_uk_usd, true)} UK + 30d FX Hedge
                    </div>
                  </div>
                  {pipeResult?.verification?.verified && (
                    <div className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>9/9 Agents Complete · Verified</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-10 text-center text-xs text-[var(--text-muted)]">
                  Click <strong>Trigger Investigation</strong> to stream the live SSE self-correction cycle.
                </div>
              )}
            </SectionCard>
          </div>
        )}

        {/* STEP 5: RBAC Gate & ISO 20022 FCSS Preview */}
        {step === 5 && (
          <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-center space-y-3">
              <StatusPill variant="info" label="Step 5 of 5" />
              <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
                RBAC Gate &amp; ISO 20022 FCSS
              </h1>
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                Plans above $1M enforce Approver-only sign-off. Once approved, Trezora renders a simulated GIFT-IFSC FCSS <span className="font-mono text-xs text-[var(--text-primary)]">pacs.008</span> payload.
              </p>
              <button
                type="button"
                onClick={() => {
                  onOpenWorkspace()
                  navigate('/')
                }}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 min-h-[44px] rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold transition-colors"
              >
                <span>Launch Full Workspace</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <SectionCard
              className="lg:col-span-7"
              title="Interactive Sign-Off & Settlement"
              badge={
                <StatusPill
                  variant={
                    rbacStatus === 'approved'
                      ? 'pass'
                      : rbacStatus === 'blocked_403'
                      ? 'block'
                      : 'neutral'
                  }
                  label={
                    rbacStatus === 'approved'
                      ? 'Approved'
                      : rbacStatus === 'blocked_403'
                      ? '403 Blocked'
                      : user?.role || 'Demo Ready'
                  }
                />
              }
            >
              <div className="space-y-3.5 text-xs">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={demoRbacBlock}
                    disabled={rbacBusy}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] rounded-lg border border-rose-500/35 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 font-semibold transition-colors disabled:opacity-60"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Test Manager 403</span>
                  </button>
                  <button
                    type="button"
                    onClick={switchElenaAndApprove}
                    disabled={rbacBusy}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition-colors disabled:opacity-60"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Switch to Elena Rostova &amp; Approve</span>
                  </button>
                </div>

                {rbacMsg && (
                  <div
                    className={`rounded-lg border px-3 py-2.5 ${
                      rbacStatus === 'approved'
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                        : 'border-rose-500/30 bg-rose-500/10 text-rose-800 dark:text-rose-200'
                    }`}
                  >
                    {rbacMsg}
                  </div>
                )}

                {isoPreview && (
                  <button
                    type="button"
                    onClick={() => setIsoPreview((p: any) => ({ ...p, _open: true }))}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 min-h-[42px] rounded-lg border border-indigo-500/30 bg-indigo-500/10 text-[var(--brand-ink)] font-semibold transition-colors"
                  >
                    <FileCode2 className="w-4 h-4" />
                    <span>Open Simulated pacs.008 Preview</span>
                  </button>
                )}
              </div>
            </SectionCard>
          </div>
        )}
      </main>

      {/* Fixed Bottom Step Navigation Bar */}
      <footer className="fixed bottom-0 inset-x-0 z-20 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md py-3 px-4 safe-bottom">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            disabled={step === 1}
            className="inline-flex items-center justify-center gap-1.5 px-4 min-h-[44px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--text-primary)] disabled:opacity-40 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Previous</span>
          </button>

          <span className="hidden sm:inline num font-mono text-xs text-[var(--text-muted)]">
            Step {step} / 5
          </span>

          {step < 5 ? (
            <button
              type="button"
              onClick={() => setStep((s) => Math.min(5, s + 1))}
              className="inline-flex items-center justify-center gap-1.5 px-5 min-h-[44px] rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold transition-colors"
            >
              <span>Next Step</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onOpenWorkspace()
                navigate('/')
              }}
              className="inline-flex items-center justify-center gap-1.5 px-5 min-h-[44px] rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold transition-colors"
            >
              <span>Launch Workspace</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </footer>

      {/* ISO 20022 Drawer inside Tour */}
      <ResponsiveDrawer
        open={Boolean(isoPreview?._open)}
        onClose={() => setIsoPreview((p: any) => (p ? { ...p, _open: false } : null))}
        title="ISO 20022 (pacs.008)"
        subtitle={isoPreview?.settlement_rail}
      >
        {isoPreview && (
          <div className="space-y-3 text-xs">
            <StatusPill
              variant="warn"
              label="SIMULATED PREVIEW — NO LIVE BANK EXECUTION"
              className="w-full justify-center"
            />
            <div className="num font-mono text-[11px] text-[var(--text-secondary)]">
              MsgId: {isoPreview.message_id} · {formatUSD(isoPreview.total_amount_usd)}
            </div>
            <pre className="p-3 rounded-lg bg-slate-950 text-[#F1F5F9] font-mono text-[11px] leading-relaxed overflow-x-auto max-h-80">
              {isoPreview.xml_payload}
            </pre>
          </div>
        )}
      </ResponsiveDrawer>
    </div>
  )
}
