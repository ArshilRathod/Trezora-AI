export function formatUSD(val: number | null | undefined, compact = false): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—'
  if (compact) {
    const abs = Math.abs(val)
    const sign = val < 0 ? '-' : ''
    if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(2)}M`
    if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(1)}K`
    return `${sign}$${abs.toFixed(0)}`
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(val)
}

export function formatMoney(val: number | null | undefined, currency = 'USD', digits = 2): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—'
  return `${currency} ${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(val)}`
}

export function formatPct(val: number | null | undefined, decimals = 2): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—'
  return `${val >= 0 ? '' : ''}${val.toFixed(decimals)}%`
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleString('en-US', {
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

export function statusColorClass(status: string | null | undefined): string {
  const s = (status || '').toLowerCase()
  if (['healthy', 'optimal', 'pass', 'verified', 'approved', 'completed', 'success'].includes(s)) {
    return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
  }
  if (['warning', 'watch', 'warn', 'review_required', 'pending', 'awaiting_approval', 'feasible', 'medium'].includes(s)) {
    return 'bg-amber-500/15 text-amber-300 border-amber-500/30'
  }
  if (['critical', 'fail', 'block', 'rejected', 'failed', 'error', 'infeasible', 'high'].includes(s) || s.startsWith('infeasible')) {
    return 'bg-rose-500/15 text-rose-300 border-rose-500/30'
  }
  return 'bg-slate-700/40 text-slate-300 border-slate-600/40'
}
