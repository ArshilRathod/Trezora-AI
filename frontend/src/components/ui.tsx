import React from 'react'
import { statusColorClass } from '../utils/format'

export const TrezoraLogo: React.FC<{ size?: number }> = ({ size = 28 }) => (
  <svg width={size} height={size} viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0">
    <rect width="36" height="36" rx="9" fill="#1D4ED8" />
    <path d="M9 12H27M18 12V25" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
    <path d="M10.5 22L15 17.5L21 20.5L25.5 15.5" stroke="#6EE7B7" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="25.5" cy="15.5" r="2.2" fill="#6EE7B7" />
  </svg>
)

export const Badge: React.FC<{ label: string; status?: string; className?: string }> = ({
  label,
  status,
  className = '',
}) => (
  <span
    className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border uppercase tracking-wide ${statusColorClass(
      status || label
    )} ${className}`}
  >
    {label}
  </span>
)

export const Card: React.FC<{
  children: React.ReactNode
  className?: string
  title?: string
  subtitle?: string
  action?: React.ReactNode
}> = ({ children, className = '', title, subtitle, action }) => (
  <div className={`bg-surface border border-line rounded-xl shadow-card print-card ${className}`}>
    {(title || action) && (
      <div className="flex items-start justify-between gap-4 px-5 py-3.5 border-b border-line">
        <div>
          {title && <h3 className="text-sm font-semibold text-ink">{title}</h3>}
          {subtitle && <p className="text-xs text-ink-muted mt-0.5">{subtitle}</p>}
        </div>
        {action}
      </div>
    )}
    <div className="p-5">{children}</div>
  </div>
)

export const MetricCard: React.FC<{
  label: string
  value: string
  subtext?: string
  icon?: React.ReactNode
  tone?: 'default' | 'teal' | 'amber' | 'rose' | 'emerald'
}> = ({ label, value, subtext, icon, tone = 'default' }) => {
  const toneBorder = {
    default: 'border-line',
    teal: 'border-blue-500/35',
    amber: 'border-amber-500/35',
    rose: 'border-rose-500/40',
    emerald: 'border-emerald-500/35',
  }[tone]
  const valueTone = {
    default: 'text-ink',
    teal: 'text-brand',
    amber: 'text-amber-600 dark:text-amber-300',
    rose: 'text-rose-600 dark:text-rose-300',
    emerald: 'text-emerald-600 dark:text-emerald-300',
  }[tone]

  return (
    <div className={`bg-surface border ${toneBorder} rounded-xl shadow-card p-4 flex flex-col justify-between gap-2`}>
      <div className="flex items-center justify-between text-xs text-ink-muted font-medium">
        <span>{label}</span>
        {icon && <span className="text-ink-muted/70">{icon}</span>}
      </div>
      <div className={`text-xl font-semibold font-mono tabular-nums tracking-tight ${valueTone}`}>{value}</div>
      {subtext && <div className="text-[11px] text-ink-muted leading-tight">{subtext}</div>}
    </div>
  )
}

export const SyntheticBanner: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <div
    className={`flex items-center gap-2 border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200 rounded-lg ${
      compact ? 'px-3 py-1.5 text-[11px]' : 'px-3.5 py-2 text-xs'
    }`}
  >
    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" />
    <span>
      <strong>Synthetic Demonstration Data</strong> — Illustrative fixtures only. Zero live bank transfers or FX trades are executed.
    </span>
  </div>
)

export const LoadingState: React.FC<{ label?: string }> = ({ label = 'Loading treasury intelligence...' }) => (
  <div className="flex items-center justify-center py-16 text-sm text-ink-muted gap-3">
    <div className="w-4 h-4 rounded-full border-2 border-brand/25 border-t-brand animate-spin" />
    <span>{label}</span>
  </div>
)

export const ErrorState: React.FC<{ message: string; onRetry?: () => void }> = ({ message, onRetry }) => (
  <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-5 text-sm text-rose-700 dark:text-rose-200 flex items-center justify-between gap-4">
    <span>{message}</span>
    {onRetry && (
      <button
        onClick={onRetry}
        className="px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-xs font-medium transition-colors"
      >
        Retry
      </button>
    )}
  </div>
)
