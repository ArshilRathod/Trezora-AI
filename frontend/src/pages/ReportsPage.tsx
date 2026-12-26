import React from 'react'
import { useQuery } from '@tanstack/react-query'
import { Download, Printer } from 'lucide-react'
import { api } from '../services/api'
import { Badge, Card, LoadingState, MetricCard, SyntheticBanner } from '../components/ui'
import { formatDateTime, formatUSD } from '../utils/format'

export const ReportsPage: React.FC = () => {
  const reportQ = useQuery({ queryKey: ['report-summary'], queryFn: async () => (await api.get('/reports/summary')).data })

  const downloadCsv = async (type: string) => {
    const res = await api.get(`/reports/export.csv?report_type=${type}`, { responseType: 'blob' })
    const url = URL.createObjectURL(res.data)
    const a = document.createElement('a')
    a.href = url
    a.download = `trezora_${type}_report.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (reportQ.isLoading || !reportQ.data) return <LoadingState />

  const gs = reportQ.data.global_summary
  const plan = reportQ.data.latest_funding_plan

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h1 className="text-xl font-bold text-slate-100">Reports & Analytics Export</h1>
          <p className="text-xs text-slate-400 mt-0.5">Executive treasury reports populated strictly from calculated database outputs.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button onClick={() => downloadCsv('global_treasury')} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-navy-800 border border-slate-700 hover:bg-navy-750 text-xs text-slate-200">
            <Download className="w-3.5 h-3.5" /> Treasury CSV
          </button>
          <button onClick={() => downloadCsv('funding')} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-navy-800 border border-slate-700 hover:bg-navy-750 text-xs text-slate-200">
            <Download className="w-3.5 h-3.5" /> Funding CSV
          </button>
          <button onClick={() => downloadCsv('approvals')} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-navy-800 border border-slate-700 hover:bg-navy-750 text-xs text-slate-200">
            <Download className="w-3.5 h-3.5" /> Approvals CSV
          </button>
          <button onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-medium">
            <Printer className="w-3.5 h-3.5" /> Print / PDF
          </button>
        </div>
      </div>

      <SyntheticBanner compact />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <MetricCard label="Global Cash" value={formatUSD(gs.total_global_cash_usd, true)} tone="teal" />
        <MetricCard label="30d Obligations" value={formatUSD(gs.total_obligations_usd, true)} />
        <MetricCard label="Group Net Position" value={formatUSD(gs.net_liquidity_position_usd, true)} tone="emerald" />
        <MetricCard label="Total Funding Required" value={formatUSD(gs.total_funding_required_usd, true)} tone="rose" />
      </div>

      <Card title="Executive Treasury Summary" subtitle={`Generated ${formatDateTime(reportQ.data.generated_at)} • ${reportQ.data.disclaimer}`}>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-slate-400 border-b border-slate-800">
                <th className="py-2 pr-2">Entity</th>
                <th className="py-2 pr-2 text-right">Opening Cash</th>
                <th className="py-2 pr-2 text-right">30d Obligations</th>
                <th className="py-2 pr-2 text-right">Min Reserve</th>
                <th className="py-2 pr-2 text-right">Funding Needed</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {gs.cash_by_entity.map((e: any) => (
                <tr key={e.code}>
                  <td className="py-2 pr-2 font-medium text-slate-200">{e.name} ({e.code})</td>
                  <td className="py-2 pr-2 text-right font-mono">{formatUSD(e.cash_usd)}</td>
                  <td className="py-2 pr-2 text-right font-mono">{formatUSD(e.obligations_usd)}</td>
                  <td className="py-2 pr-2 text-right font-mono">{formatUSD(e.min_reserve_usd)}</td>
                  <td className="py-2 pr-2 text-right font-mono text-rose-300">{e.required_funding_usd > 0 ? formatUSD(e.required_funding_usd) : '—'}</td>
                  <td className="py-2"><Badge label={e.risk_status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {plan && (
        <Card title="Latest Optimized Funding Report" subtitle={plan.plan_name}>
          <p className="text-xs text-slate-200 mb-3">{plan.explanation}</p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div className="p-2.5 rounded-lg bg-navy-900 border border-slate-800"><span className="text-slate-400">Required:</span> <span className="font-mono text-teal-300 ml-1">{formatUSD(plan.required_amount_usd)}</span></div>
            <div className="p-2.5 rounded-lg bg-navy-900 border border-slate-800"><span className="text-slate-400">Optimal Cost:</span> <span className="font-mono text-emerald-300 ml-1">{formatUSD(plan.total_cost_usd)}</span></div>
            <div className="p-2.5 rounded-lg bg-navy-900 border border-slate-800"><span className="text-slate-400">Bank-Only:</span> <span className="font-mono text-slate-200 ml-1">{formatUSD(plan.alternative_cost_usd)}</span></div>
            <div className="p-2.5 rounded-lg bg-navy-900 border border-slate-800"><span className="text-slate-400">Savings:</span> <span className="font-mono text-emerald-300 ml-1">{formatUSD(plan.savings_usd)}</span></div>
          </div>
        </Card>
      )}
    </div>
  )
}
