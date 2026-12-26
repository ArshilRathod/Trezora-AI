import React from 'react'
import {
  Activity,
  ArrowRight,
  Bot,
  CheckCircle2,
  Compass,
  Cpu,
  Database,
  Layers,
  Moon,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  TrendingUp,
} from 'lucide-react'
import { TrezoraLogo } from '../components/ui'
import { useTheme } from '../context/ThemeContext'

interface LandingPageProps {
  onEnterApp: () => void
  onStartGuided?: () => void
}

const CAPABILITIES = [
  {
    icon: TrendingUp,
    title: 'PREDICT',
    desc: 'Anticipate liquidity shortages before they become financial problems.',
  },
  {
    icon: Search,
    title: 'INVESTIGATE',
    desc: 'Understand cash-flow movements, financial exposures, and the causes of liquidity gaps.',
  },
  {
    icon: SlidersHorizontal,
    title: 'OPTIMIZE',
    desc: 'Evaluate funding alternatives and identify cost-efficient feasible strategies.',
  },
  {
    icon: ShieldCheck,
    title: 'VERIFY',
    desc: 'Validate proposed decisions against financial constraints and treasury policies before human approval.',
  },
]

const FLOW_STAGES = [
  { label: 'PREDICT', desc: 'Forecast cash' },
  { label: 'DETECT', desc: 'Flag shortfalls' },
  { label: 'INVESTIGATE', desc: 'Find root cause' },
  { label: 'SIMULATE', desc: 'Test shocks' },
  { label: 'OPTIMIZE', desc: 'Solve lowest cost' },
  { label: 'VERIFY', desc: 'Check policies' },
  { label: 'APPROVE', desc: 'Human sign-off' },
]

const TECH_STACK = [
  {
    icon: Bot,
    title: 'AI Orchestration',
    detail: 'LangGraph multi-agent workflow calling real backend tools with grounded Copilot explanations.',
  },
  {
    icon: Activity,
    title: 'Financial Engine',
    detail: 'Deterministic Python Decimal engine for balances, cash forecasts, and FX exposure math.',
  },
  {
    icon: Cpu,
    title: 'Funding Optimization',
    detail: 'Google OR-Tools CBC constraint solver selecting lowest-cost intercompany and credit allocations.',
  },
  {
    icon: ShieldCheck,
    title: 'Independent Verification',
    detail: 'Constraint and treasury policy checks plus RBAC approval gates and append-only audit logs.',
  },
  {
    icon: Database,
    title: 'Backend & Data',
    detail: 'FastAPI, SQLAlchemy (SQLite / PostgreSQL), and seeded synthetic demonstration fixtures.',
  },
  {
    icon: Layers,
    title: 'Frontend Workspace',
    detail: 'React, TypeScript, Vite, Tailwind CSS, TanStack Query, and Recharts interactive analytics.',
  },
]

export const LandingPage: React.FC<LandingPageProps> = ({ onEnterApp, onStartGuided }) => {
  const { theme, toggleTheme } = useTheme()

  const scrollTo = (id: string) => {
    const el = document.getElementById(id)
    if (el) el.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <div className="min-h-screen bg-canvas text-ink">
      {/* Section A: Minimal Sticky Navigation */}
      <header className="sticky top-0 z-30 h-16 px-5 lg:px-10 border-b border-line bg-surface/85 backdrop-blur-md flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <TrezoraLogo size={30} />
          <span className="text-sm font-bold tracking-wider text-ink">TREZORA AI</span>
        </div>

        <nav className="hidden md:flex items-center gap-7 text-xs font-medium text-ink-muted">
          <button onClick={() => scrollTo('product')} className="hover:text-ink transition-colors">
            Product
          </button>
          <button onClick={() => scrollTo('capabilities')} className="hover:text-ink transition-colors">
            Capabilities
          </button>
          <button onClick={() => scrollTo('how-it-works')} className="hover:text-ink transition-colors">
            How it works
          </button>
          <button onClick={() => scrollTo('technology')} className="hover:text-ink transition-colors">
            Technology
          </button>
        </nav>

        <div className="flex items-center gap-2.5">
          <button
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="p-2 rounded-lg border border-line bg-surface-2 hover:bg-navy-750 text-ink-muted hover:text-ink transition-colors"
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>
          <button
            onClick={onEnterApp}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold transition-colors"
          >
            Explore Trezora
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Section B: Hero */}
      <section id="product" className="relative overflow-hidden border-b border-line">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-35 dark:opacity-20"
          style={{
            background:
              'radial-gradient(60% 50% at 50% 0%, rgba(29, 78, 216, 0.18), transparent 70%)',
          }}
        />
        <div className="relative max-w-5xl mx-auto px-5 lg:px-10 py-20 lg:py-28 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-soft text-brand-ink text-[11px] font-semibold uppercase tracking-widest mb-6">
            AI-Powered Corporate Treasury Intelligence
          </div>
          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-ink leading-[1.1] max-w-4xl mx-auto">
            Don&apos;t just monitor cash. Make smarter treasury decisions.
          </h1>
          <p className="text-base sm:text-lg text-ink-muted mt-6 max-w-2xl mx-auto leading-relaxed">
            Anticipate liquidity gaps, investigate financial risks, simulate scenarios and optimize funding decisions with intelligent treasury orchestration.
          </p>
          <div className="mt-9 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              onClick={onEnterApp}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-brand hover:bg-brand-hover text-white text-sm font-semibold transition-colors shadow-sm"
            >
              Explore Trezora
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => scrollTo('how-it-works')}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg border border-line bg-surface hover:bg-surface-2 text-ink text-sm font-semibold transition-colors"
            >
              Discover how it works
            </button>
          </div>
        </div>
      </section>

      {/* Section C: Product Value Proposition */}
      <section id="capabilities" className="max-w-6xl mx-auto px-5 lg:px-10 py-20">
        <div className="max-w-2xl mb-12">
          <div className="text-xs font-bold uppercase tracking-widest text-brand mb-2">
            Core Capabilities
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
            Built for explainable, proactive treasury decisions.
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {CAPABILITIES.map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="p-6 rounded-2xl border border-line bg-surface shadow-card flex flex-col gap-3"
            >
              <div className="w-10 h-10 rounded-xl bg-brand-soft text-brand flex items-center justify-center">
                <Icon className="w-5 h-5" />
              </div>
              <div className="text-xs font-bold tracking-widest text-ink">{title}</div>
              <p className="text-sm text-ink-muted leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Section D: The Treasury Challenge */}
      <section className="border-y border-line bg-surface">
        <div className="max-w-6xl mx-auto px-5 lg:px-10 py-20 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-4">
            <div className="text-xs font-bold uppercase tracking-widest text-brand">
              The Treasury Challenge
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink leading-snug">
              Sufficient group cash does not guarantee local liquidity.
            </h2>
            <p className="text-sm text-ink-muted leading-relaxed">
              A multinational company can hold healthy overall cash balances while one of its subsidiaries faces a projected liquidity shortage.
            </p>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-200">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>Illustrative demonstration scenario: <strong>$3.5M</strong> projected subsidiary funding requirement.</span>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-3">
            {[
              'Cash is distributed across different legal entities and currencies.',
              'Funds may not be immediately transferable across borders.',
              'Each subsidiary carries its own minimum reserve requirement.',
              'External borrowing can significantly increase financing costs.',
              'Treasury teams must decide under multiple financial and policy constraints.',
            ].map((point) => (
              <div
                key={point}
                className="flex items-start gap-3 p-4 rounded-xl border border-line bg-surface-2 text-sm text-ink"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-brand mt-2 shrink-0" />
                <span>{point}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section E: How Trezora Works */}
      <section id="how-it-works" className="max-w-6xl mx-auto px-5 lg:px-10 py-20">
        <div className="max-w-2xl mb-12">
          <div className="text-xs font-bold uppercase tracking-widest text-brand mb-2">
            How It Works
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
            One connected decision-making workflow.
          </h2>
        </div>

        <div className="overflow-x-auto pb-2">
          <div className="min-w-[780px] flex items-center justify-between gap-2">
            {FLOW_STAGES.map((stage, idx) => (
              <React.Fragment key={stage.label}>
                <div className="flex-1 rounded-xl border border-line bg-surface px-3 py-4 text-center shadow-card">
                  <div className="text-[10px] font-mono text-ink-muted mb-1">0{idx + 1}</div>
                  <div className="text-xs font-bold tracking-wider text-ink">{stage.label}</div>
                  <div className="text-[11px] text-ink-muted mt-1">{stage.desc}</div>
                </div>
                {idx < FLOW_STAGES.length - 1 && (
                  <ArrowRight className="w-4 h-4 text-ink-muted shrink-0" />
                )}
              </React.Fragment>
            ))}
          </div>
        </div>
      </section>

      {/* Section F: Product Exploration */}
      <section className="border-y border-line bg-surface">
        <div className="max-w-6xl mx-auto px-5 lg:px-10 py-20">
          <div className="max-w-2xl mb-10">
            <div className="text-xs font-bold uppercase tracking-widest text-brand mb-2">
              Explore the Prototype
            </div>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
              Choose how you want to experience Trezora.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="p-7 rounded-2xl border border-brand/30 bg-brand-soft/40 flex flex-col justify-between gap-6">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand mb-2">
                  <Compass className="w-4 h-4" />
                  Guided Experience
                </div>
                <p className="text-sm text-ink-muted leading-relaxed">
                  Follow a real-world treasury challenge and discover how Trezora identifies, investigates and resolves liquidity problems.
                </p>
              </div>
              <button
                onClick={onStartGuided || onEnterApp}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-brand hover:bg-brand-hover text-white text-sm font-semibold transition-colors w-fit"
              >
                Start Guided Experience
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            <div className="p-7 rounded-2xl border border-line bg-surface-2 flex flex-col justify-between gap-6">
              <div>
                <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink mb-2">
                  <Layers className="w-4 h-4 text-brand" />
                  Explore Workspace
                </div>
                <p className="text-sm text-ink-muted leading-relaxed">
                  Explore the treasury workspace, liquidity intelligence, funding optimization, risk simulation and AI investigation capabilities independently.
                </p>
              </div>
              <button
                onClick={onEnterApp}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg border border-line bg-surface hover:border-brand/50 text-ink text-sm font-semibold transition-colors w-fit"
              >
                Open Treasury Workspace
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Section G: Technology Overview */}
      <section id="technology" className="max-w-6xl mx-auto px-5 lg:px-10 py-20">
        <div className="max-w-2xl mb-12">
          <div className="text-xs font-bold uppercase tracking-widest text-brand mb-2">
            Technology Architecture
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-ink">
            Deterministic math first. Grounded AI second.
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {TECH_STACK.map(({ icon: Icon, title, detail }) => (
            <div key={title} className="p-5 rounded-2xl border border-line bg-surface shadow-card space-y-2">
              <div className="flex items-center gap-2.5">
                <Icon className="w-4 h-4 text-brand" />
                <h3 className="text-sm font-bold text-ink">{title}</h3>
              </div>
              <p className="text-xs text-ink-muted leading-relaxed">{detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Section H: Final CTA */}
      <section className="border-t border-line bg-surface">
        <div className="max-w-4xl mx-auto px-5 lg:px-10 py-20 text-center space-y-5">
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-ink">
            Move from treasury visibility to treasury intelligence.
          </h2>
          <p className="text-sm sm:text-base text-ink-muted max-w-xl mx-auto">
            Explore how Trezora helps treasury teams anticipate, evaluate and validate financial decisions.
          </p>
          <button
            onClick={onEnterApp}
            className="inline-flex items-center gap-2 px-7 py-3 rounded-lg bg-brand hover:bg-brand-hover text-white text-sm font-semibold transition-colors shadow-sm"
          >
            Explore Trezora
            <ArrowRight className="w-4 h-4" />
          </button>
          <div className="pt-8 text-[11px] text-ink-muted">
            TREZORA AI • Prototype evaluation using synthetic demonstration data. No live banking execution.
          </div>
        </div>
      </section>
    </div>
  )
}
