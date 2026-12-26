import { GoogleGenAI } from '@google/genai'

const DEFAULT_GEMINI_MODEL = 'gemini-3.6-flash'
const DEFAULT_TIMEOUT_MS = 6000
const FALLBACK_COOLDOWN_MS = 60_000

let cachedApiKey: string | null = null
let cachedClient: GoogleGenAI | null = null
let lastFailureAt: number | null = null
let lastFailureReason: string | null = null

export interface LlmRuntimeStatus {
  available: boolean
  mode: 'live_gemini' | 'deterministic_fallback'
  model: string | null
  provider: 'gemini' | 'deterministic'
  detail: string
}

function getApiKey(): string | null {
  const key = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim()
  return key.length > 0 ? key : null
}

function getModelName(): string {
  const raw = (process.env.GEMINI_MODEL || '').trim()
  return raw.length > 0 ? raw : DEFAULT_GEMINI_MODEL
}

function getTimeoutMs(): number {
  const secs = Number(process.env.LLM_TIMEOUT_SECONDS)
  if (Number.isFinite(secs) && secs > 0 && secs <= 30) {
    return Math.round(secs * 1000)
  }
  return DEFAULT_TIMEOUT_MS
}

function getClient(apiKey: string): GoogleGenAI {
  if (!cachedClient || cachedApiKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
      },
    })
    cachedApiKey = apiKey
  }
  return cachedClient
}

function markFailure(err: unknown) {
  lastFailureAt = Date.now()
  if (err && typeof err === 'object' && 'statusCode' in err && typeof (err as { statusCode?: unknown }).statusCode === 'number') {
    lastFailureReason = `HTTP ${(err as { statusCode: number }).statusCode}`
    return
  }
  if (err instanceof Error) {
    const raw = (err.message || 'request failed').replace(/\{[\s\S]*\}$/, '').trim().replace(/:$/, '')
    const msg = raw.length > 0 ? raw : 'request failed'
    lastFailureReason = msg.length > 70 ? `${msg.slice(0, 67)}...` : msg
  } else {
    lastFailureReason = 'request failed'
  }
}

function markSuccess() {
  lastFailureAt = null
  lastFailureReason = null
}

export function getGeminiRuntimeStatus(): LlmRuntimeStatus {
  const apiKey = getApiKey()
  const model = getModelName()

  if (!apiKey) {
    return {
      available: false,
      mode: 'deterministic_fallback',
      model: null,
      provider: 'deterministic',
      detail: 'deterministic_fallback (offline-safe) — GEMINI_API_KEY not configured; all narratives generated deterministically.',
    }
  }

  if (lastFailureAt && Date.now() - lastFailureAt < FALLBACK_COOLDOWN_MS) {
    return {
      available: false,
      mode: 'deterministic_fallback',
      model,
      provider: 'deterministic',
      detail: `deterministic_fallback (offline-safe) — live Gemini temporarily unavailable (${lastFailureReason ?? 'timeout/error'}).`,
    }
  }

  return {
    available: true,
    mode: 'live_gemini',
    model,
    provider: 'gemini',
    detail: `live_gemini (${model}) — narrative polishing enabled; all math, allocations, and policy checks remain strictly deterministic.`,
  }
}

async function runGeminiInteraction(systemInstruction: string, prompt: string): Promise<{ text: string; model: string } | null> {
  const apiKey = getApiKey()
  if (!apiKey) return null

  const model = getModelName()
  const timeoutMs = getTimeoutMs()
  let timer: ReturnType<typeof setTimeout> | undefined

  try {
    const ai = getClient(apiKey)
    const callPromise = ai.interactions.create({
      model,
      system_instruction: systemInstruction,
      input: prompt,
      store: false,
    })

    const timeoutPromise = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error(`Gemini request timed out after ${timeoutMs}ms`))
      }, timeoutMs)
    })

    const interaction = await Promise.race([callPromise, timeoutPromise])
    const output = interaction.output_text?.trim()
    if (!output) {
      markFailure(new Error('empty model response'))
      return null
    }
    markSuccess()
    return { text: output, model }
  } catch (err) {
    markFailure(err)
    return null
  } finally {
    if (timer) clearTimeout(timer)
  }
}

const GROUNDED_TREASURY_SYSTEM_PROMPT = [
  'You are TREZORA AI, an institutional corporate treasury executive reporting assistant.',
  'STRICT RULES:',
  '1. NEVER perform new arithmetic, NEVER invent or round differently any dollar amount, percentage, date, bps rate, or FX value.',
  '2. NEVER modify funding allocations, hedge ratios, approval thresholds, policy statuses, or verification results.',
  '3. Cite ONLY the exact numbers, entity codes, policy codes (POL-* / REG-*), and facts present in the provided deterministic JSON.',
  '4. Always note briefly when data is synthetic demonstration data and never claim live bank execution.',
  '5. Write crisp, direct, CFO-grade prose (max 180 words). No fluff, no chatty filler.',
].join('\n')

/**
 * Optionally synthesizes a grounded executive Copilot answer strictly from
 * pre-computed deterministic tool outputs. Returns null on missing key,
 * error, or timeout (>6s) so callers seamlessly fall back to deterministic prose.
 */
export async function synthesizeCopilotAnswer(
  question: string,
  deterministicToolOutputs: Record<string, unknown>
): Promise<{ text: string; mode: 'live_gemini'; model: string } | null> {
  const prompt = [
    `User Question: ${question}`,
    '',
    'Deterministic Treasury Tool Outputs (source of truth — cite verbatim):',
    JSON.stringify(deterministicToolOutputs, null, 2),
    '',
    'Write a concise, grounded executive answer using concise bullets or short paragraphs citing only the provided numbers.',
  ].join('\n')

  const result = await runGeminiInteraction(GROUNDED_TREASURY_SYSTEM_PROMPT, prompt)
  if (!result) return null
  return { text: result.text, mode: 'live_gemini', model: result.model }
}

/**
 * Optionally polishes the CFO executive brief for the Reporting Agent in the
 * 9-agent pipeline while leaving all deterministic figures/tables untouched.
 * Returns null on missing key, error, or timeout (>6s).
 */
export async function generateExecutiveBrief(
  investigationPayload: Record<string, unknown>
): Promise<{ text: string; mode: 'live_gemini'; model: string } | null> {
  const prompt = [
    'Polish the following completed treasury investigation into a concise CFO Executive Brief (3-5 tight sentences).',
    'Include the root cause, any Policy Intercepted -> Re-Planned self-correction, the 100% FX-hedged recommendation and net savings vs bank-only, FX stress impact, and compliance/verification status.',
    'Do NOT alter any number, entity code, or policy code.',
    '',
    'Verified Deterministic Investigation Payload:',
    JSON.stringify(investigationPayload, null, 2),
  ].join('\n')

  const result = await runGeminiInteraction(GROUNDED_TREASURY_SYSTEM_PROMPT, prompt)
  if (!result) return null
  return { text: result.text, mode: 'live_gemini', model: result.model }
}
