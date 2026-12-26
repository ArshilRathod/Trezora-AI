import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, X } from 'lucide-react'
import { api } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { Badge, Card, LoadingState, SyntheticBanner } from '../components/ui'
import { formatDateTime, formatUSD } from '../utils/format'

export const ApprovalsPage: React.FC = () => {
  const { user } = useAuth()
  const qc = useQueryClient()
  const [comments, setComments] = useState<Record<string, string>>({})
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null)

  const approvalsQ = useQuery({ queryKey: ['approvals'], queryFn: async () => (await api.get('/approvals')).data })

  const decideMut = useMutation({
    mutationFn: async ({ id, action }: { id: string; action: 'approve' | 'reject' }) =>
      (await api.post(`/approvals/${id}/${action}`, { comments: comments[id] || '' })).data,
    onSuccess: (d) => {
      setFeedback({ type: 'ok', msg: `Approval ${d.id} marked as ${d.status.toUpperCase()} by ${d.reviewed_by}. Audit log recorded.` })
      qc.invalidateQueries({ queryKey: ['approvals'] })
      qc.invalidateQueries({ queryKey: ['audit'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
    },
    onError: (err: any) => {
      setFeedback({ type: 'err', msg: err?.response?.data?.detail || 'Decision failed. Switch to Approver or Administrator role.' })
    },
  })

  if (approvalsQ.isLoading) return <LoadingState />

  const canDecide = user && ['approver', 'administrator'].includes(user.role)

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-slate-100">Human Approval Workflow</h1>
          <p className="text-xs text-slate-400 mt-0.5">Explicit human-in-the-loop gate. Active role: <strong className="text-teal-300">{user?.full_name} ({user?.role})</strong>.</p>
        </div>
        {!canDecide && (
          <div className="text-[11px] px-3 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200">
            Tip: Switch role to <strong>Elena Rostova (approver)</strong> in the top bar to approve or reject proposals.
          </div>
        )}
      </div>

      <SyntheticBanner compact />

      {feedback && (
        <div className={`px-4 py-2.5 rounded-lg border text-xs ${feedback.type === 'ok' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200' : 'bg-rose-500/10 border-rose-500/30 text-rose-200'}`}>
          {feedback.msg}
        </div>
      )}

      {(approvalsQ.data || []).length === 0 ? (
        <Card title="Approval Queue Empty">
          <p className="text-xs text-slate-400 py-6 text-center">
            No proposals submitted yet. Run <strong>Funding Optimization</strong> or the <strong>AI Command Center</strong> and click <strong>Submit for Approval</strong>.
          </p>
        </Card>
      ) : (
        <div className="space-y-4">
          {approvalsQ.data.map((ap: any) => (
            <Card
              key={ap.id}
              title={ap.title}
              subtitle={`Requested by ${ap.requested_by} on ${formatDateTime(ap.requested_at)} • Required level: ${ap.required_approval_level}`}
              action={<Badge label={ap.status} />}
            >
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="p-2.5 rounded-lg bg-navy-900 border border-slate-800">
                    <div className="text-[10px] text-slate-400">Required Funding</div>
                    <div className="font-mono font-semibold text-teal-300 mt-0.5">{formatUSD(ap.required_funding_usd)}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-navy-900 border border-slate-800">
                    <div className="text-[10px] text-slate-400">Estimated Cost</div>
                    <div className="font-mono font-semibold text-slate-100 mt-0.5">{formatUSD(ap.estimated_cost_usd)}</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-navy-900 border border-slate-800">
                    <div className="text-[10px] text-slate-400">Verification</div>
                    <div className="mt-0.5"><Badge label={ap.verification_status} /></div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-navy-900 border border-slate-800">
                    <div className="text-[10px] text-slate-400">Compliance</div>
                    <div className="mt-0.5"><Badge label={ap.compliance_status} /></div>
                  </div>
                </div>

                <p className="text-slate-300">{ap.proposed_action}</p>
                <p className="text-slate-400"><strong>Rationale:</strong> {ap.financial_rationale}</p>

                {ap.allocation_summary && ap.allocation_summary.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {ap.allocation_summary.filter((a: any) => a.allocated_amount_usd > 0).map((a: any) => (
                      <div key={a.source_code} className="px-2.5 py-1 rounded bg-navy-900 border border-slate-700 font-mono text-[11px] text-slate-200">
                        {a.source_code}: {formatUSD(a.allocated_amount_usd)} (cost {formatUSD(a.total_cost_usd)})
                      </div>
                    ))}
                  </div>
                )}

                {ap.status === 'pending' ? (
                  <div className="pt-3 border-t border-slate-800 flex flex-col sm:flex-row gap-2.5">
                    <input
                      value={comments[ap.id] || ''}
                      onChange={(e) => setComments({ ...comments, [ap.id]: e.target.value })}
                      placeholder="Reviewer comments (recorded in immutable audit trail)..."
                      className="flex-1 bg-navy-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => decideMut.mutate({ id: ap.id, action: 'approve' })}
                        disabled={decideMut.isPending}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" /> Approve
                      </button>
                      <button
                        onClick={() => decideMut.mutate({ id: ap.id, action: 'reject' })}
                        disabled={decideMut.isPending}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-medium disabled:opacity-50"
                      >
                        <X className="w-3.5 h-3.5" /> Reject
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="pt-2.5 border-t border-slate-800 text-[11px] text-slate-400">
                    Decided by <strong>{ap.reviewed_by}</strong> on {formatDateTime(ap.decided_at)}
                    {ap.reviewer_comments && <> — "{ap.reviewer_comments}"</>}
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
