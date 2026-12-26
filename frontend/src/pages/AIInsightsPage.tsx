import React, { useState } from 'react'
import { Bot, MessageSquareCode, Sparkles } from 'lucide-react'
import { AgentsPage } from './AgentsPage'
import { CopilotPage } from './CopilotPage'

type AITab = 'agents' | 'copilot'

export const AIInsightsPage: React.FC<{ initialTab?: AITab }> = ({ initialTab = 'agents' }) => {
  const [tab, setTab] = useState<AITab>(initialTab)

  const tabs: { id: AITab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'agents', label: 'Agent Monitor & Runs', icon: Bot },
    { id: 'copilot', label: 'AI Copilot', icon: MessageSquareCode },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line pb-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-brand">
            <Sparkles className="w-3.5 h-3.5" />
            Intelligence Module
          </div>
          <h1 className="text-xl font-bold text-ink tracking-tight mt-0.5">AI &amp; Insights</h1>
          <p className="text-xs text-ink-muted mt-0.5">
            AI-generated recommendations are strictly separated from deterministic financial calculations and verified source data.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-line bg-surface-2 p-1 shrink-0">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                tab === id
                  ? 'bg-surface text-brand shadow-sm border border-line'
                  : 'text-ink-muted hover:text-ink border border-transparent'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'agents' ? <AgentsPage /> : <CopilotPage />}
    </div>
  )
}
