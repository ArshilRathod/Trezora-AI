import React, { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { CheckCircle2, Cpu, Loader2, Play, Send, Wrench } from 'lucide-react'
import { api, getSSEUrl } from '../services/api'
import { Badge, Card } from '../components/ui'
import { formatDateTime } from '../utils/format'

const AGENT_PIPELINE = [
  'Treasury Manager Agent',
  'Cash Flow Agent',
  'Liquidity Agent',
  'FX Risk Agent',
  'Funding Agent',
  'Optimization Agent',
  'Compliance Agent',
  'Verification Agent',
  'Reporting Agent',
]

export const AgentsPage: React.FC = () => {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [entityCode, setEntityCode] = useState('US')
  const [query, setQuery] = useState(
    'Investigate the upcoming subsidiary liquidity shortage over 30 days, calculate the lowest-cost feasible funding allocation, stress-test USD/SGD FX exposure at 1.46, verify policies, and prepare a recommendation.'
  )
  const [running, setRunning] = useState(false)
  const [agentStates, setAgentStates] = useState<Record<string, 'idle' | 'running' | 'completed' | 'failed'>>({})
  const [events, setEvents] = useState<any[]>([])
  const [activeInvId, setActiveInvId] = useState<string | null>(null)
  const [autoSubmit, setAutoSubmit] = useState(false)

  const entitiesQ = useQuery({ queryKey: ['entities'], queryFn: async () => (await api.get('/entities')).data })
  const statusQ = useQuery({ queryKey: ['agents-status'], queryFn: async () => (await api.get('/agents/status')).data })
  const listQ = useQuery({ queryKey: ['investigations'], queryFn: async () => (await api.get('/agents/investigations')).data })
  const detailQ = useQuery({
    queryKey: ['investigation-detail', activeInvId],
    queryFn: async () => (await api.get(`/agents/investigations/${activeInvId}`)).data,
    enabled: !!activeInvId,
  })

  // Auto-select latest investigation so the page is immediately rich on first open
  useEffect(() => {
    if (!activeInvId && listQ.data && listQ.data.length > 0) {
      setActiveInvId(listQ.data[0].id)
    }
  }, [listQ.data, activeInvId])

  const runStreamingInvestigation = async () => {
    setRunning(true)
    setEvents([])
    setAgentStates({})
    try {
      const token = localStorage.getItem('trezora_token')
      const res = await fetch(getSSEUrl('/agents/investigate/stream'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          query,
          entity_code: entityCode,
          horizon_days: 30,
          duration_days: 30,
          fx_stress_rate: 1.46,
          auto_submit_approval: autoSubmit,
        }),
      })
      const reader = res.body?.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      if (reader) {
        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })
          const parts = buffer.split('\n\n')
          buffer = parts.pop() || ''
          for (const part of parts) {
            const lines = part.split('\n')
            const evLine = lines.find((l) => l.startsWith('event:'))
            const dataLine = lines.find((l) => l.startsWith('data:'))
            if (!dataLine) continue
            const evName = evLine ? evLine.slice(6).trim() : 'message'
            const payload = JSON.parse(dataLine.slice(5).trim())
            if (evName === 'complete') {
              setActiveInvId(payload.investigation_id)
            } else {
              if (evName === 'agent_started' && payload.agent_name) {
                setAgentStates((prev) => ({ ...prev, [payload.agent_name]: 'running' }))
              }
              if (evName === 'agent_completed' && payload.agent_name) {
                setAgentStates((prev) => ({
                  ...prev,
                  [payload.agent_name]: payload.status === 'failed' ? 'failed' : 'completed',
                }))
              }
              setEvents((prev) => [...prev, { event: evName, ...payload }])
            }
          }
        }
      }
      await qc.invalidateQueries({ queryKey: ['investigations'] })
      await qc.invalidateQueries({ queryKey: ['approvals'] })
      await qc.invalidateQueries({ queryKey: ['shell-badges'] })
      await qc.invalidateQueries({ queryKey: ['dashboard'] })
    } catch (err) {
      setEvents((prev) => [...prev, { event: 'error', summary: String(err) }])
    } finally {
      setRunning(false)
    }
  }

  const submitApprovalMut = useMutation({
    mutationFn: async (invId: string) =>
      (await api.post('/approvals', { investigation_id: invId, comments: 'Submitted from AI Command Center investigation.' })).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['approvals'] })
      qc.invalidateQueries({ queryKey: ['shell-badges'] })
      qc.invalidateQueries({ queryKey: ['dashboard'] })
      navigate('/approvals')
    },
  })

  const llm = statusQ.data?.llm

  // Derive visual pipeline status from either live stream or selected saved investigation
  const getStepStatus = (agentName: string): 'idle' | 'running' | 'completed' | 'failed' => {
    if (running || Object.keys(agentStates).length > 0) {
      return agentStates[agentName] || 'idle'
    }
    const found = detailQ.data?.agent_runs?.find((r: any) => r.agent_name === agentName)
    if (!found) return 'idle'
    return found.status === 'failed' ? 'failed' : 'completed'
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-100">Multi-Agent AI Command Center</h1>
          <p className="text-xs text-slate-400 mt-0.5">LangGraph orchestrating 9 specialist agents with real logged backend tool calls.</p>
        </div>
        {llm && (
          <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs ${llm.available ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-amber-500/10 border-amber-500/30 text-amber-200'}`}>
            <Cpu className="w-3.5 h-3.5" />
            <span>{llm.available ? `Ollama Live: ${llm.model}` : 'Deterministic Mode (Ollama Offline)'}</span>
          </div>
        )}
      </div>

      {/* Visual 9-Agent Pipeline Board — Instantly readable from across a room! */}
      <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-2">
        {AGENT_PIPELINE.map((name, idx) => {
          const st = getStepStatus(name)
          const style = {
            idle: 'bg-navy-900/70 border-slate-800 text-slate-400',
            running: 'bg-sky-500/15 border-sky-400/60 text-sky-200',
            completed: 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200',
            failed: 'bg-rose-500/15 border-rose-500/50 text-rose-200',
          }[st]
          const shortName = name.replace(' Agent', '')
          return (
            <div key={name} className={`p-2.5 rounded-xl border text-center transition-colors ${style}`}>
              <div className="flex items-center justify-center gap-1 mb-1">
                <span className="text-[10px] font-mono opacity-60">{idx + 1}</span>
                {st === 'running' && <Loader2 className="w-3 h-3 animate-spin" />}
                {st === 'completed' && <CheckCircle2 className="w-3 h-3 text-emerald-400" />}
              </div>
              <div className="text-[11px] font-semibold leading-tight">{shortName}</div>
            </div>
          )
        })}
      </div>

      <Card title="Launch Investigation" subtitle="Streams live agent and tool execution events from FastAPI SSE">
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-3">
            <select
              value={entityCode}
              onChange={(e) => setEntityCode(e.target.value)}
              className="bg-navy-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100 sm:w-56"
            >
              {(entitiesQ.data || [{ code: 'US', name: 'Trezora US Holdings Corp.' }]).map((e: any) => (
                <option key={e.code} value={e.code}>{e.code} — {e.name}</option>
              ))}
            </select>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="flex-1 bg-navy-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-teal-500"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input type="checkbox" checked={autoSubmit} onChange={(e) => setAutoSubmit(e.target.checked)} className="accent-teal-500" />
              Auto-submit verified funding plan for human approval
            </label>
            <button
              onClick={runStreamingInvestigation}
              disabled={running}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold disabled:opacity-50"
            >
              {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              {running ? 'Agents Executing...' : 'Run 9-Agent Investigation'}
            </button>
          </div>
        </div>
      </Card>

      {events.length > 0 && running && (
        <Card title="Live Execution Stream" subtitle="Real backend tool invocations in progress">
          <div className="space-y-1 max-h-40 overflow-y-auto font-mono text-[11px]">
            {events.slice(-8).map((ev, i) => (
              <div key={i} className="flex items-center justify-between gap-2 px-2 py-1 rounded bg-navy-900/70">
                <span className="flex items-center gap-2 text-slate-300">
                  {ev.tool_name ? <Wrench className="w-3 h-3 text-sky-400" /> : <Cpu className="w-3 h-3 text-teal-400" />}
                  {ev.agent_name} {ev.tool_name ? `→ ${ev.tool_name}()` : ''}
                </span>
                {ev.duration_ms !== undefined && <span className="text-slate-500">{ev.duration_ms}ms</span>}
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card title="Investigation History" subtitle="Persisted runs">
          <div className="space-y-2 max-h-[480px] overflow-y-auto">
            {(listQ.data || []).length === 0 ? (
              <div className="text-xs text-slate-400 py-8 text-center">Click <strong>Run 9-Agent Investigation</strong> above to generate your first trace.</div>
            ) : (
              listQ.data.map((inv: any) => (
                <div
                  key={inv.id}
                  onClick={() => {
                    setAgentStates({})
                    setActiveInvId(inv.id)
                  }}
                  className={`p-3 rounded-lg border cursor-pointer transition-colors text-xs ${
                    activeInvId === inv.id ? 'bg-teal-500/10 border-teal-500/40' : 'bg-navy-900/70 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-100 truncate">{inv.title}</span>
                    <Badge label={inv.verification_status || inv.status} />
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">{inv.execution_mode} • {formatDateTime(inv.started_at)}</div>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card
          title="Agent Reasoning & Tool Log Inspector"
          subtitle={detailQ.data ? `Investigation ${detailQ.data.id} • Retries: ${detailQ.data.retry_count}` : 'Select an investigation'}
          className="lg:col-span-2"
          action={
            detailQ.data && detailQ.data.verification_status === 'verified' && (
              <button
                onClick={() => submitApprovalMut.mutate(detailQ.data.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-medium"
              >
                <Send className="w-3.5 h-3.5" /> Submit for Approval
              </button>
            )
          }
        >
          {!detailQ.data ? (
            <div className="text-xs text-slate-400 py-12 text-center">
              Run an investigation above to inspect every agent output and real JSON tool call.
            </div>
          ) : (
            <div className="space-y-3 max-h-[480px] overflow-y-auto pr-1">
              {detailQ.data.summary && (
                <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-100 leading-relaxed">
                  <div className="font-semibold mb-1 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Verified Executive Summary
                  </div>
                  {detailQ.data.summary}
                </div>
              )}

              {detailQ.data.agent_runs.map((ar: any) => (
                <div key={ar.id} className="p-3 rounded-lg bg-navy-900/80 border border-slate-800 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-teal-300">{ar.agent_name}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-slate-500">Attempt {ar.attempt}</span>
                      <Badge label={ar.status} />
                    </div>
                  </div>
                  <p className="text-slate-300 leading-relaxed">{ar.reasoning_summary}</p>
                  {ar.tool_logs.length > 0 && (
                    <div className="space-y-1.5 pt-1 border-t border-slate-800/80">
                      {ar.tool_logs.map((tl: any) => (
                        <details key={tl.id} className="bg-navy-950/70 rounded p-2 border border-slate-800/60">
                          <summary className="cursor-pointer font-mono text-[11px] text-sky-300 flex items-center justify-between">
                            <span>tool: {tl.tool_name}({Object.keys(tl.tool_input || {}).join(', ')})</span>
                            <span className="text-slate-500">{tl.duration_ms}ms • {tl.status}</span>
                          </summary>
                          <div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-2 text-[10px] font-mono">
                            <div>
                              <div className="text-slate-500 mb-0.5">INPUT</div>
                              <pre className="bg-navy-900 p-1.5 rounded overflow-x-auto max-h-32 text-slate-300">{JSON.stringify(tl.tool_input, null, 2)}</pre>
                            </div>
                            <div>
                              <div className="text-slate-500 mb-0.5">OUTPUT</div>
                              <pre className="bg-navy-900 p-1.5 rounded overflow-x-auto max-h-32 text-emerald-200">{JSON.stringify(tl.tool_output, null, 2)}</pre>
                            </div>
                          </div>
                        </details>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
