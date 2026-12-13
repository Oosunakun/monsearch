import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createVuetify } from 'vuetify'
import { VBtn } from 'vuetify/components'
import type { Region } from '~~/shared/consent/region'
import type { ConsentRead, Purpose } from '~~/app/utils/consent/consent-record'
import { createConsentState } from '~~/app/utils/consent/consent-state'
import ConsentSettingsAccess from './ConsentSettingsAccess.vue'

function valid(...categories: Purpose[]): ConsentRead {
  return {
    kind: 'valid',
    record: {
      categories,
      revision: 1,
      expirationTime: 2_000_000_000_000,
      consentId: 'test',
      consentTimestamp: '2026-01-01T00:00:00.000Z',
      lastConsentTimestamp: '2026-01-01T00:00:00.000Z',
    },
  }
}

async function consentState(region: Region, read: ConsentRead) {
  const state = createConsentState(() => read)
  state.finishHydration()
  await state.startRegion(async () => region)
  return { ...state, showSettings: vi.fn(async () => {}), retry: vi.fn(async () => {}) }
}

function language(value: string) {
  vi.spyOn(navigator, 'language', 'get').mockReturnValue(value)
}

afterEach(() => vi.restoreAllMocks())

describe('共通同意設定の導線', () => {
  it.each([{ kind: 'missing' } as const, { ...valid(), kind: 'expired' } as ConsentRead, valid('analytics', 'calendar')])(
    '通常JPでは $kind に対して同意UIを表示しない', async (read) => {
      const consent = await consentState('jp', read)
      const wrapper = mount(ConsentSettingsAccess, { props: { consent } })
      await nextTick()
      expect(wrapper.find('button').exists()).toBe(false)
      expect(wrapper.find('[role="status"]').exists()).toBe(false)
      wrapper.unmount()
    },
  )

  it.each([
    ['jp', valid('calendar'), 'ja-JP', '同意設定'],
    ['non_jp', { kind: 'missing' }, 'en-US', 'Consent settings'],
    ['unknown', valid(), 'fr-FR', 'Consent settings'],
  ] satisfies [Region, ConsentRead, string, string][])(
    '%sで設定ボタンを表示し、操作を共通CMPへ委譲する', async (region, read, locale, label) => {
      language(locale)
      const consent = await consentState(region, read)
      const wrapper = mount(ConsentSettingsAccess, {
        props: { consent },
        attachTo: document.body,
        global: { plugins: [createVuetify({ components: { VBtn } })] },
      })
      await nextTick()
      const control = wrapper.get('button')
      expect(wrapper.getComponent(VBtn).props()).toMatchObject({
        variant: 'flat', density: 'compact', prependIcon: 'mdi-cog', block: false,
      })
      expect(control.classes()).toEqual(expect.arrayContaining(['consent-settings-btn', 'font-weight-medium']))
      expect(control.text()).toBe(label)
      expect(control.attributes('type')).toBe('button')
      control.element.focus()
      expect(document.activeElement).toBe(control.element)
      await control.trigger('click')
      expect(consent.showSettings).toHaveBeenCalledOnce()
      expect(consent.retry).not.toHaveBeenCalled()
      wrapper.unmount()
    },
  )

  it.each(['corrupt', 'unreadable'] as const)('正常JPの %s では障害案内と再試行を表示する', async (kind) => {
    language('ja-JP')
    const consent = await consentState('jp', { kind })
    const wrapper = mount(ConsentSettingsAccess, {
      props: { consent },
      global: { plugins: [createVuetify({ components: { VBtn } })] },
    })
    expect(consent.view.value.allowed).toEqual({ analytics: false, calendar: false })
    await nextTick()
    expect(wrapper.get('[role="status"]').text()).toContain('同意設定を読み取れませんでした')
    expect(wrapper.get('button').text()).toBe('同意設定を再試行')
    await wrapper.get('button').trigger('click')
    expect(consent.retry).toHaveBeenCalledOnce()
    expect(consent.showSettings).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it('CMP初期化に失敗した場合も案内と共通の再試行操作を使う', async () => {
    language('en-US')
    const consent = await consentState('unknown', { kind: 'missing' })
    consent.setCmpReady(null, true)
    const wrapper = mount(ConsentSettingsAccess, {
      props: { consent },
      global: { plugins: [createVuetify({ components: { VBtn } })] },
    })
    await nextTick()
    expect(wrapper.get('[role="status"]').text()).toContain('Consent settings could not load')
    await wrapper.get('button').trigger('click')
    expect(consent.retry).toHaveBeenCalledOnce()
    wrapper.unmount()
  })

  it('簡潔表示は詳細を繰り返さず、同じデザインのボタンで再試行できる', async () => {
    language('en-US')
    const consent = await consentState('jp', { kind: 'corrupt' })
    const wrapper = mount(ConsentSettingsAccess, {
      props: { consent, compactFault: true },
      attachTo: document.body,
      global: { plugins: [createVuetify({ components: { VBtn } })] },
    })
    try {
      await nextTick()
      expect(wrapper.get('p').text()).toBe('Consent settings are temporarily unavailable.')
      expect(wrapper.find('[role="status"]').exists()).toBe(false)
      const button = wrapper.get('button')
      expect(wrapper.getComponent(VBtn).props()).toMatchObject({ variant: 'flat', density: 'compact', block: false })
      expect(button.classes()).toEqual(expect.arrayContaining(['consent-settings-btn', 'font-weight-medium']))
      expect(button.text()).toBe('Retry consent settings')
      button.element.focus()
      expect(document.activeElement).toBe(button.element)
      await button.trigger('click')
      expect(consent.retry).toHaveBeenCalledOnce()
    } finally { wrapper.unmount() }
  })

  it('設定の初期化中はボタンを出さず、共有状態がないエラー画面では案内だけを出す', async () => {
    language('en-US')
    const pending = createConsentState(() => ({ kind: 'missing' }))
    const consent = { ...pending, showSettings: vi.fn(async () => {}), retry: vi.fn(async () => {}) }
    const loading = mount(ConsentSettingsAccess, { props: { consent, errorPage: true } })
    await nextTick()
    expect(loading.text()).toBe('')
    loading.unmount()

    const error = mount(ConsentSettingsAccess, { props: { errorPage: true } })
    await nextTick()
    expect(error.get('[role="status"]').text()).toContain('Return to the home page')
    expect(error.find('button').exists()).toBe(false)
    error.unmount()
  })
})
