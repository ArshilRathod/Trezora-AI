import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  History,
  Send,
  XCircle,
} from 'lucide-react'
import { api } from '../services/api'
import { formatUSD } from '../utils/format'

const SUGGESTED_QUERIES = [
  'Why is the US subsidiary facing a liquidity shortage?',
  'Identify subsidiaries approaching reserve breaches.',
  'Find the most cost-efficient funding strategy.',
  'What happens if Singapore reduces its lending capacity?',
  'Explain the current funding recommendation.',
]

export const IntelligencePage: React.FC = () => {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [running, setRunning] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<any>(null)
  const [showRawEvidence, setShowRawEvidence] = useState(false)
  const [showHistory, setShowHistory] = useState(false)

  const statusQ = useQuery({
    queryKey: ['agents-status'],
    queryFn: async () => (await api.get('/agents/status')).data,
    staleTime: 30_000,
  })
  const historyQ = useQuery({
    queryKey: ['investigations-history'],
    queryFn: async () => (await api.get('/agents/investigations')).data,
    staleTime: 15_000,
  })

  const llmInfo = statusQ.data?.llm
  const llmAvailable = Boolean(llmInfo?.available)

  const runInvestigation = async (inputQuery?: string) => {
    const q = (inputQuery ?? query).trim()
    if (!q) return
    setQuery(q)
    setRunning(true)
    setError(null)
    try {
      const { data } = await api.post('/agents/investigate', {
        entity_code: 'US',
        horizon_days: 30,
        duration_days: 30,
        query: q,
        custom_source_limits: q.toLowerCase().includes('singapore') ? { IC_SG: 1000000 } : undefined,
      })
      setResult(data)
      historyQ.refetch()
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Investigation failed. Confirm the backend API is running.')
    } finally {
      setRunning(false)
    }
  }

  const agentRuns: any[] = result?.agent_runs || []
  const opt = result?.optimization
  const verification = result?.verification
  const allocations: any[] = opt?.allocations || []

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink tracking-tight">AI Investigate</h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Ask a treasury question to run backend analysis, optimization, and verification.
          </p>
        </div>

        <button
          onClick={() => setShowHistory((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface hover:bg-surface-2 text-xs font-medium text-ink transition-colors shrink-0 w-fit"
        >
          <History className="w-3.5 h-3.5" />
          History ({Array.isArray(historyQ.data) ? historyQ.data.length : 0})
        </button>
      </div>

      {/* Clear LLM-unavailable / demo mode notice */}
      {statusQ.data && !llmAvailable && (
        <div className="rounded-lg border border-line bg-surface-2 px-3.5 py-2 text-xs text-ink-muted flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <span>Demo version uses synthetic data and verified deterministic results only — no live LLM or banking API connected.</span>
        </div>
      )}

      {/* Investigation Input */}
      <section className="rounded-2xl border border-line bg-surface p-5 shadow-card space-y-3">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            runInvestigation()
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="What would you like to investigate?"
            className="flex-1 rounded-xl border border-line bg-surface-2 px-4 py-2.5 text-sm text-ink focus:outline-none focus:border-brand"
          />
          <button
            type="submit"
            disabled={running || !query.trim()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-brand hover:bg-brand-hover text-white text-sm font-semibold transition-colors disabled:opacity-50 shrink-0"
          >
            <Send className="w-4 h-4" />
            {running ? 'Running…' : 'Investigate'}
          </button>
        </form>

        <div className="flex flex-wrap gap-2">
          {SUGGESTED_QUERIES.map((sq) => (
            <button
              key={sq}
              type="button"
              onClick={() => runInvestigation(sq)}
              disabled={running}
              className="px-3 py-1 rounded-full border border-line bg-surface-2 hover:border-brand/50 text-[11px] font-medium text-ink-muted hover:text-ink transition-colors disabled:opacity-50"
            >
              {sq}
            </button>
          ))}
        </div>

        {error && (
          <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}
      </section>

      {/* Collapsible History */}
      {showHistory && (
        <section className="rounded-2xl border border-line bg-surface p-5 shadow-card space-y-2">
          <div className="text-xs font-bold uppercase tracking-wider text-ink">Past Investigations</div>
          {!Array.isArray(historyQ.data) || historyQ.data.length === 0 ? (
            <div className="text-xs text-ink-muted py-3">No investigations recorded yet.</div>
          ) : (
            <div className="divide-y divide-line text-xs max-h-56 overflow-y-auto">
              {historyQ.data.slice(0, 8).map((inv: any) => (
                <div key={inv.id} className="py-2 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-ink truncate">{inv.title || inv.user_query}</div>
                    <div className="text-[10px] text-ink-muted font-mono inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {inv.started_at}
                    </div>
                  </div>
                  <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded-full bg-surface-2 border border-line text-ink-muted">
                    {inv.verification_status || inv.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Results (Only Shown After a Real Run) */}
      {!result ? (
        <div className="rounded-2xl border border-dashed border-line bg-surface p-10 text-center space-y-1.5">
          <Bot className="w-6 h-6 text-ink-muted mx-auto" />
          <div className="text-sm font-semibold text-ink">Ready to investigate</div>
          <p className="text-xs text-ink-muted">
            Select a question above or enter your own to execute backend analysis.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-line bg-surface p-6 shadow-card space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold uppercase tracking-wider text-brand">
              Investigation Summary
            </div>
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-surface-2 border border-line text-ink-muted">
              {llmAvailable ? `AI Summary (${llmInfo.model})` : 'Deterministic Result'}
            </span>
          </div>

          <p className="text-sm text-ink leading-relaxed">
            {result.executive_summary || result.summary || 'Analysis completed using backend treasury tools.'}
          </p>

          {opt && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-surface-2 border border-line">
                <div className="text-ink-muted">Funding Need</div>
                <div className="font-bold font-mono text-ink mt-0.5">
                  {formatUSD(opt.required_amount_usd || 0, true)}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-surface-2 border border-line">
                <div className="text-ink-muted">Optimized Cost</div>
                <div className="font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {formatUSD(opt.total_cost_usd || 0)}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-surface-2 border border-line">
                <div className="text-ink-muted">Bank-Only Cost</div>
                <div className="font-bold font-mono text-ink-muted mt-0.5">
                  {formatUSD(opt.alternative_bank_only_cost_usd || 0)}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-surface-2 border border-line">
                <div className="text-ink-muted">Estimated Difference</div>
                <div className="font-bold font-mono text-emerald-600 dark:text-emerald-400 mt-0.5">
                  {formatUSD(opt.savings_usd || 0)}
                </div>
              </div>
            </div>
          )}

          {allocations.length > 0 && (
            <div className="overflow-x-auto border border-line rounded-xl">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-ink-muted bg-surface-2 border-b border-line">
                    <th className="py-2 px-3 font-medium">Funding Source</th>
                    <th className="py-2 px-3 font-medium text-right">Allocated</th>
                    <th className="py-2 px-3 font-medium text-right">Total Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {allocations.map((a: any) => (
                    <tr key={a.source_code}>
                      <td className="py-2 px-3 font-semibold text-ink">{a.source_name || a.source_code}</td>
                      <td className="py-2 px-3 text-right font-mono text-ink">{formatUSD(a.amount_usd ?? a.allocated_amount_usd ?? 0, true)}</td>
                      <td className="py-2 px-3 text-right font-mono font-semibold text-ink">{formatUSD(a.total_cost_usd || 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {verification && (
            <div className="rounded-xl border border-line bg-surface-2 p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-bold text-ink">Verification Checks</span>
                <span
                  className={`inline-flex items-center gap-1 font-bold ${
                    verification.verified
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {verification.verified ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                  {verification.verified ? 'VERIFIED' : 'FAILED'}
                </span>
              </div>
              {(verification.checks || []).map((c: any, idx: number) => (
                <div key={idx} className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-ink-muted">{c.name || c.check || c.description}</span>
                  <span className={c.passed ? 'text-emerald-600 dark:text-emerald-400 font-mono' : 'text-rose-600 font-mono'}>
                    {c.passed ? 'PASS' : 'FAIL'}
                  </span>
                </div>
              ))}
            </div>
          )}

          {agentRuns.length > 0 && (
            <div className="space-y-1.5 text-xs">
              <div className="font-bold text-ink">Steps Executed ({agentRuns.length})</div>
              <div className="divide-y divide-line border border-line rounded-xl px-3">
                {agentRuns.map((r: any, idx: number) => (
                  <div key={r.id || idx} className="py-2 flex items-center justify-between gap-2">
                    <span className="font-medium text-ink">{r.agent_name || r.role}</span>
                    <span className="text-[10px] font-mono uppercase text-emerald-600 dark:text-emerald-400">
                      {r.status || 'completed'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line">
            <button
              type="button"
              onClick={() => setShowRawEvidence((v) => !v)}
              className="text-xs font-medium text-ink-muted hover:text-ink underline"
            >
              {showRawEvidence ? 'Hide raw output' : 'View calculation details'}
            </button>
            <button
              onClick={() => navigate('/governance')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold transition-colors"
            >
              Review in Governance
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {showRawEvidence && (
            <pre className="p-3 rounded-xl bg-surface-2 border border-line text-[10px] font-mono overflow-x-auto max-h-64 text-ink-muted">
              {JSON.stringify(result, null, 2)}
            </pre>
          )}
        </div>
      )}
    </div>
  )
}
