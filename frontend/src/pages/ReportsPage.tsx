import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  CheckCircle2,
  Download,
  FileBarChart2,
  FileSpreadsheet,
  Printer,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react'
import { api } from '../services/api'
import { formatUSD } from '../utils/format'
import {
  DataTableWrapper,
  KpiTile,
  LoadingState,
  SectionCard,
  StatusPill,
} from '../components/ui'

type ReportType = 'global_treasury' | 'funding' | 'approvals' | 'audit_trail'

const REPORT_CATALOG: Array<{
  id: ReportType
  title: string
  category: string
  description: string
  filename: string
}> = [
  {
    id: 'global_treasury',
    title: 'Executive Treasury & Entity Position',
    category: 'Cash & Liquidity',
    description: 'Consolidated cash, 30-day obligations, reserves, breach days, and surplus by legal entity.',
    filename: 'trezora_global_treasury_report.csv',
  },
  {
    id: 'funding',
    title: 'Funding Optimization & Hedging Cost',
    category: 'Funding & Debt',
    description: 'Optimized funding plans comparing intercompany pools, FX hedges, and external bank baselines.',
    filename: 'trezora_funding_report.csv',
  },
  {
    id: 'approvals',
    title: 'Governance & Approval Decisions',
    category: 'Control & Governance',
    description: 'Submitted, approved, and rejected requests with amounts, requesters, and approver sign-off.',
    filename: 'trezora_approvals_report.csv',
  },
  {
    id: 'audit_trail',
    title: 'Append-Only Audit Trail',
    category: 'Compliance & Audit',
    description: 'Timestamped log of user actions, role switches, calculations, interventions, and approvals.',
    filename: 'trezora_audit_trail_report.csv',
  },
]

const approvalVariant = (status: string): 'pass' | 'warn' | 'block' | 'neutral' => {
  const s = (status || '').toLowerCase()
  if (s === 'approved') return 'pass'
  if (s === 'rejected') return 'block'
  if (s === 'pending') return 'warn'
  return 'neutral'
}

export const ReportsPage: React.FC = () => {
  const [reportType, setReportType] = useState<ReportType>('global_treasury')
  const [downloading, setDownloading] = useState<ReportType | null>(null)

  const summaryQ = useQuery({
    queryKey: ['reports-summary', reportType],
    queryFn: async () =>
      (await api.get('/reports/summary', { params: { report_type: reportType } })).data,
  })

  const activeMeta = REPORT_CATALOG.find((r) => r.id === reportType) ?? REPORT_CATALOG[0]

  const handleDownloadCsv = async (type: ReportType) => {
    setDownloading(type)
    try {
      const res = await api.get('/reports/export.csv', {
        params: { report_type: type },
        responseType: 'blob',
      })
      const url = window.URL.createObjectURL(new Blob([res.data], { type: 'text/csv;charset=utf-8;' }))
      const link = document.createElement('a')
      link.href = url
      link.setAttribute('download', `trezora_${type}_report.csv`)
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.URL.revokeObjectURL(url)
    } finally {
      setDownloading(null)
    }
  }

  if (summaryQ.isLoading) return <LoadingState label="Generating verified treasury report…" />

  const data = summaryQ.data
  const global = data?.global_summary
  const plan = data?.latest_funding_plan
  const entityRows: any[] = Array.isArray(global?.cash_by_entity) ? global.cash_by_entity : []
  const approvals: any[] = Array.isArray(data?.recent_approvals) ? data.recent_approvals : []
  const investigations: any[] = Array.isArray(data?.recent_investigations) ? data.recent_investigations : []

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 print-card">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
            <FileBarChart2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display font-bold text-lg text-[var(--text-primary)]">
                Treasury Reports &amp; Exports
              </h2>
              <StatusPill variant="warn" label="Synthetic Data" dot />
            </div>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
              {data?.disclaimer || 'Generated from synthetic demonstration data using deterministic calculations.'}
              {data?.generated_at ? ` · Generated ${new Date(data.generated_at).toLocaleString()}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 no-print">
          <button
            type="button"
            onClick={() => summaryQ.refetch()}
            className="h-9 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${summaryQ.isFetching ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="h-9 px-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-primary)] inline-flex items-center gap-1.5 transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / PDF
          </button>
          <button
            type="button"
            onClick={() => handleDownloadCsv(reportType)}
            disabled={Boolean(downloading)}
            className="h-9 px-3.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5" />
            {downloading === reportType ? 'Exporting…' : 'Export CSV'}
          </button>
        </div>
      </div>

      {/* Report Catalog */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 no-print">
        {REPORT_CATALOG.map((item) => {
          const active = item.id === reportType
          return (
            <div
              key={item.id}
              onClick={() => setReportType(item.id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') setReportType(item.id)
              }}
              className={`rounded-xl border p-4 cursor-pointer transition-all flex flex-col justify-between gap-3 ${
                active
                  ? 'border-[var(--accent)] bg-[var(--bg-surface)] ring-1 ring-[var(--accent)]/20 shadow-sm'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--accent)] font-semibold">
                    {item.category}
                  </span>
                  <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                </div>
                <div className="font-display font-semibold text-sm text-[var(--text-primary)] leading-snug">
                  {item.title}
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">{item.description}</p>
              </div>
              <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] text-[var(--text-muted)] truncate">{item.filename}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    handleDownloadCsv(item.id)
                  }}
                  className="text-[11px] font-medium text-[var(--accent)] hover:underline shrink-0"
                >
                  CSV
                </button>
              </div>
            </div>
          )
        })}
      </div>

      {/* Executive KPI Preview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <KpiTile
          label="Global Cash"
          value={formatUSD(global?.total_global_cash_usd ?? 0)}
          delta={`${global?.legal_entities_count ?? 0} legal entities`}
        />
        <KpiTile
          label="30d Obligations"
          value={formatUSD(global?.total_obligations_usd ?? 0)}
          delta="Scheduled outflows"
        />
        <KpiTile
          label="Net Liquidity Position"
          value={formatUSD(global?.net_liquidity_position_usd ?? 0)}
          deltaTone={(global?.net_liquidity_position_usd ?? 0) >= 0 ? 'pass' : 'block'}
          delta="Group net surplus"
        />
        <KpiTile
          label="Active Funding Savings"
          value={plan ? formatUSD(plan.savings_usd ?? 0) : '$0.00'}
          deltaTone={plan ? 'pass' : 'neutral'}
          delta={plan ? `${plan.solver_status} vs. bank` : 'No active plan'}
        />
      </div>

      {/* Active Report Preview */}
      <SectionCard
        title={`Preview: ${activeMeta.title}`}
        badge={<StatusPill variant="pass" label="Deterministic Engine" dot />}
        noPadding
        className="print-card"
      >
        <DataTableWrapper>
          <table className="w-full text-xs">
            <thead className="bg-[var(--bg-subtle)]/70 text-[var(--text-muted)] uppercase tracking-wider text-[10px]">
              <tr>
                <th className="text-left px-4 py-2.5 font-semibold">Entity</th>
                <th className="text-left px-4 py-2.5 font-semibold">Currency</th>
                <th className="text-right px-4 py-2.5 font-semibold">Opening Cash</th>
                <th className="text-right px-4 py-2.5 font-semibold">30d Obligations</th>
                <th className="text-right px-4 py-2.5 font-semibold">Funding Gap</th>
                <th className="text-right px-4 py-2.5 font-semibold">Risk Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {entityRows.map((row) => (
                <tr key={row.code} className="hover:bg-[var(--bg-subtle)]/40">
                  <td className="px-4 py-3 font-medium text-[var(--text-primary)]">
                    <span className="font-mono font-bold text-[var(--accent)] mr-2">{row.code}</span>
                    {row.name}
                  </td>
                  <td className="px-4 py-3 font-mono text-[var(--text-secondary)]">{row.currency}</td>
                  <td className="px-4 py-3 text-right num font-mono text-[var(--text-primary)]">
                    {formatUSD(row.cash_usd ?? 0)}
                  </td>
                  <td className="px-4 py-3 text-right num font-mono text-[var(--text-secondary)]">
                    {formatUSD(Math.abs(row.obligations_usd ?? 0))}
                  </td>
                  <td
                    className={`px-4 py-3 text-right num font-mono font-semibold ${
                      (row.required_funding_usd ?? 0) > 0 ? 'text-[var(--state-block)]' : 'text-[var(--state-pass)]'
                    }`}
                  >
                    {(row.required_funding_usd ?? 0) > 0
                      ? `-${formatUSD(row.required_funding_usd)}`
                      : formatUSD(row.surplus_usd ?? 0)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <StatusPill
                      variant={
                        row.risk_status === 'critical'
                          ? 'block'
                          : row.risk_status === 'warning'
                          ? 'warn'
                          : 'pass'
                      }
                      label={row.risk_status}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </DataTableWrapper>
      </SectionCard>

      {/* Bottom 2-Column Governance & AI Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <SectionCard
          title="Recent Approval Decisions"
          badge={<StatusPill variant="info" label={`${approvals.length} records`} />}
          noPadding
          className="print-card"
        >
          <div className="divide-y divide-[var(--border-subtle)] text-xs">
            {approvals.slice(0, 6).map((a) => (
              <div key={a.id} className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-medium text-[var(--text-primary)] truncate">{a.title}</div>
                  <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
                    {formatUSD(a.required_funding_usd ?? 0)}
                    {a.reviewed_by ? ` · Reviewed by ${a.reviewed_by}` : ' · Awaiting sign-off'}
                  </div>
                </div>
                <StatusPill variant={approvalVariant(a.status)} label={a.status} />
              </div>
            ))}
            {approvals.length === 0 && (
              <div className="px-4 py-6 text-center text-[var(--text-muted)]">No approval records yet.</div>
            )}
          </div>
        </SectionCard>

        <SectionCard
          title="Recent AI Investigations"
          badge={<StatusPill variant="pass" label={`${investigations.length} verified`} />}
          noPadding
          className="print-card"
        >
          <div className="divide-y divide-[var(--border-subtle)] text-xs">
            {investigations.slice(0, 5).map((inv) => (
              <div key={inv.id} className="px-4 py-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[var(--text-primary)] truncate">{inv.title}</span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-mono text-[var(--state-pass)] shrink-0">
                    {inv.verification_status === 'passed' ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : (
                      <ShieldCheck className="w-3 h-3" />
                    )}
                    {inv.verification_status || inv.status}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2">{inv.summary}</p>
              </div>
            ))}
            {investigations.length === 0 && (
              <div className="px-4 py-6 text-center text-[var(--text-muted)]">No AI investigations logged yet.</div>
            )}
          </div>
        </SectionCard>
      </div>
    </div>
  )
}
