// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import { bindAnalyticsConsent } from './analytics.client'
import { createGtagTransport } from '~~/app/utils/analytics/transport'
import { createConsentState } from '~~/app/utils/consent/consent-state'
import { consentKey, readConsentRecord, type Purpose } from '~~/app/utils/consent/consent-record'
import type { Region } from '~~/shared/consent/region'

const id = 'G-TEST123456'
const current = '/cards?nm=sample#result'
const commands = () => (Reflect.get(window, 'dataLayer') as IArguments[] | undefined)?.map(args => Array.from(args)) ?? []
const scripts: HTMLScriptElement[] = []
let scope: ReturnType<typeof effectScope>

function save(categories: Purpose[], { expires = Date.now() + 60_000, revision = 1 } = {}) {
  const stamp = new Date(Date.now() - 1000).toISOString()
  window.localStorage.setItem(consentKey, JSON.stringify({
    categories, expirationTime: expires, revision, consentId: 'test-choice',
    consentTimestamp: stamp, lastConsentTimestamp: stamp, services: {}, languageCode: 'en',
  }))
}

async function harness(region: Region, { expires = Date.now() + 60_000 } = {}) {
  const both: Purpose[] = ['analytics', 'calendar']
  save(both, { expires })
  let readable = true
  const consent = createConsentState(() => readConsentRecord(() => {
    if (!readable) throw new Error('localStorage unavailable')
    return window.localStorage.getItem(consentKey)
  }))
  consent.finishHydration()
  await consent.startRegion(async () => region)
  consent.setCmpReady(both)
  const policy = { canLoad: () => true, canSend: () => true }
  const tag = createGtagTransport(id, policy, window, document, () => consent.canStart('analytics'))
  const reload = vi.fn(() => location.pathname + location.search + location.hash)
  const binding = scope.run(() => bindAnalyticsConsent(tag, consent, reload))!
  tag.context({
    page_location: 'https://monsearch.gifumoko.net/cards?nm=sample',
    page_referrer: '', page_title: 'モンさーち！カード検索', query_truncated: 0,
  })
  tag.start()
  return { consent, tag, reload, binding, both, setReadable: (value: boolean) => { readable = value } }
}

beforeEach(() => {
  scripts.length = 0
  scope = effectScope()
  history.replaceState({}, '', current)
  vi.spyOn(document.head, 'appendChild').mockImplementation(node => {
    scripts.push(node as HTMLScriptElement)
    return node
  })
})

afterEach(() => {
  scope.stop()
  vi.restoreAllMocks()
  window.localStorage.clear()
  for (const name of ['_ga', '_ga_TEST123456', '_ga_OTHER123456', 'sample']) {
    document.cookie = name + '=; Max-Age=0; Path=/'
  }
  for (const name of ['gtag', 'dataLayer', 'ga-disable-' + id]) Reflect.deleteProperty(window, name)
  vi.useRealTimers()
})

describe('GA4撤回と共通同意の統合', () => {
  it('正規レコードの拒否を照合して同じURLを一度だけ再読み込みし、Calendarを維持する', async () => {
    const { consent, tag, reload, both } = await harness('jp')
    for (const name of ['_ga', '_ga_TEST123456', '_ga_OTHER123456', 'sample']) {
      document.cookie = name + '=value; Path=/'
    }
    const deliver = scripts[0]!.onload!
    tag.event('page_view', {})
    consent.holdStarts(true)
    save(['calendar'])
    consent.applySelection(both, ['calendar'])
    expect(Reflect.get(window, 'ga-disable-' + id)).toBe(true)
    expect(consent.view.value.allowed).toEqual({ analytics: false, calendar: true })
    expect(reload).toHaveBeenCalledOnce()
    expect(reload.mock.results[0]?.value).toBe(current)
    expect(document.cookie.split(/;\s*/).sort()).toEqual(['_ga_OTHER123456=value', 'sample=value'])
    consent.applySelection(both, ['calendar'])
    deliver.call(scripts[0]!, new Event('load'))
    expect(reload).toHaveBeenCalledOnce()
    expect(commands()).toEqual([])
  })

  it('書込み不能・旧許可再読取り・キー削除では再読み込みせず、同じ拒否の再保存でのみ再読み込みする', async () => {
    const { consent, reload, both } = await harness('jp')
    const value = window.localStorage.getItem(consentKey)
    consent.holdStarts(true)
    consent.applySelection(both, ['calendar'])
    expect(consent.view.value.error).toBe('save')
    expect(consent.view.value.allowed).toEqual({ analytics: false, calendar: true })
    expect(reload).not.toHaveBeenCalled()
    expect(window.localStorage.getItem(consentKey)).toBe(value)
    consent.refresh()
    window.localStorage.removeItem(consentKey)
    consent.refresh()
    expect(consent.view.value.allowed.analytics).toBe(false)
    expect(reload).not.toHaveBeenCalled()
    save(['calendar'])
    consent.applySelection(['calendar'], ['calendar'], false, true)
    expect(consent.view.value.allowed).toEqual({ analytics: false, calendar: true })
    expect(reload).toHaveBeenCalledOnce()
  })

  it.each([true, false])('正常JPでCMP未選択からの明示撤回を扱う (保存成功=%s)', async (saved) => {
    const { consent, tag, reload, both } = await harness('jp')
    const script = scripts[0]!
    const load = script.onload!
    window.localStorage.removeItem(consentKey)
    consent.refresh()
    const effectiveBefore = consent.view.value.allowed
    expect(effectiveBefore).toEqual({ analytics: true, calendar: true })
    const chosen: Purpose[] = saved ? [] : ['calendar']
    if (saved) save(chosen)
    consent.holdStarts(true)
    consent.applySelection([], chosen, true, false, effectiveBefore)
    consent.holdStarts(false)
    expect(consent.view.value.allowed).toEqual({ analytics: false, calendar: !saved })
    expect(Reflect.get(window, 'ga-disable-' + id)).toBe(true)
    expect(tag.isRetired()).toBe(true)
    expect(reload).toHaveBeenCalledTimes(Number(saved))
    if (saved) {
      expect(reload.mock.results[0]?.value).toBe(current)
    } else {
      save(both)
      consent.refresh()
      expect(consent.view.value.allowed).toEqual({ analytics: false, calendar: true })
      expect(reload).not.toHaveBeenCalled()
    }
    load.call(script, new Event('load'))
    tag.event('page_view', {})
    expect(commands()).toEqual([])
  })

  it('拒否レコードを読み取れない間は停止したまま再読み込みしない', async () => {
    const { consent, reload, both, setReadable } = await harness('jp')
    setReadable(false)
    save(['calendar'])
    consent.applySelection(both, ['calendar'])
    expect(Reflect.get(window, 'ga-disable-' + id)).toBe(true)
    expect(reload).not.toHaveBeenCalled()
    setReadable(true)
    consent.refresh()
    expect(consent.view.value.allowed.analytics).toBe(false)
    expect(reload).not.toHaveBeenCalled()
    consent.applySelection(['calendar'], ['calendar'], false, true)
    expect(reload).toHaveBeenCalledOnce()
  })

  it.each(['jp', 'non_jp', 'unknown'] as const)('%sで期限切れを再評価しても強制再読み込みしない', async (region) => {
    vi.useFakeTimers()
    const expires = Date.now() + 1000
    const { consent, tag, reload } = await harness(region, { expires })
    scripts[0]!.onload!(new Event('load'))
    const before = commands()
    vi.setSystemTime(expires)
    consent.refresh()
    expect(consent.view.value.allowed.analytics).toBe(region === 'jp')
    expect(reload).not.toHaveBeenCalled()
    if (region === 'jp') {
      expect(tag.isRetired()).toBe(false)
    } else {
      expect(tag.isRetired()).toBe(true)
      tag.event('page_view', {})
      expect(commands()).toEqual(before)
    }
    tag.dispose()
  })

  it('正常JPで保存済み拒否が期限切れになっても退役済みタグを再利用しない', async () => {
    vi.useFakeTimers()
    const { consent, tag, reload, binding } = await harness('jp')
    scripts[0]!.onload!(new Event('load'))
    const before = commands()
    const expires = Date.now() + 1000
    save(['calendar'], { expires })
    consent.refresh()
    expect(tag.isRetired()).toBe(true)
    vi.setSystemTime(expires)
    consent.refresh()
    expect(consent.view.value.allowed.analytics).toBe(true)
    expect(binding.value).toBe(true)
    tag.start()
    tag.event('page_view', {})
    expect(reload).not.toHaveBeenCalled()
    expect(scripts).toHaveLength(1)
    expect(commands()).toEqual(before)
  })

  it('別タブ相当の旧revision・拒否で停止し、再許可後は手動の再読み込みを案内する', async () => {
    const { consent, tag, binding, reload, both } = await harness('unknown')
    scripts[0]!.onload!(new Event('load'))
    const before = commands()
    save(both, { revision: 0 })
    consent.refresh()
    expect(tag.isRetired()).toBe(true)
    save(['calendar'])
    consent.refresh()
    expect(reload).not.toHaveBeenCalled()
    save(both)
    consent.setCmpReady(both)
    expect(binding.value).toBe(true)
    tag.start()
    tag.event('page_view', {})
    expect(commands()).toEqual(before)
    expect(scripts).toHaveLength(1)
  })
})
