import React, { useEffect, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowLeftRight, Play } from 'lucide-react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { api } from '../services/api'
import { Badge, Card, LoadingState, MetricCard, SyntheticBanner } from '../components/ui'
import { formatMoney, formatUSD } from '../utils/format'

export const FXPage: React.FC = () => {
  const [baseCcy, setBaseCcy] = useState('USD')
  const [quoteCcy, setQuoteCcy] = useState('SGD')
  const [amount, setAmount] = useState(3500000)
  const [stressRate, setStressRate] = useState(1.46)
  const [hedgeRatio, setHedgeRatio] = useState(0)
  const [stressResult, setStressResult] = useState<any>(null)

  const [convAmt, setConvAmt] = useState(1000000)
  const [convFrom, setConvFrom] = useState('USD')
  const [convTo, setConvTo] = useState('SGD')
  const [convRes, setConvRes] = useState<any>(null)

  const quotesQ = useQuery({ queryKey: ['fx-quotes'], queryFn: async () => (await api.get('/fx/quotes')).data })
  const exposuresQ = useQuery({ queryKey: ['fx-exposures'], queryFn: async () => (await api.get('/fx/exposures')).data })

  const stressMut = useMutation({
    mutationFn: async () =>
      (await api.post('/fx/stress-test', {
        base_currency: baseCcy,
        quote_currency: quoteCcy,
        amount,
        stress_rate: stressRate,
        hedge_ratio: hedgeRatio,
      })).data,
    onSuccess: (d) => setStressResult(d),
  })

  const convMut = useMutation({
    mutationFn: async () =>
      (await api.post('/fx/convert', { amount: convAmt, from_currency: convFrom, to_currency: convTo })).data,
    onSuccess: (d) => setConvRes(d),
  })

  useEffect(() => {
    if (!stressResult && !stressMut.isPending) stressMut.mutate()
  }, [])

  if (quotesQ.isLoading) return <LoadingState label="Loading synthetic FX exposure data..." />

  const usdQuotes = (quotesQ.data || []).filter((q: any) => q.base_currency === 'USD')

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-100">FX Intelligence & Stress Testing</h1>
        <p className="text-xs text-slate-400 mt-0.5">Multi-currency exposure tracking, spot valuation sensitivity, and scenario-based FX shocks.</p>
      </div>

      <SyntheticBanner compact />

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {usdQuotes.map((q: any) => (
          <div key={q.pair} className="bg-navy-850 border border-slate-800 rounded-xl p-3">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span className="font-semibold text-slate-200">{q.pair}</span>
              <span className="text-amber-300 text-[10px]">SYNTH</span>
            </div>
            <div className="text-lg font-mono font-semibold text-teal-300 mt-1">{q.rate.toFixed(4)}</div>
            <div className="text-[10px] text-slate-500">Illustrative ref rate</div>
          </div>
        ))}
      </div>

      <Card
        title="Scenario-Based FX Stress Tester"
        subtitle="Default demo: USD 3.5M exposure at USD/SGD 1.35 base → 1.46 stress"
        action={
          <button
            onClick={() => stressMut.mutate()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-medium"
          >
            <Play className="w-3.5 h-3.5" /> Run Stress Test
          </button>
        }
      >
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-5">
          <div>
            <label className="text-[10px] text-slate-400 uppercase">Base Currency</label>
            <select value={baseCcy} onChange={(e) => setBaseCcy(e.target.value)} className="mt-1 w-full bg-navy-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs">
              <option value="USD">USD</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] text-slate-400 uppercase">Quote Currency</label>
            <select value={quoteCcy} onChange={(e) => setQuoteCcy(e.target.value)} className="mt-1 w-full bg-navy-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs">
              {['SGD', 'GBP', 'EUR', 'INR', 'AED'].map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div>
            <label className="text-[10px] text-slate-400 uppercase">Exposure Amount</label>
            <input type="number" step={100000} value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="mt-1 w-full bg-navy-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono" />
          </div>
          <div>
            <label className="text-[10px] text-slate-400 uppercase">Stress Rate</label>
            <input type="number" step={0.01} value={stressRate} onChange={(e) => setStressRate(Number(e.target.value))} className="mt-1 w-full bg-navy-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-amber-300" />
          </div>
          <div>
            <label className="text-[10px] text-slate-400 uppercase">Hedge Ratio (0–1)</label>
            <input type="number" step={0.05} min={0} max={1} value={hedgeRatio} onChange={(e) => setHedgeRatio(Number(e.target.value))} className="mt-1 w-full bg-navy-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono" />
          </div>
        </div>

        {stressResult && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <MetricCard label={`Base Value (@ ${stressResult.base_rate})`} value={formatMoney(stressResult.base_value, stressResult.quote_currency)} />
              <MetricCard label={`Stress Value (@ ${stressResult.stress_rate})`} value={formatMoney(stressResult.stress_value, stressResult.quote_currency)} tone="amber" />
              <MetricCard label="Absolute Impact" value={`${stressResult.absolute_difference >= 0 ? '+' : ''}${formatMoney(stressResult.absolute_difference, stressResult.quote_currency)}`} tone={stressResult.absolute_difference > 0 ? 'rose' : 'emerald'} />
              <MetricCard label="Percentage Change" value={`${stressResult.percentage_difference >= 0 ? '+' : ''}${stressResult.percentage_difference.toFixed(2)}%`} subtext={stressResult.direction} tone={stressResult.absolute_difference > 0 ? 'rose' : 'emerald'} />
            </div>

            <div className="h-60 pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={stressResult.sensitivity_ladder}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="shock_pct" tickFormatter={(v) => `${v >= 0 ? '+' : ''}${v}%`} stroke="#64748b" fontSize={11} />
                  <YAxis tickFormatter={(v) => `${(v / 1e6).toFixed(2)}M`} stroke="#64748b" fontSize={11} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#0e1629', borderColor: '#334155', fontSize: '12px' }}
                    formatter={(val: any) => formatMoney(Number(val), stressResult.quote_currency)}
                    labelFormatter={(v) => `FX Shock: ${v >= 0 ? '+' : ''}${v}%`}
                  />
                  <ReferenceLine x={0} stroke="#475569" strokeDasharray="4 4" />
                  <Line type="monotone" dataKey="converted_value" stroke="#2dd4bf" strokeWidth={2.2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card title="Tracked Currency Exposures" subtitle="Across all 6 subsidiaries" className="lg:col-span-2">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-slate-400 border-b border-slate-800">
                  <th className="py-2 pr-2 font-medium">Entity</th>
                  <th className="py-2 pr-2 font-medium">Exposure</th>
                  <th className="py-2 pr-2 font-medium text-right">Local Amount</th>
                  <th className="py-2 pr-2 font-medium text-right">USD Equiv.</th>
                  <th className="py-2 font-medium text-right">Hedge</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {(exposuresQ.data || []).map((ex: any) => (
                  <tr key={ex.id} className="hover:bg-navy-800/50">
                    <td className="py-2 pr-2"><Badge label={ex.entity_code} status="info" /></td>
                    <td className="py-2 pr-2">
                      <div className="text-slate-200 font-medium">{ex.exposure_name}</div>
                      <div className="text-[10px] text-slate-500 uppercase">{ex.exposure_currency} → {ex.reporting_currency} • {ex.exposure_type}</div>
                    </td>
                    <td className="py-2 pr-2 text-right font-mono text-slate-300">{formatMoney(ex.amount, ex.exposure_currency, 0)}</td>
                    <td className="py-2 pr-2 text-right font-mono text-teal-300">{formatUSD(ex.usd_equivalent, true)}</td>
                    <td className="py-2 text-right font-mono text-slate-400">{(ex.hedge_ratio * 100).toFixed(0)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card title="Quick Currency Converter" subtitle="Uses illustrative synthetic spot rates">
          <div className="space-y-3">
            <div>
              <label className="text-[10px] text-slate-400 uppercase">Amount</label>
              <input type="number" value={convAmt} onChange={(e) => setConvAmt(Number(e.target.value))} className="mt-1 w-full bg-navy-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select value={convFrom} onChange={(e) => setConvFrom(e.target.value)} className="bg-navy-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs">
                {['USD', 'SGD', 'GBP', 'EUR', 'INR', 'AED'].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
              <select value={convTo} onChange={(e) => setConvTo(e.target.value)} className="bg-navy-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs">
                {['SGD', 'USD', 'GBP', 'EUR', 'INR', 'AED'].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <button onClick={() => convMut.mutate()} className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-medium">
              <ArrowLeftRight className="w-3.5 h-3.5" /> Convert
            </button>
            {convRes && (
              <div className="p-3 rounded-lg bg-navy-900 border border-teal-500/30 text-center">
                <div className="text-[11px] text-slate-400">Rate: 1 {convRes.from_currency} = {convRes.rate.toFixed(4)} {convRes.to_currency}</div>
                <div className="text-lg font-mono font-semibold text-teal-300 mt-1">{formatMoney(convRes.converted_amount, convRes.to_currency)}</div>
              </div>
            )}
          </div>
        </Card>
      </div>
    </div>
  )
}
