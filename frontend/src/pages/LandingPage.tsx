import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Bot,
  Calculator,
  CheckCircle2,
  Clock,
  Database,
  GitBranch,
  Landmark,
  Menu,
  Moon,
  ShieldAlert,
  ShieldCheck,
  Sun,
} from 'lucide-react'
import { ResponsiveDrawer, StatusPill, TrezoraLogo } from '../components/ui'
import { useTheme } from '../context/ThemeContext'

interface LandingPageProps {
  onEnterApp: () => void
  onStartGuided?: () => void
}

const PROOF_METRICS = [
  { value: '6 Entities', label: 'Multi-Currency Coverage' },
  { value: '9 Agents', label: 'Self-Correcting Pipeline' },
  { value: '0% LLM Math', label: 'Deterministic ACT/365' },
  { value: '~6s FCSS', label: 'ISO 20022 Preview' },
]

const PLATFORM_PILLARS = [
  {
    icon: Calculator,
    title: 'Deterministic Engine',
    desc: 'Exact ACT/365 optimization and 30-day FX hedging verified to the cent.',
  },
  {
    icon: GitBranch,
    title: 'Policy-First Agents',
    desc: '9 specialist agents that auto-replan whenever internal or FEMA limits trigger.',
  },
  {
    icon: ShieldCheck,
    title: 'Human-in-the-Loop',
    desc: 'Role-enforced sign-off gates, tamper shields, and ISO 20022 settlement previews.',
  },
]

const PIPELINE_NODES = [
  { step: '01', label: 'Entity Feeds', icon: Database },
  { step: '02', label: '9-Agent Investigation', icon: Bot },
  { step: '03', label: 'Deterministic Optimizer', icon: Calculator },
  { step: '04', label: 'GIFT-IFSC Policy Gate', icon: ShieldCheck },
  { step: '05', label: 'Approver & ISO 20022', icon: Landmark },
]

const GIFT_RULES = [
  {
    code: 'REG-GRCTC-001',
    variant: 'info' as const,
    title: 'IBU Header Pooling',
    desc: 'Centralized multi-currency cash pooling out of GIFT City.',
  },
  {
    code: 'REG-FEMA-002',
    variant: 'block' as const,
    title: 'Onshore FEMA Guardrail',
    desc: 'Blocks direct INR outflows for offshore USD deficits.',
  },
  {
    code: 'REG-SNRR-003',
    variant: 'warn' as const,
    title: '30-Day SNRR & FCSS',
    desc: 'Tracks SNRR remittance deadlines and previews ISO 20022 pacs.008.',
  },
]

const ENTITY_BARS = [
  { code: 'US', label: 'Breach · -$3.5M', width: '28%', tone: 'bg-[var(--state-block)]', text: 'text-rose-600 dark:text-rose-300' },
  { code: 'SG', label: '+$6.0M Surplus', width: '88%', tone: 'bg-[var(--state-pass)]', text: 'text-emerald-600 dark:text-emerald-300' },
  { code: 'UK', label: '+$5.0M Surplus', width: '74%', tone: 'bg-[var(--state-pass)]', text: 'text-emerald-600 dark:text-emerald-300' },
  { code: 'IN', label: 'FEMA-Gated', width: '44%', tone: 'bg-[var(--state-warn)]', text: 'text-amber-700 dark:text-amber-300' },
]

export const LandingPage: React.FC<LandingPageProps> = ({ onEnterApp, onStartGuided }) => {
  const { theme, toggleTheme } = useTheme()
  const [menuOpen, setMenuOpen] = useState(false)

  const scrollTo = (id: string) => {
    setMenuOpen(false)
    const el = document.getElementById(id)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-x-hidden">
      {/* 1.1 Sticky Responsive Website Navbar */}
      <header className="sticky top-0 z-40 h-16 bg-[var(--bg-surface)]/90 backdrop-blur-md border-b border-[var(--border-subtle)]">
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

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[var(--text-secondary)]">
            <button
              type="button"
              onClick={() => scrollTo('platform')}
              className="hover:text-[var(--text-primary)] transition-colors"
            >
              Platform
            </button>
            <button
              type="button"
              onClick={() => scrollTo('gift-city')}
              className="hover:text-[var(--text-primary)] transition-colors"
            >
              GIFT City
            </button>
            <button
              type="button"
              onClick={() => scrollTo('governance')}
              className="hover:text-[var(--text-primary)] transition-colors"
            >
              Governance
            </button>
          </nav>

          {/* Desktop Right Controls */}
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

          {/* Mobile Right Controls */}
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

      {/* Mobile Navigation Drawer */}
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
            { id: 'platform', label: 'Platform' },
            { id: 'gift-city', label: 'GIFT City' },
            { id: 'governance', label: 'Governance' },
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

      {/* 1.2 Hero Section + Responsive Visual Product Preview */}
      <section className="relative overflow-hidden">
        {/* Ultra-faint architectural dot-grid + subtle radial tint */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage: 'radial-gradient(currentColor 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[420px] opacity-[0.04] dark:opacity-[0.08]"
          style={{
            background: 'radial-gradient(55% 65% at 50% 0%, var(--accent), transparent 72%)',
          }}
        />

        <div className="relative max-w-[1280px] mx-auto px-4 sm:px-6 pt-7 pb-10 sm:pt-10 sm:pb-12">
          <div className="max-w-2xl mx-auto text-center">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[11px] font-medium text-[var(--text-secondary)]">
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
              <span>GIFT-IFSC Treasury Intelligence</span>
            </div>

            <h1 className="mt-4 font-display font-bold tracking-tight text-3xl sm:text-5xl lg:text-[50px] leading-[1.06] text-[var(--text-primary)]">
              Autonomous Liquidity. Deterministic Precision.
            </h1>

            <p className="mt-3 text-base sm:text-[17px] text-[var(--text-secondary)] max-w-xl mx-auto leading-relaxed">
              Multi-agent cash forecasting, FX-hedged funding, and policy-gated approvals for global treasuries.
            </p>

            <div className="mt-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
              <button
                type="button"
                onClick={onEnterApp}
                className="min-h-[44px] px-6 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>Launch Workspace</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => (onStartGuided ? onStartGuided() : onEnterApp())}
                className="min-h-[44px] px-6 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-sm font-medium inline-flex items-center justify-center transition-colors"
              >
                2-Min Guided Tour
              </button>
            </div>
          </div>

          {/* Desktop / Tablet Browser Preview Frame */}
          <div className="hidden sm:block mt-8 lg:mt-9 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-sm overflow-hidden">
            {/* Minimal Browser Top Bar */}
            <div className="h-10 px-4 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--border-strong)]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--border-strong)]" />
                  <span className="w-2.5 h-2.5 rounded-full bg-[var(--border-strong)]" />
                </div>
                <span className="font-mono text-[11px] text-[var(--text-muted)] truncate">
                  trezora.ifsc / overview
                </span>
              </div>
              <StatusPill variant="pass" label="Verified Deterministic" dot />
            </div>

            <div className="p-5 lg:p-6 space-y-5">
              {/* Top 3 KPI Strip */}
              <div className="grid grid-cols-3 gap-4">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    Global Cash
                  </div>
                  <div className="num font-mono font-semibold text-2xl text-[var(--text-primary)] mt-1.5">
                    $26.0M
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    US 5d Shortfall
                  </div>
                  <div className="num font-mono font-semibold text-2xl text-[var(--state-block)] mt-1.5">
                    -$3.5M
                  </div>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                  <div className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                    Net Hedged Savings
                  </div>
                  <div className="num font-mono font-semibold text-2xl text-[var(--state-pass)] mt-1.5">
                    +$3,732.87
                  </div>
                </div>
              </div>

              {/* Bottom 2-Column Split */}
              <div className="grid grid-cols-12 gap-4 items-stretch">
                {/* Left: Mini Entity Status Bars + Cash Curve */}
                <div className="col-span-7 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 flex flex-col justify-between gap-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-xs font-semibold text-[var(--text-primary)]">
                      Entity Liquidity Snapshot
                    </span>
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">
                      ACT/365 · USD eq.
                    </span>
                  </div>

                  {/* Minimal SVG Cash Curve */}
                  <svg viewBox="0 0 420 58" className="w-full h-14 overflow-visible" aria-hidden="true">
                    <line x1="0" y1="42" x2="420" y2="42" stroke="var(--state-warn)" strokeWidth="1" strokeDasharray="4 4" opacity="0.7" />
                    <path
                      d="M0 18 L58 20 L110 26 L160 49 L215 35 L270 30 L330 22 L420 14"
                      fill="none"
                      stroke="var(--accent)"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <circle cx="160" cy="49" r="3.5" fill="var(--state-block)" />
                  </svg>

                  <div className="space-y-2.5">
                    {ENTITY_BARS.map((row) => (
                      <div key={row.code} className="grid grid-cols-[28px_1fr_auto] items-center gap-3">
                        <span className="font-mono text-[11px] font-semibold text-[var(--text-primary)]">
                          {row.code}
                        </span>
                        <div className="h-2 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                          <div className={`h-full rounded-full ${row.tone}`} style={{ width: row.width }} />
                        </div>
                        <span className={`font-mono text-[11px] whitespace-nowrap ${row.text}`}>
                          {row.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Right: Live-Styled Agent Intervention Card */}
                <div className="col-span-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 flex flex-col justify-between gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-xs font-semibold text-[var(--text-primary)]">
                      Agent Intervention
                    </span>
                    <StatusPill variant="warn" label="Auto Re-Planned" />
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="p-2.5 rounded-lg border border-rose-500/25 bg-rose-500/5 flex items-start gap-2">
                      <ShieldAlert className="w-3.5 h-3.5 text-[var(--state-block)] shrink-0 mt-0.5" />
                      <span className="text-[var(--text-secondary)]">
                        Compliance Agent blocked <strong className="font-mono text-[var(--text-primary)]">POL-IC-001</strong>
                      </span>
                    </div>

                    <div className="p-2.5 rounded-lg border border-emerald-500/25 bg-emerald-500/5 flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--state-pass)] shrink-0 mt-0.5" />
                      <span className="text-[var(--text-secondary)]">
                        Re-planned <strong className="font-mono text-[var(--text-primary)]">$2.0M SG + $1.5M UK</strong> + 30d FX Hedge
                      </span>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-[var(--text-muted)]">Approver Gate</span>
                    <span className="font-medium text-[var(--text-primary)]">Elena Rostova</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Mobile Purpose-Built Preview Card */}
          <div className="block sm:hidden mt-10 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-xs font-semibold text-[var(--text-primary)] truncate">
                Aurelia Treasury IFSC
              </span>
              <StatusPill variant="info" label="Live Demo" dot />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
                <div className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  Global Cash
                </div>
                <div className="num font-mono font-semibold text-lg text-[var(--text-primary)] mt-1">
                  $26.0M
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
                <div className="text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  US Gap
                </div>
                <div className="num font-mono font-semibold text-lg text-[var(--state-block)] mt-1">
                  -$3.5M
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">AI Re-Planned · Hedged IC Pool · Verified</span>
            </div>

            <div className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 flex items-center justify-between gap-2 text-xs font-medium text-amber-800 dark:text-amber-300">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                SNRR Sweep
              </span>
              <span className="font-mono">Day 26/30</span>
            </div>
          </div>
        </div>
      </section>

      {/* 1.3 Scannable Proof Strip */}
      <section className="border-y border-[var(--border-subtle)] bg-[var(--bg-surface)]">
        <div className="max-w-[1280px] mx-auto grid grid-cols-2 lg:grid-cols-4">
          {PROOF_METRICS.map((item, idx) => {
            const borderCls = [
              idx % 2 === 1 ? 'border-l border-[var(--border-subtle)]' : '',
              idx >= 2 ? 'border-t lg:border-t-0 border-[var(--border-subtle)]' : '',
              idx === 2 ? 'lg:border-l lg:border-[var(--border-subtle)]' : '',
            ].join(' ')
            return (
              <div key={item.value} className={`px-4 py-6 sm:px-6 sm:py-7 text-center ${borderCls}`}>
                <div className="num font-mono font-semibold text-lg sm:text-xl text-[var(--text-primary)] tracking-tight">
                  {item.value}
                </div>
                <div className="mt-1 text-[10px] sm:text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                  {item.label}
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* 1.4 Core Platform Pillars */}
      <section id="platform" className="py-12 sm:py-16">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6">
          <div className="max-w-xl mb-6 sm:mb-8">
            <div className="text-[11px] font-mono font-medium uppercase tracking-wider text-[var(--accent)]">
              PLATFORM
            </div>
            <h2 className="mt-2 font-display font-bold text-2xl sm:text-3xl tracking-tight text-[var(--text-primary)]">
              Built for real treasury discipline.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
            {PLATFORM_PILLARS.map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="p-5 sm:p-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col gap-3"
              >
                <div className="w-9 h-9 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <h3 className="font-display font-semibold text-base text-[var(--text-primary)]">
                  {title}
                </h3>
                <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 1.5 Architecture Flow & GIFT-IFSC Spotlight */}
      <section id="gift-city" className="py-12 sm:py-16 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/50">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6">
          <div className="max-w-xl mb-6 sm:mb-8">
            <div className="text-[11px] font-mono font-medium uppercase tracking-wider text-[var(--accent)]">
              GIFT CITY GRCTC
            </div>
            <h2 className="mt-2 font-display font-bold text-2xl sm:text-3xl tracking-tight text-[var(--text-primary)]">
              Policy-gated from feed to settlement.
            </h2>
          </div>

          {/* Part A: Desktop Horizontal 5-Node Stepper */}
          <div className="hidden md:flex items-center justify-between gap-2">
            {PIPELINE_NODES.map(({ step, label, icon: Icon }, idx) => (
              <React.Fragment key={step}>
                <div className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-4 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-medium text-[var(--text-muted)]">
                      {step}
                    </span>
                    <Icon className="w-4 h-4 text-[var(--accent)]" />
                  </div>
                  <div className="font-display text-xs font-semibold text-[var(--text-primary)] leading-snug">
                    {label}
                  </div>
                </div>
                {idx < PIPELINE_NODES.length - 1 && (
                  <ArrowRight className="w-4 h-4 text-[var(--border-strong)] shrink-0" />
                )}
              </React.Fragment>
            ))}
          </div>

          {/* Part A: Mobile Vertical Stepper */}
          <div className="md:hidden relative pl-4 space-y-3 before:absolute before:left-[15px] before:top-4 before:bottom-4 before:w-px before:bg-[var(--border-subtle)]">
            {PIPELINE_NODES.map(({ step, label, icon: Icon }) => (
              <div key={step} className="relative flex items-center gap-3">
                <div className="relative z-10 w-8 h-8 -ml-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-center shrink-0">
                  <Icon className="w-3.5 h-3.5 text-[var(--accent)]" />
                </div>
                <div className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="font-display text-xs font-semibold text-[var(--text-primary)]">
                    {label}
                  </span>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">{step}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Part B: GIFT City GRCTC Compact Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-8">
            {GIFT_RULES.map((rule) => (
              <div
                key={rule.code}
                className="p-5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] space-y-2.5"
              >
                <StatusPill variant={rule.variant} label={rule.code} />
                <h3 className="font-display font-semibold text-sm text-[var(--text-primary)]">
                  {rule.title}
                </h3>
                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{rule.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 1.6 Governance Band & Clean Footer */}
      <section id="governance" className="py-12 sm:py-16 border-t border-[var(--border-subtle)]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-4">
              <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-tight text-[var(--text-primary)]">
                Explore the live treasury workspace.
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <StatusPill variant="pass" label="RBAC Enforced" dot />
                <StatusPill variant="info" label="Tamper Shield" dot />
                <StatusPill variant="neutral" label="1-Click Reset" />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onEnterApp}
                className="min-h-[46px] px-6 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
              >
                <span>Open Workspace</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <Link
                to="/login"
                className="min-h-[46px] px-6 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-sm font-medium inline-flex items-center justify-center transition-colors"
              >
                Sign In as Role
              </Link>
            </div>
          </div>
        </div>
      </section>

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
  )
}
