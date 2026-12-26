import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '../services/api'
import { Badge, Card, LoadingState } from '../components/ui'
import { formatDateTime } from '../utils/format'

export const AuditTrailPage: React.FC = () => {
  const [eventFilter, setEventFilter] = useState('')
  const auditQ = useQuery({
    queryKey: ['audit', eventFilter],
    queryFn: async () => (await api.get('/audit', { params: eventFilter ? { event_type: eventFilter } : {} })).data,
  })

  if (auditQ.isLoading) return <LoadingState />

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-100">Immutable Audit Trail</h1>
          <p className="text-xs text-slate-400 mt-0.5">Append-only record of investigations, optimizer runs, parameter changes, and human approval decisions.</p>
        </div>
        <select
          value={eventFilter}
          onChange={(e) => setEventFilter(e.target.value)}
          className="bg-navy-850 border border-slate-700/80 rounded-lg px-3 py-1.5 text-xs text-slate-200"
        >
          <option value="">All Event Types</option>
          <option value="ai_investigation_completed">AI Investigation</option>
          <option value="funding_optimization_run">Funding Optimization</option>
          <option value="approval_submitted">Approval Submitted</option>
          <option value="approval_approved">Approval Approved</option>
          <option value="approval_rejected">Approval Rejected</option>
          <option value="scenario_saved">Scenario Saved</option>
          <option value="demo_data_reset">Demo Reset</option>
        </select>
      </div>

      <Card title="Audit Events Log" subtitle="Read-only records cannot be modified or deleted by application users">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-slate-400 border-b border-slate-800">
                <th className="py-2 pr-3 font-medium">Timestamp</th>
                <th className="py-2 pr-3 font-medium">Actor</th>
                <th className="py-2 pr-3 font-medium">Event Type</th>
                <th className="py-2 pr-3 font-medium">Resource</th>
                <th className="py-2 font-medium">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {(auditQ.data || []).map((a: any) => (
                <tr key={a.id} className="hover:bg-navy-800/50 align-top">
                  <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-400 whitespace-nowrap">{formatDateTime(a.created_at)}</td>
                  <td className="py-2.5 pr-3">
                    <div className="text-slate-200 font-medium">{a.actor}</div>
                    <div className="text-[10px] text-slate-500 uppercase">{a.actor_role || 'system'}</div>
                  </td>
                  <td className="py-2.5 pr-3"><Badge label={a.event_type.replace(/_/g, ' ')} status="info" /></td>
                  <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-400">{a.resource_type}:{a.resource_id?.slice(-8)}</td>
                  <td className="py-2.5 text-slate-300 max-w-md">{a.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
