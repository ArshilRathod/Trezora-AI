import crypto from 'node:crypto'

const PBKDF2_ITERATIONS = 100_000
const TOKEN_TTL_SECONDS = (Number(process.env.ACCESS_TOKEN_EXPIRE_MINUTES) || 60 * 12) * 60
// Deterministic fallback secret so serverless instances (e.g. Vercel cold starts)
// validate demo JWTs consistently even when SECRET_KEY is not configured.
const DEMO_FALLBACK_SECRET = crypto
  .createHash('sha256')
  .update(`trezora-demo-jwt:${process.env.DEMO_SEED || '20260401'}`)
  .digest('hex')

function getSecretKey(): string {
  return process.env.SECRET_KEY || DEMO_FALLBACK_SECRET
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex')
  const dk = crypto.pbkdf2Sync(password, salt, PBKDF2_ITERATIONS, 32, 'sha256')
  return `pbkdf2_sha256$${PBKDF2_ITERATIONS}$${salt}$${dk.toString('hex')}`
}

export function verifyPassword(plainPassword: string, hashedPassword: string): boolean {
  try {
    const parts = hashedPassword.split('$')
    if (parts.length !== 4 || parts[0] !== 'pbkdf2_sha256') return false
    const iterations = Number(parts[1])
    const salt = parts[2]
    const storedHex = parts[3]
    const dk = crypto.pbkdf2Sync(plainPassword, salt, iterations, 32, 'sha256')
    const a = Buffer.from(dk.toString('hex'), 'hex')
    const b = Buffer.from(storedHex, 'hex')
    if (a.length !== b.length) return false
    return crypto.timingSafeEqual(a, b)
  } catch {
    return false
  }
}

function base64urlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
}

function base64urlDecode(input: string): string {
  const padded = input + '='.repeat((4 - (input.length % 4)) % 4)
  return Buffer.from(padded.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')
}

export interface TokenPayload {
  sub: string
  role: string
  email: string
  exp: number
}

export function createAccessToken(data: { sub: string; role: string; email: string }): string {
  const header = base64urlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const payload = base64urlEncode(
    JSON.stringify({
      sub: data.sub,
      role: data.role,
      email: data.email,
      exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS,
    })
  )
  const signature = base64urlEncode(
    crypto.createHmac('sha256', getSecretKey()).update(`${header}.${payload}`).digest()
  )
  return `${header}.${payload}.${signature}`
}

export function decodeAccessToken(token: string): TokenPayload | null {
  try {
    const parts = token.split('.')
    if (parts.length !== 3) return null
    const [header, payload, sig] = parts
    const expected = base64urlEncode(
      crypto.createHmac('sha256', getSecretKey()).update(`${header}.${payload}`).digest()
    )
    const a = Buffer.from(sig)
    const b = Buffer.from(expected)
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null
    const decoded = JSON.parse(base64urlDecode(payload)) as TokenPayload
    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) return null
    return decoded
  } catch {
    return null
  }
}

export const ROLE_PERMISSIONS: Record<string, Set<string>> = {
  administrator: new Set(['*']),
  treasury_manager: new Set([
    'read',
    'investigate',
    'optimize',
    'simulate',
    'submit_approval',
    'approve_low',
    'export_reports',
    'reset_demo',
  ]),
  treasury_analyst: new Set([
    'read',
    'investigate',
    'optimize',
    'simulate',
    'submit_approval',
    'export_reports',
  ]),
  approver: new Set(['read', 'approve', 'reject', 'export_reports']),
  viewer: new Set(['read', 'export_reports']),
}

export function hasPermission(role: string, permission: string): boolean {
  const perms = ROLE_PERMISSIONS[role.toLowerCase()]
  if (!perms) return false
  return perms.has('*') || perms.has(permission)
}
