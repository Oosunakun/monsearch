export const consentKey = 'monsearch_consent'
export const consentRevision = 1
export const purposes = ['analytics', 'calendar'] as const
export type Purpose = typeof purposes[number]

export interface ConsentRecord {
  categories: Purpose[]
  revision: number
  expirationTime: number
  consentId: string
  consentTimestamp: string
  lastConsentTimestamp: string
}

export type ConsentRead =
  | { kind: 'missing' | 'unreadable' | 'corrupt' }
  | { kind: 'expired' | 'outdated' | 'valid', record: ConsentRecord }

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isPurpose(value: unknown): value is Purpose {
  return value === 'analytics' || value === 'calendar'
}

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value))
}

export function readConsentRecord(readValue: () => string | null, now = Date.now()): ConsentRead {
  let raw: string | null
  try {
    raw = readValue()
  } catch {
    return { kind: 'unreadable' }
  }
  if (raw === null) return { kind: 'missing' }

  let value: unknown
  try {
    value = JSON.parse(raw)
  } catch {
    return { kind: 'corrupt' }
  }
  if (!isObject(value)) return { kind: 'corrupt' }

  const { categories, revision, expirationTime, consentId, consentTimestamp, lastConsentTimestamp, services, languageCode } = value
  if (!Array.isArray(categories) || !categories.every(isPurpose) || new Set(categories).size !== categories.length
    || typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0
    || typeof consentId !== 'string' || !consentId || !isTimestamp(consentTimestamp) || !isTimestamp(lastConsentTimestamp)
    || typeof expirationTime !== 'number' || !Number.isSafeInteger(expirationTime)
    || expirationTime <= Date.parse(lastConsentTimestamp)
    || !isObject(services) || typeof languageCode !== 'string' || !languageCode) {
    return { kind: 'corrupt' }
  }
  const record = { categories, revision, expirationTime, consentId, consentTimestamp, lastConsentTimestamp }
  if (now >= expirationTime) return { kind: 'expired', record }
  if (revision !== consentRevision) return { kind: 'outdated', record }
  return { kind: 'valid', record }
}

export function sameSelection(a: readonly Purpose[], b: readonly Purpose[]): boolean {
  return a.length === b.length && a.every(purpose => b.includes(purpose))
}
