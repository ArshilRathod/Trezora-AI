import React, { useEffect, useState } from 'react'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  CheckCircle2,
  Clock,
  FileCode2,
  Lock,
  Moon,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sun,
  XCircle,
} from 'lucide-react'
import { useTheme } from '../context/ThemeContext'
import { StatusPill, TrezoraLogo } from '../components/ui'

interface GuidedExperiencePageProps {
  onExitHome: () => void
  onOpenWorkspace: () => void
}

const SLIDES = [
  { id: 0, label: 'Problem', time: '20s' },
  { id: 1, label: 'Why Not LLM?', time: '20s' },
  { id: 2, label: 'Self-Correction', time: '30s' },
  { id: 3, label: 'Proof & Savings', time: '30s' },
  { id: 4, label: 'Try It Live', time: '20s' },
] as const

const EASE: [number, number, number, number] = [0.22, 1, 0.36, 1]

export const GuidedExperiencePage: React.FC<GuidedExperiencePageProps> = ({
  onExitHome,
  onOpenWorkspace,
}) => {
  const { theme, toggleTheme } = useTheme()
  const [slide, setSlide] = useState(0)
  const [planView, setPlanView] = useState<'v1' | 'v2'>('v1')

  const next = () => setSlide((s) => Math.min(SLIDES.length - 1, s + 1))
  const prev = () => setSlide((s) => Math.max(0, s - 1))

  // Keyboard arrow navigation for live judge presentations
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault()
        setSlide((s) => Math.min(SLIDES.length - 1, s + 1))
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        setSlide((s) => Math.max(0, s - 1))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const progressPct = ((slide + 1) / SLIDES.length) * 100

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
        {/* Minimal Presentation Header */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 bg-[var(--bg-surface)]/90 backdrop-blur-md border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onExitHome}
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <TrezoraLogo size={24} />
            <span className="font-display font-bold text-[var(--text-primary)] hidden sm:inline">TREZORA</span>
          </button>

          {/* Clean Step Dots */}
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar">
            {SLIDES.map((s) => {
              const active = s.id === slide
              const done = s.id < slide
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSlide(s.id)}
                  className={`px-2.5 sm:px-3 h-8 rounded-full text-[11px] font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[var(--accent)] text-white'
                      : done
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span className="font-mono mr-1">{s.id + 1}.</span>
                  <span className="hidden md:inline">{s.label}</span>
                  <span className="md:hidden">{s.time}</span>
                </button>
              )
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="hidden sm:inline-flex items-center gap-1 font-mono text-[11px] text-[var(--text-muted)]">
              <Clock className="w-3.5 h-3.5" />
              2 min
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] transition-colors"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Progress Bar */}
        <div className="h-[2px] w-full bg-[var(--border-subtle)]">
          <motion.div
            className="h-full bg-[var(--accent)]"
            animate={{ width: `${progressPct}%` }}
            transition={{ duration: 0.35, ease: EASE }}
          />
        </div>

        {/* Centered Single-Focus Stage */}
        <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-8 sm:py-12">
          <div className="w-full max-w-4xl">
            <AnimatePresence mode="wait">
              {slide === 0 && (
                <motion.section
                  key="slide-0"
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -14 }}
                  transition={{ duration: 0.32, ease: EASE }}
                  className="space-y-8 text-center"
                >
                  <div className="space-y-3">
                    <StatusPill variant="block" label="01 · The Problem" dot />
                    <h1 className="font-display font-bold text-3xl sm:text-5xl tracking-tight leading-[1.08] text-[var(--text-primary)]">
                      $26M in the bank.
                      <br />
                      <span className="text-[var(--state-block)]">Still short $3.5M on Day 5.</span>
                    </h1>
                    <p className="text-base sm:text-lg text-[var(--text-secondary)] max-w-2xl mx-auto leading-relaxed">
                      On paper, the group looks healthy with a <strong className="text-[var(--text-primary)]">+$3M surplus</strong>.
                      In reality, cash is trapped across countries, currencies, and FEMA rules—so the US subsidiary still runs short for payroll and debt.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-left">
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
                      <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">Group Cash</div>
                      <div className="num font-mono font-bold text-3xl text-[var(--text-primary)] mt-2">$26.0M</div>
                      <div className="text-xs text-[var(--text-secondary)] mt-1">Across 6 entities &amp; currencies</div>
                    </div>
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5">
                      <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">30d Obligations</div>
                      <div className="num font-mono font-bold text-3xl text-[var(--text-primary)] mt-2">$23.0M</div>
                      <div className="text-xs text-[var(--state-pass)] font-medium mt-1">+$3.0M net surplus on paper</div>
                    </div>
                    <div className="rounded-2xl border border-rose-500/35 bg-rose-500/[0.05] p-5">
                      <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--state-block)]">Hidden US Gap</div>
                      <div className="num font-mono font-bold text-3xl text-[var(--state-block)] mt-2">-$3.5M</div>
                      <div className="text-xs text-[var(--text-secondary)] mt-1">Breaches $1M reserve on Day 5</div>
                    </div>
                  </div>
                </motion.section>
              )}

              {slide === 1 && (
                <motion.section
                  key="slide-1"
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -14 }}
                  transition={{ duration: 0.32, ease: EASE }}
                  className="space-y-8"
                >
                  <div className="text-center space-y-3">
                    <StatusPill variant="info" label="02 · Our Core Rule" dot />
                    <h1 className="font-display font-bold text-3xl sm:text-5xl tracking-tight leading-[1.08] text-[var(--text-primary)]">
                      Zero LLM Math.
                      <br />
                      <span className="text-[var(--accent)]">AI explains. Code calculates.</span>
                    </h1>
                    <p className="text-base sm:text-lg text-[var(--text-secondary)] max-w-2xl mx-auto leading-relaxed">
                      No CFO will trust a chatbot to calculate loans or cross-border FX hedges. TREZORA separates deterministic math from AI narration.
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden shadow-sm">
                    {[
                      {
                        label: 'Calculations',
                        bad: 'LLM guesses numbers & drifts on rounding',
                        good: 'Deterministic ACT/365 ROUND_HALF_UP engine',
                      },
                      {
                        label: 'Compliance',
                        bad: 'Can suggest illegal INR → USD sweeps',
                        good: 'Hard-coded GIFT-IFSC & FEMA blocks in code',
                      },
                      {
                        label: 'Approval',
                        bad: 'Black-box answer with no accountability',
                        good: 'Human RBAC sign-off + immutable audit trail',
                      },
                    ].map((row, idx) => (
                      <div
                        key={row.label}
                        className={`grid grid-cols-1 md:grid-cols-12 gap-3 p-5 items-center ${
                          idx > 0 ? 'border-t border-[var(--border-subtle)]' : ''
                        }`}
                      >
                        <div className="md:col-span-2 font-display font-semibold text-sm text-[var(--text-primary)]">
                          {row.label}
                        </div>
                        <div className="md:col-span-5 flex items-center gap-2.5 text-sm text-[var(--text-secondary)]">
                          <XCircle className="w-4 h-4 text-[var(--state-block)] shrink-0" />
                          <span>{row.bad}</span>
                        </div>
                        <div className="md:col-span-5 flex items-center gap-2.5 text-sm font-medium text-[var(--text-primary)]">
                          <CheckCircle2 className="w-4 h-4 text-[var(--state-pass)] shrink-0" />
                          <span>{row.good}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.section>
              )}

              {slide === 2 && (
                <motion.section
                  key="slide-2"
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -14 }}
                  transition={{ duration: 0.32, ease: EASE }}
                  className="space-y-8"
                >
                  <div className="text-center space-y-3">
                    <StatusPill variant="warn" label="03 · How It Works" dot />
                    <h1 className="font-display font-bold text-3xl sm:text-5xl tracking-tight leading-[1.08] text-[var(--text-primary)]">
                      It catches its own bad plan
                      <br />
                      <span className="text-[var(--state-pass)]">before a human sees it.</span>
                    </h1>
                    <p className="text-base text-[var(--text-secondary)] max-w-xl mx-auto">
                      Click below to see the exact policy interception loop that runs live inside the app.
                    </p>
                  </div>

                  {/* Simple 2-Button Toggle */}
                  <div className="flex justify-center">
                    <div className="inline-flex p-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                      <button
                        type="button"
                        onClick={() => setPlanView('v1')}
                        className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                          planView === 'v1'
                            ? 'bg-rose-500/15 text-[var(--state-block)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        1. Draft v1 (Blocked)
                      </button>
                      <button
                        type="button"
                        onClick={() => setPlanView('v2')}
                        className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                          planView === 'v2'
                            ? 'bg-emerald-500/15 text-[var(--state-pass)]'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        2. Plan v2 (Re-Planned)
                      </button>
                    </div>
                  </div>

                  <AnimatePresence mode="wait">
                    {planView === 'v1' ? (
                      <motion.div
                        key="v1"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.24, ease: EASE }}
                        className="rounded-2xl border border-rose-500/35 bg-[var(--bg-surface)] p-6 sm:p-8 space-y-5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 text-[var(--state-block)] font-display font-bold text-xl">
                            <Ban className="w-5 h-5" />
                            <span>Unconstrained Draft v1 — Rejected</span>
                          </div>
                          <StatusPill variant="block" label="Policy Intercepted" />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                            <div className="text-xs text-[var(--text-muted)]">SG Pool</div>
                            <div className="num font-mono font-bold text-xl text-[var(--state-block)] mt-1">$2.5M</div>
                            <div className="text-xs text-[var(--text-secondary)] mt-1">Breaks $2.0M cap (POL-IC-001)</div>
                          </div>
                          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                            <div className="text-xs text-[var(--text-muted)]">UK Pool</div>
                            <div className="num font-mono font-bold text-xl text-[var(--text-primary)] mt-1">$1.0M</div>
                            <div className="text-xs text-[var(--text-secondary)] mt-1">Unhedged FX exposure</div>
                          </div>
                          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                            <div className="text-xs text-[var(--text-muted)]">India INR</div>
                            <div className="num font-mono font-bold text-xl text-[var(--state-block)] mt-1">Blocked</div>
                            <div className="text-xs text-[var(--text-secondary)] mt-1">FEMA restriction (REG-FEMA-002)</div>
                          </div>
                        </div>
                      </motion.div>
                    ) : (
                      <motion.div
                        key="v2"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        transition={{ duration: 0.24, ease: EASE }}
                        className="rounded-2xl border border-emerald-500/35 bg-[var(--bg-surface)] p-6 sm:p-8 space-y-5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 text-[var(--state-pass)] font-display font-bold text-xl">
                            <ShieldCheck className="w-5 h-5" />
                            <span>Compliant Plan v2 — Verified</span>
                          </div>
                          <StatusPill variant="pass" label="7/7 Checks Passed" />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="rounded-xl border border-emerald-500/25 bg-[var(--bg-canvas)] p-4">
                            <div className="text-xs text-[var(--text-muted)]">SG Pool</div>
                            <div className="num font-mono font-bold text-xl text-[var(--state-pass)] mt-1">$2.0M</div>
                            <div className="text-xs text-[var(--text-secondary)] mt-1">Within cap · 30d FX hedged</div>
                          </div>
                          <div className="rounded-xl border border-emerald-500/25 bg-[var(--bg-canvas)] p-4">
                            <div className="text-xs text-[var(--text-muted)]">UK Pool</div>
                            <div className="num font-mono font-bold text-xl text-[var(--state-pass)] mt-1">$1.5M</div>
                            <div className="text-xs text-[var(--text-secondary)] mt-1">Within cap · 30d FX hedged</div>
                          </div>
                          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
                            <div className="text-xs text-[var(--text-muted)]">India INR</div>
                            <div className="num font-mono font-bold text-xl text-[var(--text-primary)] mt-1">$0.00</div>
                            <div className="text-xs text-[var(--text-secondary)] mt-1">FEMA compliant exclusion</div>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.section>
              )}

              {slide === 3 && (
                <motion.section
                  key="slide-3"
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -14 }}
                  transition={{ duration: 0.32, ease: EASE }}
                  className="space-y-8"
                >
                  <div className="text-center space-y-3">
                    <StatusPill variant="pass" label="04 · Measurable Proof" dot />
                    <h1 className="font-display font-bold text-3xl sm:text-5xl tracking-tight leading-[1.08] text-[var(--text-primary)]">
                      Cheaper than the bank.
                      <br />
                      <span className="text-[var(--state-pass)]">Protected from AI mistakes.</span>
                    </h1>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-4">
                      <div className="text-xs font-mono uppercase tracking-wider text-[var(--text-muted)]">
                        30-Day Cost for $3.5M US Shortfall
                      </div>
                      <div className="space-y-3">
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-[var(--text-secondary)]">External USD Bank Only</span>
                          <span className="num font-mono font-semibold text-[var(--text-primary)]">$21,886.99</span>
                        </div>
                        <div className="flex items-center justify-between text-sm">
                          <span className="text-[var(--text-primary)] font-medium">Hedged IC Pool (Recommended)</span>
                          <span className="num font-mono font-bold text-[var(--state-pass)]">$18,154.12</span>
                        </div>
                        <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between">
                          <span className="text-sm font-semibold text-[var(--text-primary)]">Net Risk-Adjusted Savings</span>
                          <span className="num font-mono font-bold text-xl text-[var(--state-pass)]">$3,732.87</span>
                        </div>
                        <div className="text-xs text-[var(--text-muted)]">
                          Net FX exposure: <strong className="text-[var(--text-primary)]">$0.00</strong> (locked via 30-day FX swaps)
                        </div>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-3">
                      <div className="text-xs font-mono uppercase tracking-wider text-[var(--text-muted)]">
                        Built-In Safety Proof
                      </div>
                      {[
                        { icon: ShieldAlert, text: 'Tamper Shield catches -$5,000 altered total & locks submit' },
                        { icon: Lock, text: 'Live RBAC returns HTTP 403 on self-approval or admin >$1M' },
                        { icon: FileCode2, text: 'Read-only ISO 20022 pacs.008 preview for approved plans' },
                        { icon: CheckCircle2, text: '15/15 deterministic unit tests passing (npm test)' },
                      ].map(({ icon: Icon, text }) => (
                        <div key={text} className="flex items-start gap-2.5 text-sm text-[var(--text-secondary)]">
                          <Icon className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
                          <span>{text}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </motion.section>
              )}

              {slide === 4 && (
                <motion.section
                  key="slide-4"
                  initial={{ opacity: 0, y: 18 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -14 }}
                  transition={{ duration: 0.32, ease: EASE }}
                  className="text-center space-y-8"
                >
                  <div className="space-y-3">
                    <StatusPill variant="info" label="05 · Ready to Explore" dot />
                    <h1 className="font-display font-bold text-3xl sm:text-5xl tracking-tight leading-[1.08] text-[var(--text-primary)]">
                      That&apos;s TREZORA AI.
                      <br />
                      <span className="text-[var(--accent)]">Now try it live.</span>
                    </h1>
                    <p className="text-base sm:text-lg text-[var(--text-secondary)] max-w-2xl mx-auto leading-relaxed">
                      Every chart, policy intercept, tamper lock, and HTTP 403 role check runs real code in the workspace right now.
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={onOpenWorkspace}
                      className="min-h-[50px] px-7 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm sm:text-base font-semibold inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
                    >
                      <span>Open Live Workspace</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSlide(0)}
                      className="min-h-[50px] px-6 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--text-primary)] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Replay 2-Min Story</span>
                    </button>
                  </div>

                  <p className="text-xs text-[var(--text-muted)] max-w-xl mx-auto leading-relaxed">
                    Prototype uses synthetic seed data (<code className="font-mono">20260401</code>) with zero live bank transfers. Production roadmap swaps the seed store for ERP/bank <code className="font-mono">camt.054</code> feeds, live FX curves, and HSM signing.
                  </p>
                </motion.section>
              )}
            </AnimatePresence>
          </div>
        </main>

        {/* Bottom Presentation Controls */}
        <footer className="h-16 px-4 sm:px-6 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={prev}
            disabled={slide === 0}
            className="min-h-[40px] px-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-subtle)] text-xs sm:text-sm font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors disabled:opacity-40"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>

          <span className="font-mono text-[11px] text-[var(--text-muted)] hidden sm:inline">
            Slide {slide + 1} of {SLIDES.length} · Use ← / → keys
          </span>

          {slide < SLIDES.length - 1 ? (
            <button
              type="button"
              onClick={next}
              className="min-h-[40px] px-5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <span>Next</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenWorkspace}
              className="min-h-[40px] px-5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors"
            >
              <span>Launch App</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          )}
        </footer>
      </div>
    </MotionConfig>
  )
}
