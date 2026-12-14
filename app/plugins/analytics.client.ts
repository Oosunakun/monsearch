import { shallowRef, watch, type ShallowRef } from 'vue'
import type { RouteLocationNormalized } from 'vue-router'
import type { AnalyticsClient } from '~~/app/types/analytics'
import { createAnalyticsPolicy } from '~~/app/utils/analytics/policy'
import { createGtagTransport } from '~~/app/utils/analytics/transport'
import { createSearchTracking, noopAnalytics } from '~~/app/utils/analytics/searchTracking'
import type { createConsentState } from '~~/app/utils/consent/consent-state'

type Consent = Pick<ReturnType<typeof createConsentState>, 'view' | 'analyticsWithdrawal'>

export function bindAnalyticsConsent(transport: ReturnType<typeof createGtagTransport>, consent: Consent | undefined, reload: () => void) {
  const reloadRequired = shallowRef(false)
  let reloading = false
  watch(
    [() => consent?.view.value.allowed.analytics, () => consent?.view.value.held],
    ([allowed, held]) => {
      transport.setPermission(allowed === true, held === true)
      reloadRequired.value = allowed === true && !held && transport.isRetired()
    },
    { immediate: true, flush: 'sync' },
  )
  watch(() => consent?.analyticsWithdrawal.value, (withdrawal) => {
    if (!withdrawal?.confirmed || reloading) return
    reloading = true
    reload()
  }, { flush: 'sync' })
  return reloadRequired
}

export default defineNuxtPlugin({
  name: 'analytics',
  dependsOn: ['consent'],
  setup(nuxtApp): { provide: { analytics: AnalyticsClient; analyticsReloadRequired?: ShallowRef<boolean> } } {
    const config = useRuntimeConfig().public.analytics
    const policy = createAnalyticsPolicy(config, window.location.origin, import.meta.dev)
    if (!policy.canLoad()) return { provide: { analytics: noopAnalytics } }
    const router = useRouter()
    const consent = nuxtApp.$consent
    const transport = createGtagTransport(
      String(config.measurementId), policy, window, document, () => consent?.canStart('analytics') === true,
    )
    const analyticsReloadRequired = bindAnalyticsConsent(transport, consent, () => window.location.reload())
    const permission = () => !transport.isRetired() && consent?.canStart('analytics')
      ? consent.view.value.generation.analytics
      : undefined
    const tracking = createSearchTracking(transport, window.location.origin, document.referrer, permission)
    let ready = false
    let activated = false
    function activate(path: string) {
      if (!ready || activated || permission() === undefined) return false
      activated = true
      tracking.initial(path)
      transport.start()
      return true
    }
    watch(
      [() => consent?.view.value.allowed.analytics, () => consent?.view.value.held],
      () => { activate(router.currentRoute.value.fullPath) },
      { flush: 'post' },
    )
    let position: unknown = window.history.state?.position
    const navigations = new WeakMap<RouteLocationNormalized, ReturnType<typeof tracking.begin>>()
    router.beforeEach(to => {
      if (!ready) return
      // popstate通知とguardの実行順に依存せず、履歴entryの移動も照合する。
      const nextPosition: unknown = window.history.state?.position
      const moved = typeof position === 'number' && typeof nextPosition === 'number' && position !== nextPosition
      navigations.set(to, tracking.begin(to.fullPath, moved))
    })
    router.afterEach((to, _from, failure) => {
      if (!ready || to.fullPath === _from.fullPath) return
      const navigation = navigations.get(to)
      if (failure) return
      position = window.history.state?.position
      if (!activate(to.fullPath) && activated && navigation) tracking.commit(navigation)
    })
    // SSGのquery復元はapp:mounted時点では完了していないことがある。
    // useCardSearchのonNuxtReadyより先に登録し、最初のsuccessにも間に合わせる。
    onNuxtReady(() => {
      ready = true
      position = window.history.state?.position
      activate(router.currentRoute.value.fullPath)
    })
    const analytics: AnalyticsClient = {
      submit: (mode, query) => tracking.submit(mode, router.resolve({ path: '/cards', query }).fullPath),
      finishSubmit: token => tracking.finishSubmit(token),
      startResults: tracking.startResults,
    }
    return { provide: { analytics, analyticsReloadRequired } }
  },
})
