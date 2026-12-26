import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Eye, EyeOff, Loader2, Moon, Sun } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { StatusPill, TrezoraLogo } from '../components/ui'

interface DemoPersona {
  name: string
  initials: string
  scope: string
  email: string
  badge: string
  variant: 'info' | 'pass' | 'warn' | 'neutral'
}

const DEMO_PERSONAS: DemoPersona[] = [
  {
    name: 'Priya Nair',
    initials: 'PN',
    scope: 'Run & submit plans',
    email: 'manager@trezora.demo',
    badge: 'Manager',
    variant: 'info',
  },
  {
    name: 'Elena Rostova',
    initials: 'ER',
    scope: 'Approve plans >$1M',
    email: 'approver@trezora.demo',
    badge: 'Approver',
    variant: 'pass',
  },
  {
    name: 'Arjun Mehta',
    initials: 'AM',
    scope: 'System admin (blocked >$1M)',
    email: 'admin@trezora.demo',
    badge: 'Admin',
    variant: 'warn',
  },
  {
    name: 'David Chen',
    initials: 'DC',
    scope: 'Forecast & FX analysis',
    email: 'analyst@trezora.demo',
    badge: 'Analyst',
    variant: 'neutral',
  },
  {
    name: 'Liam Brooks',
    initials: 'LB',
    scope: 'Read-only audit access',
    email: 'viewer@trezora.demo',
    badge: 'Viewer',
    variant: 'neutral',
  },
]

export const LoginPage: React.FC = () => {
  const { login, switchDemoUser } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [activePersona, setActivePersona] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await login(email, password)
      navigate('/', { replace: true })
    } catch (err: any) {
      setError(
        err?.response?.data?.detail ||
          'Sign-in failed. Verify your email and demo password.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  const handlePersonaLogin = async (personaEmail: string) => {
    setError(null)
    setActivePersona(personaEmail)
    try {
      await switchDemoUser(personaEmail)
      navigate('/', { replace: true })
    } catch (err: any) {
      setError(
        err?.response?.data?.detail || 'Quick demo sign-in failed. Please try again.'
      )
    } finally {
      setActivePersona(null)
    }
  }

  const busy = submitting || activePersona !== null

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
      {/* Minimal Top Header */}
      <header className="h-14 px-4 sm:px-6 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/landing"
            className="min-h-[40px] -ml-2 px-2 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </Link>
          <span className="h-4 w-px bg-[var(--border-subtle)] shrink-0" />
          <div className="flex items-center gap-2 min-w-0">
            <TrezoraLogo size={24} />
            <span className="font-display font-bold text-sm tracking-tight text-[var(--text-primary)] truncate">
              TREZORA
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle theme"
          className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] transition-colors shrink-0"
        >
          {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
        </button>
      </header>

      {/* Balanced 2-Column Institutional Auth Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-6 sm:py-10">
        <div className="w-full max-w-[860px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-sm grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left Brand & Live System Proof Column (Desktop) */}
          <div className="hidden lg:flex lg:col-span-5 flex-col justify-between p-7 bg-slate-950 text-white relative overflow-hidden">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-16 -right-16 w-56 h-56 rounded-full bg-blue-500/25 blur-3xl"
            />
            <div className="relative space-y-5">
              <div className="flex items-center gap-2.5">
                <TrezoraLogo size={28} />
                <span className="font-display font-bold text-base tracking-tight text-white">
                  TREZORA
                </span>
                <span className="px-1.5 py-0.5 rounded border border-white/15 bg-white/10 font-mono text-[9px] uppercase tracking-wide text-[#BFDBFE]">
                  GIFT-IFSC
                </span>
              </div>

              <div className="space-y-2">
                <h2 className="font-display text-2xl font-semibold leading-tight tracking-tight text-white">
                  Global Liquidity.
                  <br />
                  Policy-Gated.
                </h2>
                <p className="text-xs text-white/75 leading-relaxed">
                  Deterministic ACT/365 optimization, 30-day FX forward hedging, and human-in-the-loop sign-off.
                </p>
              </div>
            </div>

            <div className="relative space-y-3 pt-6 border-t border-white/10">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-white/60">
                    Synthetic Pool
                  </div>
                  <div className="num font-mono font-semibold text-lg text-white mt-0.5">
                    $26.0M
                  </div>
                </div>
                <div className="rounded-xl bg-white/5 border border-white/10 p-3">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-white/60">
                    AI Pipeline
                  </div>
                  <div className="num font-mono font-semibold text-lg text-[#6EE7B7] mt-0.5">
                    9 Agents
                  </div>
                </div>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 px-3 py-2.5 flex items-center justify-between text-[11px] font-mono">
                <span className="text-white/75">GIFT-IFSC Rules</span>
                <span className="text-[#93C5FD] font-semibold">GRCTC · FEMA · SNRR</span>
              </div>
              <div className="text-[10px] font-mono text-white/60">
                Base Date 2026-04-01 · Zero live transfers
              </div>
            </div>
          </div>

          {/* Right Form + Instant Demo Access Column */}
          <div className="lg:col-span-7 p-5 sm:p-7 flex flex-col justify-between">
            <div>
              <div className="mb-5">
                <h1 className="font-display font-semibold text-xl tracking-tight text-[var(--text-primary)]">
                  Sign in to Trezora
                </h1>
                <p className="mt-1 text-xs text-[var(--text-muted)]">
                  Aurelia Treasury IFSC · Workspace Access
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="login-email"
                      className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                    >
                      Email
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="manager@trezora.demo"
                      className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-blue-500/20 transition"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="login-password"
                      className="block text-xs font-medium text-[var(--text-secondary)] mb-1"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] pl-3 pr-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-blue-500/20 transition"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-0 top-0 min-w-[40px] min-h-[42px] inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300"
                  >
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full min-h-[44px] rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{submitting ? 'Signing in…' : 'Sign In'}</span>
                </button>
              </form>

              {/* Divider */}
              <div className="my-5 flex items-center gap-3">
                <span className="h-px flex-1 bg-[var(--border-subtle)]" />
                <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)] whitespace-nowrap">
                  Instant Demo Access
                </span>
                <span className="h-px flex-1 bg-[var(--border-subtle)]" />
              </div>

              {/* 1-Tap Demo Persona Picker */}
              <div className="space-y-1.5">
                {DEMO_PERSONAS.map((p) => {
                  const isLoading = activePersona === p.email
                  return (
                    <button
                      key={p.email}
                      type="button"
                      disabled={busy}
                      onClick={() => handlePersonaLogin(p.email)}
                      className="w-full min-h-[48px] px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent)] hover:bg-[var(--bg-subtle)] flex items-center justify-between gap-3 transition text-left disabled:opacity-60"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-7 h-7 rounded-full bg-[var(--accent-soft)] text-[var(--brand-ink)] font-mono text-[10px] font-semibold inline-flex items-center justify-center shrink-0">
                          {p.initials}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-medium text-[var(--text-primary)] truncate">
                            {p.name}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] truncate">
                            {p.scope}
                          </div>
                        </div>
                      </div>
                      <div className="shrink-0">
                        {isLoading ? (
                          <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
                        ) : (
                          <StatusPill variant={p.variant} label={p.badge} />
                        )}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            <p className="mt-4 pt-3 border-t border-[var(--border-subtle)] text-[11px] text-center text-[var(--text-muted)]">
              Demo password: <span className="font-mono text-[var(--text-secondary)]">demo1234</span>
            </p>
          </div>
        </div>
      </main>
    </div>
  )
}
