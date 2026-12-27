import React, { useEffect, useRef, useState } from 'react'
import { HelpCircle, X } from 'lucide-react'
import { statusColorClass } from '../utils/format'

export const TrezoraLogo: React.FC<{ size?: number }> = ({ size = 28 }) => (
  <svg width={size} height={size} viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0">
    <rect width="36" height="36" rx="9" fill="var(--accent)" />
    <path d="M9 12H27M18 12V25" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" />
    <path d="M10.5 22L15 17.5L21 20.5L25.5 15.5" stroke="#6EE7B7" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="25.5" cy="15.5" r="2.2" fill="#6EE7B7" />
  </svg>
)

/* ---------- New Institutional Low-Text Primitives ---------- */

export const StatusPill: React.FC<{
  variant: 'pass' | 'warn' | 'block' | 'info' | 'neutral'
  label: string
  dot?: boolean
  size?: 'sm' | 'md'
  className?: string
}> = ({ variant, label, dot = false, size = 'sm', className = '' }) => {
  const styles: Record<typeof variant, string> = {
    pass: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/25',
    warn: 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/25',
    block: 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/25',
    info: 'bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/25',
    neutral: 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
  }
  const dotColors: Record<typeof variant, string> = {
    pass: 'bg-[var(--state-pass)]',
    warn: 'bg-[var(--state-warn)]',
    block: 'bg-[var(--state-block)]',
    info: 'bg-[var(--accent)]',
    neutral: 'bg-[var(--text-muted)]',
  }
  const sizing = size === 'md' ? 'px-2.5 py-1 text-[11px]' : 'px-2 py-0.5 text-[11px]'

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border font-medium whitespace-nowrap leading-none tracking-tight ${styles[variant]} ${sizing} ${className}`}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotColors[variant]}`} />}
      <span>{label}</span>
    </span>
  )
}

export const InfoTooltip: React.FC<{ content: string; className?: string }> = ({ content, className = '' }) => {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    document.addEventListener('touchstart', handleOutside)
    document.addEventListener('keydown', handleEsc)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      document.removeEventListener('touchstart', handleOutside)
      document.removeEventListener('keydown', handleEsc)
    }
  }, [open])

  return (
    <div
      ref={containerRef}
      className={`relative inline-flex items-center ${className}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          setOpen((v) => !v)
        }}
        aria-label="More information"
        className="w-5 h-5 inline-flex items-center justify-center rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors focus:outline-none"
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>
      {open && (
        <div
          role="tooltip"
          className="absolute right-0 sm:left-1/2 sm:-translate-x-1/2 sm:right-auto top-full mt-1.5 z-50 w-64 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2 text-[11px] leading-relaxed text-[var(--text-secondary)] shadow-lg"
        >
          {content}
        </div>
      )}
    </div>
  )
}

export const KpiTile: React.FC<{
  label: string
  value: string
  delta?: string
  deltaTone?: 'pass' | 'warn' | 'block' | 'neutral'
  tooltip?: string
  onClick?: () => void
  className?: string
}> = ({ label, value, delta, deltaTone = 'neutral', tooltip, onClick, className = '' }) => {
  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                onClick()
              }
            }
          : undefined
      }
      className={`w-full text-left bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-card rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-2.5 transition-all ${
        onClick ? 'hover:border-[var(--border-strong)] hover:-translate-y-px cursor-pointer' : ''
      } ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] truncate">
          {label}
        </span>
        {tooltip && (
          <span onClick={(e) => e.stopPropagation()}>
            <InfoTooltip content={tooltip} />
          </span>
        )}
      </div>
      <div className="num font-mono font-bold text-2xl sm:text-[28px] tracking-tight text-[var(--text-primary)] leading-none">
        {value}
      </div>
      {delta && (
        <div className="pt-0.5">
          <StatusPill variant={deltaTone} label={delta} size="sm" />
        </div>
      )}
    </div>
  )
}

export interface SmoothSliderProps {
  label: string
  value: number
  min: number
  max: number
  step: number
  formattedValue: string
  minLabel?: string
  maxLabel?: string
  onChange: (value: number) => void
  onCommit?: (value: number) => void
  disabled?: boolean
  accentColor?: string
  glowColor?: string
  valueClassName?: string
  actionSlot?: React.ReactNode
  ariaLabel?: string
  className?: string
}

export const SmoothSlider: React.FC<SmoothSliderProps> = ({
  label,
  value,
  min,
  max,
  step,
  formattedValue,
  minLabel,
  maxLabel,
  onChange,
  onCommit,
  disabled = false,
  accentColor,
  glowColor,
  valueClassName = 'text-[var(--text-primary)]',
  actionSlot,
  ariaLabel,
  className = '',
}) => {
  const safeSpan = Math.max(1e-9, max - min)
  const clamped = Math.min(max, Math.max(min, value))
  const pct = ((clamped - min) / safeSpan) * 100
  const fillColor = accentColor || 'var(--accent)'

  const sliderVars = {
    '--slider-accent': fillColor,
    '--slider-glow': glowColor || 'rgba(29, 78, 216, 0.18)',
  } as React.CSSProperties

  return (
    <div
      className={`select-none ${className}`}
      style={{ touchAction: 'pan-y' }}
    >
      <div className="flex items-center justify-between gap-2 text-xs mb-0.5">
        <span className="font-medium text-[var(--text-secondary)] truncate">{label}</span>
        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`num font-mono font-semibold tabular-nums whitespace-nowrap px-1.5 py-0.5 rounded bg-[var(--bg-subtle)] border border-[var(--border-subtle)] text-[11px] leading-tight ${valueClassName}`}
          >
            {formattedValue}
          </span>
          {actionSlot}
        </div>
      </div>

      <div className="relative flex items-center h-9 md:h-9">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 h-1.5 rounded-full bg-[var(--border-subtle)] overflow-hidden pointer-events-none"
        >
          <div
            className="h-full rounded-full"
            style={{ width: `${pct}%`, backgroundColor: fillColor }}
          />
        </div>
        <input
          type="range"
          aria-label={ariaLabel || label}
          min={min}
          max={max}
          step={step}
          value={clamped}
          disabled={disabled}
          style={sliderVars}
          className="smooth-slider"
          onChange={(e) => onChange(Number(e.target.value))}
          onPointerUp={(e) => onCommit?.(Number((e.target as HTMLInputElement).value))}
          onTouchEnd={(e) => onCommit?.(Number((e.target as HTMLInputElement).value))}
          onKeyUp={(e) => {
            if (
              e.key === 'ArrowLeft' ||
              e.key === 'ArrowRight' ||
              e.key === 'ArrowUp' ||
              e.key === 'ArrowDown' ||
              e.key === 'Home' ||
              e.key === 'End'
            ) {
              onCommit?.(Number((e.target as HTMLInputElement).value))
            }
          }}
        />
      </div>

      {(minLabel || maxLabel) && (
        <div className="flex items-center justify-between text-[10px] font-mono text-[var(--text-muted)] -mt-1 tabular-nums">
          <span>{minLabel || ''}</span>
          <span>{maxLabel || ''}</span>
        </div>
      )}
    </div>
  )
}

export const ExecutiveBanner: React.FC<{
  eyebrow: string
  label: string
  heroValue: string
  chips?: Array<{ label: string; tone?: 'pass' | 'warn' | 'info' | 'neutral' }>
  action?: React.ReactNode
  secondarySlot?: React.ReactNode
  className?: string
}> = ({ eyebrow, label, heroValue, chips = [], action, secondarySlot, className = '' }) => {
  const chipCls = {
    pass: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:border-[#34D399]/35 dark:bg-[#10B981]/15 dark:text-[#A7F3D0]',
    warn: 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:border-[#FBBF24]/35 dark:bg-[#F59E0B]/15 dark:text-[#FDE68A]',
    info: 'border-blue-500/25 bg-blue-500/10 text-blue-700 dark:border-[#60A5FA]/35 dark:bg-[#3B82F6]/20 dark:text-[#BFDBFE]',
    neutral: 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] dark:border-white/15 dark:bg-white/10 dark:text-white/85',
  }
  return (
    <div
      className={`relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-gradient-to-br from-[var(--bg-surface)] via-[var(--bg-surface)] to-blue-50/70 dark:from-[var(--bg-navy)] dark:via-[var(--bg-navy)] dark:to-[var(--bg-navy)] dark:border-white/10 px-5 py-4 sm:px-6 sm:py-5 shadow-card ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-20 -right-16 w-72 h-72 rounded-full bg-blue-500/10 dark:bg-blue-500/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 left-1/3 w-64 h-64 rounded-full bg-blue-400/10 blur-3xl"
      />
      <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-2 min-w-0">
          <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--accent)] dark:text-[#93C5FD]">
            {eyebrow}
          </div>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-xs sm:text-sm font-medium text-[var(--text-secondary)] dark:text-white/75">{label}</span>
            <span className="num font-mono font-bold text-2xl sm:text-[32px] tracking-tight text-[var(--text-primary)] dark:text-white leading-none">
              {heroValue}
            </span>
          </div>
          {chips.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {chips.map((c) => (
                <span
                  key={c.label}
                  className={`inline-flex items-center px-2.5 py-1 rounded-md border text-[11px] font-medium whitespace-nowrap leading-none ${
                    chipCls[c.tone || 'neutral']
                  }`}
                >
                  {c.label}
                </span>
              ))}
            </div>
          )}
        </div>
        {(secondarySlot || action) && (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            {secondarySlot}
            {action}
          </div>
        )}
      </div>
    </div>
  )
}

export const SegmentedTabs: React.FC<{
  tabs: { id: string; label: string; badge?: string | number }[]
  activeTab: string
  onChange: (id: string) => void
  rightSlot?: React.ReactNode
  className?: string
}> = ({ tabs, activeTab, onChange, rightSlot, className = '' }) => (
  <div className={`flex flex-wrap items-center justify-between gap-3 ${className}`}>
    <div className="max-w-full overflow-x-auto no-scrollbar">
      <div className="inline-flex flex-nowrap items-center gap-1 p-1 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-subtle)]">
        {tabs.map((tab) => {
          const active = tab.id === activeTab
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                active
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] shadow-card'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
              }`}
            >
              <span>{tab.label}</span>
              {tab.badge !== undefined && tab.badge !== '' && (
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono leading-none ${
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--brand-ink)]'
                      : 'bg-[var(--bg-surface)] text-[var(--text-muted)]'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          )
        })}
      </div>
    </div>
    {rightSlot && <div className="flex items-center gap-2 shrink-0">{rightSlot}</div>}
  </div>
)

export const ResponsiveDrawer: React.FC<{
  open: boolean
  onClose: () => void
  title: string
  subtitle?: string
  children: React.ReactNode
  footer?: React.ReactNode
}> = ({ open, onClose, title, subtitle, children, footer }) => {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    document.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prevOverflow
      document.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-stretch md:justify-end" role="dialog" aria-modal="true" aria-label={title}>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/45 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />

      {/* Desktop Right Slide-Over (>= md) & Mobile Bottom Sheet (< md) */}
      <div className="relative z-10 w-full max-h-[85vh] rounded-t-2xl border-t md:max-w-[480px] md:h-full md:max-h-none md:rounded-none md:border-t-0 md:border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] flex flex-col shadow-2xl overflow-hidden">
        {/* Mobile Drag Handle */}
        <div className="md:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1 rounded-full bg-[var(--border-strong)]" />
        </div>

        {/* Header */}
        <div className="px-4 py-3 sm:px-5 border-b border-[var(--border-subtle)] flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-sm sm:text-base font-semibold text-[var(--text-primary)] truncate">
              {title}
            </h2>
            {subtitle && (
              <p className="text-[11px] text-[var(--text-muted)] mt-0.5 truncate">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="min-w-[44px] min-h-[44px] -my-2 -mr-2 inline-flex items-center justify-center rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-subtle)] transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5">{children}</div>

        {/* Sticky Footer */}
        {footer && (
          <div className="px-4 py-3 sm:px-5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] shrink-0 safe-bottom">
            {footer}
          </div>
        )}
      </div>
    </div>
  )
}

export const SectionCard: React.FC<{
  title?: string
  badge?: React.ReactNode
  action?: React.ReactNode
  noPadding?: boolean
  children: React.ReactNode
  className?: string
  bodyClassName?: string
}> = ({ title, badge, action, noPadding = false, children, className = '', bodyClassName = '' }) => (
  <section
    className={`bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-card rounded-xl overflow-hidden flex flex-col ${className}`}
  >
    {(title || badge || action) && (
      <div className="px-4 py-3 sm:px-5 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          {title && (
            <h3 className="font-display text-sm sm:text-[15px] font-semibold text-[var(--text-primary)] truncate">
              {title}
            </h3>
          )}
          {badge}
        </div>
        {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
      </div>
    )}
    <div className={`${noPadding ? 'flex-1 flex flex-col' : 'p-4 sm:p-5 flex-1 flex flex-col'} ${bodyClassName}`}>
      {children}
    </div>
  </section>
)

export const DataTableWrapper: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => (
  <div className={`overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0 ${className}`}>{children}</div>
)

/* ---------- Preserved Existing Exports (Backward Compatibility) ---------- */

export const Badge: React.FC<{ label: string; status?: string; className?: string }> = ({
  label,
  status,
  className = '',
}) => (
  <span
    className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-semibold border uppercase tracking-wide whitespace-nowrap ${statusColorClass(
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
  <div className={`bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-xl print-card ${className}`}>
    {(title || action) && (
      <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 sm:px-5 border-b border-[var(--border-subtle)]">
        <div className="min-w-0">
          {title && <h3 className="font-display text-sm font-semibold text-[var(--text-primary)]">{title}</h3>}
          {subtitle && <p className="text-xs text-[var(--text-muted)] mt-0.5">{subtitle}</p>}
        </div>
        {action}
      </div>
    )}
    <div className="p-4 sm:p-5">{children}</div>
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
    default: 'border-[var(--border-subtle)]',
    teal: 'border-indigo-500/30',
    amber: 'border-amber-500/35',
    rose: 'border-rose-500/40',
    emerald: 'border-emerald-500/35',
  }[tone]
  const valueTone = {
    default: 'text-[var(--text-primary)]',
    teal: 'text-[var(--accent)]',
    amber: 'text-amber-600 dark:text-amber-300',
    rose: 'text-rose-600 dark:text-rose-300',
    emerald: 'text-emerald-600 dark:text-emerald-300',
  }[tone]

  return (
    <div className={`bg-[var(--bg-surface)] border ${toneBorder} rounded-xl p-3.5 sm:p-4 flex flex-col justify-between gap-2 min-w-0`}>
      <div className="flex items-start justify-between gap-1.5 text-[10px] sm:text-[11px] uppercase tracking-wide text-[var(--text-muted)] font-medium leading-tight">
        <span className="min-w-0">{label}</span>
        {icon && <span className="text-[var(--text-muted)] shrink-0">{icon}</span>}
      </div>
      <div className={`num text-lg sm:text-xl font-semibold font-mono tracking-tight ${valueTone}`}>{value}</div>
      {subtext && <div className="text-[11px] text-[var(--text-muted)] leading-tight">{subtext}</div>}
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
  <div className="flex items-center justify-center py-16 text-sm text-[var(--text-muted)] gap-3">
    <div className="w-4 h-4 rounded-full border-2 border-indigo-500/25 border-t-[var(--accent)] animate-spin" />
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
