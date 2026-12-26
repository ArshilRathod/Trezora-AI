import React, { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Cpu, Database, RefreshCw } from 'lucide-react'
import { api } from '../services/api'
import { Badge, Card, LoadingState, SyntheticBanner } from '../components/ui'

export const SettingsPage: React.FC = () => {
  const qc = useQueryClient()
  const [msg, setMsg] = useState<string | null>(null)
  const healthQ = useQuery({ queryKey: ['health'], queryFn: async () => (await api.get('/health')).data })
  const dashQ = useQuery({ queryKey: ['dashboard-sources'], queryFn: async () => (await api.get('/treasury/dashboard')).data })

  const handleReset = async () => {
    const res = await api.post('/demo/reset')
    setMsg(res.data.message)
    await qc.invalidateQueries()
  }

  if (healthQ.isLoading) return <LoadingState />

  const h = healthQ.data

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-100">System Settings & Integrations</h1>
        <p className="text-xs text-slate-400 mt-0.5">Architecture health, local LLM configuration, modular data providers, and demo controls.</p>
      </div>

      <SyntheticBanner compact />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card title="Backend & Database Health" action={<Badge label={h?.status || 'unknown'} status={h?.database_ok ? 'healthy' : 'critical'} />}>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between py-1.5 border-b border-slate-800"><span className="text-slate-400">API Service</span><span className="font-mono">{h?.service}</span></div>
            <div className="flex justify-between py-1.5 border-b border-slate-800"><span className="text-slate-400">Database Status</span><span className="text-emerald-300 font-medium">{h?.database_ok ? 'Connected' : 'Error'}</span></div>
            <div className="flex justify-between py-1.5 border-b border-slate-800"><span className="text-slate-400">Legal Entities Loaded</span><span className="font-mono">{h?.entities_loaded}</span></div>
            <div className="flex justify-between py-1.5"><span className="text-slate-400">Data Mode</span><span className="text-amber-300">Synthetic Demonstration</span></div>
          </div>
        </Card>

        <Card title="Local LLM Provider (Ollama)" action={<Badge label={h?.llm?.available ? 'Online' : 'Fallback'} status={h?.llm?.available ? 'healthy' : 'warning'} />}>
          <div className="space-y-2 text-xs">
            <div className="flex items-center gap-2 text-slate-200"><Cpu className="w-4 h-4 text-teal-400" /> Mode: <strong className="font-mono">{h?.llm?.mode}</strong></div>
            <div className="text-slate-400">Active Model: <span className="font-mono text-slate-200">{h?.llm?.model || 'None (Qwen3.5 4B / 2B supported)'}</span></div>
            <p className="text-[11px] text-slate-400 bg-navy-900 border border-slate-800 p-2.5 rounded-lg">{h?.llm?.detail}</p>
            <p className="text-[10px] text-slate-500">Security note: Ollama port 11434 is never exposed to the frontend or public internet.</p>
          </div>
        </Card>
      </div>

      <Card title="Modular Data Source Integration Layer" subtitle="Active synthetic providers implementing replaceable abstract interfaces">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {(dashQ.data?.data_sources || []).map((ds: any) => (
            <div key={ds.name} className="p-3 rounded-lg bg-navy-900/70 border border-slate-800 text-xs space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-100"><Database className="w-3.5 h-3.5 text-teal-400" /> {ds.source_type}</span>
                <Badge label={ds.is_synthetic ? 'Synthetic' : 'Live'} status={ds.is_synthetic ? 'warning' : 'healthy'} />
              </div>
              <div className="font-mono text-[11px] text-slate-300">{ds.name}</div>
              <div className="text-[10px] text-slate-500">Freshness: {ds.freshness}</div>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Demonstration Fixture Control" subtitle="Restore deterministic baseline ($26M cash, $23M obligations, US $3.5M deficit)">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-400">Fixed seed: <span className="font-mono text-slate-200">20260401</span> • Base date: <span className="font-mono text-slate-200">2026-04-01</span></div>
          <button onClick={handleReset} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-medium">
            <RefreshCw className="w-3.5 h-3.5" /> Reset Demo Data
          </button>
        </div>
        {msg && <div className="mt-3 text-xs text-emerald-300">{msg}</div>}
      </Card>
    </div>
  )
}
