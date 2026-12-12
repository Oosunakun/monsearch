// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { onRequest } from '../../functions/api/consent-region'

function request(country: unknown, init?: RequestInit, query = '') {
  return Object.assign(new Request('https://example.test/api/consent-region' + query, init), {
    cf: { country },
  })
}

describe('consent region function', () => {
  it.each([
    ['JP', 'jp'], ['US', 'non_jp'], ['TW', 'non_jp'], ['AQ', 'non_jp'],
    ['XX', 'unknown'], ['T1', 'unknown'], ['ZZ', 'unknown'], ['jp', 'unknown'],
    [null, 'unknown'], [undefined, 'unknown'], [100, 'unknown'],
  ])('maps %s to %s without returning the country', async (country, expected) => {
    const result = onRequest({ request: request(country) })
    expect(result.status).toBe(200)
    expect(result.headers.get('cache-control')).toBe('no-store')
    expect(result.headers.get('content-type')).toBe('application/json; charset=utf-8')
    expect(await result.json()).toEqual({ region: expected })
  })

  it('does not use cookies or a client region header', async () => {
    const result = onRequest({ request: new Request('https://example.test/api/consent-region', {
      headers: { cookie: 'country=JP', 'cf-ipcountry': 'JP' },
    }) })
    expect(await result.json()).toEqual({ region: 'unknown' })
  })

  it('rejects a query without reflecting it and only accepts GET', async () => {
    const query = onRequest({ request: request('JP', undefined, '?search=private') })
    expect(query.status).toBe(400)
    expect(query.headers.get('cache-control')).toBe('no-store')
    expect(await query.text()).not.toContain('private')
    const post = onRequest({ request: request('JP', { method: 'POST' }) })
    expect(post.status).toBe(405)
    expect(post.headers.get('allow')).toBe('GET')
    expect(post.headers.get('cache-control')).toBe('no-store')
  })
})
