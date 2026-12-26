import React, { useState } from 'react'
import { CheckSquare, Download, History } from 'lucide-react'
import { ApprovalsPage } from './ApprovalsPage'
import { AuditTrailPage } from './AuditTrailPage'
import { getSSEUrl } from '../services/api'

type GovernanceTab = 'approvals' | 'audit'

export const GovernancePage: React.FC<{ initialTab?: GovernanceTab }> = ({ initialTab = 'approvals' }) => {
  const [tab, setTab] = useState<GovernanceTab>(initialTab)

  const tabs: { id: GovernanceTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'approvals', label: 'Approvals', icon: CheckSquare },
    { id: 'audit', label: 'Audit Trail', icon: History },
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-line pb-3">
        <div>
          <h1 className="text-xl font-bold text-ink tracking-tight">Governance</h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Role-based human approvals and immutable audit log.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-xl border border-line bg-surface-2 p-1">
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
          <a
            href={getSSEUrl('/reports/export.csv?report_type=audit_trail')}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface hover:bg-surface-2 text-xs font-medium text-ink transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </a>
        </div>
      </div>

      {tab === 'approvals' ? <ApprovalsPage /> : <AuditTrailPage />}
    </div>
  )
}
