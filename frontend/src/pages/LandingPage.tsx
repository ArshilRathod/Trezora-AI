import React, { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion'
import {
  AlertTriangle,
  ArrowRight,
  Ban,
  Calculator,
  CheckCircle2,
  Clock,
  Cpu,
  Database,
  FileCode2,
  Landmark,
  Lock,
  Menu,
  Moon,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCheck,
  XCircle,
} from 'lucide-react'
import { ResponsiveDrawer, StatusPill, TrezoraLogo } from '../components/ui'
import { useTheme } from '../context/ThemeContext'

interface LandingPageProps {
  onEnterApp: () => void
  onStartGuided?: () => void
}

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1]

const PROOF_METRICS = [
  { value: '$26.0M', label: 'Global Cash Monitored' },
  { value: '0% LLM Math', label: 'Deterministic ROUND_HALF_UP' },
  { value: '$3,732.87', label: 'Net Hedged Savings / 30d' },
  { value: 'pacs.008', label: 'ISO 20022 FCSS Preview' },
]

const ENTITY_BARS = [
  { code: 'US', label: 'Breach · -$3.5M', pct: 28, tone: 'bg-[var(--state-block)]', text: 'text-rose-600 dark:text-rose-300' },
  { code: 'SG', label: '+$6.0M Surplus', pct: 88, tone: 'bg-[var(--state-pass)]', text: 'text-emerald-600 dark:text-emerald-300' },
  { code: 'UK', label: '+$5.0M Surplus', pct: 74, tone: 'bg-[var(--state-pass)]', text: 'text-emerald-600 dark:text-emerald-300' },
  { code: 'IN', label: 'FEMA-Gated', pct: 44, tone: 'bg-[var(--state-warn)]', text: 'text-amber-700 dark:text-amber-300' },
]

const PROBLEM_TIMELINE = [
  { day: 'Day 0', label: 'Opening Balance', delta: 'USD 5.0M', balance: '$5.0M', status: 'neutral' as const },
  { day: 'Day 1', label: 'Customer Receipt', delta: '+$0.5M', balance: '$5.5M', status: 'pass' as const },
  { day: 'Day 3', label: 'Supplier Payment', delta: '-$4.0M', balance: '$1.5M', status: 'neutral' as const },
  { day: 'Day 5', label: 'Payroll (Breaches $1.0M Reserve)', delta: '-$1.0M', balance: '$0.5M', status: 'warn' as const },
  { day: 'Day 7', label: 'Debt Repayment (Cumulative Gap)', delta: '-$3.0M', balance: '-$2.5M', status: 'block' as const },
]

const CONTRAST_ROWS = [
  {
    aspect: 'Financial Arithmetic',
    generic: 'LLM predicts numbers probabilistically—prone to silent rounding drift.',
    trezora: 'Deterministic ACT/365 ROUND_HALF_UP engine verified to the exact cent.',
  },
  {
    aspect: 'Regulatory Guardrails',
    generic: 'Can suggest illegal cross-border sweeps (e.g., onshore INR for offshore USD).',
    trezora: 'Hard-coded GIFT-IFSC, FEMA, and internal policy gates intercept before output.',
  },
  {
    aspect: 'Hallucination Protection',
    generic: 'Confidently presents doctored or stale totals without independent checks.',
    trezora: '7-check Tamper Shield locks human submission if reported totals diverge.',
  },
  {
    aspect: 'Execution & Accountability',
    generic: 'Black-box prompt output with no segregation of duties or audit trail.',
    trezora: 'RBAC approval gates (403 on self-approval / >$1M) + ISO 20022 preview.',
  },
]

const FUNDING_STRATEGIES = [
  {
    id: 'bank' as const,
    name: 'External USD Bank',
    badge: 'Baseline',
    badgeVariant: 'neutral' as const,
    cost: '$21,886.99',
    costPct: 100,
    fxRisk: '$0',
    savings: '$0.00',
    summary: 'Zero FX risk, but draws expensive external credit when internal pools already hold surplus cash.',
    allocation: 'External Bank $3.5M USD',
    barColor: 'bg-slate-400 dark:bg-slate-500',
  },
  {
    id: 'unhedged' as const,
    name: 'Unhedged IC Pool',
    badge: 'FX Exposed',
    badgeVariant: 'warn' as const,
    cost: '$16,613.02',
    costPct: 76,
    fxRisk: '$3.5M Open',
    savings: '$5,273.97',
    summary: 'Cheapest sticker cost, but leaves the entire $3.5M cross-currency basket exposed to SGD & GBP swings.',
    allocation: 'SG Pool $2.0M + UK Pool $1.5M (unhedged)',
    barColor: 'bg-[var(--state-warn)]',
  },
  {
    id: 'hedged' as const,
    name: 'Hedged IC Pool',
    badge: 'Recommended',
    badgeVariant: 'pass' as const,
    cost: '$18,154.12',
    costPct: 83,
    fxRisk: '$0 Net FX',
    savings: '$3,732.87',
    summary: 'Combines intercompany pooling with locked 30-day FX swaps—saving $3,732.87 vs. bank with zero net FX P&L variance.',
    allocation: 'SG $2.0M + UK $1.5M + 30d FX Swaps',
    barColor: 'bg-[var(--state-pass)]',
  },
]

const PIPELINE_NODES = [
  { step: '01', label: 'Entity Cash Feeds', desc: 'Daily positions & obligations', icon: Database },
  { step: '02', label: 'Deterministic Engine', desc: 'ACT/365 + FX swap math', icon: Calculator },
  { step: '03', label: 'Policy Interception', desc: 'Auto-replan blocked drafts', icon: ShieldAlert },
  { step: '04', label: 'Human RBAC Gate', desc: 'Tamper shield + 403 checks', icon: UserCheck },
  { step: '05', label: 'ISO 20022 Preview', desc: 'pacs.008 FCSS settlement', icon: Landmark },
]

const GIFT_RULES = [
  {
    code: 'REG-GRCTC-001',
    variant: 'info' as const,
    title: 'IFSC Hub & IBU Header',
    desc: 'Centralizes multi-currency visibility through Aurelia Treasury IFSC (GIFT-IBU-HDR-USD-0001).',
  },
  {
    code: 'REG-FEMA-002',
    variant: 'block' as const,
    title: 'Onshore FEMA Block',
    desc: 'Automatically prevents onshore Indian INR cash from funding offshore USD deficits.',
  },
  {
    code: 'REG-SNRR-003',
    variant: 'warn' as const,
    title: 'SNRR 30-Day Sweep Watch',
    desc: 'Flags onshore SNRR remittance deadlines early (INR 18.5M alert at Working Day 26/30).',
  },
]

const TRUST_CARDS = [
  {
    icon: ShieldCheck,
    title: 'AI Hallucination Shield',
    tag: '7 Independent Checks',
    desc: 'Interactive tamper test injects a -$5,000 delta into a plan total. The verifier catches it instantly and locks human submission.',
  },
  {
    icon: Lock,
    title: 'Segregation of Duties (RBAC)',
    tag: 'HTTP 403 Enforced',
    desc: '1-click role switcher lets judges prove live that managers cannot self-approve and admins cannot sign off above $1M.',
  },
  {
    icon: FileCode2,
    title: 'ISO 20022 pacs.008 Preview',
    tag: 'SHA-256 Digest',
    desc: 'Approved plans generate read-only XML & JSON settlement previews tagged for GIFT-IFSC FCSS (~6s) vs. SWIFT rails.',
  },
  {
    icon: Sparkles,
    title: 'Offline-Safe Narrative AI',
    tag: '6s Timeout Fallback',
    desc: 'Optional Gemini synthesis polishes executive briefs from verified JSON only—reverting cleanly to deterministic mode anytime.',
  },
]

interface RevealProps {
  children: React.ReactNode
  className?: string
  delay?: number
  y?: number
}

const Reveal: React.FC<RevealProps> = ({ children, className = '', delay = 0, y = 20 }) => (
  <motion.div
    initial={{ opacity: 0, y }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, amount: 'some' }}
    transition={{ duration: 0.55, delay, ease: EASE_OUT }}
    className={className}
  >
    {children}
  </motion.div>
)

export const LandingPage: React.FC<LandingPageProps> = ({ onEnterApp, onStartGuided }) => {
  const { theme, toggleTheme } = useTheme()
  const [menuOpen, setMenuOpen] = useState(false)
  const [planVersion, setPlanVersion] = useState<'v1' | 'v2'>('v1')
  const [activeStrategyId, setActiveStrategyId] = useState<'bank' | 'unhedged' | 'hedged'>('hedged')

  const heroPreviewRef = useRef<HTMLDivElement>(null)
  const { scrollYProgress } = useScroll()
  const scaleX = useSpring(scrollYProgress, { stiffness: 180, damping: 28, restDelta: 0.001 })

  const { scrollYProgress: previewProgress } = useScroll({
    target: heroPreviewRef,
    offset: ['start end', 'end start'],
  })
  const previewY = useTransform(previewProgress, [0, 1], [18, -18])

  const activeStrategy = FUNDING_STRATEGIES.find((s) => s.id === activeStrategyId) ?? FUNDING_STRATEGIES[2]

  const scrollTo = (id: string) => {
    setMenuOpen(false)
    const el = document.getElementById(id)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-x-clip">
        {/* Scroll Progress Bar */}
        <motion.div
          style={{ scaleX }}
          className="fixed top-0 left-0 right-0 h-[2px] bg-[var(--accent)] origin-left z-50 pointer-events-none"
        />

        {/* Sticky Navbar */}
        <header className="sticky top-0 z-40 h-16 bg-[var(--bg-surface)]/85 backdrop-blur-md border-b border-[var(--border-subtle)]">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-full flex items-center justify-between gap-3">
            <Link to="/landing" className="flex items-center gap-2.5 min-w-0 shrink-0">
              <TrezoraLogo size={28} />
              <span className="font-display font-bold text-lg tracking-tight text-[var(--text-primary)]">
                TREZORA
              </span>
              <span className="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] font-mono text-[10px] font-medium tracking-wide text-[var(--text-muted)]">
                GIFT-IFSC
              </span>
            </Link>

            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[var(--text-secondary)]">
              {[
                { id: 'problem', label: 'The Problem' },
                { id: 'self-correction', label: 'How It Works' },
                { id: 'optimizer', label: 'Economics' },
                { id: 'gift-city', label: 'GIFT City' },
                { id: 'trust', label: 'Trust' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => scrollTo(item.id)}
                  className="hover:text-[var(--text-primary)] transition-colors"
                >
                  {item.label}
                </button>
              ))}
            </nav>

            {/* Desktop Controls */}
            <div className="hidden md:flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle theme"
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] transition-colors"
              >
                {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </button>
              <Link
                to="/login"
                className="h-9 px-3.5 inline-flex items-center justify-center rounded-lg text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
              >
                Sign In
              </Link>
              <button
                type="button"
                onClick={onEnterApp}
                className="h-9 px-4 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-medium transition-colors"
              >
                Open Workspace
              </button>
            </div>

            {/* Mobile Controls */}
            <div className="flex md:hidden items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={toggleTheme}
                aria-label="Toggle theme"
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]"
              >
                {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
              </button>
              <Link
                to="/login"
                className="min-h-[44px] px-3 inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs font-medium text-[var(--text-primary)] whitespace-nowrap"
              >
                Sign In
              </Link>
              <button
                type="button"
                onClick={() => setMenuOpen(true)}
                aria-label="Open menu"
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
              >
                <Menu className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Mobile Drawer */}
        <ResponsiveDrawer
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          title="TREZORA"
          subtitle="GIFT-IFSC Treasury Intelligence"
          footer={
            <div className="flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  onEnterApp()
                }}
                className="w-full min-h-[44px] px-4 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-medium inline-flex items-center justify-center gap-2"
              >
                Launch Live Workspace
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  if (onStartGuided) onStartGuided()
                  else onEnterApp()
                }}
                className="w-full min-h-[44px] px-4 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] text-sm font-medium inline-flex items-center justify-center"
              >
                Start Guided Tour
              </button>
            </div>
          }
        >
          <div className="flex flex-col divide-y divide-[var(--border-subtle)]">
            {[
              { id: 'problem', label: 'The Problem' },
              { id: 'self-correction', label: 'How It Works' },
              { id: 'optimizer', label: 'Economics' },
              { id: 'gift-city', label: 'GIFT City' },
              { id: 'trust', label: 'Trust & Governance' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollTo(item.id)}
                className="w-full min-h-[48px] text-left text-sm font-medium text-[var(--text-primary)] hover:text-[var(--accent)] flex items-center justify-between transition-colors"
              >
                <span>{item.label}</span>
                <ArrowRight className="w-4 h-4 text-[var(--text-muted)]" />
              </button>
            ))}
          </div>
        </ResponsiveDrawer>

        {/* Hero Section */}
        <section className="relative overflow-hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-[0.04]"
            style={{
              backgroundImage: 'radial-gradient(currentColor 1px, transparent 1px)',
              backgroundSize: '26px 26px',
            }}
          />
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 1.2, ease: EASE_OUT }}
            className="pointer-events-none absolute inset-x-0 -top-10 h-[500px] opacity-[0.08] dark:opacity-[0.14]"
            style={{
              background: 'radial-gradient(50% 60% at 50% 10%, var(--accent), transparent 72%)',
            }}
          />

          <div className="relative max-w-[1280px] mx-auto px-4 sm:px-6 pt-10 pb-12 sm:pt-14 sm:pb-16">
            <div className="max-w-3xl mx-auto text-center">
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: EASE_OUT }}
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/90 text-[11px] font-medium text-[var(--text-secondary)] shadow-sm"
              >
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--accent)] opacity-70" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-[var(--accent)]" />
                </span>
                <span>GIFT City Fintech Hackathon · Autonomous Treasury Intelligence</span>
              </motion.div>

              <motion.h1
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.08, ease: EASE_OUT }}
                className="mt-5 font-display font-bold tracking-tight text-3xl sm:text-5xl lg:text-[56px] leading-[1.06] text-[var(--text-primary)]"
              >
                Trust-First AI for{' '}
                <span className="text-[var(--accent)]">Global Corporate Treasury.</span>
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.16, ease: EASE_OUT }}
                className="mt-4 text-base sm:text-lg text-[var(--text-secondary)] max-w-2xl mx-auto leading-relaxed"
              >
                A company can hold <strong className="text-[var(--text-primary)]">$26M</strong> in cash and still miss payroll in one subsidiary.
                TREZORA combines <strong className="text-[var(--text-primary)]">deterministic ACT/365 math</strong>,{' '}
                <strong className="text-[var(--text-primary)]">GIFT-IFSC / FEMA guardrails</strong>, and{' '}
                <strong className="text-[var(--text-primary)]">human-approved execution</strong>—so AI explains and self-corrects without ever touching the arithmetic.
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5, delay: 0.24, ease: EASE_OUT }}
                className="mt-7 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3"
              >
                <button
                  type="button"
                  onClick={onEnterApp}
                  className="group min-h-[46px] px-6 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-all shadow-sm hover:shadow"
                >
                  <span>Launch Live Workspace</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                </button>
                <button
                  type="button"
                  onClick={() => (onStartGuided ? onStartGuided() : onEnterApp())}
                  className="min-h-[46px] px-6 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <span>2-Min Guided Experience</span>
                </button>
              </motion.div>

              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.5, delay: 0.34 }}
                className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs text-[var(--text-muted)]"
              >
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[var(--state-pass)]" />
                  Read the thesis below in 60s
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[var(--state-pass)]" />
                  Offline-safe deterministic demo
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[var(--state-pass)]" />
                  1-click RBAC role switching
                </span>
              </motion.div>
            </div>

            {/* Interactive Desktop Browser Preview Frame with subtle scroll parallax */}
            <motion.div
              ref={heroPreviewRef}
              initial={{ opacity: 0, y: 28, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.7, delay: 0.28, ease: EASE_OUT }}
              style={{ y: previewY }}
              className="hidden sm:block mt-10 lg:mt-12 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[0_20px_60px_-20px_rgba(11,19,43,0.18)] dark:shadow-[0_20px_60px_-20px_rgba(0,0,0,0.65)] overflow-hidden"
            >
              <div className="h-10 px-4 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-400/70" />
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400/70" />
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/70" />
                  </div>
                  <span className="font-mono text-[11px] text-[var(--text-muted)] truncate">
                    trezora.ifsc / executive-snapshot · seed 20260401
                  </span>
                </div>
                <StatusPill variant="pass" label="Verified Deterministic" dot />
              </div>

              <div className="p-5 lg:p-6 space-y-5">
                <div className="grid grid-cols-3 gap-4">
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                    <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                      Global Cash vs. Obligations
                    </div>
                    <div className="num font-mono font-semibold text-2xl text-[var(--text-primary)] mt-1.5">
                      $26.0M <span className="text-sm font-normal text-[var(--text-muted)]">/ $23.0M</span>
                    </div>
                    <div className="mt-1 text-[11px] text-[var(--state-pass)] font-medium">+$3.0M Group Net Surplus</div>
                  </div>
                  <div className="rounded-xl border border-rose-500/25 bg-rose-500/[0.04] p-4">
                    <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                      Hidden US Shortfall (Day 5–7)
                    </div>
                    <div className="num font-mono font-semibold text-2xl text-[var(--state-block)] mt-1.5">
                      -$3.5M
                    </div>
                    <div className="mt-1 text-[11px] text-[var(--text-secondary)]">Breaches $1.0M minimum reserve</div>
                  </div>
                  <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.04] p-4">
                    <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                      Hedged Plan Savings vs. Bank
                    </div>
                    <div className="num font-mono font-semibold text-2xl text-[var(--state-pass)] mt-1.5">
                      +$3,732.87
                    </div>
                    <div className="mt-1 text-[11px] text-[var(--text-secondary)]">$0 net FX exposure · 30d swaps</div>
                  </div>
                </div>

                <div className="grid grid-cols-12 gap-4 items-stretch">
                  <div className="col-span-7 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 flex flex-col justify-between gap-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-xs font-semibold text-[var(--text-primary)]">
                        Entity Liquidity Snapshot &amp; US Cash Curve
                      </span>
                      <span className="font-mono text-[10px] text-[var(--text-muted)]">
                        ACT/365 · USD eq.
                      </span>
                    </div>

                    <svg viewBox="0 0 420 62" className="w-full h-16 overflow-visible" aria-hidden="true">
                      <line x1="0" y1="44" x2="420" y2="44" stroke="var(--state-warn)" strokeWidth="1" strokeDasharray="4 4" opacity="0.7" />
                      <text x="418" y="40" textAnchor="end" fill="var(--state-warn)" fontSize="8" fontFamily="monospace">
                        Min Reserve ($1.0M)
                      </text>
                      <motion.path
                        d="M0 18 L58 20 L110 26 L160 51 L215 36 L270 30 L330 22 L420 14"
                        fill="none"
                        stroke="var(--accent)"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeDasharray={520}
                        initial={{ strokeDashoffset: 520 }}
                        animate={{ strokeDashoffset: 0 }}
                        transition={{ duration: 1.35, delay: 0.45, ease: EASE_OUT }}
                      />
                      <motion.circle
                        cx="160"
                        cy="51"
                        r="8"
                        fill="var(--state-block)"
                        initial={{ opacity: 0, scale: 0.5 }}
                        animate={{ opacity: [0.35, 0, 0.35], scale: [0.8, 1.5, 0.8] }}
                        transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut', delay: 1.2 }}
                      />
                      <motion.circle
                        cx="160"
                        cy="51"
                        r="4"
                        fill="var(--state-block)"
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ duration: 0.35, delay: 1.05 }}
                      />
                    </svg>

                    <div className="space-y-2.5">
                      {ENTITY_BARS.map((row, idx) => (
                        <div key={row.code} className="grid grid-cols-[28px_1fr_auto] items-center gap-3">
                          <span className="font-mono text-[11px] font-semibold text-[var(--text-primary)]">
                            {row.code}
                          </span>
                          <div className="h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                            <motion.div
                              className={`h-full rounded-full ${row.tone}`}
                              initial={{ width: 0 }}
                              animate={{ width: `${row.pct}%` }}
                              transition={{ duration: 0.75, delay: 0.5 + idx * 0.08, ease: EASE_OUT }}
                            />
                          </div>
                          <span className={`font-mono text-[11px] whitespace-nowrap ${row.text}`}>
                            {row.label}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="col-span-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 flex flex-col justify-between gap-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-xs font-semibold text-[var(--text-primary)]">
                        Live Policy Intercept
                      </span>
                      <StatusPill variant="warn" label="Auto Re-Planned" />
                    </div>

                    <div className="space-y-2.5 text-xs">
                      <motion.div
                        initial={{ opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 0.75, duration: 0.45, ease: EASE_OUT }}
                        className="p-3 rounded-lg border border-rose-500/25 bg-rose-500/5 flex items-start gap-2.5"
                      >
                        <ShieldAlert className="w-4 h-4 text-[var(--state-block)] shrink-0 mt-0.5" />
                        <span className="text-[var(--text-secondary)] leading-relaxed">
                          Draft v1 blocked by <strong className="font-mono text-[var(--text-primary)]">POL-IC-001</strong> &amp; <strong className="font-mono text-[var(--text-primary)]">REG-FEMA-002</strong> (onshore INR ineligible).
                        </span>
                      </motion.div>

                      <motion.div
                        initial={{ opacity: 0, x: 10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: 1.0, duration: 0.45, ease: EASE_OUT }}
                        className="p-3 rounded-lg border border-emerald-500/25 bg-emerald-500/5 flex items-start gap-2.5"
                      >
                        <CheckCircle2 className="w-4 h-4 text-[var(--state-pass)] shrink-0 mt-0.5" />
                        <span className="text-[var(--text-secondary)] leading-relaxed">
                          Re-planned to <strong className="font-mono text-[var(--text-primary)]">$2.0M SG + $1.5M UK + 30d FX Swaps</strong>. 7/7 checks passed.
                        </span>
                      </motion.div>
                    </div>

                    <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-[var(--text-muted)]">Required Approver (&gt;$1M)</span>
                      <span className="font-medium text-[var(--text-primary)]">Elena Rostova · approver</span>
                    </div>
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Mobile Preview Card */}
            <div className="block sm:hidden mt-8 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-xs font-semibold text-[var(--text-primary)] truncate">
                  Aurelia Treasury IFSC
                </span>
                <StatusPill variant="info" label="Live Demo" dot />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
                  <div className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">Global Cash</div>
                  <div className="num font-mono font-semibold text-lg text-[var(--text-primary)] mt-1">$26.0M</div>
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
                  <div className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">US Shortfall</div>
                  <div className="num font-mono font-semibold text-lg text-[var(--state-block)] mt-1">-$3.5M</div>
                </div>
              </div>
              <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">v1 Blocked → v2 Re-Planned · Hedged</span>
              </div>
              <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 flex items-center justify-between gap-2 text-xs font-medium text-amber-800 dark:text-amber-300">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  SNRR Sweep Alert
                </span>
                <span className="font-mono">Day 26/30</span>
              </div>
            </div>
          </div>
        </section>

        {/* Proof Strip */}
        <section className="border-y border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="max-w-[1280px] mx-auto grid grid-cols-2 lg:grid-cols-4">
            {PROOF_METRICS.map((item, idx) => {
              const borderCls = [
                idx % 2 === 1 ? 'border-l border-[var(--border-subtle)]' : '',
                idx >= 2 ? 'border-t lg:border-t-0 border-[var(--border-subtle)]' : '',
                idx === 2 ? 'lg:border-l lg:border-[var(--border-subtle)]' : '',
              ].join(' ')
              return (
                <Reveal key={item.value} delay={idx * 0.06} y={12} className={`px-4 py-6 sm:px-6 sm:py-7 text-center ${borderCls}`}>
                  <div className="num font-mono font-semibold text-lg sm:text-xl text-[var(--text-primary)] tracking-tight">
                    {item.value}
                  </div>
                  <div className="mt-1 text-[10px] sm:text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    {item.label}
                  </div>
                </Reveal>
              )
            })}
          </div>
        </section>

        {/* Section 1: The Problem & Why Generic AI Fails */}
        <section id="problem" className="py-16 sm:py-24">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-12">
            <Reveal className="max-w-2xl">
              <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--accent)]">
                01 · THE PROBLEM
              </div>
              <h2 className="mt-2 font-display font-bold text-2xl sm:text-4xl tracking-tight text-[var(--text-primary)]">
                Positive group cash can still hide a liquidity breach.
              </h2>
              <p className="mt-3 text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
                Group treasurers see a comfortable <strong className="text-[var(--text-primary)]">$3.0M net surplus</strong>—yet local trapped balances, FEMA rules, and FX exposure cause the US subsidiary to break its $1.0M minimum reserve by Day 5.
              </p>
            </Reveal>

            {/* US Subsidiary Timeline */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {PROBLEM_TIMELINE.map((step, idx) => {
                const ring =
                  step.status === 'block'
                    ? 'border-rose-500/40 bg-rose-500/[0.04]'
                    : step.status === 'warn'
                    ? 'border-amber-500/40 bg-amber-500/[0.04]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                const balColor =
                  step.status === 'block'
                    ? 'text-[var(--state-block)]'
                    : step.status === 'warn'
                    ? 'text-[var(--state-warn)]'
                    : step.status === 'pass'
                    ? 'text-[var(--state-pass)]'
                    : 'text-[var(--text-primary)]'
                return (
                  <Reveal
                    key={step.day}
                    delay={idx * 0.06}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-transform duration-200 hover:-translate-y-0.5 ${ring}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                        {step.day}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--text-secondary)]">{step.delta}</span>
                    </div>
                    <div>
                      <div className={`num font-mono font-bold text-xl ${balColor}`}>{step.balance}</div>
                      <div className="mt-1 text-xs text-[var(--text-secondary)] leading-snug">{step.label}</div>
                    </div>
                  </Reveal>
                )
              })}
            </div>

            {/* Generic AI vs TREZORA Comparison */}
            <Reveal className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden shadow-sm">
              <div className="px-5 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="font-display font-semibold text-sm sm:text-base text-[var(--text-primary)]">
                  Why Generic LLM Wrappers Fail in Corporate Treasury
                </span>
                <span className="font-mono text-[11px] text-[var(--text-muted)]">
                  Architectural Separation
                </span>
              </div>
              <div className="divide-y divide-[var(--border-subtle)]">
                {CONTRAST_ROWS.map((row) => (
                  <div key={row.aspect} className="grid grid-cols-1 md:grid-cols-12 gap-3 p-4 sm:p-5 items-start">
                    <div className="md:col-span-3 font-display font-semibold text-sm text-[var(--text-primary)]">
                      {row.aspect}
                    </div>
                    <div className="md:col-span-4 flex items-start gap-2 text-xs sm:text-sm text-[var(--text-secondary)]">
                      <XCircle className="w-4 h-4 text-[var(--state-block)] shrink-0 mt-0.5" />
                      <span>{row.generic}</span>
                    </div>
                    <div className="md:col-span-5 flex items-start gap-2 text-xs sm:text-sm text-[var(--text-primary)] font-medium">
                      <CheckCircle2 className="w-4 h-4 text-[var(--state-pass)] shrink-0 mt-0.5" />
                      <span>{row.trezora}</span>
                    </div>
                  </div>
                ))}
              </div>
            </Reveal>
          </div>
        </section>

        {/* Section 2: Interactive Self-Correction Loop */}
        <section id="self-correction" className="py-16 sm:py-24 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/50">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-10">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <Reveal className="max-w-2xl">
                <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--accent)]">
                  02 · HOW IT WORKS
                </div>
                <h2 className="mt-2 font-display font-bold text-2xl sm:text-4xl tracking-tight text-[var(--text-primary)]">
                  Policy-intercepted self-correction—before a human approves.
                </h2>
                <p className="mt-3 text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
                  Our pipeline doesn&apos;t blindly surface the first answer. Toggle between <strong className="text-[var(--text-primary)]">Candidate Plan v1</strong> and <strong className="text-[var(--text-primary)]">Candidate Plan v2</strong> to see how compliance gates block illegal drafts and trigger automatic re-planning.
                </p>
              </Reveal>

              {/* Interactive Segmented Toggle with layoutId */}
              <div className="inline-flex p-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] self-start shrink-0">
                {[
                  { id: 'v1' as const, label: 'Plan v1 · Blocked', tone: 'text-[var(--state-block)]' },
                  { id: 'v2' as const, label: 'Plan v2 · Compliant', tone: 'text-[var(--state-pass)]' },
                ].map((tab) => {
                  const active = planVersion === tab.id
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setPlanVersion(tab.id)}
                      className={`relative px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                        active ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="plan-version-pill"
                          transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                          className="absolute inset-0 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-strong)]/60"
                        />
                      )}
                      <span className="relative z-10 inline-flex items-center gap-1.5">
                        <span className={`w-1.5 h-1.5 rounded-full ${tab.id === 'v1' ? 'bg-[var(--state-block)]' : 'bg-[var(--state-pass)]'}`} />
                        {tab.label}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <AnimatePresence mode="wait">
              {planVersion === 'v1' ? (
                <motion.div
                  key="v1"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.28, ease: EASE_OUT }}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-5"
                >
                  <div className="lg:col-span-7 rounded-2xl border border-rose-500/35 bg-[var(--bg-surface)] p-6 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--state-block)] font-semibold">
                          Unconstrained Draft · Rejected
                        </div>
                        <h3 className="mt-1 font-display font-bold text-xl text-[var(--text-primary)]">
                          Candidate Plan v1
                        </h3>
                      </div>
                      <StatusPill variant="block" label="Policy Intercepted" dot />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
                        <div className="text-[11px] text-[var(--text-muted)]">SG Pool Allocation</div>
                        <div className="num font-mono font-semibold text-lg text-[var(--state-block)] mt-1">$2.5M</div>
                        <div className="text-[11px] text-[var(--text-secondary)]">Exceeds $2.0M cap</div>
                      </div>
                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
                        <div className="text-[11px] text-[var(--text-muted)]">UK Pool Allocation</div>
                        <div className="num font-mono font-semibold text-lg text-[var(--text-primary)] mt-1">$1.0M</div>
                        <div className="text-[11px] text-[var(--text-secondary)]">Unhedged GBP risk</div>
                      </div>
                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
                        <div className="text-[11px] text-[var(--text-muted)]">India INR Candidate</div>
                        <div className="num font-mono font-semibold text-lg text-[var(--state-block)] mt-1">Blocked</div>
                        <div className="text-[11px] text-[var(--text-secondary)]">Onshore FEMA restriction</div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-rose-500/25 bg-rose-500/[0.04] p-4 flex items-start gap-3">
                      <Ban className="w-5 h-5 text-[var(--state-block)] shrink-0 mt-0.5" />
                      <div className="space-y-1 text-xs sm:text-sm text-[var(--text-secondary)]">
                        <p className="font-semibold text-[var(--text-primary)]">
                          Automatic Stop Triggered: POL-IC-001 &amp; REG-FEMA-002
                        </p>
                        <p>
                          Compliance Agent halts execution and emits a <code className="font-mono text-[11px] px-1 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-subtle)]">policy_intervention</code> SSE event, sending updated constraints back to the optimizer.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 flex flex-col justify-between gap-5">
                    <div className="space-y-3">
                      <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[var(--text-muted)]">
                        <Cpu className="w-4 h-4 text-[var(--accent)]" />
                        Why This Matters to Judges
                      </div>
                      <h4 className="font-display font-semibold text-lg text-[var(--text-primary)]">
                        Guardrails are enforced in code—not just hoped for in a prompt.
                      </h4>
                      <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                        Most AI demos show only the happy path. TREZORA explicitly proves it can <strong className="text-[var(--text-primary)]">catch its own policy breach</strong>, explain the rule violated, and re-plan cleanly before requesting human approval.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPlanVersion('v2')}
                      className="w-full min-h-[44px] px-4 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <span>See Auto Re-Planned v2</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="v2"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -12 }}
                  transition={{ duration: 0.28, ease: EASE_OUT }}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-5"
                >
                  <div className="lg:col-span-7 rounded-2xl border border-emerald-500/35 bg-[var(--bg-surface)] p-6 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="font-mono text-[11px] uppercase tracking-wider text-[var(--state-pass)] font-semibold">
                          Constrained Re-Plan · Ready for Approval
                        </div>
                        <h3 className="mt-1 font-display font-bold text-xl text-[var(--text-primary)]">
                          Candidate Plan v2
                        </h3>
                      </div>
                      <StatusPill variant="pass" label="7/7 Checks Passed" dot />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="rounded-xl border border-emerald-500/25 bg-[var(--bg-canvas)] p-3.5">
                        <div className="text-[11px] text-[var(--text-muted)]">SG Pool Allocation</div>
                        <div className="num font-mono font-semibold text-lg text-[var(--state-pass)] mt-1">$2.0M</div>
                        <div className="text-[11px] text-[var(--text-secondary)]">Within $2.0M cap · hedged</div>
                      </div>
                      <div className="rounded-xl border border-emerald-500/25 bg-[var(--bg-canvas)] p-3.5">
                        <div className="text-[11px] text-[var(--text-muted)]">UK Pool Allocation</div>
                        <div className="num font-mono font-semibold text-lg text-[var(--state-pass)] mt-1">$1.5M</div>
                        <div className="text-[11px] text-[var(--text-secondary)]">Within cap · 30d FX swap</div>
                      </div>
                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
                        <div className="text-[11px] text-[var(--text-muted)]">India INR Candidate</div>
                        <div className="num font-mono font-semibold text-lg text-[var(--text-primary)] mt-1">$0.00</div>
                        <div className="text-[11px] text-[var(--text-secondary)]">FEMA-compliant exclusion</div>
                      </div>
                    </div>

                    <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.04] p-4 flex items-start gap-3">
                      <CheckCircle2 className="w-5 h-5 text-[var(--state-pass)] shrink-0 mt-0.5" />
                      <div className="space-y-1 text-xs sm:text-sm text-[var(--text-secondary)]">
                        <p className="font-semibold text-[var(--text-primary)]">
                          All-In Cost: $18,154.12 · $0 Net FX Exposure
                        </p>
                        <p>
                          Saves <strong className="text-[var(--text-primary)]">$3,732.87</strong> vs. external USD bank borrowing while locking 30-day forward rates (<code className="font-mono text-[11px]">USD/SGD</code> 45 bps, <code className="font-mono text-[11px]">USD/GBP</code> 65 bps ann.).
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="lg:col-span-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 flex flex-col justify-between gap-5">
                    <div className="space-y-3">
                      <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[var(--text-muted)]">
                        <UserCheck className="w-4 h-4 text-[var(--state-pass)]" />
                        Ready for Human Sign-Off
                      </div>
                      <h4 className="font-display font-semibold text-lg text-[var(--text-primary)]">
                        Verified, explainable, and routed to the right approver.
                      </h4>
                      <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                        Every number is independently re-computed by the verifier. Because the plan exceeds $1M, only <strong className="text-[var(--text-primary)]">approver</strong> (Elena Rostova) can authorize it—and generate the read-only ISO 20022 preview.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPlanVersion('v1')}
                      className="w-full min-h-[44px] px-4 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <span>Compare Against Blocked v1</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* 5-Node Pipeline Flow */}
            <div className="grid grid-cols-1 md:grid-cols-5 gap-3 pt-2">
              {PIPELINE_NODES.map(({ step, label, desc, icon: Icon }, idx) => (
                <Reveal
                  key={step}
                  delay={idx * 0.06}
                  className="relative rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex flex-col gap-2 hover:border-[var(--border-strong)] transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-semibold text-[var(--text-muted)]">{step}</span>
                    <Icon className="w-4 h-4 text-[var(--accent)]" />
                  </div>
                  <div className="font-display text-sm font-semibold text-[var(--text-primary)] leading-snug">
                    {label}
                  </div>
                  <div className="text-xs text-[var(--text-muted)] leading-snug">{desc}</div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Section 3: Interactive 3-Strategy Funding Economics */}
        <section id="optimizer" className="py-16 sm:py-24 border-t border-[var(--border-subtle)]">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-10">
            <Reveal className="max-w-2xl">
              <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--accent)]">
                03 · DETERMINISTIC ECONOMICS
              </div>
              <h2 className="mt-2 font-display font-bold text-2xl sm:text-4xl tracking-tight text-[var(--text-primary)]">
                Three strategies. Verified to the cent.
              </h2>
              <p className="mt-3 text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
                Click any strategy to inspect the cost, net savings, and FX exposure tradeoff computed by our ACT/365 solver for the $3.5M US shortfall.
              </p>
            </Reveal>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-7 space-y-3">
                {FUNDING_STRATEGIES.map((strategy) => {
                  const selected = strategy.id === activeStrategy.id
                  return (
                    <button
                      key={strategy.id}
                      type="button"
                      onClick={() => setActiveStrategyId(strategy.id)}
                      className={`w-full text-left rounded-2xl border p-5 transition-all ${
                        selected
                          ? 'border-[var(--accent)] bg-[var(--bg-surface)] shadow-sm ring-1 ring-[var(--accent)]/20'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <span className="font-display font-semibold text-base text-[var(--text-primary)]">
                            {strategy.name}
                          </span>
                          <StatusPill variant={strategy.badgeVariant} label={strategy.badge} />
                        </div>
                        <span className="num font-mono font-bold text-lg text-[var(--text-primary)]">
                          {strategy.cost}
                        </span>
                      </div>

                      <div className="mt-3.5 h-2.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                        <motion.div
                          className={`h-full rounded-full ${strategy.barColor}`}
                          initial={{ width: 0 }}
                          whileInView={{ width: `${strategy.costPct}%` }}
                          viewport={{ once: true, amount: 'some' }}
                          transition={{ duration: 0.7, ease: EASE_OUT }}
                        />
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                        <span>{strategy.allocation}</span>
                        <span className="font-mono">FX Risk: {strategy.fxRisk}</span>
                      </div>
                    </button>
                  )
                })}
              </div>

              <div className="lg:col-span-5">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeStrategy.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.25, ease: EASE_OUT }}
                    className="h-full rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 flex flex-col justify-between gap-6 shadow-sm"
                  >
                    <div className="space-y-4">
                      <StatusPill variant={activeStrategy.badgeVariant} label={activeStrategy.badge} dot />
                      <div>
                        <h3 className="font-display font-bold text-2xl text-[var(--text-primary)]">
                          {activeStrategy.name}
                        </h3>
                        <p className="mt-2 text-sm text-[var(--text-secondary)] leading-relaxed">
                          {activeStrategy.summary}
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-3 pt-2">
                        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
                          <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                            Savings vs. Bank
                          </div>
                          <div className="num font-mono font-semibold text-lg text-[var(--state-pass)] mt-1">
                            {activeStrategy.savings}
                          </div>
                        </div>
                        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3.5">
                          <div className="text-[11px] uppercase tracking-wider text-[var(--text-muted)]">
                            FX Exposure
                          </div>
                          <div className="num font-mono font-semibold text-lg text-[var(--text-primary)] mt-1">
                            {activeStrategy.fxRisk}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="pt-4 border-t border-[var(--border-subtle)] text-xs text-[var(--text-muted)] flex items-center justify-between gap-2">
                      <span>Basis: ACT/365 · 30-day horizon</span>
                      <button
                        type="button"
                        onClick={onEnterApp}
                        className="font-medium text-[var(--accent)] hover:underline inline-flex items-center gap-1"
                      >
                        Try live optimizer <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </section>

        {/* Section 4: GIFT City GRCTC Regulatory Spotlight */}
        <section id="gift-city" className="py-16 sm:py-24 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/50">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-10">
            <Reveal className="max-w-2xl">
              <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--accent)]">
                04 · GIFT-IFSC GRCTC
              </div>
              <h2 className="mt-2 font-display font-bold text-2xl sm:text-4xl tracking-tight text-[var(--text-primary)]">
                Purpose-built for GIFT City treasury hubs.
              </h2>
              <p className="mt-3 text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed">
                Encodes realistic IFSC regulatory guardrails directly into funding eligibility, alert dashboards, and settlement rail tagging.
              </p>
            </Reveal>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
              {GIFT_RULES.map((rule, idx) => (
                <Reveal
                  key={rule.code}
                  delay={idx * 0.08}
                  className="p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-3 hover:-translate-y-0.5 hover:border-[var(--border-strong)] transition-all"
                >
                  <StatusPill variant={rule.variant} label={rule.code} dot />
                  <h3 className="font-display font-semibold text-base text-[var(--text-primary)]">
                    {rule.title}
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{rule.desc}</p>
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        {/* Section 5: Trust, Verification & Governance */}
        <section id="trust" className="py-16 sm:py-24 border-t border-[var(--border-subtle)]">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-10">
            <Reveal className="max-w-2xl">
              <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--accent)]">
                05 · TRUST &amp; GOVERNANCE
              </div>
              <h2 className="mt-2 font-display font-bold text-2xl sm:text-4xl tracking-tight text-[var(--text-primary)]">
                Everything a CFO needs before trusting AI.
              </h2>
            </Reveal>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
              {TRUST_CARDS.map(({ icon: Icon, title, tag, desc }, idx) => (
                <Reveal
                  key={title}
                  delay={idx * 0.07}
                  className="p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col gap-3 hover:-translate-y-0.5 hover:border-[var(--border-strong)] transition-all"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="font-mono text-[10px] font-medium px-2 py-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-muted)]">
                      {tag}
                    </span>
                  </div>
                  <h3 className="font-display font-semibold text-base text-[var(--text-primary)]">
                    {title}
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{desc}</p>
                </Reveal>
              ))}
            </div>

            {/* Judge Safety & Production Path Callout */}
            <Reveal className="rounded-xl border border-amber-500/25 bg-amber-500/[0.04] px-5 py-4 flex items-start gap-3">
              <AlertTriangle className="w-4 h-4 text-[var(--state-warn)] shrink-0 mt-0.5" />
              <p className="text-xs sm:text-sm text-[var(--text-secondary)] leading-relaxed">
                <strong className="text-[var(--text-primary)]">Demonstration Notice &amp; Production Path:</strong> All balances, FX quotes, and rules run on a deterministic synthetic seed (<code className="font-mono text-[11px]">20260401</code>) in memory with zero live transfers. Moving to production swaps the seed store for ERP/TMS feeds (<code className="font-mono text-[11px]">camt.054</code>), live FX curves, persistent storage, and bank-grade HSM signing—keeping the exact same deterministic core and approval gates.
              </p>
            </Reveal>

            {/* Final CTA Band */}
            <Reveal className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-7 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6 shadow-sm">
              <div className="space-y-3 max-w-xl">
                <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-[var(--text-primary)]">
                  Experience the full treasury workflow live.
                </h2>
                <p className="text-sm text-[var(--text-secondary)]">
                  Jump directly into the interactive workspace, or follow the 2-minute guided walkthrough with zero setup.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <StatusPill variant="pass" label="RBAC Enforced" dot />
                  <StatusPill variant="info" label="Tamper Shield" dot />
                  <StatusPill variant="neutral" label="1-Click Reset" />
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={onEnterApp}
                  className="group min-h-[48px] px-6 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <span>Launch Live Workspace</span>
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                </button>
                <button
                  type="button"
                  onClick={() => (onStartGuided ? onStartGuided() : onEnterApp())}
                  className="min-h-[48px] px-6 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-sm font-medium inline-flex items-center justify-center transition-colors"
                >
                  Start Guided Tour
                </button>
              </div>
            </Reveal>
          </div>
        </section>

        {/* Footer */}
        <footer className="border-t border-[var(--border-subtle)] py-8 bg-[var(--bg-surface)]">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <TrezoraLogo size={22} />
                <span className="font-display text-sm font-semibold text-[var(--text-primary)]">
                  TREZORA · Aurelia Treasury IFSC
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-[var(--text-secondary)]">
                <button type="button" onClick={onEnterApp} className="hover:text-[var(--text-primary)] transition-colors">
                  Workspace
                </button>
                <Link to="/explore/guided" className="hover:text-[var(--text-primary)] transition-colors">
                  Guided Tour
                </Link>
                <Link to="/login" className="hover:text-[var(--text-primary)] transition-colors">
                  Sign In
                </Link>
              </div>
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              Synthetic demonstration environment (base date 2026-04-01). No live bank transfers, FX trades, or external payments are executed.
            </p>
          </div>
        </footer>
      </div>
    </MotionConfig>
  )
}
