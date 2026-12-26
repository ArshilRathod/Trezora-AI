import React, { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronRight, Search } from 'lucide-react'
import { api } from '../services/api'
import {
  DataTableWrapper,
  KpiTile,
  LoadingState,
  ResponsiveDrawer,
  SectionCard,
  StatusPill,
} from '../components/ui'
import { formatDateTime } from '../utils/format'

const CATEGORY_FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'ai', label: 'AI & Optimizer' },
  { id: 'compliance', label: 'Compliance' },
  { id: 'approvals', label: 'Approvals' },
  { id: 'fcss', label: 'FCSS' },
  { id: 'system', label: 'System & Feeds' },
]

function eventCategory(eventType: string): 'ai' | 'compliance' | 'approvals' | 'fcss' | 'system' {
  const t = String(eventType || '').toLowerCase()
  if (t.includes('fcss') || t.includes('iso20022')) return 'fcss'
  if (t.includes('approval')) return 'approvals'
  if (t.includes('compliance') || t.includes('snrr') || t.includes('verifier') || t.includes('policy')) return 'compliance'
  if (t.includes('investigation') || t.includes('optimization') || t.includes('liquidity_forecast')) return 'ai'
  return 'system'
}

function actionVariant(eventType: string): 'pass' | 'warn' | 'block' | 'info' | 'neutral' {
  if (eventType.includes('approved') || eventType.includes('verifier_passed')) return 'pass'
  if (eventType.includes('rejected') || eventType.includes('blocked')) return 'block'
  if (eventType.includes('reset') || eventType.includes('submitted') || eventType.includes('snrr')) return 'warn'
  if (
    eventType.includes('investigation') ||
    eventType.includes('optimization') ||
    eventType.includes('fcss') ||
    eventType.includes('liquidity_forecast')
  )
    return 'info'
  return 'neutral'
}

function shortActionLabel(eventType: string): string {
  return eventType
    .replace(/_/g, ' ')
    .replace('ai investigation completed', 'AI Investigation')
    .replace('funding optimization run', 'Funding Run')
    .replace('approval ', '')
    .replace('fcss instruction', 'FCSS pacs.008')
    .replace('verifier passed', 'Verifier PASS')
    .replace('snrr monitor', 'SNRR Alert')
    .replace('compliance scan', 'Policy Scan')
    .replace('liquidity forecast', 'Liquidity Forecast')
    .replace('fx feed sync', 'FX Curves Sync')
    .replace('system seed', 'System Seed')
    .replace('demo data reset', 'Demo Reset')
}

export const AuditTrailPage: React.FC = () => {
  const [categoryFilter, setCategoryFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [selectedEvent, setSelectedEvent] = useState<any | null>(null)

  const auditQ = useQuery({
    queryKey: ['audit', 'all'],
    queryFn: async () => (await api.get('/audit')).data,
  })

  const allEvents: any[] = Array.isArray(auditQ.data) ? auditQ.data : []

  const counts = useMemo(() => {
    const c = { total: allEvents.length, ai: 0, compliance: 0, approvals: 0, fcss: 0, system: 0, blocked: 0 }
    for (const ev of allEvents) {
      const cat = eventCategory(ev.event_type)
      c[cat] += 1
      if (String(ev.event_type || '').includes('rejected') || String(ev.event_type || '').includes('blocked')) {
        c.blocked += 1
      }
    }
    return c
  }, [allEvents])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return allEvents.filter((a) => {
      if (categoryFilter !== 'all' && eventCategory(a.event_type) !== categoryFilter) return false
      if (!q) return true
      return (
        String(a.actor || '').toLowerCase().includes(q) ||
        String(a.event_type || '').toLowerCase().includes(q) ||
        String(a.details || '').toLowerCase().includes(q) ||
        String(a.resource_type || '').toLowerCase().includes(q)
      )
    })
  }, [allEvents, categoryFilter, search])

  if (auditQ.isLoading) return <LoadingState label="Loading audit log…" />

  const breakdownSegments = [
    { key: 'ai', label: 'AI & Optimizer', count: counts.ai, color: '#1D4ED8' },
    { key: 'compliance', label: 'Compliance & Verifier', count: counts.compliance, color: '#D97706' },
    { key: 'approvals', label: 'Approvals & FCSS', count: counts.approvals + counts.fcss, color: '#059669' },
    { key: 'system', label: 'System & Feeds', count: counts.system, color: '#64748B' },
  ]
  const totalForBar = Math.max(1, counts.total)

  return (
    <div className="space-y-4">
      {/* Top 4 Audit Telemetry KPI Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <KpiTile
          label="Logged Events"
          value={String(counts.total)}
          delta="Immutable append log"
          deltaTone="neutral"
        />
        <KpiTile
          label="Policy & Verifier"
          value={String(counts.compliance)}
          delta="Scans, SNRR & ACT/365"
          deltaTone="warn"
        />
        <KpiTile
          label="Approvals & FCSS"
          value={String(counts.approvals + counts.fcss)}
          delta={`${counts.fcss} pacs.008 generated`}
          deltaTone="pass"
        />
        <KpiTile
          label="AI & Optimizer Runs"
          value={String(counts.ai)}
          delta={counts.blocked > 0 ? `${counts.blocked} blocked/rejected` : '0 tamper blocks'}
          deltaTone={counts.blocked > 0 ? 'block' : 'pass'}
        />
      </div>

      {/* Event Activity Breakdown Strip */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-card p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-display font-semibold text-[var(--text-primary)]">
            Event Activity Breakdown
          </span>
          <span className="font-mono text-[11px] text-[var(--text-muted)] num">
            {counts.total} total records
          </span>
        </div>
        <div className="h-2.5 w-full rounded-full overflow-hidden bg-[var(--bg-subtle)] flex">
          {breakdownSegments.map((seg) =>
            seg.count > 0 ? (
              <div
                key={seg.key}
                style={{ width: `${(seg.count / totalForBar) * 100}%`, backgroundColor: seg.color }}
                title={`${seg.label}: ${seg.count}`}
              />
            ) : null
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px]">
          {breakdownSegments.map((seg) => (
            <span key={seg.key} className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
              <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: seg.color }} />
              <span>{seg.label}</span>
              <span className="font-mono font-semibold text-[var(--text-primary)] num">{seg.count}</span>
            </span>
          ))}
        </div>
      </div>

      {/* Compact Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {CATEGORY_FILTERS.map((f) => {
            const active = categoryFilter === f.id
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setCategoryFilter(f.id)}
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
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search actor, event, or detail…"
            aria-label="Search audit trail"
            className="w-full min-h-[40px] pl-9 pr-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
          />
        </div>
      </div>

      {/* Audit Log Surface */}
      <SectionCard noPadding>
        {/* Desktop Table */}
        <div className="hidden md:block">
          <DataTableWrapper>
            <table className="w-full table-fixed text-[13px]">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wider text-[var(--text-muted)] border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
                  <th className="py-2.5 px-4 font-medium w-[19%]">Timestamp</th>
                  <th className="py-2.5 px-3 font-medium w-[23%]">Actor</th>
                  <th className="py-2.5 px-3 font-medium w-[18%]">Action</th>
                  <th className="py-2.5 px-3 font-medium w-[33%]">Summary / Target</th>
                  <th className="py-2.5 px-4 font-medium w-[7%] text-right">JSON</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((a) => (
                  <tr
                    key={a.id}
                    onClick={() => setSelectedEvent(a)}
                    className="cursor-pointer hover:bg-[var(--bg-subtle)] transition-colors"
                  >
                    <td className="py-2.5 px-4 font-mono text-[11px] text-[var(--text-muted)] whitespace-nowrap num">
                      {formatDateTime(a.created_at)}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span className="font-medium text-[var(--text-primary)]">{a.actor}</span>
                      <span className="ml-1.5 text-[10px] text-[var(--text-muted)]">
                        {a.actor_role || 'system'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <StatusPill
                        variant={actionVariant(a.event_type)}
                        label={shortActionLabel(a.event_type)}
                      />
                    </td>
                    <td className="py-2.5 px-3 text-xs text-[var(--text-secondary)] truncate" title={a.details || `${a.resource_type}:${a.resource_id}`}>
                      {a.details || (
                        <span className="font-mono text-[11px]">
                          {a.resource_type}:{String(a.resource_id || '').slice(-8)}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)] inline-block" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </DataTableWrapper>
        </div>

        {/* Mobile Stacked Timeline */}
        <div className="md:hidden divide-y divide-[var(--border-subtle)]">
          {filtered.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => setSelectedEvent(a)}
              className="w-full text-left px-4 py-3 space-y-1 hover:bg-[var(--bg-subtle)] transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-[var(--text-muted)] num">
                  {formatDateTime(a.created_at)}
                </span>
                <StatusPill
                  variant={actionVariant(a.event_type)}
                  label={shortActionLabel(a.event_type)}
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[var(--text-primary)] truncate">
                  {a.actor} <span className="text-[var(--text-muted)] font-normal">· {a.resource_type}</span>
                </span>
                <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
              </div>
            </button>
          ))}
        </div>

        {filtered.length === 0 && (
          <div className="py-10 text-center text-xs text-[var(--text-muted)]">
            No audit events match this filter.
          </div>
        )}
      </SectionCard>

      {/* Event Payload ResponsiveDrawer */}
      <ResponsiveDrawer
        open={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
        title={selectedEvent ? shortActionLabel(selectedEvent.event_type) : 'Audit Event'}
        subtitle={selectedEvent ? formatDateTime(selectedEvent.created_at) : undefined}
      >
        {selectedEvent && (
          <div className="space-y-4 text-xs">
            <div className="rounded-lg border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
              <div className="px-3 py-2 flex justify-between gap-3">
                <span className="text-[var(--text-muted)]">Actor</span>
                <span className="font-medium text-[var(--text-primary)]">
                  {selectedEvent.actor} ({selectedEvent.actor_role || 'system'})
                </span>
              </div>
              <div className="px-3 py-2 flex justify-between gap-3">
                <span className="text-[var(--text-muted)]">Resource</span>
                <span className="font-mono text-[var(--text-primary)]">
                  {selectedEvent.resource_type}:{selectedEvent.resource_id}
                </span>
              </div>
              <div className="px-3 py-2 flex justify-between gap-3">
                <span className="text-[var(--text-muted)]">Event Type</span>
                <span className="font-mono text-[var(--text-primary)]">
                  {selectedEvent.event_type}
                </span>
              </div>
            </div>

            {selectedEvent.details && (
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 text-[var(--text-secondary)] leading-relaxed">
                {selectedEvent.details}
              </div>
            )}

            <pre className="p-3 rounded-lg bg-slate-950 text-[#F1F5F9] font-mono text-[11px] leading-relaxed overflow-x-auto max-h-72">
              {JSON.stringify(selectedEvent, null, 2)}
            </pre>
          </div>
        )}
      </ResponsiveDrawer>
    </div>
  )
}
