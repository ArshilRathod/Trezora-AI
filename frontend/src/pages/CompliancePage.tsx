import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { FileText, Search, ShieldAlert, ShieldCheck } from 'lucide-react'
import { api } from '../services/api'
import { Badge, Card, LoadingState, SyntheticBanner } from '../components/ui'

export const CompliancePage: React.FC = () => {
  const [search, setSearch] = useState('')
  const policiesQ = useQuery({ queryKey: ['policies'], queryFn: async () => (await api.get('/compliance/policies')).data })
  const searchQ = useQuery({
    queryKey: ['policy-search', search],
    queryFn: async () => (await api.get('/compliance/search', { params: { q: search } })).data,
    enabled: search.trim().length > 1,
  })

  if (policiesQ.isLoading) return <LoadingState />

  const shownPolicies = search.trim().length > 1 && searchQ.data ? searchQ.data.results : policiesQ.data?.internal_policies || []

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-100">Compliance & Policy Intelligence</h1>
        <p className="text-xs text-slate-400 mt-0.5">Internal corporate treasury policy retrieval and clear separation from future external regulatory integrations.</p>
      </div>

      <SyntheticBanner compact />

      <div className="rounded-xl border border-sky-500/25 bg-sky-500/5 px-4 py-3 text-xs text-sky-200 flex items-start gap-2.5">
        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-sky-400" />
        <span>{policiesQ.data?.disclaimer}</span>
      </div>

      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search internal policies (e.g., intercompany, reserve, approval, fx)..."
          className="w-full bg-navy-850 border border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-teal-500"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {shownPolicies.map((p: any) => (
          <Card
            key={p.code}
            title={`${p.code} — ${p.name}`}
            subtitle={`Category: ${p.category.toUpperCase()} • Version ${p.version}`}
            action={<Badge label="Internal Policy" status="info" />}
          >
            <p className="text-xs text-slate-200 font-medium mb-2">{p.summary}</p>
            <p className="text-[11px] text-slate-400 leading-relaxed mb-3">{p.policy_text}</p>
            <div className="flex items-center justify-between pt-2.5 border-t border-slate-800 text-[11px]">
              <span className="inline-flex items-center gap-1 text-teal-300">
                <ShieldCheck className="w-3.5 h-3.5" /> Required Approval: <strong className="capitalize">{p.approval_level.replace('_', ' ')}</strong>
              </span>
              <span className="text-slate-500">Synthetic Fixture</span>
            </div>
          </Card>
        ))}
      </div>

      <Card title="External Regulatory Integration Slots (Not Yet Ingested)" subtitle="Architectural placeholders reserved for verified authoritative sources">
        <div className="space-y-2.5">
          {(policiesQ.data?.regulatory_placeholders || []).map((r: any) => (
            <div key={r.id} className="p-3 rounded-lg bg-navy-900/70 border border-dashed border-slate-700 flex items-start justify-between gap-3 text-xs">
              <div className="flex items-start gap-2.5">
                <FileText className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                <div>
                  <div className="font-medium text-slate-200">{r.title}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{r.authority} • {r.jurisdiction}</div>
                  <p className="text-[11px] text-slate-500 mt-1">{r.summary}</p>
                </div>
              </div>
              <Badge label="Placeholder" status="neutral" />
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}
