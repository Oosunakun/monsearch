// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import { resolveConsentRegion } from './region-client'

const headers = { 'content-type': 'application/json', 'cache-control': 'private, no-store' }
const response = (body: unknown) => new Response(JSON.stringify(body), { headers })
afterEach(() => vi.useRealTimers())

describe('consent region client', () => {
  it.each(['jp', 'non_jp', 'unknown'])('reads %s from the fixed endpoint', async region => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(response({ region }))
    await expect(resolveConsentRegion(fetcher)).resolves.toBe(region)
    expect(fetcher).toHaveBeenCalledWith('/api/consent-region', expect.objectContaining({
      method: 'GET', cache: 'no-store', referrerPolicy: 'no-referrer',
      mode: 'same-origin', credentials: 'same-origin', redirect: 'error',
      signal: expect.any(AbortSignal),
    }))
  })

  it.each([302, 304, 404, 429, 503])('treats HTTP %s as unknown', async status => {
    await expect(resolveConsentRegion(async () => new Response(null, { status, headers }))).resolves.toBe('unknown')
  })

  it.each([null, [], {}, { region: 'JP' }, { region: 'jp', country: 'JP' }])('rejects an unexpected payload', async body => {
    await expect(resolveConsentRegion(async () => response(body))).resolves.toBe('unknown')
  })

  it('handles HTML fallback, malformed JSON, missing no-store and network errors', async () => {
    const invalid = [
      new Response('<html>', { headers: { 'content-type': 'text/html', 'cache-control': 'no-store' } }),
      new Response('broken JSON', { headers }),
      new Response('{"region":"jp"}', { headers: { 'content-type': 'application/json' } }),
    ]
    for (const result of invalid) {
      await expect(resolveConsentRegion(async () => result)).resolves.toBe('unknown')
    }
    await expect(resolveConsentRegion(async () => { throw new TypeError('offline') })).resolves.toBe('unknown')
  })

  it('bounds JSON decoding and aborts even when a response ignores cancellation', async () => {
    vi.useFakeTimers()
    let deliver: (body: unknown) => void = () => {}
    const late = response({ region: 'jp' })
    vi.spyOn(late, 'json').mockImplementation(() => new Promise(resolve => { deliver = resolve }))
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(late)
    const pending = resolveConsentRegion(fetcher)
    await vi.advanceTimersByTimeAsync(1500)
    await expect(pending).resolves.toBe('unknown')
    expect(fetcher.mock.calls[0]?.[1]?.signal?.aborted).toBe(true)
    deliver({ region: 'jp' })
    await expect(pending).resolves.toBe('unknown')
  })
})
