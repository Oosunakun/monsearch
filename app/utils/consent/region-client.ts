import { parseRegionResponse, type Region } from '../../../shared/consent/region'

const deadlineMs = 1500

export async function resolveConsentRegion(fetcher: typeof fetch = fetch): Promise<Region> {
  const abort = new AbortController()
  const deadline = performance.now() + deadlineMs
  let timer: ReturnType<typeof setTimeout> | undefined
  const fallback = new Promise<Region>(resolve => {
    timer = setTimeout(() => {
      abort.abort()
      resolve('unknown')
    }, deadlineMs)
  })
  const lookup = async (): Promise<Region> => {
    try {
      const response = await fetcher('/api/consent-region', {
        method: 'GET',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
        redirect: 'error',
        mode: 'same-origin',
        credentials: 'same-origin',
        signal: abort.signal,
      })
      const directives = response.headers.get('cache-control')?.toLowerCase().split(',').map(value => value.trim())
      const type = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase()
      if (response.status !== 200 || response.redirected || !directives?.includes('no-store') || type !== 'application/json') {
        return 'unknown'
      }
      const body: unknown = await response.json()
      return abort.signal.aborted || performance.now() >= deadline ? 'unknown' : parseRegionResponse(body)
    } catch {
      return 'unknown'
    }
  }
  try {
    return await Promise.race([fallback, lookup()])
  } finally {
    clearTimeout(timer)
  }
}
