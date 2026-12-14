import { mockNuxtImport } from '@nuxt/test-utils/runtime'
import { mount } from '@vue/test-utils'
import { defineComponent, nextTick } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Region } from '~~/shared/consent/region'
import { createConsentState } from '~~/app/utils/consent/consent-state'
import type { ConsentRead, Purpose } from '~~/app/utils/consent/consent-record'
import { TOURNAMENT_CALENDAR_URL } from '~~/app/utils/mockData'
import TournamentPage from './index.vue'

// 配信用定数とは独立した期待値で、埋め込みと別タブリンクのURLの意図しない変更を検出する。
const approvedUrl = 'https://calendar.google.com/calendar/embed?src=cWN1NzB1a3NrOGZlbTIxbHNjcGQ5Z3ZlM2NAZ3JvdXAuY2FsZW5kYXIuZ29vZ2xlLmNvbQ&src=anJjbnM0dmdidGc1YmpmdmYydXF2dTZmY2NAZ3JvdXAuY2FsZW5kYXIuZ29vZ2xlLmNvbQ&src=amEuamFwYW5lc2UjaG9saWRheUBncm91cC52LmNhbGVuZGFyLmdvb2dsZS5jb20&color=%23D50000&color=%237CB342&color=%23009688&showTitle=1&showNav=1&showTz=1&showCalendars=1&showTabs=1&title=%E3%83%A2%E3%83%B3%E3%82%B3%E3%83%AC%E3%82%B9%E3%82%B1%E3%82%B8%E3%83%A5%E3%83%BC%E3%83%AB'

const { nuxtApp } = vi.hoisted(() => ({ nuxtApp: vi.fn() }))
mockNuxtImport('tryUseNuxtApp', () => nuxtApp)

function savedChoice(categories: Purpose[]) {
  return {
    kind: 'valid',
    record: {
      categories,
      revision: 1,
      expirationTime: Date.now() + 60_000,
      consentId: 'test-calendar',
      consentTimestamp: '2026-01-01T00:00:00.000Z',
      lastConsentTimestamp: '2026-01-01T00:00:00.000Z',
    },
  } satisfies ConsentRead
}

function setupConsent(initial: ConsentRead = { kind: 'missing' }) {
  let saved = initial
  const state = createConsentState(() => saved)
  return {
    ...state,
    showSettings: vi.fn(async () => {}),
    retry: vi.fn(async () => {}),
    store(value: ConsentRead) { saved = value },
    async resolve(region: Region, categories?: Purpose[]) {
      state.finishHydration()
      await state.startRegion(async () => region)
      if (categories) state.setCmpReady(categories)
    },
  }
}

function mountPage(consent?: ReturnType<typeof setupConsent>, locale = 'ja-JP') {
  nuxtApp.mockReturnValue({ $consent: consent })
  vi.spyOn(navigator, 'language', 'get').mockReturnValue(locale)
  return mount(TournamentPage, { global: { stubs: {
    ContentMaxWidthContainer: { template: '<main><slot /></main>' },
    SectionCardShell: { template: '<section><header><slot name="header" /></header><slot /></section>' },
    SectionHeader: { props: ['title'], template: '<h2>{{ title }}</h2>' },
    VCard: defineComponent({ template: '<a><slot /></a>' }),
    VIcon: defineComponent({ props: ['icon'], template: '<span :data-icon="icon" />' }),
    VBtn: defineComponent({ template: '<button><slot /></button>' }),
  } } })
}

afterEach(() => {
  nuxtApp.mockReset()
  vi.restoreAllMocks()
})

describe('大会情報のカレンダー', () => {
  it('SSR相当の共有状態なしと判定保留ではiframeを作らず、正常JP判定後に1件だけ作る', async () => {
    const withoutConsent = mountPage()
    expect(withoutConsent.find('iframe').exists()).toBe(false)
    expect(withoutConsent.get('a[href="' + approvedUrl + '"]').attributes('target')).toBe('_blank')
    withoutConsent.unmount()

    const consent = setupConsent()
    const wrapper = mountPage(consent)
    expect(wrapper.find('iframe').exists()).toBe(false)
    await consent.resolve('jp')
    await nextTick()
    expect(TOURNAMENT_CALENDAR_URL).toBe(approvedUrl)
    expect(wrapper.findAll('iframe')).toHaveLength(1)
    const frame = wrapper.get('iframe')
    expect(frame.attributes('src')).toBe(approvedUrl)
    expect(frame.attributes('title')).toBe('モンコレスケジュール（Googleカレンダー）')
    expect(frame.attributes('referrerpolicy')).toBe('no-referrer')
    expect(wrapper.find('button').exists()).toBe(false)
    wrapper.vm.$forceUpdate()
    await nextTick()
    expect(wrapper.findAll('iframe')).toHaveLength(1)
    expect(wrapper.get('iframe').element).toBe(frame.element)
    const container = wrapper.element.parentElement
    expect(container?.querySelector('iframe')).toBe(frame.element)
    wrapper.unmount()
    expect(container?.querySelector('iframe')).toBeNull()
  })

  it.each([
    [['analytics', 'calendar'], true],
    [['calendar'], true],
    [['analytics'], false],
    [[], false],
  ] satisfies [Purpose[], boolean][])('非JPの目的別選択 %j で埋め込み有無が %s になる', async (categories, visible) => {
    const consent = setupConsent(savedChoice(categories))
    await consent.resolve('non_jp', categories)
    const wrapper = mountPage(consent)
    await nextTick()
    expect(wrapper.findAll('iframe')).toHaveLength(Number(visible))
    expect(wrapper.find('button').exists()).toBe(!visible)
    wrapper.unmount()
  })

  it('一時保留中はiframeを新規生成せず、取消と許可喪失を区別する', async () => {
    const consent = setupConsent(savedChoice(['analytics', 'calendar']))
    await consent.resolve('unknown', ['analytics', 'calendar'])
    consent.holdStarts(true)
    const wrapper = mountPage(consent)
    expect(wrapper.find('iframe').exists()).toBe(false)
    consent.holdStarts(false)
    await nextTick()
    const frame = wrapper.get('iframe').element

    consent.holdStarts(true)
    await nextTick()
    expect(wrapper.get('iframe').element).toBe(frame)
    consent.holdStarts(false)
    await nextTick()
    expect(wrapper.get('iframe').element).toBe(frame)

    consent.store(savedChoice(['analytics']))
    consent.applySelection(['analytics', 'calendar'], ['analytics'])
    await nextTick()
    expect(consent.view.value.allowed.analytics).toBe(true)
    expect(wrapper.find('iframe').exists()).toBe(false)
    const current = savedChoice(['analytics', 'calendar'])
    consent.store(current)
    consent.setCmpReady(current.record.categories)
    await nextTick()
    expect(wrapper.findAll('iframe')).toHaveLength(1)

    consent.store({ ...current, kind: 'expired' })
    consent.refresh()
    await nextTick()
    expect(wrapper.find('iframe').exists()).toBe(false)
    wrapper.unmount()
  })

  it('正常JPでも生成直前に確認したCalendar拒否を尊重する', async () => {
    const consent = setupConsent(savedChoice(['analytics', 'calendar']))
    await consent.resolve('jp')
    expect(consent.view.value.allowed.calendar).toBe(true)
    consent.store(savedChoice(['analytics']))

    const wrapper = mountPage(consent)
    await nextTick()
    expect(consent.view.value.allowed.analytics).toBe(true)
    expect(consent.view.value.allowed.calendar).toBe(false)
    expect(wrapper.find('iframe').exists()).toBe(false)
    expect(wrapper.get('button').text()).toBe('同意設定')
    wrapper.unmount()
  })

  it('地域不明・CMP初期化失敗時も説明・共通設定／再試行・別タブリンクが使える', async () => {
    const consent = setupConsent()
    await consent.resolve('unknown')
    const wrapper = mountPage(consent, 'fr-FR')
    await nextTick()
    expect(wrapper.text()).toContain('The embedded calendar is hidden')
    expect(wrapper.get('button').text()).toBe('Consent settings')
    await wrapper.get('button').trigger('click')
    expect(consent.showSettings).toHaveBeenCalledOnce()

    consent.setCmpReady(null, true)
    await nextTick()
    expect(wrapper.find('iframe').exists()).toBe(false)
    expect(wrapper.get('button').text()).toBe('Reload consent settings')
    expect(wrapper.get('.calendar-placeholder > .consent-access > .consent-notice').text()).toBe('Consent settings could not load.')
    expect(wrapper.text()).not.toContain('The embedded calendar is hidden')
    await wrapper.get('button').trigger('click')
    expect(consent.retry).toHaveBeenCalledOnce()

    const link = wrapper.get('a[href="' + approvedUrl + '"]')
    expect(link.attributes()).toMatchObject({ href: approvedUrl, target: '_blank', rel: 'noopener noreferrer' })
    const note = wrapper.get('.calendar-link-note')
    expect(note.text()).toBe('Opening Google Calendar in a new tab sends information about your visit to Google. See Google\'s Privacy Policy for details.')
    expect(note.get('a').attributes()).toMatchObject({
      href: 'https://policies.google.com/privacy', target: '_blank', rel: 'noopener noreferrer',
    })
    const before = consent.view.value
    link.element.addEventListener('click', event => event.preventDefault())
    await link.trigger('click')
    expect(consent.view.value).toBe(before)
    expect(consent.showSettings).toHaveBeenCalledOnce()
    expect(consent.retry).toHaveBeenCalledOnce()
    wrapper.unmount()
  })

  it('Calendar表示中でも別目的の保存障害を案内し、既存のiframeと再試行を維持する', async () => {
    const stored = ['analytics', 'calendar'] satisfies Purpose[]
    const consent = setupConsent(savedChoice(stored))
    await consent.resolve('non_jp', stored)
    const wrapper = mountPage(consent, 'en-US')
    try {
      await nextTick()
      const frame = wrapper.get('iframe').element
      consent.applySelection(stored, ['calendar'])
      await nextTick()
      expect(consent.view.value.allowed).toEqual({ analytics: false, calendar: true })
      expect(wrapper.get('iframe').element).toBe(frame)
      const details = wrapper.findAll('[role="status"]')
      expect(details.map(item => item.text())).toEqual(['Consent settings could not be saved.'])
      const retry = wrapper.get('button')
      expect(retry.text()).toBe('Reload consent settings')
      await retry.trigger('click')
      expect(consent.retry).toHaveBeenCalledOnce()
    } finally { wrapper.unmount() }
  })

  it('制作者を上部に、同じURLの補助ボタンを下部に配置する', async () => {
    const consent = setupConsent()
    await consent.resolve('jp')
    const wrapper = mountPage(consent)
    await nextTick()
    const content = wrapper.get('.tournament-content')
    const credit = content.get('.calendar-credit')
    expect(credit.text()).toBe('制作：かわまのひと 様')
    expect(credit.get('a').text()).toBe('かわまのひと')
    expect(credit.get('a').attributes('href')).toBe('https://twitter.com/kawamanohito')
    const frame = content.get('iframe')
    expect(credit.element.compareDocumentPosition(frame.element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    const link = content.get('a[href="' + approvedUrl + '"]')
    expect(frame.element.compareDocumentPosition(link.element) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(link.text()).toBe('カレンダーを別タブで開く')
    expect(content.get('.calendar-link-note').text()).toBe('別タブで開くと、アクセスに関する情報がGoogleへ送信されます。詳しくはGoogleのプライバシーポリシーをご確認ください。')
    expect(link.attributes()).toMatchObject({ href: approvedUrl, target: '_blank', rel: 'noopener noreferrer' })
    expect(link.findAll('[data-icon]').map(icon => icon.attributes('data-icon')))
      .toEqual(['mdi-web', 'mdi-open-in-new'])
    expect(wrapper.findAll('h2')).toHaveLength(1)
    expect(wrapper.text()).not.toContain('IPアドレス')
    wrapper.unmount()
  })
})
