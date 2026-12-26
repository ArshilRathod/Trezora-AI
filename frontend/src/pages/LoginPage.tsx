import React, { useState } from 'react'
import { ArrowRight, KeyRound, Lock, Moon, Sun } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { TrezoraLogo } from '../components/ui'

const DEMO_ACCOUNTS = [
  {
    role: 'Treasury Manager',
    badge: 'Recommended',
    email: 'manager@trezora.demo',
    password: 'demo1234',
    access: 'Full demo walkthrough, run AI agents, optimize & simulate',
  },
  {
    role: 'Approver (CFO Delegate)',
    badge: 'Can Approve',
    email: 'approver@trezora.demo',
    password: 'demo1234',
    access: 'Approve or reject funding plans inside the Approval Gate',
  },
  {
    role: 'Treasury Analyst',
    badge: 'Analyst',
    email: 'analyst@trezora.demo',
    password: 'demo1234',
    access: 'Run forecasts, FX stress tests, and submit proposals',
  },
  {
    role: 'Administrator',
    badge: 'Admin',
    email: 'admin@trezora.demo',
    password: 'demo1234',
    access: 'All permissions including demo reset & approvals',
  },
  {
    role: 'Read-only Viewer',
    badge: 'View Only',
    email: 'viewer@trezora.demo',
    password: 'demo1234',
    access: 'Read dashboards & reports (blocked from approving — 403)',
  },
]

export const LoginPage: React.FC = () => {
  const { login } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const [email, setEmail] = useState('manager@trezora.demo')
  const [password, setPassword] = useState('demo1234')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await login(email, password)
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Sign-in failed. Please verify the demo email and password.')
    } finally {
      setSubmitting(false)
    }
  }

  const quickFill = (acctEmail: string, acctPassword: string) => {
    setEmail(acctEmail)
    setPassword(acctPassword)
    setError(null)
  }

  return (
    <div className="min-h-screen relative overflow-hidden bg-canvas text-ink flex flex-col">
      {/* Layered Institutional Mesh Gradient + Subtle Grid Background */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-0"
      >
        <div
          className="absolute -top-32 -left-32 w-[520px] h-[520px] rounded-full blur-3xl opacity-35 dark:opacity-25"
          style={{ background: 'radial-gradient(circle, #3b82f6 0%, transparent 70%)' }}
        />
        <div
          className="absolute top-1/4 -right-32 w-[540px] h-[540px] rounded-full blur-3xl opacity-30 dark:opacity-20"
          style={{ background: 'radial-gradient(circle, #14b8a6 0%, transparent 70%)' }}
        />
        <div
          className="absolute -bottom-40 left-1/3 w-[560px] h-[560px] rounded-full blur-3xl opacity-25 dark:opacity-20"
          style={{ background: 'radial-gradient(circle, #6366f1 0%, transparent 70%)' }}
        />
        <div
          className="absolute inset-0 opacity-[0.04] dark:opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        />
      </div>

      {/* Minimal top strip */}
      <header className="relative z-10 h-14 px-6 border-b border-line/80 bg-surface/75 backdrop-blur-md flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <TrezoraLogo size={28} />
          <span className="text-sm font-bold tracking-wider">TREZORA AI</span>
          <span className="hidden sm:inline text-xs text-ink-muted">• Prototype Evaluation Access</span>
        </div>
        <button
          onClick={toggleTheme}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface/80 hover:bg-navy-750 text-xs font-medium text-ink transition-colors"
          aria-label="Toggle theme"
        >
          {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
          {theme === 'light' ? 'Dark Mode' : 'Light Mode'}
        </button>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center p-4 lg:p-8">
        <div className="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left: Sign-In Form */}
          <div className="lg:col-span-6 bg-surface/90 backdrop-blur-xl border border-line rounded-2xl p-6 sm:p-7 shadow-card flex flex-col justify-center">
            <div className="flex items-center gap-2 mb-1.5">
              <div className="p-2 rounded-lg bg-brand-soft text-brand">
                <Lock className="w-4 h-4" />
              </div>
              <h2 className="text-lg font-bold text-ink">Sign In</h2>
            </div>
            <p className="text-xs text-ink-muted mb-6">
              Pick a demo account on the right or enter credentials.
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-ink-muted mb-1.5">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2.5 text-sm focus:outline-none focus:border-brand transition-colors"
                  placeholder="manager@trezora.demo"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-ink-muted mb-1.5">Password</label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-line bg-surface-2 px-3 py-2.5 text-sm focus:outline-none focus:border-brand transition-colors"
                  placeholder="demo1234"
                />
              </div>

              {error && (
                <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-brand hover:bg-brand-hover text-white font-semibold text-sm py-2.5 transition-colors shadow-sm disabled:opacity-60"
              >
                {submitting ? 'Verifying...' : 'Enter TREZORA AI'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>

          {/* Right: Demo ID & Password Credentials for Judges */}
          <div className="lg:col-span-6 bg-surface/90 backdrop-blur-xl border border-line rounded-2xl p-6 shadow-card flex flex-col justify-center">
            <div className="flex items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2 text-xs font-bold text-ink uppercase tracking-wider">
                <KeyRound className="w-3.5 h-3.5 text-brand" />
                Demo ID &amp; Password
              </div>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-surface-2 border border-line text-ink-muted">
                Pass: <strong className="text-ink">demo1234</strong>
              </span>
            </div>

            <div className="space-y-2">
              {DEMO_ACCOUNTS.map((acct) => {
                const active = email === acct.email
                return (
                  <button
                    key={acct.email}
                    type="button"
                    onClick={() => quickFill(acct.email, acct.password)}
                    className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition-all flex items-center justify-between gap-3 ${
                      active
                        ? 'bg-brand-soft border-brand/50 shadow-sm'
                        : 'bg-surface-2/80 border-line hover:border-brand/40'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-ink">{acct.role}</span>
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-surface border border-line text-ink-muted">
                          {acct.badge}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-ink-muted truncate mt-0.5">{acct.email}</div>
                    </div>
                    <span className="text-[11px] font-semibold text-brand shrink-0">Use →</span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
