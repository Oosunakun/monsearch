import type { AnalyticsClient, AnalyticsTransport, PageContext, SearchMode } from '~~/app/types/analytics'
import { analyticsUrl, externalReferrer, pageContext } from './pageContext'

interface Navigation {
  path: string
  mode: SearchMode
  generation: number | undefined
}

export function createSearchTracking(
  transport: AnalyticsTransport, origin: string, referrer: string, permission: () => number | undefined = () => 0,
) {
  let sequence = 0
  let pending: { token: number, target: string, mode: SearchMode, generation: number } | undefined
  let visit: (Navigation & { sent: boolean, context: PageContext, request?: { id: number } }) | undefined
  let previous = externalReferrer(referrer)
  // Analyticsの例外はrouter・検索へ伝播させない。
  const safely = (action: () => void) => { try { action() } catch { /* 計測のみを破棄 */ } }
  function commit(navigation: Navigation) {
    const generation = permission()
    if (generation === undefined || (navigation.generation !== undefined && navigation.generation !== generation)) return
    // 未許可で開始した遷移が許可後に確定した場合も、確定した画面のPVは送る。
    // 旧世代の検索操作は復元せず、同意後の訪問に現在の世代を記録する。
    const context = pageContext(navigation.path, origin, previous)
    visit = { ...navigation, generation, sent: false, context }
    safely(() => { transport.context(context); transport.event('page_view', { ...context }) })
    previous = analyticsUrl(navigation.path, origin, 420).location
  }

  return {
    submit(mode: 'quick' | 'advanced', target: string) {
      const token = ++sequence
      const generation = permission()
      if (generation === undefined) return token
      pending = { token, target, mode, generation }
      safely(() => transport.event('search_submit', { ...pageContext(target, origin, previous), search_mode: mode }))
      return token
    },
    finishSubmit(token: number) { if (pending?.token === token) pending = undefined },
    begin(path: string, history: boolean): Navigation {
      const generation = permission()
      const matches = pending?.target === path && pending.generation === generation
      const mode = history ? 'history' : matches ? pending!.mode : visit ? 'other' : 'direct'
      // 古いnavigationのguardが遅れても、新しい別URLのintentを破棄しない。
      if (history || matches) pending = undefined
      return { path, mode, generation }
    },
    commit,
    initial(path: string) {
      if (!visit) commit({ path, mode: 'direct', generation: permission() })
    },
    startResults(path: string, requestId: number) {
      const current = visit
      if (!current || current.sent || current.path !== path || path.split(/[?#]/)[0] !== '/cards'
        || current.generation !== permission()) return
      const request = { id: requestId }
      current.request = request
      return (count: number) => {
        if (visit !== current || current.request !== request || current.sent || current.generation !== permission()
          || !Number.isFinite(count) || count < 0) return
        current.sent = true
        safely(() => transport.event('search_results', {
          ...current.context, search_mode: current.mode, result_count: count, zero_results: count === 0 ? 1 : 0,
        }))
      }
    },
  }
}

export const noopAnalytics: AnalyticsClient = {
  submit: () => 0, finishSubmit: () => {}, startResults: () => undefined,
}
