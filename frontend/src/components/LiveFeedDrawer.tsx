import React, { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Code2,
  Loader2,
  RotateCcw,
  ShieldAlert,
  Zap,
} from 'lucide-react'
import { ResponsiveDrawer, SegmentedTabs, StatusPill } from './ui'
import { api } from '../services/api'
import { formatUSD } from '../utils/format'

const PRESET_EVENTS = [
  {
    code: 'US_CUSTOMS_DEBIT',
    title: 'US Customs Debit (-$750K)',
    subtitle: 'Day 4 tariff outflow · US-DEMO-00101',
    impact: 'US funding gap $3.50M → $4.25M',
    tone: 'block' as const,
    icon: ArrowDownRight,
  },
  {
    code: 'SG_POOL_FREEZE',
    title: 'SG Pool Hold / Freeze',
    subtitle: 'Regulatory lien · IC_SG cap throttled',
    impact: 'IC_SG limit $2.00M → $1.00M',
    tone: 'warn' as const,
    icon: ShieldAlert,
  },
  {
    code: 'EU_RECEIVABLE_CREDIT',
    title: 'EU Receivable Credit (+$1.2M)',
    subtitle: 'Rhein Industrie AG · EU-DEMO-00401',
    impact: 'Global cash +$1.2M · unlocks EU sweep',
    tone: 'pass' as const,
    icon: ArrowUpRight,
  },
] as const

const SAMPLE_CAMT054_XML = `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:camt.054.001.11">
  <BkToCstmrDbtCdtNtfctn>
    <GrpHdr>
      <MsgId>CAMT054-DEMO-EU-600K</MsgId>
    </GrpHdr>
    <Ntfctn>
      <Acct><Id>EU-DEMO-00401</Id></Acct>
      <Ntry>
        <Amt Ccy="USD">600000.00</Amt>
        <CdtDbtInd>CRDT</CdtDbtInd>
        <NtryDtls>
          <TxDtls>
            <RltdPties><Dbtr><Nm>Continental Pharma GmbH</Nm></Dbtr></RltdPties>
          </TxDtls>
        </NtryDtls>
        <AddtlNtryInf>Same-day receivable credit via camt.054</AddtlNtryInf>
      </Ntry>
    </Ntfctn>
  </BkToCstmrDbtCdtNtfctn>
</Document>`

interface LiveFeedDrawerProps {
  open: boolean
  onClose: () => void
}

export const LiveFeedDrawer: React.FC<LiveFeedDrawerProps> = ({ open, onClose }) => {
  const qc = useQueryClient()
  const [tab, setTab] = useState('presets')
  const [rawXml, setRawXml] = useState(SAMPLE_CAMT054_XML)
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null)

  const eventsQ = useQuery({
    queryKey: ['bank-feed-events'],
    queryFn: async () => (await api.get('/bank-feeds/events')).data,
    refetchInterval: open ? 8000 : false,
  })

  const invalidateAll = () => {
    qc.invalidateQueries({ queryKey: ['bank-feed-events'] })
    qc.invalidateQueries({ queryKey: ['shell-badges'] })
    qc.invalidateQueries({ queryKey: ['dashboard'] })
    qc.invalidateQueries({ queryKey: ['liquidity'] })
    qc.invalidateQueries({ queryKey: ['liquidity-forecast'] })
    qc.invalidateQueries({ queryKey: ['cashflows'] })
    qc.invalidateQueries({ queryKey: ['funding-sources'] })
    qc.invalidateQueries({ queryKey: ['idle-sweep'] })
    qc.invalidateQueries({ queryKey: ['audit'] })
    qc.invalidateQueries({ queryKey: ['regulatory-alerts'] })
    qc.invalidateQueries({ queryKey: ['entities'] })
  }

  const injectMut = useMutation({
    mutationFn: async (payload: { preset?: string; rawXml?: string }) =>
      (await api.post('/bank-feeds/camt054', payload)).data,
    onSuccess: (data) => {
      if (data.already_injected) {
        setFeedback({ type: 'ok', msg: `${data.event.msg_id} already active in ledger.` })
      } else {
        setFeedback({
          type: 'ok',
          msg: `Ingested ${data.event.msg_id} · Global Cash ${formatUSD(data.dashboard_snapshot.total_global_cash_usd, true)} · Funding Gap ${formatUSD(data.dashboard_snapshot.total_funding_required_usd, true)}`,
        })
      }
      invalidateAll()
    },
    onError: (err: any) => {
      setFeedback({
        type: 'err',
        msg: err?.response?.data?.detail || 'Failed to parse or ingest camt.054 message.',
      })
    },
  })

  const resetMut = useMutation({
    mutationFn: async () => (await api.post('/demo/reset')).data,
    onSuccess: () => {
      setFeedback({ type: 'ok', msg: 'All live feeds and shocks reset to baseline demo state.' })
      qc.invalidateQueries()
    },
    onError: () => {
      setFeedback({ type: 'err', msg: 'Unable to reset demo state.' })
    },
  })

  const activePresets = new Set<string>(eventsQ.data?.active_presets || [])
  const recentEvents: any[] = eventsQ.data?.events || []

  return (
    <ResponsiveDrawer
      open={open}
      onClose={onClose}
      title="Live Bank Feed · camt.054"
      subtitle="ISO 20022 Intraday Shock Injector (Synthetic)"
      footer={
        <div className="flex items-center justify-between gap-3">
          <span className="text-[11px] font-mono text-[var(--text-muted)] num">
            {recentEvents.length} injected {recentEvents.length === 1 ? 'event' : 'events'}
          </span>
          <button
            type="button"
            onClick={() => resetMut.mutate()}
            disabled={resetMut.isPending}
            className="inline-flex items-center gap-1.5 px-3 min-h-[38px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--text-primary)] transition-colors disabled:opacity-50"
          >
            {resetMut.isPending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RotateCcw className="w-3.5 h-3.5" />
            )}
            <span>Reset All Feeds</span>
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <SegmentedTabs
          tabs={[
            { id: 'presets', label: '1-Click Live Events' },
            { id: 'xml', label: 'Custom camt.054 XML' },
          ]}
          activeTab={tab}
          onChange={(next) => {
            setTab(next)
            setFeedback(null)
          }}
        />

        {feedback && (
          <div
            className={`px-3 py-2.5 rounded-lg border text-xs flex items-start gap-2 ${
              feedback.type === 'ok'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <span className="leading-relaxed">{feedback.msg}</span>
          </div>
        )}

        {tab === 'presets' ? (
          <div className="space-y-2.5">
            {PRESET_EVENTS.map((preset) => {
              const Icon = preset.icon
              const isActive = activePresets.has(preset.code)
              const pendingThis = injectMut.isPending && injectMut.variables?.preset === preset.code
              return (
                <div
                  key={preset.code}
                  className={`p-3.5 rounded-xl border transition-colors ${
                    isActive
                      ? 'border-emerald-500/35 bg-emerald-500/5'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                          preset.tone === 'block'
                            ? 'bg-rose-500/12 text-[var(--state-block)]'
                            : preset.tone === 'warn'
                              ? 'bg-amber-500/12 text-[var(--state-warn)]'
                              : 'bg-emerald-500/12 text-[var(--state-pass)]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--text-primary)]">{preset.title}</div>
                        <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">{preset.subtitle}</div>
                        <div className="text-[11px] font-mono text-[var(--accent)] mt-1 num">{preset.impact}</div>
                      </div>
                    </div>
                    {isActive ? (
                      <StatusPill variant="pass" label="Active" size="sm" dot />
                    ) : (
                      <button
                        type="button"
                        disabled={injectMut.isPending}
                        onClick={() => injectMut.mutate({ preset: preset.code })}
                        className="shrink-0 inline-flex items-center gap-1.5 px-3 min-h-[34px] rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[11px] font-semibold transition-colors disabled:opacity-50"
                      >
                        {pendingThis ? <Loader2 className="w-3 h-3 animate-spin" /> : <Zap className="w-3 h-3" />}
                        <span>Inject</span>
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
                <Code2 className="w-3.5 h-3.5" />
                <span>Editable ISO 20022 Payload</span>
              </span>
              <button
                type="button"
                onClick={() => setRawXml(SAMPLE_CAMT054_XML)}
                className="text-[11px] font-medium text-[var(--accent)] hover:underline"
              >
                Restore Sample
              </button>
            </div>
            <textarea
              value={rawXml}
              onChange={(e) => setRawXml(e.target.value)}
              rows={11}
              spellCheck={false}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3 font-mono text-[11px] leading-relaxed text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            />
            <button
              type="button"
              disabled={injectMut.isPending || !rawXml.trim()}
              onClick={() => injectMut.mutate({ rawXml })}
              className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 rounded-lg bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-xs font-semibold transition-colors disabled:opacity-50"
            >
              {injectMut.isPending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Activity className="w-3.5 h-3.5" />}
              <span>Parse & Ingest camt.054 XML</span>
            </button>
            <p className="text-[11px] text-[var(--text-muted)]">
              Bounded tag parser rejects DOCTYPE/ENTITY declarations and enforces a 50 KB safety limit.
            </p>
          </div>
        )}

        {recentEvents.length > 0 && (
          <div className="pt-2 border-t border-[var(--border-subtle)] space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              Ingested Feed Log
            </div>
            <div className="space-y-1.5">
              {recentEvents.slice(0, 6).map((ev) => (
                <div
                  key={ev.id}
                  className="px-3 py-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] flex items-center justify-between gap-2 text-[11px]"
                >
                  <div className="min-w-0">
                    <div className="font-mono font-semibold text-[var(--text-primary)] truncate">{ev.msg_id}</div>
                    <div className="text-[var(--text-muted)] truncate">{ev.account_number} · {ev.counterparty}</div>
                  </div>
                  <span
                    className={`font-mono font-semibold shrink-0 num ${
                      ev.credit_debit === 'CRDT' ? 'text-[var(--state-pass)]' : 'text-[var(--state-block)]'
                    }`}
                  >
                    {ev.credit_debit === 'CRDT' ? '+' : '-'}{formatUSD(ev.amount_usd, true)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ResponsiveDrawer>
  )
}
