import React, { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Bot, Send, User, Wrench } from 'lucide-react'
import { api } from '../services/api'
import { Badge, Card, SyntheticBanner } from '../components/ui'

interface Message {
  role: 'user' | 'assistant'
  content: string
  toolCalls?: any[]
  evidence?: string[]
  mode?: string
}

const SUGGESTIONS = [
  'Why is our US subsidiary facing a liquidity shortage?',
  'Which subsidiary has excess cash?',
  'Which funding source is the cheapest and how much can we save?',
  'What happens if the SGD exchange rate changes to 1.46?',
  'Which entities have breached their reserve limits?',
  'What are our intercompany lending policies?',
  'Generate a treasury risk report summary',
]

export const CopilotPage: React.FC = () => {
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      content:
        'Welcome to TREZORA AI Financial Copilot. Every figure I share is retrieved directly from our deterministic Python financial engine and database — never invented. Select a question below or type your own.',
    },
  ])

  const askMut = useMutation({
    mutationFn: async (question: string) => (await api.post('/copilot/query', { question })).data,
    onSuccess: (data) => {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: data.answer,
          toolCalls: data.tool_calls,
          evidence: data.evidence_refs,
          mode: data.execution_mode,
        },
      ])
    },
  })

  const sendQuestion = (q: string) => {
    const trimmed = q.trim()
    if (!trimmed) return
    setMessages((prev) => [...prev, { role: 'user', content: trimmed }])
    setInput('')
    askMut.mutate(trimmed)
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-bold text-slate-100">AI Financial Copilot</h1>
        <p className="text-xs text-slate-400 mt-0.5">Tool-grounded conversational assistant citing live backend records and calculation outputs.</p>
      </div>

      <SyntheticBanner compact />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <Card title="Suggested Queries" subtitle="One-click treasury prompts" className="lg:col-span-1 h-fit">
          <div className="space-y-1.5">
            {SUGGESTIONS.map((s) => (
              <button
                key={s}
                onClick={() => sendQuestion(s)}
                disabled={askMut.isPending}
                className="w-full text-left p-2.5 rounded-lg bg-navy-900/70 hover:bg-navy-800 border border-slate-800 hover:border-teal-500/40 text-xs text-slate-200 transition-colors"
              >
                {s}
              </button>
            ))}
          </div>
        </Card>

        <Card title="Treasury Intelligence Dialogue" className="lg:col-span-3">
          <div className="space-y-3 h-[430px] overflow-y-auto pr-1 mb-4">
            {messages.map((m, idx) => (
              <div key={idx} className={`flex gap-3 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                {m.role === 'assistant' && (
                  <div className="w-7 h-7 rounded-lg bg-teal-500/15 border border-teal-500/30 flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="w-4 h-4 text-teal-400" />
                  </div>
                )}
                <div
                  className={`max-w-[82%] rounded-xl px-4 py-3 text-xs leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-teal-600/25 border border-teal-500/35 text-slate-100'
                      : 'bg-navy-900 border border-slate-800 text-slate-200'
                  }`}
                >
                  <div className="whitespace-pre-wrap">{m.content}</div>
                  {m.toolCalls && m.toolCalls.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-slate-800 space-y-1">
                      {m.toolCalls.map((tc, i) => (
                        <div key={i} className="flex items-center gap-1.5 text-[10px] font-mono text-sky-300">
                          <Wrench className="w-3 h-3 shrink-0" />
                          <span>{tc.tool}() → {tc.output_summary}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {m.evidence && m.evidence.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {m.evidence.map((e) => <Badge key={e} label={e} status="info" className="text-[9px]" />)}
                    </div>
                  )}
                </div>
                {m.role === 'user' && (
                  <div className="w-7 h-7 rounded-lg bg-slate-700/40 border border-slate-600/40 flex items-center justify-center shrink-0 mt-0.5">
                    <User className="w-4 h-4 text-slate-300" />
                  </div>
                )}
              </div>
            ))}
            {askMut.isPending && (
              <div className="text-xs text-slate-400 italic pl-10">Invoking treasury tools...</div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              sendQuestion(input)
            }}
            className="flex gap-2"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about liquidity gaps, surplus entities, funding costs, FX stress, or policies..."
              className="flex-1 bg-navy-900 border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs text-slate-100 focus:outline-none focus:border-teal-500"
            />
            <button
              type="submit"
              disabled={askMut.isPending || !input.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-medium disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" /> Ask
            </button>
          </form>
        </Card>
      </div>
    </div>
  )
}
