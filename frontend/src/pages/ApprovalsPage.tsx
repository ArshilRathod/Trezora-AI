import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  Calculator,
  Check,
  Copy,
  Download,
  FileCode2,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react'
import { api } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { LoadingState, ResponsiveDrawer, StatusPill } from '../components/ui'
import { formatDateTime, formatUSD } from '../utils/format'

interface Iso20022Tx {
  index: number
  source_code: string
  source_name: string
  end_to_end_id: string
  uetr: string
  debtor_name: string
  debtor_account: string
  debtor_agent_bic: string
  debtor_gfcsc?: string
  creditor_name: string
  creditor_account: string
  creditor_agent_bic: string
  creditor_gfcsc?: string
  currency: string
  amount_usd: number
  purpose_code: string
  settlement_rail: string
  settlement_rail_code: string
  settlement_speed: string
}

interface Iso20022Preview {
  watermark: string
  approval_id: string
  approval_title: string
  funding_plan_id: string
  message_type: string
  message_id: string
  created_at: string
  settlement_date: string
  treasury_hub: string
  ibu_header_account: string
  settlement_rail: string
  settlement_system?: string
  operating_window?: string
  branch_cutoff?: string
  customer_credit_sla?: string
  debtor_gfcsc?: string
  creditor_gfcsc?: string
  settlement_speed: string
  currency: string
  total_amount_usd: number
  transaction_count: number
  transactions: Iso20022Tx[]
  audit_signature: {
    signed_by_email: string
    signed_by_name: string
    signed_by_role: string
    decided_at: string
    reviewer_comments: string
    sha256_digest: string
  }
  json_payload: Record<string, unknown>
  xml_payload: string
}

const statusVariant = (status: string): 'pass' | 'warn' | 'block' | 'neutral' => {
  const s = (status || '').toLowerCase()
  if (s === 'approved' || s === 'pass' || s === 'verified') return 'pass'
  if (s === 'pending' || s === 'warn' || s === 'review_required') return 'warn'
  if (s === 'rejected' || s === 'fail' || s === 'block') return 'block'
  return 'neutral'
}

export const ApprovalsPage: React.FC = () => {
  const { switchDemoUser } = useAuth()
  const qc = useQueryClient()
  const [comments, setComments] = useState<Record<string, string>>({})
  const [feedback, setFeedback] = useState<{
    type: 'ok' | 'err' | 'policy_403'
    msg: string
  } | null>(null)
  const [switchingRole, setSwitchingRole] = useState(false)
  const [inspectItem, setInspectItem] = useState<any | null>(null)
  const [isoPreview, setIsoPreview] = useState<Iso20022Preview | null>(null)
  const [isoLoadingId, setIsoLoadingId] = useState<string | null>(null)
  const [isoError, setIsoError] = useState<string | null>(null)
  const [isoTab, setIsoTab] = useState<'xml' | 'json'>('xml')
  const [copied, setCopied] = useState(false)

  const approvalsQ = useQuery({
    queryKey: ['approvals'],
    queryFn: async () => (await api.get('/approvals')).data,
  })

  const decideMut = useMutation({
    mutationFn: async ({ id, action }: { id: string; action: 'approve' | 'reject' }) =>
      (await api.post(`/approvals/${id}/${action}`, { comments: comments[id] || '' })).data,
    onSuccess: (d) => {
      setFeedback({
        type: 'ok',
        msg: `Plan ${String(d.id).slice(-6)} ${String(d.status).toLowerCase()} by ${d.reviewed_by}.`,
      })
      qc.invalidateQueries({ queryKey: ['approvals'] })
      qc.invalidateQueries({ queryKey: ['audit'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
      qc.invalidateQueries({ queryKey: ['regulatory-alerts'] })
    },
    onError: (err: any) => {
      const status = err?.response?.status
      const detail = err?.response?.data?.detail
      if (status === 403) {
        setFeedback({
          type: 'policy_403',
          msg:
            detail ||
            'Blocked by POL-APR-004: Plans over $1M require Approver role sign-off and cannot be self-approved.',
        })
        return
      }
      setFeedback({
        type: 'err',
        msg: detail || 'Decision failed.',
      })
    },
  })

  const handleSwitchToApprover = async () => {
    setSwitchingRole(true)
    try {
      await switchDemoUser('approver@trezora.demo')
      setFeedback({
        type: 'ok',
        msg: 'Switched to Elena Rostova (Approver). You can now sign off plans over $1M.',
      })
      await qc.invalidateQueries({ queryKey: ['approvals'] })
    } catch {
      setFeedback({ type: 'err', msg: 'Unable to switch persona.' })
    } finally {
      setSwitchingRole(false)
    }
  }

  const openIsoPreview = async (approvalId: string) => {
    setIsoLoadingId(approvalId)
    setIsoError(null)
    setIsoTab('xml')
    setCopied(false)
    try {
      const res = await api.get(`/approvals/${approvalId}/iso20022`)
      setIsoPreview(res.data)
    } catch (err: any) {
      setIsoError(err?.response?.data?.detail || 'Unable to load ISO 20022 preview.')
    } finally {
      setIsoLoadingId(null)
    }
  }

  const handleCopyPayload = async () => {
    if (!isoPreview) return
    const text =
      isoTab === 'xml' ? isoPreview.xml_payload : JSON.stringify(isoPreview.json_payload, null, 2)
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }

  if (approvalsQ.isLoading) return <LoadingState label="Loading approval queue…" />

  const items: any[] = Array.isArray(approvalsQ.data) ? approvalsQ.data : []

  return (
    <div className="flex-1 flex flex-col space-y-3.5">
      {/* Inline 403 Governance Guidance Banner */}
      {feedback?.type === 'policy_403' && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <p className="text-xs text-[var(--text-primary)] leading-relaxed">{feedback.msg}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleSwitchToApprover}
              disabled={switchingRole}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[42px] rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>{switchingRole ? 'Switching…' : 'Switch to Elena Rostova (Approver)'}</span>
            </button>
          </div>
        </div>
      )}

      {feedback && feedback.type !== 'policy_403' && (
        <div
          className={`px-3.5 py-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-200'
          }`}
        >
          <span>{feedback.msg}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss notice"
            className="p-1 text-current hover:opacity-75"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {isoError && (
        <div className="px-3.5 py-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-xs text-rose-800 dark:text-rose-200 flex items-center justify-between">
          <span>{isoError}</span>
          <button type="button" onClick={() => setIsoError(null)} aria-label="Dismiss error">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Clean Approval Queue Cards */}
      {items.length === 0 ? (
        <div className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-12 px-6 flex items-center justify-center text-center text-xs text-[var(--text-muted)]">
          No approval requests yet. Submit an optimized plan from Funding to begin review.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((ap) => {
            const isPending = ap.status === 'pending'
            const isApproved = ap.status === 'approved'
            return (
              <div
                key={ap.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-card p-4 sm:p-5 space-y-3"
              >
                {/* Row 1: Title + Status + Amount */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <h3 className="font-display text-sm sm:text-[15px] font-semibold text-[var(--text-primary)] truncate">
                      {ap.title}
                    </h3>
                    <StatusPill
                      variant={statusVariant(ap.status)}
                      label={
                        ap.status === 'pending'
                          ? 'Pending'
                          : ap.status === 'approved'
                          ? 'Approved'
                          : 'Rejected'
                      }
                      dot={isPending}
                      className="shrink-0"
                    />
                  </div>
                  <div className="num font-mono text-lg sm:text-xl font-bold text-[var(--text-primary)] whitespace-nowrap shrink-0">
                    {formatUSD(ap.required_funding_usd)}
                  </div>
                </div>

                {/* Row 2: Unboxed Metadata */}
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-muted)]">
                  <span>Submitted by {ap.requested_by}</span>
                  <span aria-hidden="true">·</span>
                  <span className="num font-mono">Est. cost {formatUSD(ap.estimated_cost_usd)}</span>
                  <span aria-hidden="true">·</span>
                  <span>Level: {ap.required_approval_level}</span>
                  <span aria-hidden="true">·</span>
                  <span>GIFT-IFSC FCSS</span>
                </div>

                {/* Row 3: Action Bar */}
                <div className="pt-2.5 border-t border-[var(--border-subtle)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  {isPending ? (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full">
                      <input
                        type="text"
                        value={comments[ap.id] || ''}
                        onChange={(e) => setComments((prev) => ({ ...prev, [ap.id]: e.target.value }))}
                        placeholder="Reviewer comment (audit trail)…"
                        aria-label="Reviewer comment"
                        className="flex-1 min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
                      />
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => decideMut.mutate({ id: ap.id, action: 'approve' })}
                        disabled={decideMut.isPending}
                        className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 min-h-[42px] rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Approve</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => decideMut.mutate({ id: ap.id, action: 'reject' })}
                        disabled={decideMut.isPending}
                        className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 min-h-[42px] rounded-lg border border-rose-500/35 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-xs font-semibold transition-colors disabled:opacity-50"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setInspectItem(ap)}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[42px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-primary)] transition-colors"
                      >
                        <Calculator className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                        <span>Inspect Math</span>
                      </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>
                          Signed by <strong className="text-[var(--text-primary)]">{ap.reviewed_by}</strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[11px]">{formatDateTime(ap.decided_at)}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {isApproved && (
                          <button
                            type="button"
                            onClick={() => openIsoPreview(ap.id)}
                            disabled={isoLoadingId === ap.id}
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 min-h-[42px] rounded-lg border border-blue-500/35 bg-blue-500/10 hover:bg-blue-500/20 text-[var(--brand-ink)] text-xs font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
                          >
                            <FileCode2 className="w-3.5 h-3.5" />
                            <span>
                              {isoLoadingId === ap.id ? 'Generating…' : 'Preview ISO 20022 (FCSS)'}
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setInspectItem(ap)}
                          className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-3 min-h-[42px] rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-secondary)] transition-colors"
                        >
                          Inspect Math
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Inspect Math ResponsiveDrawer */}
      <ResponsiveDrawer
        open={Boolean(inspectItem)}
        onClose={() => setInspectItem(null)}
        title={inspectItem?.title || 'Approval Details'}
        subtitle={inspectItem ? `Plan ID: ${inspectItem.id}` : undefined}
      >
        {inspectItem && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
                <div className="text-[11px] text-[var(--text-muted)]">Required Funding</div>
                <div className="num font-mono font-semibold text-sm text-[var(--text-primary)] mt-0.5">
                  {formatUSD(inspectItem.required_funding_usd)}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
                <div className="text-[11px] text-[var(--text-muted)]">Estimated Cost</div>
                <div className="num font-mono font-semibold text-sm text-[var(--text-primary)] mt-0.5">
                  {formatUSD(inspectItem.estimated_cost_usd)}
                </div>
              </div>
            </div>

            <div className="space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Proposed Action
              </div>
              <p className="text-[var(--text-secondary)] leading-relaxed">
                {inspectItem.proposed_action}
              </p>
            </div>

            <div className="space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Rationale
              </div>
              <p className="text-[var(--text-secondary)] leading-relaxed">
                {inspectItem.financial_rationale}
              </p>
            </div>

            {Array.isArray(inspectItem.allocation_summary) && inspectItem.allocation_summary.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Allocations
                </div>
                <div className="rounded-lg border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
                  {inspectItem.allocation_summary
                    .filter((a: any) => a.allocated_amount_usd > 0)
                    .map((a: any) => (
                      <div key={a.source_code} className="px-3 py-2 flex justify-between gap-2 num font-mono">
                        <span className="font-semibold text-[var(--text-primary)]">{a.source_code}</span>
                        <span className="text-[var(--text-secondary)]">
                          {formatUSD(a.allocated_amount_usd)} · cost {formatUSD(a.total_cost_usd)}
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {Array.isArray(inspectItem.evidence?.policy_checks) &&
              inspectItem.evidence.policy_checks.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    Policy Checks ({inspectItem.evidence.policy_checks.length})
                  </div>
                  <div className="rounded-lg border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)]">
                    {inspectItem.evidence.policy_checks.map((chk: any, idx: number) => (
                      <div key={chk.policy_code || idx} className="px-3 py-2 flex items-center justify-between gap-2">
                        <span className="font-mono text-[var(--text-primary)]">{chk.policy_code}</span>
                        <StatusPill
                          variant={statusVariant(chk.status)}
                          label={String(chk.status || 'PASS').toUpperCase()}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
          </div>
        )}
      </ResponsiveDrawer>

      {/* ISO 20022 (pacs.008) Settlement Preview ResponsiveDrawer */}
      <ResponsiveDrawer
        open={Boolean(isoPreview)}
        onClose={() => setIsoPreview(null)}
        title="ISO 20022 (pacs.008)"
        subtitle={isoPreview ? `${isoPreview.settlement_rail} · ${isoPreview.message_id}` : undefined}
      >
        {isoPreview && (
          <div className="space-y-4 text-xs">
            <StatusPill
              variant="warn"
              label="SIMULATED PREVIEW — NO LIVE BANK EXECUTION"
              size="md"
              className="w-full justify-center"
            />

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5">
                <div className="text-[10px] text-[var(--text-muted)] uppercase">Rail</div>
                <div className="font-medium text-[var(--text-primary)] mt-0.5 truncate">
                  {isoPreview.settlement_rail}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5">
                <div className="text-[10px] text-[var(--text-muted)] uppercase">Amount</div>
                <div className="num font-mono font-semibold text-[var(--text-primary)] mt-0.5">
                  {formatUSD(isoPreview.total_amount_usd)}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5">
                <div className="text-[10px] text-[var(--text-muted)] uppercase">MsgId</div>
                <div className="font-mono text-[11px] text-[var(--text-primary)] mt-0.5 truncate">
                  {isoPreview.message_id}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5">
                <div className="text-[10px] text-[var(--text-muted)] uppercase">Approved By</div>
                <div className="font-medium text-[var(--text-primary)] mt-0.5 truncate">
                  {isoPreview.audit_signature.signed_by_name}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5">
                <div className="text-[10px] text-[var(--text-muted)] uppercase">Debtor IBU</div>
                <div className="font-mono text-[11px] text-[var(--text-primary)] mt-0.5 truncate">
                  {isoPreview.ibu_header_account}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5">
                <div className="text-[10px] text-[var(--text-muted)] uppercase">Creditor Account</div>
                <div className="font-mono text-[11px] text-[var(--text-primary)] mt-0.5 truncate">
                  {isoPreview.transactions[0]?.creditor_account || 'US-OPER-USD-001'}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5">
                <div className="text-[10px] text-[var(--text-muted)] uppercase">GFCSC Codes</div>
                <div className="font-mono text-[11px] font-semibold text-[var(--accent)] mt-0.5 truncate">
                  {isoPreview.debtor_gfcsc || 'ICIC0GTD001'} → {isoPreview.creditor_gfcsc || 'HDFC0GTD002'}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5">
                <div className="text-[10px] text-[var(--text-muted)] uppercase">FCSS Cutoff &amp; SLA</div>
                <div className="font-mono text-[11px] font-semibold text-[var(--text-primary)] mt-0.5 truncate">
                  {isoPreview.branch_cutoff || '4:30 PM IST'} · {isoPreview.customer_credit_sla || '<= 60 min'}
                </div>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5 col-span-2 flex items-center justify-between gap-2">
                <div className="text-[10px] text-[var(--text-muted)] uppercase shrink-0">SHA-256 Digest</div>
                <div className="font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-300 truncate">
                  {isoPreview.audit_signature.sha256_digest
                    ? `${isoPreview.audit_signature.sha256_digest.slice(0, 16)}…${isoPreview.audit_signature.sha256_digest.slice(-10)}`
                    : '—'}
                </div>
              </div>
            </div>

            {isoPreview.transactions.length > 0 && (
              <div className="rounded-lg border border-[var(--border-subtle)] overflow-hidden">
                <div className="px-3 py-2 bg-[var(--bg-subtle)]/70 border-b border-[var(--border-subtle)] text-[10px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  Payment Legs ({isoPreview.transactions.length})
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-[11px]">
                    <thead>
                      <tr className="text-left text-[10px] text-[var(--text-muted)] border-b border-[var(--border-subtle)]">
                        <th className="py-1.5 px-3 font-medium">Leg</th>
                        <th className="py-1.5 px-2 font-medium">Debtor → Creditor</th>
                        <th className="py-1.5 px-3 font-medium text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {isoPreview.transactions.map((tx) => (
                        <tr key={tx.end_to_end_id || tx.index}>
                          <td className="py-1.5 px-3 font-mono font-semibold text-[var(--text-primary)] whitespace-nowrap">
                            {tx.source_code}
                          </td>
                          <td className="py-1.5 px-2 font-mono text-[var(--text-secondary)] truncate max-w-[180px]">
                            {tx.debtor_account} → {tx.creditor_account}
                          </td>
                          <td className="py-1.5 px-3 text-right num font-mono font-semibold text-[var(--text-primary)] whitespace-nowrap">
                            {formatUSD(tx.amount_usd)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsoTab('xml')
                    setCopied(false)
                  }}
                  className={`px-3 min-h-[34px] rounded-md text-[11px] font-medium transition-colors ${
                    isoTab === 'xml'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-card'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  XML
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsoTab('json')
                    setCopied(false)
                  }}
                  className={`px-3 min-h-[34px] rounded-md text-[11px] font-medium transition-colors ${
                    isoTab === 'json'
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-card'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  JSON
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const blob = new Blob([isoPreview.xml_payload], { type: 'application/xml;charset=utf-8' })
                    const url = URL.createObjectURL(blob)
                    const a = document.createElement('a')
                    a.href = url
                    a.download = `${isoPreview.message_id || 'pacs008'}.xml`
                    a.click()
                    URL.revokeObjectURL(url)
                  }}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[11px] font-medium text-[var(--text-primary)] transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>.XML</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyPayload}
                  className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[11px] font-medium text-[var(--text-primary)] transition-colors"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <pre className="p-3.5 rounded-lg bg-slate-950 text-[#F1F5F9] font-mono text-[11px] leading-relaxed overflow-x-auto max-h-80">
              {isoTab === 'xml'
                ? isoPreview.xml_payload
                : JSON.stringify(isoPreview.json_payload, null, 2)}
            </pre>
          </div>
        )}
      </ResponsiveDrawer>
    </div>
  )
}
