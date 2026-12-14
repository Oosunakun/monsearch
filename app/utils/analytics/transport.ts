import type { AnalyticsPolicy, AnalyticsTransport, PageContext } from '~~/app/types/analytics'
import { PRODUCTION_ANALYTICS_ORIGIN } from './policy'

type Command = unknown[]
type TagWindow = Window & { dataLayer?: IArguments[], gtag?: (...args: unknown[]) => void }

function clearAnalyticsCookies(id: string, doc: Document, hostname: string) {
  const names = ['_ga', '_ga_' + id.slice(2)]
  const domains = ['', hostname]
  // 現行タグの既定Pathと、公開ホストでGoogleが自動選択できるDomainだけを扱う。
  if (hostname === new URL(PRODUCTION_ANALYTICS_ORIGIN).hostname) domains.push('gifumoko.net')
  try {
    const visible = new Set(doc.cookie.split(';').map(cookie => cookie.trim().split('=', 1)[0]))
    for (const name of names) {
      if (!visible.has(name)) continue
      for (const domain of domains) {
        doc.cookie = name + '=; Max-Age=0; Path=/' + (domain ? '; Domain=' + domain : '')
      }
    }
  } catch {
    // Cookie操作が許可されない場合も停止を維持する。
  }
}

export function createGtagTransport(id: string, policy: AnalyticsPolicy, win: Window, doc: Document, verify?: () => boolean) {
  let loaded = false
  let failed = false
  let started = false
  let retired = false
  let permitted = verify === undefined
  let held = false
  let generation = 0
  let disabled = false
  let queue: Command[] = []
  let timer: ReturnType<typeof setTimeout> | undefined
  let script: HTMLScriptElement | undefined
  let pendingLoad: (() => void) | undefined
  let latest: PageContext | undefined
  const target = win as TagWindow
  const disableKey = 'ga-disable-' + id

  function clearPending() {
    queue = []
    pendingLoad = undefined
    clearTimeout(timer)
    if (script) {
      script.onload = null
      script.onerror = null
      script.remove()
    }
  }

  function fail() {
    failed = true
    clearPending()
  }

  function canSend() {
    const available = () => permitted && !held && !failed && !retired
    // 検証時の再読取りで同期的にゲートが変わる場合も、古い許可で先に進まない。
    if (!policy.canSend()) { queue = []; return false }
    return available() && (verify?.() ?? true) && available()
  }

  function finishLoad() {
    if (!pendingLoad || !canSend()) return
    const finish = pendingLoad
    pendingLoad = undefined
    finish()
  }

  function send(command: Command) {
    if (!canSend()) return
    if (!loaded) {
      if (queue.length < 50) queue.push(command)
      return
    }
    try { target.gtag?.(...command) } catch { fail() }
  }

  const transport: AnalyticsTransport = {
    context(context) {
      latest = context
      if (started) send(['set', { ...context }])
    },
    event(name, params) { send(['event', name, { ...params, send_to: id }]) },
  }

  return {
    ...transport,
    setPermission(allow: boolean, hold: boolean) {
      const lostPermission = permitted && !allow
      const released = held && !hold
      permitted = allow
      held = hold
      if (lostPermission) {
        Reflect.set(target, disableKey, true)
        disabled = true
        retired = started
        generation++
        clearPending()
        clearAnalyticsCookies(id, doc, win.location.hostname)
      } else if (released && pendingLoad) {
        queueMicrotask(finishLoad)
      }
    },
    isRetired: () => retired,
    start() {
      if (started || !policy.canLoad() || !latest || !canSend()) return
      started = true
      const tagGeneration = generation
      try {
        if (disabled) Reflect.set(target, disableKey, false)
        target.dataLayer = target.dataLayer ?? []
        // Google tagの公式queue形式（Arguments object）を保持する。
        // eslint-disable-next-line prefer-rest-params
        target.gtag = function () { target.dataLayer!.push(arguments) }
        const initial = { ...latest }
        const element = doc.createElement('script')
        script = element
        element.async = true
        element.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`
        element.onerror = () => { if (tagGeneration === generation) fail() }
        element.onload = () => {
          if (tagGeneration !== generation || failed || loaded) return
          if (!policy.canSend()) { fail(); return }
          pendingLoad = () => {
            if (tagGeneration !== generation) return
            try {
              target.gtag!('consent', 'default', {
                analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied',
              })
              target.gtag!('consent', 'update', { analytics_storage: 'granted' })
              target.gtag!('js', new Date())
              target.gtag!('config', id, {
                ...initial, send_page_view: false, allow_google_signals: false,
                allow_ad_personalization_signals: false,
              })
              loaded = true
              clearTimeout(timer)
              const commands = queue
              queue = []
              for (const command of commands) send(command)
            } catch { fail() }
          }
          finishLoad()
        }
        timer = setTimeout(fail, 30000)
        doc.head.appendChild(element)
      } catch { fail() }
    },
    dispose: fail,
  }
}
