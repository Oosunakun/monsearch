import * as CookieConsent from 'vanilla-cookieconsent'
import 'vanilla-cookieconsent/dist/cookieconsent.css'
import { consentKey, consentRevision } from './consent-record'

type Lifecycle = Pick<CookieConsent.CookieConsentConfig,
  'onModalReady' | 'onModalShow' | 'onModalHide' | 'onConsent' | 'onFirstConsent' | 'onChange'>

const ja = {
  consentModal: {
    title: '同意設定',
    description: 'Google Analyticsはサイト利用の計測、Google カレンダーは大会日程の表示に使用します。許可した目的でGoogleに接続します。',
    acceptAllBtn: 'すべて許可',
    acceptNecessaryBtn: 'すべて拒否',
    showPreferencesBtn: '個別設定',
  },
  preferencesModal: {
    title: '同意設定',
    acceptAllBtn: 'すべて許可',
    acceptNecessaryBtn: 'すべて拒否',
    savePreferencesBtn: '設定を保存',
    closeIconLabel: '閉じる',
    sections: [
      { title: 'アクセス解析', description: 'Google Analyticsによるサイト利用の計測を許可します。', linkedCategory: 'analytics' },
      { title: '大会カレンダー', description: '大会情報ページでGoogle カレンダーの表示を許可します。', linkedCategory: 'calendar' },
    ],
  },
}
const en = {
  consentModal: {
    title: 'Consent preferences',
    description: 'Google Analytics measures site use. Google Calendar displays tournament dates. We connect to Google for the purposes you allow.',
    acceptAllBtn: 'Allow all',
    acceptNecessaryBtn: 'Reject all',
    showPreferencesBtn: 'Settings',
  },
  preferencesModal: {
    title: 'Consent preferences',
    acceptAllBtn: 'Allow all',
    acceptNecessaryBtn: 'Reject all',
    savePreferencesBtn: 'Save settings',
    closeIconLabel: 'Close',
    sections: [
      { title: 'Analytics', description: 'Allow Google Analytics to measure site use.', linkedCategory: 'analytics' },
      { title: 'Tournament calendar', description: 'Allow Google Calendar on the tournament information page.', linkedCategory: 'calendar' },
    ],
  },
}

export function isSelectionConfirmation(target: EventTarget | null): boolean {
  const button = target instanceof Element ? target.closest('button') : null
  const text = button?.textContent?.trim()
  return [ja, en].some(({ preferencesModal }) => [
    preferencesModal.savePreferencesBtn, preferencesModal.acceptAllBtn, preferencesModal.acceptNecessaryBtn,
  ].some(label => label === text))
}

export function run(lifecycle: Lifecycle) {
  return CookieConsent.run({
    mode: 'opt-in',
    revision: consentRevision,
    cookie: { name: consentKey, useLocalStorage: true, expiresAfterDays: 182 },
    autoShow: false,
    autoClearCookies: false,
    manageScriptTags: false,
    disablePageInteraction: false,
    hideFromBots: false,
    categories: { analytics: {}, calendar: {} },
    language: { default: 'en', autoDetect: 'browser', translations: { ja, en } },
    ...lifecycle,
  })
}

export { acceptedCategory, reset, show, showPreferences, validConsent } from 'vanilla-cookieconsent'
