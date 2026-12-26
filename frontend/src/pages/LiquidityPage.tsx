import React, { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AlertTriangle, Bot, Coins } from 'lucide-react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api } from '../services/api'
import { Badge, Card, LoadingState, MetricCard, SyntheticBanner } from '../components/ui'
import { formatUSD } from '../utils/format'

export const LiquidityPage: React.FC = () => {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const [entityCode, setEntityCode] = useState(searchParams.get('entity') || 'US')
  const [horizonDays, setHorizonDays] = useState(30)
  const [warningBuffer, setWarningBuffer] = useState(250000)

  const { data: fc, isLoading } = useQuery({
    queryKey: ['liquidity-forecast', entityCode, horizonDays, warningBuffer],
    queryFn: async () =>
      (await api.get('/liquidity/forecast', { params: { entity_code: entityCode, horizon_days: horizonDays, warning_buffer_usd: warningBuffer } })).data,
  })

  if (isLoading || !fc) return <LoadingState label="Running deterministic cash-flow forecast..." />

  const eventDays = (fc.timeline || []).filter((t: any) => t.day === 0 || (t.events && t.events.length > 0))

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-100">Liquidity Intelligence & Forecasting</h1>
          <p className="text-xs text-slate-400 mt-0.5">Deterministic Decimal-precision cash-flow rollups with reserve breach detection.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select value={entityCode} onChange={(e) => setEntityCode(e.target.value)} className="bg-navy-850 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs">
            <option value="US">US — Trezora US Holdings</option>
            <option value="SG">SG — Trezora APAC Pte.</option>
            <option value="UK">UK — Trezora UK Limited</option>
            <option value="EU">EU — Trezora Europe GmbH</option>
            <option value="IN">IN — Trezora GIFT IFSC</option>
            <option value="AE">AE — Trezora MENA FZ-LLC</option>
          </select>
          <div className="flex rounded-lg border border-slate-700/80 overflow-hidden text-xs">
            {[7, 30, 90].map((d) => (
              <button
                key={d}
                onClick={() => setHorizonDays(d)}
                className={`px-3 py-1.5 font-medium transition-colors ${horizonDays === d ? 'bg-teal-600 text-white' : 'bg-navy-850 text-slate-300 hover:bg-navy-800'}`}
              >
                {d}D
              </button>
            ))}
          </div>
          <button
            onClick={() => navigate('/agents')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-medium"
          >
            <Bot className="w-3.5 h-3.5" /> Investigate
          </button>
        </div>
      </div>

      <SyntheticBanner compact />

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3.5">
        <MetricCard label="Opening Balance" value={formatUSD(fc.opening_balance_usd, true)} />
        <MetricCard label="Min Reserve Policy" value={formatUSD(fc.min_reserve_usd, true)} tone="amber" />
        <MetricCard
          label="Min Projected Cash"
          value={formatUSD(fc.min_projected_balance_usd, true)}
          subtext={`Lowest on Day ${fc.min_balance_day}`}
          tone={fc.min_projected_balance_usd < fc.min_reserve_usd ? 'rose' : 'emerald'}
        />
        <MetricCard
          label="Days to Breach"
          value={fc.first_breach_day !== null ? `Day ${fc.first_breach_day}` : 'None'}
          subtext={fc.first_breach_shortfall_usd > 0 ? `Initial gap: ${formatUSD(fc.first_breach_shortfall_usd, true)}` : 'Reserve intact'}
          tone={fc.first_breach_day !== null ? 'rose' : 'emerald'}
        />
        <MetricCard
          label="Required Funding"
          value={formatUSD(fc.required_funding_usd, true)}
          subtext="To restore min reserve"
          tone={fc.required_funding_usd > 0 ? 'rose' : 'default'}
        />
        <MetricCard
          label="Ending Surplus"
          value={formatUSD(fc.expected_surplus_usd, true)}
          subtext={`End bal: ${formatUSD(fc.ending_balance_usd, true)}`}
          tone={fc.expected_surplus_usd > 0 ? 'emerald' : 'default'}
        />
      </div>

      <Card
        title={`${fc.entity_name} — ${horizonDays}-Day Closing Balance Trajectory`}
        subtitle={`Calculation: ${fc.assumptions?.calculation_method} • Precision: ${fc.assumptions?.monetary_precision}`}
        action={
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-400">Warning Buffer:</span>
            <input
              type="range"
              min={0}
              max={1500000}
              step={50000}
              value={warningBuffer}
              onChange={(e) => setWarningBuffer(Number(e.target.value))}
              className="accent-amber-400 w-24"
            />
            <span className="font-mono text-amber-300">{formatUSD(warningBuffer, true)}</span>
          </div>
        }
      >
        <div className="h-72">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={fc.timeline}>
              <defs>
                <linearGradient id="liqGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={fc.required_funding_usd > 0 ? '#f43f5e' : '#14b8a6'} stopOpacity={0.35} />
                  <stop offset="95%" stopColor={fc.required_funding_usd > 0 ? '#f43f5e' : '#14b8a6'} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
              <XAxis dataKey="day" tickFormatter={(d) => `D${d}`} stroke="#64748b" fontSize={11} />
              <YAxis tickFormatter={(v) => `$${(v / 1e6).toFixed(1)}M`} stroke="#64748b" fontSize={11} />
              <Tooltip
                contentStyle={{ backgroundColor: '#0e1629', borderColor: '#334155', fontSize: '12px' }}
                formatter={(val: any, name: string) => [formatUSD(Number(val)), name === 'closing_balance_usd' ? 'Closing Balance' : name]}
                labelFormatter={(d) => `Day ${d}`}
              />
              <ReferenceLine y={fc.min_reserve_usd} stroke="#f59e0b" strokeDasharray="5 5" label={{ value: 'Min Reserve', fill: '#f59e0b', fontSize: 10 }} />
              <ReferenceLine y={0} stroke="#64748b" strokeWidth={1} />
              <Area type="monotone" dataKey="closing_balance_usd" stroke={fc.required_funding_usd > 0 ? '#fb7185' : '#2dd4bf'} strokeWidth={2.2} fill="url(#liqGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card
        title="Scheduled Cash-Flow Rollup"
        subtitle="Days with inflows, obligations, or opening balance events"
        action={
          fc.required_funding_usd > 0 && (
            <button
              onClick={() => navigate('/funding')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
            >
              <Coins className="w-3.5 h-3.5" /> Optimize {formatUSD(fc.required_funding_usd, true)}
            </button>
          )
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-slate-400 border-b border-slate-800">
                <th className="py-2 pr-3 font-medium">Day / Date</th>
                <th className="py-2 pr-3 font-medium">Events</th>
                <th className="py-2 pr-3 font-medium text-right">Net Flow</th>
                <th className="py-2 pr-3 font-medium text-right">Closing Balance</th>
                <th className="py-2 pr-3 font-medium text-right">Reserve Gap</th>
                <th className="py-2 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {eventDays.map((row: any) => (
                <tr key={row.day} className={row.breached ? 'bg-rose-500/5' : 'hover:bg-navy-800/50'}>
                  <td className="py-2.5 pr-3 font-mono text-slate-200 whitespace-nowrap">
                    Day {row.day} <span className="text-slate-500 text-[11px]">{row.date}</span>
                  </td>
                  <td className="py-2.5 pr-3">
                    {row.day === 0 && (!row.events || row.events.length === 0) ? (
                      <span className="text-slate-400">Opening cash balance</span>
                    ) : (
                      row.events.map((ev: any, idx: number) => (
                        <div key={idx} className="flex items-center justify-between gap-2 text-slate-200">
                          <span><strong className="capitalize">{ev.category.replace('_', ' ')}:</strong> {ev.description}</span>
                          <span className={`font-mono ${ev.amount_usd >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>{formatUSD(ev.amount_usd)}</span>
                        </div>
                      ))
                    )}
                  </td>
                  <td className={`py-2.5 pr-3 text-right font-mono tabular-nums ${row.net_flow_usd >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
                    {formatUSD(row.net_flow_usd)}
                  </td>
                  <td className={`py-2.5 pr-3 text-right font-mono tabular-nums font-semibold ${row.closing_balance_usd < 0 ? 'text-rose-300' : 'text-slate-100'}`}>
                    {formatUSD(row.closing_balance_usd)}
                  </td>
                  <td className={`py-2.5 pr-3 text-right font-mono tabular-nums ${row.reserve_gap_usd < 0 ? 'text-rose-300' : 'text-emerald-300'}`}>
                    {formatUSD(row.reserve_gap_usd)}
                  </td>
                  <td className="py-2.5">
                    {row.breached ? (
                      <Badge label="Breach" status="critical" />
                    ) : row.warning ? (
                      <Badge label="Warning" status="warning" />
                    ) : (
                      <Badge label="OK" status="healthy" />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {fc.required_funding_usd > 0 && (
          <div className="mt-4 p-3 rounded-lg border border-amber-500/30 bg-amber-500/10 flex items-center gap-2.5 text-xs text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              <strong>Action Required:</strong> Cumulative funding of <strong>{formatUSD(fc.required_funding_usd)}</strong> is needed by Day {fc.min_balance_day} to maintain the {formatUSD(fc.min_reserve_usd)} minimum reserve policy.
            </span>
          </div>
        )}
      </Card>
    </div>
  )
}
