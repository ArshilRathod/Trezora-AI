import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { ArrowRight } from 'lucide-react'
import { api } from '../services/api'
import { Badge, Card, LoadingState, SyntheticBanner } from '../components/ui'
import { formatMoney, formatUSD } from '../utils/format'

export const GlobalTreasuryPage: React.FC = () => {
  const navigate = useNavigate()
  const [selectedEntity, setSelectedEntity] = useState('')

  const entitiesQ = useQuery({ queryKey: ['entities'], queryFn: async () => (await api.get('/entities')).data })
  const accountsQ = useQuery({
    queryKey: ['accounts', selectedEntity],
    queryFn: async () => (await api.get('/accounts', { params: selectedEntity ? { entity_code: selectedEntity } : {} })).data,
  })
  const txnsQ = useQuery({
    queryKey: ['transactions', selectedEntity],
    queryFn: async () => (await api.get('/transactions', { params: { entity_code: selectedEntity || undefined, limit: 30 } })).data,
  })

  if (entitiesQ.isLoading) return <LoadingState />

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-100">Global Treasury Hierarchy</h1>
          <p className="text-xs text-slate-400 mt-0.5">Legal entities, bank accounts, multi-currency balances, and 12-month transaction ledger.</p>
        </div>
        <select
          value={selectedEntity}
          onChange={(e) => setSelectedEntity(e.target.value)}
          className="bg-navy-850 border border-slate-700/80 rounded-lg px-3 py-1.5 text-xs text-slate-200"
        >
          <option value="">All Subsidiaries</option>
          {(entitiesQ.data || []).map((e: any) => (
            <option key={e.code} value={e.code}>{e.code} — {e.name}</option>
          ))}
        </select>
      </div>

      <SyntheticBanner compact />

      <Card title="Legal Entities Summary" subtitle="Group cash fragmentation & reserve thresholds">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-slate-400 border-b border-slate-800">
                <th className="py-2 pr-3 font-medium">Entity</th>
                <th className="py-2 pr-3 font-medium">Country / Ccy</th>
                <th className="py-2 pr-3 font-medium text-right">Opening Cash</th>
                <th className="py-2 pr-3 font-medium text-right">30d Obligations</th>
                <th className="py-2 pr-3 font-medium text-right">Min Reserve</th>
                <th className="py-2 pr-3 font-medium text-right">Funding Needed</th>
                <th className="py-2 pr-3 font-medium text-right">Surplus</th>
                <th className="py-2 pr-3 font-medium">Status</th>
                <th className="py-2 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {(entitiesQ.data || []).map((e: any) => (
                <tr key={e.code} className="hover:bg-navy-800/50">
                  <td className="py-2.5 pr-3">
                    <div className="font-medium text-slate-100">{e.name}</div>
                    <div className="text-[11px] text-slate-500 font-mono">{e.code} • {e.entity_type.replace(/_/g, ' ')}</div>
                  </td>
                  <td className="py-2.5 pr-3 text-slate-300">{e.country_code} / {e.functional_currency}</td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-100">{formatUSD(e.opening_cash_usd)}</td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-300">{formatUSD(e.obligations_30d_usd)}</td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-slate-400">{formatUSD(e.min_cash_reserve_usd)}</td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-rose-300">
                    {e.required_funding_usd > 0 ? formatUSD(e.required_funding_usd) : '—'}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono tabular-nums text-emerald-300">
                    {e.surplus_usd > 0 ? formatUSD(e.surplus_usd) : '—'}
                  </td>
                  <td className="py-2.5 pr-3"><Badge label={e.risk_status} /></td>
                  <td className="py-2.5 text-right">
                    <button
                      onClick={() => navigate(`/liquidity?entity=${e.code}`)}
                      className="inline-flex items-center gap-1 text-teal-400 hover:text-teal-300 font-medium"
                    >
                      Forecast <ArrowRight className="w-3 h-3" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Bank Accounts" subtitle="Multi-currency operating, treasury, and reserve accounts">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-slate-400 border-b border-slate-800">
                <th className="py-2 pr-3 font-medium">Account</th>
                <th className="py-2 pr-3 font-medium">Entity</th>
                <th className="py-2 pr-3 font-medium">Bank</th>
                <th className="py-2 pr-3 font-medium">Type</th>
                <th className="py-2 pr-3 font-medium text-right">Local Balance</th>
                <th className="py-2 font-medium text-right">USD Equivalent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {(accountsQ.data || []).map((a: any) => (
                <tr key={a.id} className="hover:bg-navy-800/50">
                  <td className="py-2 pr-3">
                    <div className="font-medium text-slate-200">{a.account_name}</div>
                    <div className="text-[11px] font-mono text-slate-500">{a.account_number}</div>
                  </td>
                  <td className="py-2 pr-3"><Badge label={a.entity_code} status="info" /></td>
                  <td className="py-2 pr-3 text-slate-400">{a.bank_name}</td>
                  <td className="py-2 pr-3 text-slate-300 capitalize">{a.account_type}</td>
                  <td className="py-2 pr-3 text-right font-mono tabular-nums text-slate-300">{formatMoney(a.balance_local, a.currency)}</td>
                  <td className="py-2 text-right font-mono tabular-nums text-teal-300">{formatUSD(a.balance_usd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Historical Transactions Ledger" subtitle={`Showing latest ${txnsQ.data?.items?.length || 0} of ${txnsQ.data?.total || 0} synthetic historical records (12-month seed)`}>
        <div className="overflow-x-auto max-h-80 overflow-y-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-slate-400 border-b border-slate-800">
                <th className="py-2 pr-3 font-medium">Date</th>
                <th className="py-2 pr-3 font-medium">Entity</th>
                <th className="py-2 pr-3 font-medium">Category</th>
                <th className="py-2 pr-3 font-medium">Description</th>
                <th className="py-2 pr-3 font-medium">Counterparty</th>
                <th className="py-2 font-medium text-right">Amount (USD)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {(txnsQ.data?.items || []).map((t: any) => (
                <tr key={t.id} className="hover:bg-navy-800/50">
                  <td className="py-2 pr-3 font-mono text-slate-400">{t.txn_date}</td>
                  <td className="py-2 pr-3"><Badge label={t.entity_code} status="info" /></td>
                  <td className="py-2 pr-3 text-slate-300 capitalize">{t.category.replace('_', ' ')}</td>
                  <td className="py-2 pr-3 text-slate-200">{t.description}</td>
                  <td className="py-2 pr-3 text-slate-400">{t.counterparty}</td>
                  <td className={`py-2 text-right font-mono tabular-nums ${t.amount_usd >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                    {formatUSD(t.amount_usd)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}
