import React, { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { AlertOctagon, CheckCircle2, Play, Save, Send, ShieldCheck } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api } from '../services/api'
import { Badge, Card, LoadingState, MetricCard } from '../components/ui'
import { formatUSD } from '../utils/format'

export const FundingPage: React.FC = () => {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [entityCode, setEntityCode] = useState('US')
  const [durationDays, setDurationDays] = useState(30)
  const [limits, setLimits] = useState<Record<string, number>>({})
  const [result, setResult] = useState<any>(null)
  const [tamperResult, setTamperResult] = useState<any>(null)
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null)
  const [showConstraints, setShowConstraints] = useState(false)

  const sourcesQ = useQuery({ queryKey: ['funding-sources'], queryFn: async () => (await api.get('/funding/sources')).data })
  const entitiesQ = useQuery({ queryKey: ['entities'], queryFn: async () => (await api.get('/entities')).data })

  useEffect(() => {
    if (sourcesQ.data && Object.keys(limits).length === 0) {
      const init: Record<string, number> = {}
      for (const s of sourcesQ.data) init[s.code] = s.max_available_usd
      setLimits(init)
    }
  }, [sourcesQ.data])

  const optimizeMut = useMutation({
    mutationFn: async (args?: { overrideLimits?: Record<string, number>; ent?: string }) =>
      (await api.post('/funding/optimize', {
        entity_code: args?.ent || entityCode,
        duration_days: durationDays,
        custom_source_limits: args?.overrideLimits || limits,
        persist_plan: true,
      })).data,
    onSuccess: (data) => {
      setResult(data)
      setTamperResult(null)
      setToast(null)
      qc.invalidateQueries({ queryKey: ['funding-plans'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })

  const saveLimitsMut = useMutation({
    mutationFn: async () => {
      for (const [code, val] of Object.entries(limits)) {
        await api.patch(`/funding/sources/${code}`, { max_available_usd: val })
      }
    },
    onSuccess: () => {
      setToast({ type: 'ok', msg: 'Source limits saved to database and logged in Audit Trail.' })
      qc.invalidateQueries({ queryKey: ['funding-sources'] })
      qc.invalidateQueries({ queryKey: ['audit'] })
    },
    onError: () => setToast({ type: 'err', msg: 'Failed to save limits.' }),
  })

  const tamperMut = useMutation({
    mutationFn: async () =>
      (await api.post('/funding/verify-demo-tamper', {
        entity_code: entityCode,
        duration_days: durationDays,
        custom_source_limits: limits,
        persist_plan: false,
      })).data,
    onSuccess: (d) => setTamperResult(d),
  })

  useEffect(() => {
    if (sourcesQ.data && !result && !optimizeMut.isPending) {
      const init: Record<string, number> = {}
      for (const s of sourcesQ.data) init[s.code] = s.max_available_usd
      optimizeMut.mutate({ overrideLimits: init })
    }
  }, [sourcesQ.data])

  const submitMut = useMutation({
    mutationFn: async () =>
      (await api.post('/approvals', {
        funding_plan_id: result?.funding_plan_id,
        comments: 'Submitted from Funding Optimization Engine for human approval.',
      })).data,
    onSuccess: (data) => {
      setToast({ type: 'ok', msg: `Approval ${data.id} submitted. Open Approvals queue to sign off.` })
      qc.invalidateQueries({ queryKey: ['approvals'] })
      qc.invalidateQueries({ queryKey: ['shell-badges'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
    },
  })

  if (sourcesQ.isLoading) return <LoadingState label="Loading funding sources..." />

  const opt = result?.optimization
  const ver = result?.verification
  const comp = result?.compliance

  const applySgLimitDemo = (val: number) => {
    const next = { ...limits, IC_SG: val }
    setLimits(next)
    optimizeMut.mutate({ overrideLimits: next })
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-100">Funding Optimization Engine</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            OR-Tools CBC solver • Formula: <span className="font-mono text-teal-300">Interest = P × r × Days/365 + Variable Fee + Fixed Fee</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={entityCode}
            onChange={(e) => {
              const code = e.target.value
              setEntityCode(code)
              optimizeMut.mutate({ ent: code })
            }}
            className="bg-navy-850 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
          >
            {(entitiesQ.data || [{ code: 'US', name: 'Trezora US' }]).map((e: any) => (
              <option key={e.code} value={e.code}>{e.code} — {e.name}</option>
            ))}
          </select>
          <button
            onClick={() => applySgLimitDemo(2000000)}
            className="px-2.5 py-1.5 rounded-lg bg-navy-850 border border-slate-700 hover:bg-navy-800 text-xs text-slate-200"
          >
            SG: $2M (Base)
          </button>
          <button
            onClick={() => applySgLimitDemo(1000000)}
            className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/35 hover:bg-amber-500/25 text-xs text-amber-200"
          >
            Demo: Halve SG to $1M
          </button>
          <button
            onClick={() => setShowConstraints((v) => !v)}
            className="px-2.5 py-1.5 rounded-lg bg-navy-850 border border-slate-700 hover:bg-navy-800 text-xs text-slate-200"
          >
            {showConstraints ? 'Hide Constraints' : 'Edit Constraints'}
          </button>
          <button
            onClick={() => optimizeMut.mutate(undefined)}
            disabled={optimizeMut.isPending}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-medium disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            {optimizeMut.isPending ? 'Solving...' : 'Run Optimizer'}
          </button>
        </div>
      </div>

      {toast && (
        <div className={`px-4 py-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 ${toast.type === 'ok' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200' : 'bg-rose-500/10 border-rose-500/30 text-rose-200'}`}>
          <span>{toast.msg}</span>
          {toast.msg.includes('Approvals') && (
            <button onClick={() => navigate('/approvals')} className="underline font-medium">Open Approvals</button>
          )}
        </div>
      )}

      {showConstraints && (
      <Card
        title="Configurable Funding Sources & Constraints"
        subtitle="Edit caps or duration to recalculate dynamically — click Save Limits to persist changes to DB"
        action={
          <button
            onClick={() => saveLimitsMut.mutate()}
            disabled={saveLimitsMut.isPending}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-navy-800 hover:bg-navy-750 border border-slate-700 text-xs text-slate-200"
          >
            <Save className="w-3.5 h-3.5" /> Save Limits
          </button>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          {(sourcesQ.data || []).map((s: any) => (
            <div key={s.code} className="p-3 rounded-lg bg-navy-900/70 border border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-100">{s.name}</span>
                <Badge label={s.code} status="info" />
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                {(s.annual_interest_rate * 100).toFixed(2)}% APR • {(s.variable_fee_rate * 100).toFixed(2)}% fee
              </div>
              <div>
                <label className="text-[10px] text-slate-400 uppercase tracking-wider">Max Available (USD)</label>
                <input
                  type="number"
                  step={100000}
                  min={0}
                  value={limits[s.code] ?? s.max_available_usd}
                  onChange={(e) => setLimits({ ...limits, [s.code]: Number(e.target.value) })}
                  className="mt-1 w-full bg-navy-850 border border-slate-700 rounded-md px-2.5 py-1.5 text-xs font-mono text-slate-100"
                />
              </div>
            </div>
          ))}
          <div className="p-3 rounded-lg bg-navy-900/70 border border-slate-800 space-y-2">
            <span className="text-xs font-semibold text-slate-100">Funding Term</span>
            <div className="text-[11px] text-slate-400">ACT/365 Simple Interest</div>
            <div>
              <label className="text-[10px] text-slate-400 uppercase tracking-wider">Duration (Days)</label>
              <input
                type="number"
                min={1}
                max={90}
                value={durationDays}
                onChange={(e) => setDurationDays(Number(e.target.value))}
                className="mt-1 w-full bg-navy-850 border border-slate-700 rounded-md px-2.5 py-1.5 text-xs font-mono text-slate-100"
              />
            </div>
          </div>
        </div>
      </Card>
      )}

      {opt && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3.5">
            <MetricCard label="Required Funding" value={formatUSD(opt.required_amount_usd)} tone="teal" />
            <MetricCard label="Optimized Cost" value={formatUSD(opt.total_cost_usd)} subtext={`Solver: ${opt.solver_status}`} tone="emerald" />
            <MetricCard
              label="Bank-Only Alternative"
              value={formatUSD(opt.alternative_bank_only_cost_usd)}
              subtext={
                opt.alternative_interest_cost_usd > 0
                  ? `${formatUSD(opt.alternative_interest_cost_usd)} int + ${formatUSD(opt.alternative_fee_cost_usd)} fee`
                  : `${durationDays}-day full draw`
              }
            />
            <MetricCard label="Cost Savings" value={formatUSD(opt.savings_usd)} subtext={`${opt.savings_pct?.toFixed(2)}% reduction`} tone="emerald" />
            <MetricCard
              label="Independent Verification"
              value={ver?.verified ? 'VERIFIED' : 'REJECTED'}
              subtext={`${ver?.checks?.length || 0} checks run`}
              tone={ver?.verified ? 'emerald' : 'rose'}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card title="Recommended Allocation Breakdown" subtitle={opt.explanation}>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-slate-400 border-b border-slate-800">
                      <th className="py-2 pr-2 font-medium">Source</th>
                      <th className="py-2 pr-2 font-medium text-right">Allocated</th>
                      <th className="py-2 pr-2 font-medium text-right">Interest</th>
                      <th className="py-2 pr-2 font-medium text-right">Var Fee</th>
                      <th className="py-2 font-medium text-right">Total Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {(opt.allocations || []).map((a: any) => (
                      <tr key={a.source_code}>
                        <td className="py-2.5 pr-2">
                          <div className="font-medium text-slate-100">{a.source_name}</div>
                          <div className="text-[11px] text-slate-500">Utilized {a.utilization_pct}% of {formatUSD(a.max_available_usd, true)}</div>
                        </td>
                        <td className="py-2.5 pr-2 text-right font-mono tabular-nums text-teal-300 font-semibold">{formatUSD(a.allocated_amount_usd)}</td>
                        <td className="py-2.5 pr-2 text-right font-mono tabular-nums text-slate-300">{formatUSD(a.interest_cost_usd)}</td>
                        <td className="py-2.5 pr-2 text-right font-mono tabular-nums text-slate-300">{formatUSD(a.variable_fee_cost_usd)}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums text-slate-100 font-semibold">{formatUSD(a.total_cost_usd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800">
                <div className="text-[11px] text-slate-400">
                  Plan ID: <span className="font-mono text-slate-300">{result.funding_plan_id || 'N/A'}</span>
                </div>
                <button
                  onClick={() => submitMut.mutate()}
                  disabled={!result.funding_plan_id || submitMut.isPending}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  {submitMut.isPending ? 'Submitting...' : 'Submit for Human Approval'}
                </button>
              </div>
            </Card>

            <Card title="Allocation vs Source Capacity" subtitle="Optimal draw compared with available limits">
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={opt.allocations}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="source_code" stroke="#64748b" fontSize={11} />
                    <YAxis tickFormatter={(v) => `$${(v / 1e6).toFixed(1)}M`} stroke="#64748b" fontSize={11} />
                    <Tooltip contentStyle={{ backgroundColor: '#0e1629', borderColor: '#334155', fontSize: '12px' }} formatter={(v: any) => formatUSD(Number(v))} />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar dataKey="allocated_amount_usd" name="Allocated" fill="#14b8a6" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="max_available_usd" name="Max Limit" fill="#334155" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card
              title="Independent Verification Audit"
              subtitle="Recomputed separately with Python Decimal arithmetic"
              action={
                opt.required_amount_usd > 0 && (
                  <button
                    onClick={() => tamperMut.mutate()}
                    disabled={tamperMut.isPending}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/35 hover:bg-rose-500/25 text-[11px] font-medium text-rose-200"
                  >
                    <AlertOctagon className="w-3.5 h-3.5" /> Test Tamper Catch
                  </button>
                )
              }
            >
              <div className="space-y-2">
                {(ver?.checks || []).map((c: any, idx: number) => (
                  <div key={idx} className="p-2.5 rounded-lg bg-navy-900/70 border border-slate-800 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className={`w-4 h-4 ${c.passed ? 'text-emerald-400' : 'text-rose-400'}`} />
                      <span className="capitalize text-slate-200">{c.check.replace(/_/g, ' ')}</span>
                    </div>
                    <Badge label={c.passed ? 'PASS' : 'FAIL'} status={c.passed ? 'pass' : 'fail'} />
                  </div>
                ))}
                {tamperResult && (
                  <div className="mt-2 p-3 rounded-lg bg-rose-500/10 border border-rose-500/35 text-xs text-rose-200 space-y-1">
                    <div className="font-semibold flex items-center justify-between">
                      <span>Simulated Tampered Output Rejected</span>
                      <Badge label="REJECTED" status="rejected" />
                    </div>
                    <p className="text-[11px] text-rose-200/90">
                      Injected fake cost <strong>{formatUSD(tamperResult.tampered_reported_cost_usd)}</strong> (actual Decimal cost <strong>{formatUSD(tamperResult.actual_cost_usd)}</strong>).{' '}
                      {tamperResult.verification?.issues?.[0]}
                    </p>
                  </div>
                )}
              </div>
            </Card>

            <Card title="Internal Policy Compliance Check" subtitle="Evaluated against live database rows & synthetic internal policies">
              <div className="space-y-2">
                {(comp?.checks || []).map((c: any) => (
                  <div key={c.policy_code} className="p-2.5 rounded-lg bg-navy-900/70 border border-slate-800 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-3.5 h-3.5 text-teal-400" />
                        <span className="font-medium text-slate-200">{c.policy_code} — {c.policy_name}</span>
                      </div>
                      <Badge label={c.status} />
                    </div>
                    <div className="text-[11px] text-slate-400">{c.explanation}</div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
