import React, { useMemo, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Activity,
  Check,
  ChevronDown,
  Compass,
  Cpu,
  Droplets,
  LayoutDashboard,
  Loader2,
  LogOut,
  Moon,
  MoreHorizontal,
  RefreshCw,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
} from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { InfoTooltip, ResponsiveDrawer, StatusPill, TrezoraLogo } from '../components/ui'
import { LiveFeedDrawer } from '../components/LiveFeedDrawer'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { useWorkspace } from '../context/WorkspaceContext'
import { api } from '../services/api'

interface NavItem {
  to: string
  label: string
  mobileLabel: string
  pageTitle: string
  icon: React.ComponentType<{ className?: string }>
  end?: boolean
  badgeKey?: 'risk' | 'approvals'
  matchPaths?: string[]
}

const PRIMARY_NAV: NavItem[] = [
  {
    to: '/',
    label: 'Overview',
    mobileLabel: 'Overview',
    pageTitle: 'Overview',
    icon: LayoutDashboard,
    end: true,
    matchPaths: ['/'],
  },
  {
    to: '/liquidity',
    label: 'Liquidity & FX',
    mobileLabel: 'Liquidity',
    pageTitle: 'Liquidity & FX',
    icon: Droplets,
    badgeKey: 'risk',
    matchPaths: ['/liquidity', '/fx', '/global-treasury', '/data-import'],
  },
  {
    to: '/funding',
    label: 'Funding & Scenarios',
    mobileLabel: 'Funding',
    pageTitle: 'Funding & Scenarios',
    icon: SlidersHorizontal,
    matchPaths: ['/funding', '/scenarios', '/impact'],
  },
  {
    to: '/intelligence',
    label: 'AI War Room',
    mobileLabel: 'AI Room',
    pageTitle: 'AI War Room',
    icon: Cpu,
    matchPaths: ['/intelligence', '/ai', '/agents', '/copilot'],
  },
  {
    to: '/governance',
    label: 'Governance',
    mobileLabel: 'Govern',
    pageTitle: 'Governance',
    icon: ShieldCheck,
    badgeKey: 'approvals',
    matchPaths: ['/governance', '/approvals', '/audit', '/compliance', '/reports'],
  },
]

const DEMO_ROLES = [
  {
    email: 'manager@trezora.demo',
    name: 'Priya Nair',
    roleLabel: 'Treasury Manager',
    shortTag: 'Manager',
    initials: 'PN',
    scope: 'Run & submit plans',
  },
  {
    email: 'approver@trezora.demo',
    name: 'Elena Rostova',
    roleLabel: 'Approver >$1M',
    shortTag: 'Approver',
    initials: 'ER',
    scope: 'Sign off >$1M plans',
  },
  {
    email: 'admin@trezora.demo',
    name: 'Arjun Mehta',
    roleLabel: 'Admin',
    shortTag: 'Admin',
    initials: 'AM',
    scope: 'Blocked >$1M sign-off',
  },
  {
    email: 'analyst@trezora.demo',
    name: 'David Chen',
    roleLabel: 'Analyst',
    shortTag: 'Analyst',
    initials: 'DC',
    scope: 'Forecast & stress test',
  },
  {
    email: 'viewer@trezora.demo',
    name: 'Liam Brooks',
    roleLabel: 'Viewer',
    shortTag: 'Viewer',
    initials: 'LB',
    scope: 'Read-only access',
  },
] as const

const SYNTHETIC_TOOLTIP =
  'Synthetic demonstration data only. FX spot/forward rates and GIFT-IFSC guardrails are illustrative fixtures. Zero live bank transfers, ISO 20022 dispatches, or FX trades are executed.'

function isNavActive(item: NavItem, pathname: string): boolean {
  if (item.end) return pathname === '/'
  return (item.matchPaths ?? [item.to]).some((p) => pathname === p || pathname.startsWith(`${p}/`))
}

function getPageTitle(pathname: string): string {
  if (pathname === '/settings') return 'Settings'
  const match = PRIMARY_NAV.find((n) => isNavActive(n, pathname))
  return match?.pageTitle ?? 'Overview'
}

export const AppShell: React.FC = () => {
  const { user, logout, switchDemoUser } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const { liveFeedOpen, setLiveFeedOpen } = useWorkspace()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const location = useLocation()

  const [roleMenuOpen, setRoleMenuOpen] = useState(false)
  const [mobileRoleOpen, setMobileRoleOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [switchingEmail, setSwitchingEmail] = useState<string | null>(null)
  const [resetting, setResetting] = useState(false)
  const [resetDone, setResetDone] = useState(false)

  const badgeQ = useQuery({
    queryKey: ['shell-badges'],
    queryFn: async () => (await api.get('/treasury/dashboard', { params: { horizon_days: 30 } })).data,
    staleTime: 20_000,
  })

  const pendingApprovals = Number(badgeQ.data?.pending_approvals_count || 0)
  const riskCount = Array.isArray(badgeQ.data?.entities_at_risk) ? badgeQ.data.entities_at_risk.length : 0
  const liveFeedCount = Number(badgeQ.data?.injected_bank_events_count || 0)
  const pageTitle = getPageTitle(location.pathname)

  const activeRoleMeta = useMemo(() => {
    const found = DEMO_ROLES.find((r) => r.email === user?.email)
    if (found) return found
    const initials = (user?.full_name || 'TZ')
      .split(' ')
      .map((s) => s[0])
      .join('')
      .slice(0, 2)
      .toUpperCase()
    const rawRole = (user?.role || 'user').replace('_', ' ')
    return {
      email: user?.email || '',
      name: user?.full_name || 'User',
      roleLabel: rawRole,
      shortTag: rawRole.split(' ').slice(-1)[0] || 'User',
      initials,
      scope: '',
    }
  }, [user])

  const handleRoleSwitch = async (email: string) => {
    if (user?.email === email) {
      setRoleMenuOpen(false)
      setMobileRoleOpen(false)
      return
    }
    setSwitchingEmail(email)
    try {
      await switchDemoUser(email)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['approvals'] }),
        queryClient.invalidateQueries({ queryKey: ['audit'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['shell-badges'] }),
        queryClient.invalidateQueries({ queryKey: ['regulatory-alerts'] }),
        queryClient.invalidateQueries({ queryKey: ['funding-plans'] }),
        queryClient.invalidateQueries({ queryKey: ['entities'] }),
      ])
      setRoleMenuOpen(false)
      setMobileRoleOpen(false)
    } finally {
      setSwitchingEmail(null)
    }
  }

  const handleResetDemo = async () => {
    setResetting(true)
    setResetDone(false)
    try {
      await api.post('/demo/reset')
      await queryClient.invalidateQueries()
      setResetDone(true)
      setTimeout(() => setResetDone(false), 2000)
    } finally {
      setResetting(false)
    }
  }

  const renderRoleList = () => (
    <div className="space-y-1">
      {DEMO_ROLES.map((r) => {
        const active = user?.email === r.email
        const busy = switchingEmail === r.email
        return (
          <button
            key={r.email}
            type="button"
            onClick={() => handleRoleSwitch(r.email)}
            disabled={Boolean(switchingEmail)}
            className={`w-full min-h-[48px] flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left border transition-colors ${
              active
                ? 'bg-[var(--accent-soft)] border-blue-500/30'
                : 'border-transparent hover:bg-[var(--bg-subtle)]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className={`w-7 h-7 rounded-full inline-flex items-center justify-center text-[11px] font-mono font-semibold shrink-0 ${
                  active
                    ? 'bg-[var(--accent)] text-white'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border border-[var(--border-subtle)]'
                }`}
              >
                {r.initials}
              </span>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                  {r.name}
                </div>
                <div className="text-[11px] text-[var(--text-muted)] truncate">
                  {r.roleLabel} · {r.scope}
                </div>
              </div>
            </div>
            {busy ? (
              <Loader2 className="w-4 h-4 text-[var(--accent)] animate-spin shrink-0" />
            ) : active ? (
              <Check className="w-4 h-4 text-[var(--accent)] shrink-0" />
            ) : null}
          </button>
        )
      })}
    </div>
  )

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip flex bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Desktop Fixed Left Sidebar (>= 1024px) */}
      <aside className="hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 lg:w-[224px] z-30 bg-[var(--bg-surface)] border-r border-[var(--border-subtle)] no-print">
        {/* Brand Header */}
        <div className="h-14 px-4 flex items-center justify-between border-b border-[var(--border-subtle)] shrink-0">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-2 min-w-0 focus:outline-none"
          >
            <TrezoraLogo size={24} />
            <span className="font-display font-bold text-[15px] tracking-tight text-[var(--text-primary)]">
              TREZORA
            </span>
          </button>
          <span className="px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold uppercase tracking-wide border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-muted)]">
            GIFT-IFSC
          </span>
        </div>

        {/* 5 Primary Workspaces */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="Primary">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon
            const active = isNavActive(item, location.pathname)
            const badgeVal =
              item.badgeKey === 'approvals'
                ? pendingApprovals > 0
                  ? pendingApprovals
                  : null
                : item.badgeKey === 'risk'
                  ? riskCount > 0
                    ? riskCount
                    : null
                  : null

            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={`flex items-center justify-between gap-2 px-3 h-9 rounded-lg text-[13px] font-medium transition-colors ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {badgeVal !== null && (
                  <span
                    className={`min-w-[18px] h-[18px] px-1 rounded font-mono text-[10px] font-semibold inline-flex items-center justify-center leading-none ${
                      item.badgeKey === 'risk'
                        ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                    }`}
                  >
                    {badgeVal}
                  </span>
                )}
              </NavLink>
            )
          })}
        </nav>

        {/* Bottom Utility Footer */}
        <div className="px-3 py-3 border-t border-[var(--border-subtle)] space-y-1 shrink-0">
          <NavLink
            to="/explore/guided"
            className="flex items-center gap-2.5 px-3 h-8 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
          >
            <Compass className="w-3.5 h-3.5 shrink-0" />
            <span>Guided Tour</span>
          </NavLink>
          <NavLink
            to="/settings"
            className={({ isActive }) =>
              `flex items-center gap-2.5 px-3 h-8 rounded-lg text-xs font-medium transition-colors ${
                isActive
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
              }`
            }
          >
            <Settings className="w-3.5 h-3.5 shrink-0" />
            <span>Settings</span>
          </NavLink>
          <button
            type="button"
            onClick={handleResetDemo}
            disabled={resetting}
            className="w-full flex items-center gap-2.5 px-3 h-8 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors disabled:opacity-50"
          >
            {resetting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : resetDone ? (
              <Check className="w-3.5 h-3.5 text-[var(--state-pass)] shrink-0" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{resetting ? 'Resetting...' : resetDone ? 'Demo Reset' : 'Reset Demo'}</span>
          </button>
        </div>
      </aside>

      {/* Content Column */}
      <div className="flex-1 min-w-0 lg:pl-[224px] flex flex-col min-h-screen">
        {/* Desktop Sticky Top Header Bar (>= 1024px) */}
        <header className="hidden lg:flex h-14 px-6 sticky top-0 z-20 items-center justify-between gap-4 bg-[var(--bg-surface)]/90 backdrop-blur-md border-b border-[var(--border-subtle)] no-print">
          <h1 className="font-display text-base font-semibold tracking-tight text-[var(--text-primary)] truncate">
            {pageTitle}
          </h1>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLiveFeedOpen(true)}
              className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]/50 text-xs font-medium text-[var(--text-primary)] transition-colors whitespace-nowrap"
              title="Open Live ISO 20022 camt.054 Bank Feed"
            >
              <span className="relative flex h-2 w-2">
                {liveFeedCount > 0 && (
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[var(--state-pass)] opacity-75" />
                )}
                <span
                  className={`relative inline-flex rounded-full h-2 w-2 ${
                    liveFeedCount > 0 ? 'bg-[var(--state-pass)]' : 'bg-[var(--accent)]'
                  }`}
                />
              </span>
              <Activity className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Live Feed</span>
              {liveFeedCount > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-[var(--accent)] text-white font-mono text-[10px] leading-none num">
                  {liveFeedCount}
                </span>
              )}
            </button>

            <div className="inline-flex items-center gap-0.5">
              <StatusPill variant="warn" label="Synthetic Demo" dot size="md" />
              <InfoTooltip content={SYNTHETIC_TOOLTIP} />
            </div>

            <div className="h-5 w-px bg-[var(--border-subtle)] mx-0.5" />

            {/* 1-Click Role Switcher Dropdown */}
            {user && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setRoleMenuOpen((v) => !v)}
                  disabled={Boolean(switchingEmail)}
                  className="inline-flex items-center gap-2 h-9 px-2.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] text-xs transition-colors disabled:opacity-60"
                  aria-label="Switch active role"
                >
                  <span className="w-5 h-5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] font-mono text-[10px] font-semibold inline-flex items-center justify-center shrink-0">
                    {activeRoleMeta.initials}
                  </span>
                  <span className="font-medium text-[var(--text-primary)] whitespace-nowrap">
                    {activeRoleMeta.name.split(' ')[0]} · {activeRoleMeta.shortTag}
                  </span>
                  {switchingEmail ? (
                    <Loader2 className="w-3.5 h-3.5 text-[var(--accent)] animate-spin" />
                  ) : (
                    <ChevronDown className={`w-3.5 h-3.5 text-[var(--text-muted)] transition-transform ${roleMenuOpen ? 'rotate-180' : ''}`} />
                  )}
                </button>

                {roleMenuOpen && (
                  <>
                    <div className="fixed inset-0 z-40" onClick={() => setRoleMenuOpen(false)} />
                    <div className="absolute right-0 mt-2 w-72 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xl p-1.5 z-50">
                      <div className="px-2.5 py-1.5 border-b border-[var(--border-subtle)] mb-1 flex items-center justify-between">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                          Switch Demo Role
                        </span>
                        <span className="text-[10px] font-mono text-[var(--accent)]">RBAC Live</span>
                      </div>
                      {renderRoleList()}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>

            {/* Sign Out Icon Button */}
            {user && (
              <button
                type="button"
                onClick={logout}
                aria-label="Sign out"
                title="Sign out"
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-rose-500/10 hover:border-rose-500/35 hover:text-[var(--state-block)] text-[var(--text-secondary)] transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>

        {/* Mobile & Tablet Sticky Top Bar (< 1024px) */}
        <header className="lg:hidden h-14 px-4 sticky top-0 z-30 flex items-center justify-between gap-2 bg-[var(--bg-surface)]/95 backdrop-blur-md border-b border-[var(--border-subtle)] no-print">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => navigate('/')}
              aria-label="Home"
              className="shrink-0 focus:outline-none"
            >
              <TrezoraLogo size={24} />
            </button>
            <h1 className="font-display text-sm font-semibold tracking-tight text-[var(--text-primary)] truncate">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {user && (
              <button
                type="button"
                onClick={() => setMobileRoleOpen(true)}
                aria-label="Switch demo role"
                className="min-h-[40px] inline-flex items-center gap-1.5 pl-1.5 pr-2.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[11px] font-medium text-[var(--text-primary)] whitespace-nowrap"
              >
                <span className="w-6 h-6 rounded-full bg-[var(--accent)] text-white font-mono text-[10px] font-semibold inline-flex items-center justify-center shrink-0">
                  {activeRoleMeta.initials}
                </span>
                <span>{activeRoleMeta.shortTag}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setLiveFeedOpen(true)}
              aria-label="Open Live Bank Feed"
              className="relative min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg text-[var(--accent)] hover:bg-[var(--bg-subtle)] transition-colors"
            >
              <Activity className="w-4 h-4" />
              {liveFeedCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[var(--state-pass)]" />
              )}
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
            >
              <MoreHorizontal className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Main Content Area */}
        <main className="flex flex-col flex-1 min-h-[calc(100dvh-3.5rem)] w-full max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-7 pt-4 sm:pt-5 lg:pt-6 mobile-nav-clearance min-w-0">
          <Outlet />
          <div className="h-4 shrink-0 lg:hidden" aria-hidden="true" />
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation Bar (< 1024px) */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--bg-surface)]/95 backdrop-blur-md border-t border-[var(--border-subtle)] safe-bottom no-print"
      >
        <div className="grid grid-cols-5 h-16">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon
            const active = isNavActive(item, location.pathname)
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors ${
                  active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                }`}
              >
                {active && (
                  <span className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-[var(--accent)]" />
                )}
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium leading-none truncate max-w-full px-0.5">
                  {item.mobileLabel}
                </span>
              </NavLink>
            )
          })}
        </div>
      </nav>

      {/* Mobile Role Switcher Bottom Sheet */}
      <ResponsiveDrawer
        open={mobileRoleOpen}
        onClose={() => setMobileRoleOpen(false)}
        title="Switch Demo Role"
        subtitle="Instant RBAC change — workspace state preserved"
      >
        {renderRoleList()}
      </ResponsiveDrawer>

      {/* Mobile Utilities Bottom Sheet */}
      <ResponsiveDrawer
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        title="Workspace Utilities"
        subtitle="TREZORA · GIFT-IFSC Treasury"
      >
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false)
              setLiveFeedOpen(true)
            }}
            className="w-full min-h-[48px] flex items-center justify-between gap-3 px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-sm font-medium text-[var(--text-primary)] transition-colors"
          >
            <span className="flex items-center gap-3">
              <Activity className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <span>Live Feed (camt.054)</span>
            </span>
            {liveFeedCount > 0 && (
              <span className="px-1.5 py-0.5 rounded bg-[var(--accent)] text-white font-mono text-[10px] num">
                {liveFeedCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false)
              navigate('/explore/guided')
            }}
            className="w-full min-h-[48px] flex items-center gap-3 px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-sm font-medium text-[var(--text-primary)] transition-colors"
          >
            <Compass className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <span>Guided Tour</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false)
              navigate('/settings')
            }}
            className="w-full min-h-[48px] flex items-center gap-3 px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-sm font-medium text-[var(--text-primary)] transition-colors"
          >
            <Settings className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
            <span>Settings</span>
          </button>

          <button
            type="button"
            onClick={handleResetDemo}
            disabled={resetting}
            className="w-full min-h-[48px] flex items-center gap-3 px-3.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-sm font-medium text-[var(--text-primary)] transition-colors disabled:opacity-50"
          >
            {resetting ? (
              <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)] shrink-0" />
            ) : resetDone ? (
              <Check className="w-4 h-4 text-[var(--state-pass)] shrink-0" />
            ) : (
              <RefreshCw className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
            )}
            <span>{resetting ? 'Resetting Demo...' : resetDone ? 'Demo State Reset' : 'Reset Demo State'}</span>
          </button>

          <div className="mt-4 p-3 rounded-xl border border-amber-500/25 bg-amber-500/10 text-[11px] leading-relaxed text-amber-800 dark:text-amber-200">
            <strong className="font-semibold">Synthetic Demo Data</strong> — Illustrative fixtures only. Zero live bank transfers or FX trades are executed.
          </div>

          {user && (
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false)
                logout()
              }}
              className="w-full min-h-[48px] mt-2 flex items-center gap-3 px-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 text-sm font-medium text-[var(--state-block)] transition-colors"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>Sign Out</span>
            </button>
          )}
        </div>
      </ResponsiveDrawer>

      {/* Global Live ISO 20022 camt.054 Bank Feed Drawer */}
      <LiveFeedDrawer open={liveFeedOpen} onClose={() => setLiveFeedOpen(false)} />
    </div>
  )
}
