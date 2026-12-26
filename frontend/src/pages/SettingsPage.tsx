import React, { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, RefreshCw } from 'lucide-react'
import { api } from '../services/api'
import { LoadingState, SectionCard, StatusPill } from '../components/ui'

export const SettingsPage: React.FC = () => {
  const qc = useQueryClient()
  const [resetting, setResetting] = useState(false)
  const [resetMsg, setResetMsg] = useState<string | null>(null)

  const healthQ = useQuery({
    queryKey: ['health'],
    queryFn: async () => (await api.get('/health')).data,
  })
  const dashQ = useQuery({
    queryKey: ['dashboard-sources'],
    queryFn: async () => (await api.get('/treasury/dashboard')).data,
  })

  const handleReset = async () => {
    setResetting(true)
    setResetMsg(null)
    try {
      const res = await api.post('/demo/reset')
      setResetMsg(res.data?.message || 'Baseline demo state restored.')
      await qc.invalidateQueries()
    } finally {
      setResetting(false)
    }
  }

  if (healthQ.isLoading) return <LoadingState label="Loading settings…" />

  const h = healthQ.data
  const isLiveGemini = h?.llm?.mode === 'live_gemini'
  const rawSources: any[] = Array.isArray(dashQ.data?.data_sources) ? dashQ.data.data_sources : []

  const feedRows = [
    {
      label: 'Bank Balances',
      detail: rawSources.find((s) => /bank|cash/i.test(s.source_type || s.name))?.name || 'Synthetic Treasury Ledger',
      isSynthetic: true,
    },
    {
      label: 'FX Spot / Forward',
      detail: rawSources.find((s) => /fx|rate/i.test(s.source_type || s.name))?.name || '30d Forward Curve Feed',
      isSynthetic: true,
    },
    {
      label: 'Policy Registry',
      detail: 'GIFT-IFSC GRCTC + Internal (9 rules)',
      isSynthetic: false,
    },
    {
      label: 'Settlement Rail',
      detail: 'GIFT-IFSC FCSS (ISO 20022 Preview)',
      isSynthetic: true,
    },
    {
      label: 'Verification Engine',
      detail: 'ACT/365 ROUND_HALF_UP (7 Checks)',
      isSynthetic: false,
    },
  ]

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-5 items-stretch">
      {/* 1. System & AI Runtime */}
      <SectionCard
        className="h-full"
        title="System & AI Runtime"
        badge={
          <StatusPill
            variant={h?.database_ok ? 'pass' : 'block'}
            label={h?.database_ok ? 'Healthy' : 'Degraded'}
          />
        }
        noPadding
      >
        <div className="divide-y divide-[var(--border-subtle)] text-xs">
          <div className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
            <span className="text-[var(--text-muted)]">API Health</span>
            <StatusPill
              variant={h?.status === 'ok' || h?.database_ok ? 'pass' : 'warn'}
              label={h?.status ? String(h.status).toUpperCase() : 'OK'}
            />
          </div>
          <div className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
            <span className="text-[var(--text-muted)]">AI Mode</span>
            <StatusPill
              variant={isLiveGemini ? 'info' : 'neutral'}
              label={isLiveGemini ? `Live Gemini (${h?.llm?.model || 'flash'})` : 'Deterministic Fallback'}
            />
          </div>
          <div className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
            <span className="text-[var(--text-muted)]">Base Date</span>
            <span className="num font-mono font-medium text-[var(--text-primary)]">{h?.base_date || '2026-04-01'}</span>
          </div>
          <div className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
            <span className="text-[var(--text-muted)]">Seed</span>
            <span className="num font-mono font-medium text-[var(--text-primary)]">{h?.demo_seed ?? 20260401}</span>
          </div>
          <div className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3">
            <span className="text-[var(--text-muted)]">Persistence</span>
            <span className="font-medium text-[var(--text-primary)]">In-Memory Demo Store</span>
          </div>
        </div>
      </SectionCard>

      {/* 2. Data Providers & FX Feeds */}
      <SectionCard
        className="h-full"
        title="Data Providers & FX Feeds"
        badge={<StatusPill variant="neutral" label={`${h?.data_sources_count ?? (rawSources.length || feedRows.length)} feeds`} />}
        noPadding
      >
        <div className="divide-y divide-[var(--border-subtle)] text-xs">
          {feedRows.map((row) => (
            <div
              key={row.label}
              className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="font-medium text-[var(--text-primary)]">{row.label}</div>
                <div className="text-[11px] font-mono text-[var(--text-muted)] truncate mt-0.5">
                  {row.detail}
                </div>
              </div>
              <StatusPill
                variant={row.isSynthetic ? 'warn' : 'pass'}
                label={row.isSynthetic ? 'Synthetic' : 'Active'}
              />
            </div>
          ))}
        </div>
      </SectionCard>

      {/* 3. Demo Controls */}
      <SectionCard title="Demo Controls" className="lg:col-span-2">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs text-[var(--text-secondary)]">
            Restore seeded cash balances ($26.0M), US Day 5 breach, SNRR alert, and clean approval queue.
          </p>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {resetMsg && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Baseline restored</span>
              </span>
            )}
            <button
              type="button"
              onClick={handleReset}
              disabled={resetting}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 min-h-[44px] rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold transition-colors disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${resetting ? 'animate-spin' : ''}`} />
              <span>{resetting ? 'Resetting…' : 'Reset Demo State'}</span>
            </button>
          </div>
        </div>
      </SectionCard>
    </div>
  )
}
