import React, { useMemo, useState } from 'react'
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, UploadCloud } from 'lucide-react'
import { Card } from '../components/ui'
import { formatUSD } from '../utils/format'

interface ParsedRow {
  rowNum: number
  date: string
  description: string
  amount: number
  currency: string
  entity: string
  issues: string[]
}

const SAMPLE_CSV = `date,description,amount,currency,entity
2026-04-02,Customer Receivable - Apex Corp,1250000,USD,US
2026-04-03,Payroll Batch - US Operations,-480000,USD,US
2026-04-04,Supplier Payment - EuroParts,-320000,EUR,EU
2026-04-05,Customer Receivable - Apex Corp,1250000,USD,US
2026-04-06,Cloud Infrastructure Invoice,-45000,USD,US`

const INITIAL_ACCURACY = [
  { period: 'Week -4', forecast: 24800000, actual: 24650000 },
  { period: 'Week -3', forecast: 25100000, actual: 25320000 },
  { period: 'Week -2', forecast: 25600000, actual: 25410000 },
  { period: 'Week -1', forecast: 26000000, actual: 26080000 },
]

function parseCSV(text: string): { headers: string[]; rows: string[][] } {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  if (lines.length === 0) return { headers: [], rows: [] }
  const headers = lines[0].split(',').map((h) => h.trim())
  const rows = lines.slice(1).map((line) => line.split(',').map((c) => c.trim()))
  return { headers, rows }
}

export const DataIngestionPage: React.FC = () => {
  const [rawText, setRawText] = useState('')
  const [fileName, setFileName] = useState<string | null>(null)
  const [headers, setHeaders] = useState<string[]>([])
  const [rawRows, setRawRows] = useState<string[][]>([])
  const [mapping, setMapping] = useState({ date: 0, description: 1, amount: 2, currency: 3, entity: 4 })
  const [accuracyRows, setAccuracyRows] = useState(INITIAL_ACCURACY)

  const loadCSV = (text: string, name: string) => {
    const { headers: h, rows: r } = parseCSV(text)
    setRawText(text)
    setFileName(name)
    setHeaders(h)
    setRawRows(r)
    const findIdx = (keys: string[], fallback: number) => {
      const idx = h.findIndex((col) => keys.some((k) => col.toLowerCase().includes(k)))
      return idx >= 0 ? idx : fallback
    }
    setMapping({
      date: findIdx(['date'], 0),
      description: findIdx(['desc', 'memo', 'narration'], 1),
      amount: findIdx(['amount', 'value', 'amt'], 2),
      currency: findIdx(['curr', 'ccy'], 3),
      entity: findIdx(['entity', 'sub', 'company'], 4),
    })
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => loadCSV(String(reader.result || ''), file.name)
    reader.readAsText(file)
  }

  const downloadSample = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'trezora_sample_transactions.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const parsedRows = useMemo<ParsedRow[]>(() => {
    const seen = new Set<string>()
    return rawRows.map((cols, idx) => {
      const date = cols[mapping.date] || ''
      const description = cols[mapping.description] || ''
      const rawAmt = (cols[mapping.amount] || '').replace(/[$,\s]/g, '')
      const amount = Number(rawAmt)
      const currency = (cols[mapping.currency] || 'USD').toUpperCase()
      const entity = (cols[mapping.entity] || 'US').toUpperCase()
      const issues: string[] = []
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) issues.push('Invalid date (YYYY-MM-DD)')
      if (!rawAmt || Number.isNaN(amount)) issues.push('Invalid amount')
      const sig = `${date}|${description}|${rawAmt}|${currency}`
      if (seen.has(sig)) issues.push('Duplicate row')
      seen.add(sig)
      return { rowNum: idx + 1, date, description, amount: Number.isNaN(amount) ? 0 : amount, currency, entity, issues }
    })
  }, [rawRows, mapping])

  const summary = useMemo(() => {
    const valid = parsedRows.filter((r) => r.issues.length === 0)
    const invalid = parsedRows.length - valid.length
    const inflows = valid.filter((r) => r.amount > 0).reduce((s, r) => s + r.amount, 0)
    const outflows = valid.filter((r) => r.amount < 0).reduce((s, r) => s + r.amount, 0)
    return { total: parsedRows.length, valid: valid.length, invalid, inflows, outflows, net: inflows + outflows }
  }, [parsedRows])

  const accuracyStats = useMemo(() => {
    const n = accuracyRows.length
    if (n === 0) return { mae: 0, mape: 0, bias: 0 }
    const absErrs = accuracyRows.map((r) => Math.abs(r.actual - r.forecast))
    const pctErrs = accuracyRows.map((r) => (r.actual !== 0 ? Math.abs(r.actual - r.forecast) / Math.abs(r.actual) : 0))
    const biases = accuracyRows.map((r) => r.actual - r.forecast)
    return {
      mae: absErrs.reduce((a, b) => a + b, 0) / n,
      mape: (pctErrs.reduce((a, b) => a + b, 0) / n) * 100,
      bias: biases.reduce((a, b) => a + b, 0) / n,
    }
  }, [accuracyRows])

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-ink tracking-tight">Bank Data Import &amp; Forecast Accuracy</h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Client-side CSV validation &amp; duplicate detection. No live banking credentials required.
          </p>
        </div>
        <button
          onClick={downloadSample}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-line bg-surface hover:bg-surface-2 text-xs font-semibold text-ink transition-colors shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          Download Sample CSV
        </button>
      </div>

      {/* Upload & Mapping */}
      <Card
        title="1. CSV Statement Ingestion"
        subtitle="Upload a bank export to map columns, validate dates/amounts, and detect duplicates."
      >
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand hover:bg-brand-hover text-white text-xs font-semibold cursor-pointer transition-colors">
              <UploadCloud className="w-4 h-4" />
              Upload CSV File
              <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleFileChange} />
            </label>
            <button
              type="button"
              onClick={() => loadCSV(SAMPLE_CSV, 'sample_bank_export.csv')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-line bg-surface-2 hover:border-brand/50 text-xs font-medium text-ink transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4 text-brand" />
              Load Sample Export
            </button>
            {fileName && <span className="text-xs font-mono text-ink-muted">Loaded: {fileName}</span>}
          </div>

          {headers.length > 0 && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {(['date', 'description', 'amount', 'currency', 'entity'] as const).map((field) => (
                  <label key={field} className="text-[11px] font-medium text-ink-muted">
                    <span className="uppercase tracking-wider">{field}</span>
                    <select
                      value={mapping[field]}
                      onChange={(e) => setMapping((m) => ({ ...m, [field]: Number(e.target.value) }))}
                      className="mt-1 w-full rounded-lg border border-line bg-surface-2 px-2 py-1.5 text-xs text-ink"
                    >
                      {headers.map((h, i) => (
                        <option key={`${h}-${i}`} value={i}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-surface-2 border border-line">
                  <div className="text-ink-muted">Valid Rows</div>
                  <div className="text-base font-bold font-mono text-emerald-600 dark:text-emerald-400">{summary.valid} / {summary.total}</div>
                </div>
                <div className="p-3 rounded-xl bg-surface-2 border border-line">
                  <div className="text-ink-muted">Flagged Issues</div>
                  <div className="text-base font-bold font-mono text-amber-600 dark:text-amber-400">{summary.invalid}</div>
                </div>
                <div className="p-3 rounded-xl bg-surface-2 border border-line">
                  <div className="text-ink-muted">Valid Inflows</div>
                  <div className="text-base font-bold font-mono text-ink">{formatUSD(summary.inflows, true)}</div>
                </div>
                <div className="p-3 rounded-xl bg-surface-2 border border-line">
                  <div className="text-ink-muted">Valid Outflows</div>
                  <div className="text-base font-bold font-mono text-rose-600 dark:text-rose-400">{formatUSD(summary.outflows, true)}</div>
                </div>
              </div>

              <div className="overflow-x-auto border border-line rounded-xl">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-left text-ink-muted bg-surface-2 border-b border-line">
                      <th className="py-2 px-3 font-medium">#</th>
                      <th className="py-2 px-3 font-medium">Date</th>
                      <th className="py-2 px-3 font-medium">Description</th>
                      <th className="py-2 px-3 font-medium">Entity</th>
                      <th className="py-2 px-3 font-medium text-right">Amount</th>
                      <th className="py-2 px-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {parsedRows.map((row) => (
                      <tr key={row.rowNum} className="hover:bg-surface-2/60">
                        <td className="py-2 px-3 font-mono text-ink-muted">{row.rowNum}</td>
                        <td className="py-2 px-3 font-mono text-ink">{row.date}</td>
                        <td className="py-2 px-3 text-ink">{row.description}</td>
                        <td className="py-2 px-3 font-mono text-ink-muted">{row.entity}</td>
                        <td className={`py-2 px-3 text-right font-mono tabular-nums ${row.amount >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                          {row.currency} {row.amount.toLocaleString()}
                        </td>
                        <td className="py-2 px-3">
                          {row.issues.length === 0 ? (
                            <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Valid
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                              <AlertCircle className="w-3.5 h-3.5" /> {row.issues.join(', ')}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}

          {!rawText && (
            <div className="rounded-xl border border-dashed border-line p-6 text-center text-xs text-ink-muted">
              No file loaded yet. Click <strong>Load Sample Export</strong> to test validation &amp; duplicate detection instantly.
            </div>
          )}
        </div>
      </Card>

      {/* Forecast vs Actual Accuracy */}
      <Card
        title="2. Forecast vs Actual Accuracy (Synthetic Baseline)"
        subtitle="Transparent error metrics computed deterministically: MAE, MAPE, and Forecast Bias."
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-surface-2 border border-line">
              <div className="text-ink-muted">Mean Absolute Error (MAE)</div>
              <div className="text-base font-bold font-mono text-ink">{formatUSD(accuracyStats.mae, true)}</div>
            </div>
            <div className="p-3 rounded-xl bg-surface-2 border border-line">
              <div className="text-ink-muted">MAPE (%)</div>
              <div className="text-base font-bold font-mono text-brand">{accuracyStats.mape.toFixed(2)}%</div>
            </div>
            <div className="p-3 rounded-xl bg-surface-2 border border-line">
              <div className="text-ink-muted">Mean Bias (Actual − Forecast)</div>
              <div className="text-base font-bold font-mono text-ink">{formatUSD(accuracyStats.bias, true)}</div>
            </div>
          </div>

          <div className="overflow-x-auto border border-line rounded-xl">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-ink-muted bg-surface-2 border-b border-line">
                  <th className="py-2 px-3 font-medium">Period</th>
                  <th className="py-2 px-3 font-medium text-right">Forecast (USD)</th>
                  <th className="py-2 px-3 font-medium text-right">Actual (USD)</th>
                  <th className="py-2 px-3 font-medium text-right">Variance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {accuracyRows.map((row, idx) => {
                  const variance = row.actual - row.forecast
                  return (
                    <tr key={row.period}>
                      <td className="py-2 px-3 font-semibold text-ink">{row.period}</td>
                      <td className="py-2 px-3 text-right">
                        <input
                          type="number"
                          value={row.forecast}
                          onChange={(e) => {
                            const val = Number(e.target.value)
                            setAccuracyRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, forecast: Number.isNaN(val) ? 0 : val } : r))
                            )
                          }}
                          className="w-32 text-right font-mono rounded border border-line bg-surface-2 px-2 py-1 text-xs text-ink"
                        />
                      </td>
                      <td className="py-2 px-3 text-right">
                        <input
                          type="number"
                          value={row.actual}
                          onChange={(e) => {
                            const val = Number(e.target.value)
                            setAccuracyRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, actual: Number.isNaN(val) ? 0 : val } : r))
                            )
                          }}
                          className="w-32 text-right font-mono rounded border border-line bg-surface-2 px-2 py-1 text-xs text-ink"
                        />
                      </td>
                      <td className={`py-2 px-3 text-right font-mono tabular-nums ${variance >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                        {variance >= 0 ? '+' : ''}
                        {formatUSD(variance, true)}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </Card>
    </div>
  )
}
