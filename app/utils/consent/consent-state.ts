import { shallowReadonly, shallowRef } from 'vue'
import type { RegionResolver, RegionState } from '../../../shared/consent/region'
import { purposes, sameSelection, type ConsentRead, type Purpose } from './consent-record'

type Fault = 'storage' | 'save' | 'cmp'

interface ConsentView {
  region: RegionState
  read: ConsentRead
  hydrated: boolean
  allowed: Readonly<Record<Purpose, boolean>>
  generation: Readonly<Record<Purpose, number>>
  held: boolean
  error: Fault | null
}

export function createConsentState(readRecord: () => ConsentRead) {
  let region: RegionState = 'pending'
  let lookup: Promise<void> | undefined
  let hydrated = false
  let cmpReady = false
  let verified: Purpose[] = []
  let held = false
  let readFault = false
  let saveFault = false
  let cmpFault = false
  let pendingAnalyticsWithdrawal = false
  const analyticsWithdrawal = shallowRef<{ confirmed: boolean }>()
  const refused = new Set<Purpose>()
  const view = shallowRef<ConsentView>({
    region, read: { kind: 'missing' }, hydrated, held, error: null,
    allowed: { analytics: false, calendar: false }, generation: { analytics: 0, calendar: 0 },
  })

  function commit(read: ConsentRead) {
    if (read.kind === 'corrupt' || read.kind === 'unreadable') readFault = true
    // 新しい保存値は許可を狭められる。CMPの確認前に別タブの新規許可を追加しない。
    verified = read.kind === 'valid' ? verified.filter(purpose => read.record.categories.includes(purpose)) : []
    const canEvaluate = hydrated && region !== 'pending' && !readFault && (region === 'jp' || cmpReady)
    const permits = (purpose: Purpose) => canEvaluate && !refused.has(purpose) && (
      read.kind === 'valid' ? read.record.categories.includes(purpose) && (region === 'jp' || verified.includes(purpose)) : region === 'jp'
    )
    const allowed = { analytics: permits('analytics'), calendar: permits('calendar') }
    const before = view.value
    const generation = {
      analytics: before.generation.analytics + Number(before.allowed.analytics !== allowed.analytics),
      calendar: before.generation.calendar + Number(before.allowed.calendar !== allowed.calendar),
    }
    view.value = { region, read, hydrated, allowed, generation, held,
      error: saveFault ? 'save' : readFault ? 'storage' : cmpFault ? 'cmp' : null }
  }

  function refresh(read = readRecord()) {
    commit(read)
  }

  // 新規通信の判定は休止したタイマーに依存しない。
  function canStart(purpose: Purpose) {
    refresh()
    return !held && view.value.allowed[purpose]
  }

  return {
    view: shallowReadonly(view),
    analyticsWithdrawal: shallowReadonly(analyticsWithdrawal),
    startRegion(resolve: RegionResolver) {
      lookup ??= (async () => {
        try {
          region = await resolve()
        } catch {
          region = 'unknown'
        }
        refresh()
      })()
      return lookup
    },
    finishHydration() {
      hydrated = true
      refresh()
    },
    setCmpReady(selection: readonly Purpose[] | null, failed = false, stored = readRecord()) {
      cmpReady = selection !== null
      cmpFault = failed
      verified = selection !== null && stored.kind === 'valid' && sameSelection(selection, stored.record.categories)
        ? stored.record.categories : []
      commit(stored)
    },
    holdStarts(value: boolean) {
      held = value
      refresh()
    },
    refresh,
    canStart,
    applySelection(
      before: readonly Purpose[], chosen: readonly Purpose[], firstChoice = false, recoveryConfirmed = false,
      effectiveBefore?: ConsentView['allowed'],
    ) {
      if (sameSelection(before, chosen) && !firstChoice && !(recoveryConfirmed && (readFault || saveFault))) return
      const previouslyAllowed = (purpose: Purpose) => effectiveBefore?.[purpose] ?? before.includes(purpose)
      const deniesAnalytics = !chosen.includes('analytics')
      if (deniesAnalytics && (previouslyAllowed('analytics') || before.includes('analytics'))) {
        pendingAnalyticsWithdrawal = true
      }
      // 初回選択ではCMP未選択と正常JPの既定許可が異なるため、実効許可を基準にする。
      // 先に変更対象を閉じ、旧許可の再読取りだけでは復旧させない。
      for (const purpose of purposes) {
        if (previouslyAllowed(purpose) !== chosen.includes(purpose)) refused.add(purpose)
      }
      commit(view.value.read)
      const stored = readRecord()
      const matches = stored.kind === 'valid' && sameSelection(stored.record.categories, chosen)
      if (matches) {
        readFault = false
        if (cmpReady) verified = stored.record.categories
        for (const purpose of refused) {
          if (!chosen.includes(purpose) || !before.includes(purpose)) refused.delete(purpose)
        }
        saveFault = refused.size > 0
      } else {
        saveFault = true
      }
      commit(stored)
      // 永続値の照合後に通知する。別タブや自然失効の再評価からは通知しない。
      if (pendingAnalyticsWithdrawal && deniesAnalytics) {
        pendingAnalyticsWithdrawal = !matches
        analyticsWithdrawal.value = { confirmed: matches }
      } else if (matches && !refused.has('analytics')) {
        pendingAnalyticsWithdrawal = false
      }
    },
  }
}
