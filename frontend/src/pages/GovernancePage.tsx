import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { ChevronDown, ChevronRight, Clock, Download, Globe2, Lock, Power, Search, ShieldCheck } from 'lucide-react'
import { ApprovalsPage } from './ApprovalsPage'
import { AuditTrailPage } from './AuditTrailPage'
import { useAuth } from '../context/AuthContext'
import { api, getSSEUrl } from '../services/api'
import { formatUSD } from '../utils/format'
import {
  DataTableWrapper,
  KpiTile,
  LoadingState,
  ResponsiveDrawer,
  SectionCard,
  SegmentedTabs,
  StatusPill,
} from '../components/ui'

type GovernanceTab = 'approvals' | 'policies' | 'audit'
type PolicyFilter = 'all' | 'gift' | 'internal'

const EXPORT_OPTIONS = [
  { label: 'Global Treasury', type: 'global_treasury' },
  { label: 'Funding', type: 'funding' },
  { label: 'Approvals', type: 'approvals' },
  { label: 'Audit Trail', type: 'audit_trail' },
]

const normalizeTab = (raw: string | null, fallback: GovernanceTab): GovernanceTab => {
  if (raw === 'policies' || raw === 'audit' || raw === 'approvals') return raw
  return fallback
}

const formatThreshold = (val: number, unit: string) => {
  if (val === undefined || val === null) return 'Enforced'
  if (unit === 'USD') return val === 0 ? '$0' : `$${val.toLocaleString('en-US')}`
  if (unit === 'working_days') return `${val} working days`
  if (unit === 'boolean') return 'Required'
  if (unit === 'ratio') return `${val}x`
  return `${val} ${unit}`
}

interface UnifiedPolicyRow {
  code: string
  scope: 'GIFT-IFSC' | 'Internal'
  name: string
  summary: string
  authority: string
  thresholdLabel: string
  citation: string
  status: 'PASS' | 'WARN' | 'BLOCK'
  raw: any
}

export const GovernancePage: React.FC<{ initialTab?: GovernanceTab }> = ({
  initialTab = 'approvals',
}) => {
  const { user } = useAuth()
  const qc = useQueryClient()
  const [searchParams, setSearchParams] = useSearchParams()
  const [killSwitchMsg, setKillSwitchMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const mrmQ = useQuery({
    queryKey: ['governance-mrm'],
    queryFn: async () => (await api.get('/governance/mrm')).data,
  })
  const killSwitchMut = useMutation({
    mutationFn: async (active: boolean) =>
      (await api.post('/governance/kill-switch', { active })).data,
    onSuccess: (data) => {
      setKillSwitchMsg({
        type: 'ok',
        text: data.ai_kill_switch_active
          ? 'AI Kill Switch activated. Agent runs return 423 Locked; deterministic math remains online.'
          : 'AI Kill Switch cleared. Multi-agent pipeline resumed.',
      })
      qc.invalidateQueries({ queryKey: ['governance-mrm'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
      qc.invalidateQueries({ queryKey: ['audit'] })
    },
    onError: (err: any) => {
      setKillSwitchMsg({
        type: 'err',
        text: err?.response?.data?.detail || 'RBAC denied: unable to toggle Kill Switch.',
      })
    },
  })
  const tab = normalizeTab(searchParams.get('tab'), initialTab)

  const [exportOpen, setExportOpen] = useState(false)
  const exportRef = useRef<HTMLDivElement>(null)

  const [policyFilter, setPolicyFilter] = useState<PolicyFilter>('all')
  const [policyQuery, setPolicyQuery] = useState('')
  const [selectedPolicy, setSelectedPolicy] = useState<UnifiedPolicyRow | null>(null)

  useEffect(() => {
    if (!exportOpen) return
    const onOutside = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportOpen(false)
      }
    }
    document.addEventListener('mousedown', onOutside)
    return () => document.removeEventListener('mousedown', onOutside)
  }, [exportOpen])

  const setTab = (nextTab: string) => {
    const next = new URLSearchParams(searchParams)
    if (nextTab === 'approvals') next.delete('tab')
    else next.set('tab', nextTab)
    setSearchParams(next, { replace: true })
  }

  const approvalsQ = useQuery({
    queryKey: ['approvals'],
    queryFn: async () => (await api.get('/approvals')).data,
  })

  const regAlertsQ = useQuery({
    queryKey: ['regulatory-alerts'],
    queryFn: async () => (await api.get('/regulatory/alerts')).data,
  })

  const policiesQ = useQuery({
    queryKey: ['compliance-policies'],
    enabled: tab === 'policies',
    queryFn: async () => (await api.get('/compliance/policies')).data,
  })

  const approvalsSummary = useMemo(() => {
    const list: any[] = Array.isArray(approvalsQ.data) ? approvalsQ.data : []
    const pending = list.filter((a) => String(a.status).toLowerCase() === 'pending')
    const approved = list.filter((a) => String(a.status).toLowerCase() === 'approved')
    return {
      pendingCount: pending.length,
      pendingVolume: pending.reduce((s, a) => s + Number(a.required_funding_usd || 0), 0),
      approvedCount: approved.length,
      approvedVolume: approved.reduce((s, a) => s + Number(a.required_funding_usd || 0), 0),
      fcssReadyCount: approved.length,
    }
  }, [approvalsQ.data])
  const pendingCount = approvalsSummary.pendingCount

  const alerts: any[] = regAlertsQ.data?.alerts || []

  const unifiedPolicies = useMemo<UnifiedPolicyRow[]>(() => {
    const reg: any[] = policiesQ.data?.regulatory_guardrails || []
    const internal: any[] = policiesQ.data?.internal_policies || []
    const hasSnrrAlert = alerts.some(
      (a) => a?.metadata?.policy_code === 'REG-SNRR-003' || String(a?.title || '').includes('SNRR')
    )

    const regRows: UnifiedPolicyRow[] = reg.map((p) => {
      let status: 'PASS' | 'WARN' | 'BLOCK' = 'PASS'
      if (p.code === 'REG-SNRR-003' && hasSnrrAlert) status = 'WARN'
      if (p.code === 'REG-FEMA-002') status = 'PASS'
      return {
        code: p.code,
        scope: 'GIFT-IFSC',
        name: p.name,
        summary: p.summary || '',
        authority: p.authority || 'IFSCA',
        thresholdLabel: formatThreshold(p.threshold_value, p.threshold_unit),
        citation: p.citation || 'IFSCA GRCTC Framework (April 2025)',
        status,
        raw: p,
      }
    })

    const intRows: UnifiedPolicyRow[] = internal.map((p) => ({
      code: p.code,
      scope: 'Internal',
      name: p.name,
      summary: p.summary || '',
      authority: p.category || 'Treasury Policy',
      thresholdLabel: formatThreshold(p.threshold_value, p.threshold_unit),
      citation: `Internal Control · ${p.approval_level === 'approver' ? 'Approver Sign-Off' : 'Manager Level'}`,
      status: 'PASS',
      raw: p,
    }))

    return [...regRows, ...intRows]
  }, [policiesQ.data, alerts])

  const giftCount = unifiedPolicies.filter((p) => p.scope === 'GIFT-IFSC').length
  const internalCount = unifiedPolicies.filter((p) => p.scope === 'Internal').length

  const filteredPolicies = useMemo(() => {
    const q = policyQuery.trim().toLowerCase()
    return unifiedPolicies.filter((row) => {
      if (policyFilter === 'gift' && row.scope !== 'GIFT-IFSC') return false
      if (policyFilter === 'internal' && row.scope !== 'Internal') return false
      if (!q) return true
      return (
        row.code.toLowerCase().includes(q) ||
        row.name.toLowerCase().includes(q) ||
        row.citation.toLowerCase().includes(q)
      )
    })
  }, [unifiedPolicies, policyFilter, policyQuery])

  return (
    <div className="space-y-4 sm:space-y-5">
      <SegmentedTabs
        tabs={[
          { id: 'approvals', label: 'Approvals', badge: pendingCount > 0 ? pendingCount : undefined },
          { id: 'policies', label: 'Policies & GIFT-IFSC' },
          { id: 'audit', label: 'Audit Trail' },
        ]}
        activeTab={tab}
        onChange={setTab}
        rightSlot={
          <div ref={exportRef} className="relative">
            <button
              type="button"
              onClick={() => setExportOpen((v) => !v)}
              aria-expanded={exportOpen}
              className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-primary)] transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
              <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            </button>
            {exportOpen && (
              <div className="absolute right-0 top-full mt-1.5 z-40 w-44 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-lg py-1">
                {EXPORT_OPTIONS.map((opt) => (
                  <a
                    key={opt.type}
                    href={getSSEUrl(`/reports/export.csv?report_type=${opt.type}`)}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setExportOpen(false)}
                    className="flex items-center justify-between px-3 py-2 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
                  >
                    <span>{opt.label}</span>
                    <Download className="w-3 h-3 text-[var(--text-muted)]" />
                  </a>
                ))}
              </div>
            )}
          </div>
        }
      />

      {tab === 'approvals' && (
        <div className="space-y-4 sm:space-y-5">
          {/* Top 4 Governance KPI Tiles */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <KpiTile
              label="Pending Review"
              value={formatUSD(approvalsSummary.pendingVolume, true)}
              delta={`${approvalsSummary.pendingCount} awaiting sign-off`}
              deltaTone={approvalsSummary.pendingCount > 0 ? 'warn' : 'pass'}
            />
            <KpiTile
              label="Approved Volume"
              value={formatUSD(approvalsSummary.approvedVolume, true)}
              delta={`${approvalsSummary.approvedCount} signed & verified`}
              deltaTone="pass"
            />
            <KpiTile
              label="Sign-Off Gate"
              value=">$1.0M"
              delta="Approver role only"
              deltaTone="neutral"
            />
            <KpiTile
              label="FCSS Instructions"
              value={`${approvalsSummary.fcssReadyCount} Ready`}
              delta="ISO 20022 pacs.008"
              deltaTone={approvalsSummary.fcssReadyCount > 0 ? 'pass' : 'neutral'}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
            <div className="lg:col-span-8 flex flex-col">
              <ApprovalsPage />
            </div>
            <div className="lg:col-span-4 flex flex-col gap-4 h-full">
              <SectionCard
                title="RBAC & Sign-Off Thresholds"
                badge={<StatusPill variant="info" label={user?.role ? user.role.replace('_', ' ') : 'Live'} className="capitalize" />}
                noPadding
              >
                <div className="divide-y divide-[var(--border-subtle)] text-xs">
                  {[
                    { role: 'Approver', rule: 'Sign off plans >$1.0M', variant: 'pass' as const, badge: 'Full' },
                    { role: 'Treasury Manager', rule: 'Draft & submit plans (403 >$1M)', variant: 'warn' as const, badge: 'Submit' },
                    { role: 'Admin', rule: 'Config only (403 >$1M sign-off)', variant: 'block' as const, badge: 'No Sign' },
                    { role: 'Analyst', rule: 'Forecast & FX stress testing', variant: 'neutral' as const, badge: 'Read/Sim' },
                    { role: 'Viewer', rule: 'Read-only audit & reports', variant: 'neutral' as const, badge: 'View' },
                  ].map((row) => {
                    const isActive =
                      String(user?.role || '').toLowerCase().includes(row.role.split(' ')[0].toLowerCase()) ||
                      (row.role === 'Treasury Manager' && String(user?.role || '').toLowerCase().includes('manager'))
                    return (
                      <div
                        key={row.role}
                        className={`px-4 py-3 flex items-center justify-between gap-2 ${
                          isActive ? 'bg-blue-500/5 border-l-2 border-l-[var(--accent)]' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[var(--text-primary)] truncate">
                            {row.role}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)] truncate">
                            {row.rule}
                          </div>
                        </div>
                        <StatusPill variant={row.variant} label={row.badge} className="shrink-0" />
                      </div>
                    )
                  })}
                </div>
                <div className="px-4 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 flex items-center justify-between text-[11px] font-mono text-[var(--text-secondary)]">
                  <span>Self-Approval</span>
                  <span className="font-semibold text-rose-600 dark:text-rose-400">HTTP 403 Blocked</span>
                </div>
              </SectionCard>

              <SectionCard
                className="flex-1"
                title="Approval SLA & Policy Meter"
                badge={<StatusPill variant="pass" label="Enforced" />}
              >
                <div className="space-y-3.5 text-xs">
                  {[
                    { label: 'POL-APR-004 Gate Enforcement', value: '100%', pct: 100, color: '#1D4ED8' },
                    { label: 'Deterministic ACT/365 Verification', value: '7/7 PASS', pct: 100, color: '#059669' },
                    { label: 'GIFT-IFSC FCSS Rail Readiness', value: 'ISO 20022', pct: 100, color: '#0F766E' },
                  ].map((m) => (
                    <div key={m.label} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[var(--text-secondary)] truncate">{m.label}</span>
                        <span className="num font-mono font-semibold text-[var(--text-primary)] shrink-0">{m.value}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                        <div className="h-full rounded-full" style={{ width: `${m.pct}%`, backgroundColor: m.color }} />
                      </div>
                    </div>
                  ))}
                </div>
              </SectionCard>
            </div>
          </div>
        </div>
      )}

      {tab === 'audit' && <AuditTrailPage />}

      {tab === 'policies' &&
        (policiesQ.isLoading ? (
          <LoadingState label="Loading treasury policies…" />
        ) : (
          <div className="space-y-4">
            {/* Top 3 GIFT-IFSC Regulatory Spotlight Cards */}
            {(() => {
              const snrrAlert = alerts.find(
                (a: any) => a?.metadata?.policy_code === 'REG-SNRR-003' || String(a?.title || '').includes('SNRR')
              )
              const snrrMeta = snrrAlert?.metadata || {}
              const elapsed = Number(snrrMeta.working_day_elapsed || 26)
              const limit = Number(snrrMeta.working_day_limit || 30)
              const remaining = snrrMeta.working_days_remaining ?? Math.max(0, limit - elapsed)
              const pct = Math.min(100, (elapsed / Math.max(1, limit)) * 100)
              const inrLabel = snrrMeta.amount_inr ? `INR ${(snrrMeta.amount_inr / 1e6).toFixed(1)}M` : 'INR 18.5M'
              const usdLabel = snrrMeta.amount_usd_approx ? `~$${Math.round(snrrMeta.amount_usd_approx / 1e3)}K` : '~$220K'

              return (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-stretch">
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-card p-4 sm:p-5 flex flex-col justify-between gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-lg bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                          <Globe2 className="w-4 h-4" />
                        </span>
                        <div>
                          <div className="text-[11px] font-mono text-[var(--text-muted)]">REG-GRCTC-001</div>
                          <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">IFSCA GRCTC Hub</h3>
                        </div>
                      </div>
                      <StatusPill variant="pass" label="PASS" dot />
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs">
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Header Account</div>
                        <div className="font-mono font-semibold text-[var(--text-primary)] mt-0.5">Active IBU</div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Eligible Basket</div>
                        <div className="num font-mono font-semibold text-[var(--text-primary)] mt-0.5">5 Currencies</div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-card p-4 sm:p-5 flex flex-col justify-between gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-lg bg-blue-500/12 text-[var(--accent)] flex items-center justify-center shrink-0">
                          <Lock className="w-4 h-4" />
                        </span>
                        <div>
                          <div className="text-[11px] font-mono text-[var(--text-muted)]">REG-FEMA-002</div>
                          <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">FEMA Cross-Border Gate</h3>
                        </div>
                      </div>
                      <StatusPill variant="info" label="ENFORCED" />
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--border-subtle)] text-xs">
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Onshore INR</div>
                        <div className="font-mono font-semibold text-[var(--text-primary)] mt-0.5">Ring-Fenced</div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)]">Direct Leakage</div>
                        <div className="num font-mono font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">$0 Blocked</div>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 shadow-card p-4 sm:p-5 flex flex-col justify-between gap-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                          <Clock className="w-4 h-4" />
                        </span>
                        <div>
                          <div className="text-[11px] font-mono text-amber-700 dark:text-amber-300">REG-SNRR-003</div>
                          <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">SNRR 30-Day Countdown</h3>
                        </div>
                      </div>
                      <StatusPill variant="warn" label="WARN" dot />
                    </div>
                    <div className="space-y-2 pt-1">
                      <div className="flex items-center justify-between text-xs font-mono num">
                        <span className="font-semibold text-[var(--text-primary)]">Day {elapsed}/{limit}</span>
                        <span className="text-amber-700 dark:text-amber-300 font-semibold">{remaining}d left · {pct.toFixed(1)}%</span>
                      </div>
                      <div className="grid grid-cols-10 gap-1">
                        {Array.from({ length: 10 }).map((_, idx) => {
                          const filled = (idx + 1) * 10 <= pct + 3
                          return (
                            <span
                              key={idx}
                              className={`h-2 rounded-sm ${
                                filled
                                  ? idx >= 8
                                    ? 'bg-rose-500'
                                    : 'bg-amber-500'
                                  : 'bg-[var(--border-subtle)]'
                              }`}
                            />
                          )
                        })}
                      </div>
                      <div className="text-[11px] font-mono text-[var(--text-muted)] num">
                        {inrLabel} ({usdLabel}) due for IBU remittance
                      </div>
                    </div>
                  </div>
                </div>
              )
            })()}

            {/* RBI FREE-AI & 2026 Model Risk Governance Card */}
            {(() => {
              const mrm = mrmQ.data
              const isPaused = Boolean(mrm?.ai_kill_switch_active)
              const blocksCount = Number(mrm?.guardrail_blocks_count || 0)
              const models: any[] = mrm?.model_inventory || []
              return (
                <SectionCard
                  title="RBI FREE-AI & 2026 Model Risk Governance"
                  badge={
                    <span className="inline-flex items-center gap-1.5 px-2.5 h-7 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[11px] font-mono text-[var(--text-secondary)] num">
                      <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent)]" />
                      <span>Guard Blocks:</span>
                      <strong className="text-[var(--text-primary)]">{blocksCount}</strong>
                    </span>
                  }
                  action={
                    <button
                      type="button"
                      disabled={killSwitchMut.isPending}
                      onClick={() => killSwitchMut.mutate(!isPaused)}
                      className={`inline-flex items-center gap-1.5 px-3 min-h-[34px] rounded-lg border text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap ${
                        isPaused
                          ? 'bg-emerald-600 hover:bg-emerald-700 border-emerald-600 text-white'
                          : 'bg-rose-600 hover:bg-rose-700 border-rose-600 text-white'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      <span>{isPaused ? 'Resume AI Agents' : 'Pause AI (Kill Switch)'}</span>
                    </button>
                  }
                  noPadding
                >
                  {killSwitchMsg && (
                    <div
                      className={`mx-4 mt-3 px-3 py-2 rounded-lg border text-xs ${
                        killSwitchMsg.type === 'ok'
                          ? isPaused
                            ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                            : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                          : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {killSwitchMsg.text}
                    </div>
                  )}
                  <div className="mt-2">
                    <DataTableWrapper>
                      <table className="w-full text-[12px]">
                        <thead>
                          <tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)] border-y border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
                            <th className="py-2 px-4 font-medium">Model / Engine</th>
                            <th className="py-2 px-3 font-medium">Tier</th>
                            <th className="py-2 px-3 font-medium">Runtime / Provider</th>
                            <th className="py-2 px-3 font-medium">Controls</th>
                            <th className="py-2 px-4 font-medium text-right">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-subtle)]">
                          {models.map((m) => (
                            <tr key={m.id} className="hover:bg-[var(--bg-subtle)]/60">
                              <td className="py-2.5 px-4">
                                <div className="font-semibold text-[var(--text-primary)]">{m.name}</div>
                                <div className="text-[10px] font-mono text-[var(--text-muted)]">{m.id}</div>
                              </td>
                              <td className="py-2.5 px-3 text-[var(--text-secondary)] whitespace-nowrap">{m.tier}</td>
                              <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--text-secondary)]">{m.provider}</td>
                              <td className="py-2.5 px-3 text-[11px] text-[var(--text-muted)]">{m.controls}</td>
                              <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                <StatusPill
                                  variant={m.validation_status === 'PASS' ? 'pass' : 'block'}
                                  label={m.validation_status}
                                  dot
                                  size="sm"
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </DataTableWrapper>
                  </div>
                </SectionCard>
              )
            })()}

            {/* Filter + Search Strip */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {(
                  [
                    { id: 'all', label: `All (${unifiedPolicies.length})` },
                    { id: 'gift', label: `GIFT-IFSC (${giftCount})` },
                    { id: 'internal', label: `Internal (${internalCount})` },
                  ] as const
                ).map((f) => {
                  const active = policyFilter === f.id
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setPolicyFilter(f.id)}
                      className={`px-3 min-h-[40px] rounded-lg border text-xs font-medium whitespace-nowrap transition-colors ${
                        active
                          ? 'bg-[var(--bg-surface)] border-[var(--border-strong)] text-[var(--text-primary)] shadow-card'
                          : 'bg-[var(--bg-subtle)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {f.label}
                    </button>
                  )
                })}
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={policyQuery}
                  onChange={(e) => setPolicyQuery(e.target.value)}
                  placeholder="Search code or rule…"
                  aria-label="Search policies"
                  className="w-full min-h-[40px] pl-9 pr-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
                />
              </div>
            </div>

            {/* Policy Matrix */}
            <SectionCard noPadding>
              {/* Desktop Table */}
              <div className="hidden md:block">
                <DataTableWrapper>
                  <table className="w-full table-fixed text-[13px]">
                    <thead>
                      <tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
                        <th className="py-2.5 px-4 font-medium w-[15%]">Code</th>
                        <th className="py-2.5 px-3 font-medium w-[14%]">Scope</th>
                        <th className="py-2.5 px-3 font-medium w-[38%]">Rule Title</th>
                        <th className="py-2.5 px-3 font-medium w-[20%]">Threshold / Trigger</th>
                        <th className="py-2.5 px-4 font-medium w-[13%] text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {filteredPolicies.map((row) => (
                        <tr
                          key={row.code}
                          onClick={() => setSelectedPolicy(row)}
                          className="cursor-pointer hover:bg-[var(--bg-subtle)] transition-colors"
                        >
                          <td className="py-3 px-4 font-mono font-semibold text-[var(--text-primary)] whitespace-nowrap">
                            {row.code}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <StatusPill
                              variant={row.scope === 'GIFT-IFSC' ? 'info' : 'neutral'}
                              label={row.scope}
                            />
                          </td>
                          <td className="py-3 px-3 text-[var(--text-primary)] font-medium">
                            {row.name}
                          </td>
                          <td className="py-3 px-3 font-mono text-[var(--text-secondary)] num whitespace-nowrap">
                            {row.thresholdLabel}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <StatusPill
                                variant={
                                  row.status === 'PASS'
                                    ? 'pass'
                                    : row.status === 'WARN'
                                    ? 'warn'
                                    : 'block'
                                }
                                label={row.status}
                              />
                              <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </DataTableWrapper>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="md:hidden divide-y divide-[var(--border-subtle)]">
                {filteredPolicies.map((row) => (
                  <button
                    key={row.code}
                    type="button"
                    onClick={() => setSelectedPolicy(row)}
                    className="w-full text-left px-4 py-3.5 space-y-1.5 hover:bg-[var(--bg-subtle)] transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
                          {row.code}
                        </span>
                        <StatusPill
                          variant={row.scope === 'GIFT-IFSC' ? 'info' : 'neutral'}
                          label={row.scope}
                        />
                      </div>
                      <StatusPill
                        variant={
                          row.status === 'PASS'
                            ? 'pass'
                            : row.status === 'WARN'
                            ? 'warn'
                            : 'block'
                        }
                        label={row.status}
                      />
                    </div>
                    <div className="text-[13px] font-medium text-[var(--text-primary)]">
                      {row.name}
                    </div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-[var(--text-muted)] num">
                      <span>{row.thresholdLabel}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </div>
                  </button>
                ))}
              </div>

              {filteredPolicies.length === 0 && (
                <div className="py-10 text-center text-xs text-[var(--text-muted)]">
                  No policies match your current filter.
                </div>
              )}
            </SectionCard>
          </div>
        ))}

      {/* Policy Detail ResponsiveDrawer */}
      <ResponsiveDrawer
        open={Boolean(selectedPolicy)}
        onClose={() => setSelectedPolicy(null)}
        title={selectedPolicy?.code || 'Policy'}
        subtitle={selectedPolicy?.name}
      >
        {selectedPolicy && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <StatusPill
                variant={selectedPolicy.scope === 'GIFT-IFSC' ? 'info' : 'neutral'}
                label={selectedPolicy.scope}
              />
              <StatusPill
                variant={
                  selectedPolicy.status === 'PASS'
                    ? 'pass'
                    : selectedPolicy.status === 'WARN'
                    ? 'warn'
                    : 'block'
                }
                label={selectedPolicy.status}
              />
            </div>

            <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">
              {selectedPolicy.summary}
            </p>

            <div className="rounded-lg border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
              <div className="px-3 py-2.5 flex justify-between gap-3">
                <span className="text-[var(--text-muted)]">Authority / Scope</span>
                <span className="font-medium text-[var(--text-primary)] text-right">
                  {selectedPolicy.authority}
                </span>
              </div>
              <div className="px-3 py-2.5 flex justify-between gap-3">
                <span className="text-[var(--text-muted)]">Threshold / Trigger</span>
                <span className="font-mono num text-[var(--text-primary)] text-right">
                  {selectedPolicy.thresholdLabel}
                </span>
              </div>
              <div className="px-3 py-2.5 flex justify-between gap-3">
                <span className="text-[var(--text-muted)]">Regulatory Citation</span>
                <span className="text-[var(--text-primary)] text-right">
                  {selectedPolicy.citation}
                </span>
              </div>
            </div>
          </div>
        )}
      </ResponsiveDrawer>
    </div>
  )
}
