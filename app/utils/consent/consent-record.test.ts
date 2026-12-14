// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { readConsentRecord } from './consent-record'

const start = Date.parse('2026-01-01T00:00:00.000Z')
const expirationTime = start + 182 * 86400000
const now = start + 100
const input = {
  categories: ['analytics'],
  revision: 1,
  expirationTime,
  consentTimestamp: new Date(start).toISOString(),
  lastConsentTimestamp: new Date(start).toISOString(),
  consentId: 'test',
  services: { analytics: [], calendar: [] },
  languageCode: 'en',
}
const read = (value: unknown, timestamp = now) => readConsentRecord(() => JSON.stringify(value), timestamp)

describe('consent record', () => {
  it('distinguishes absence, unreadable storage and malformed JSON', () => {
    expect(readConsentRecord(() => null, now).kind).toBe('missing')
    expect(readConsentRecord(() => { throw new Error('blocked') }, now).kind).toBe('unreadable')
    expect(readConsentRecord(() => '{', now).kind).toBe('corrupt')
  })

  it.each([[], ['analytics'], ['calendar'], ['analytics', 'calendar']].map(categories => ({ categories })))('accepts each purpose combination $categories', ({ categories }) => {
    expect(read({ ...input, categories })).toMatchObject({ kind: 'valid', record: { categories } })
  })

  it.each([
    { categories: ['analytics', 'analytics'] }, { categories: ['extra'] }, { categories: undefined },
    { consentId: '' }, { revision: '1' }, { lastConsentTimestamp: 'bad' },
    { expirationTime: expirationTime / 1000 }, { expirationTime: undefined }, { expirationTime: 0 },
  ])('treats a structurally unsafe record as corrupt', overlay => {
    expect(read({ ...input, ...overlay }).kind).toBe('corrupt')
  })

  it('uses one absolute timestamp, expiry equality, and one revision', () => {
    expect(read(input, expirationTime - 1).kind).toBe('valid')
    expect(read(input, expirationTime).kind).toBe('expired')
    expect(read({ ...input, revision: 0 }).kind).toBe('outdated')
  })
})
