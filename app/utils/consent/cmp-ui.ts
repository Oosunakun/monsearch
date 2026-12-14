import * as CookieConsent from 'vanilla-cookieconsent'
import 'vanilla-cookieconsent/dist/cookieconsent.css'
import { consentKey, consentRevision } from './consent-record'

type Lifecycle = Pick<CookieConsent.CookieConsentConfig,
  'onModalReady' | 'onModalShow' | 'onModalHide' | 'onConsent' | 'onFirstConsent' | 'onChange'>

const ja = {
  consentModal: {
    title: '同意設定',
    description: '当サイトでは、Google AnalyticsやGoogle カレンダーの表示に伴い、アクセスに関する情報がGoogleへ送信されます。<br>各サービスについて、情報をGoogleへ送信するかどうかを個別に設定できます。',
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
      { title: 'カレンダー', description: 'Google カレンダーの読み込みによる、アクセス情報の送信を許可します。', linkedCategory: 'calendar' },
    ],
  },
}
const en = {
  consentModal: {
    title: 'Consent settings',
    description: 'When you use Google Analytics or view Google Calendar on this site, information about your visit is sent to Google.<br>You can choose separately for each service whether to allow this information to be sent to Google.',
    acceptAllBtn: 'Allow all',
    acceptNecessaryBtn: 'Reject all',
    showPreferencesBtn: 'Settings',
  },
  preferencesModal: {
    title: 'Consent settings',
    acceptAllBtn: 'Allow all',
    acceptNecessaryBtn: 'Reject all',
    savePreferencesBtn: 'Save settings',
    closeIconLabel: 'Close',
    sections: [
      { title: 'Analytics', description: 'Allow Google Analytics to measure how this site is used.', linkedCategory: 'analytics' },
      { title: 'Calendar', description: 'Allow information about your visit to be sent to Google when Google Calendar is loaded.', linkedCategory: 'calendar' },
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
