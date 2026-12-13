import { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AboutPage from './index.vue'
import { mockAboutAnalyticsItems } from '~~/app/utils/mockData/about'

const mountPage = () => mount(AboutPage, { global: { stubs: {
  ContentMaxWidthContainer: { template: '<main><slot /></main>' },
  SectionCardShell: { template: '<section><header><slot name="header" /></header><div class="content"><slot /></div></section>' },
  SectionHeader: { props: ['title'], template: '<h2>{{ title }}</h2>' },
  HistoryTable: true, ExternalLinkCard: true,
  VRow: { template: '<div><slot /></div>' }, VCol: { template: '<div><slot /></div>' },
} } })

afterEach(() => vi.restoreAllMocks())

describe('Aboutのアクセス解析説明', () => {
  it('日本語ではProductionの7項目と外部通信の開示を表示する', async () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('ja-JP')
    const wrapper = mountPage()
    try {
      await nextTick()
      const content = wrapper.findAll('section')[3]!.get('.content')
      const list = content.get(':scope > ul.about-notice-list')
      expect(list.findAll('li').map(item => item.text())).toEqual([
        '利用目的：当サイトでは、検索機能の改善とサイト運営の参考とするため、Google Analytics 4（GA4）を利用します。',
        '収集情報：Cookie等を利用し、閲覧ページや検索条件を含むURL、検索機能の利用状況、アクセス環境（地域・ブラウザーなど）に関する情報をGoogleへ送信します。',
        'データ保持：GA4のユーザー単位・イベント単位データの保持期間は14か月に設定しています。この設定は標準の集計レポートやCookieには適用されません。',
        '個人情報：GA4の標準データ除去機能を利用しますが、個人情報の送信を完全に防ぐものではありません。検索欄に個人情報を入力しないでください。',
        '詳細情報：Googleによる情報の利用およびGoogleのプライバシーポリシーをご確認ください。',
        'Googleカレンダー：大会情報ページでは、Googleカレンダーの読み込みに伴い、IPアドレス等の情報がGoogleへ送信されます。詳しくはGoogleのプライバシーポリシーをご確認ください。',
        'その他の外部通信：表示に使うフォントとアイコンの取得時に、Google FontsとjsDelivrへIPアドレス等が送られることがあります。この通信は同意設定の対象外です。',
        '停止方法：Google公式のオプトアウト案内をご参照ください。利用できるブラウザーには制限があります。',
      ])
      expect(content.find('details').exists()).toBe(false)
      expect(list.findAll('a').map(link => link.attributes('href'))).toEqual([
        'https://policies.google.com/technologies/partner-sites',
        'https://policies.google.com/privacy',
        'https://policies.google.com/privacy',
        'https://developers.google.com/fonts/faq/privacy',
        'https://www.jsdelivr.com/terms/privacy-policy',
        'https://support.google.com/analytics/answer/181881?hl=ja',
      ])
      expect(list.findAll('a').every(link => !link.attributes('target'))).toBe(true)
    } finally { wrapper.unmount() }
  })

  it('第1優先言語が非日本語なら後順位の日本語に関わらず英語の開示を表示する', async () => {
    vi.spyOn(navigator, 'language', 'get').mockReturnValue('fr-FR')
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['fr-FR', 'ja-JP'])
    const wrapper = mountPage()
    try {
      await nextTick()
      const details = wrapper.get('details[lang="en"]')
      expect(details.attributes('open')).toBeUndefined()
      expect(details.get('summary').text()).toBe('Privacy information in English')
      const list = details.get('ul.about-notice-list')
      const items = list.findAll('li').map(item => item.text().replace(/^([^:]+):\s+/, '$1: '))
      expect(items).toHaveLength(9)
      expect(items).toEqual(expect.arrayContaining([
        'Region and consent: Depending on your region, you may be asked whether to allow Google Analytics and the embedded Google Calendar; your choices are stored for 182 days and can be changed in Consent settings.',
        'Analytics data retention: Google Analytics 4 user- and event-level data is retained for 14 months. This setting does not apply to standard aggregated reports or cookies. Consent choices are stored for 182 days.',
        'Data sent to Google: When GA4 is enabled on the production site, it uses cookies and receives information about page visits, reporting URLs that can include search terms, search usage, and your access environment, such as region and browser.',
        'Google Calendar: The embedded calendar loads only on the Tournaments page when enabled and sends information such as your IP address to Google. The external link opens Google Calendar in a new tab regardless of your choice and does not change your consent for the embedded calendar. The Google Privacy Policy applies there.',
      ]))
      expect(list.findAll('a').map(link => link.attributes('href'))).toEqual([
        'https://policies.google.com/technologies/partner-sites',
        'https://policies.google.com/privacy',
        'https://policies.google.com/privacy',
        'https://developers.google.com/fonts/faq/privacy',
        'https://www.jsdelivr.com/terms/privacy-policy',
        'https://support.google.com/analytics/answer/181881?hl=en',
      ])
    } finally { wrapper.unmount() }
  })

  it('見出しとセクションの配置順を保持する', () => {
    const wrapper = mountPage()
    try {
      expect(wrapper.findAll('main > section > header > h2').map(header => header.text())).toEqual([
        '当サイトについて', '謝辞', '更新履歴', 'アクセス解析とプライバシー', 'お問い合わせ',
      ])
    } finally { wrapper.unmount() }
  })
  it('HTML風の本文・表示名と不許可URLを安全なテキストとして描画する', () => {
    const original = mockAboutAnalyticsItems[0]!.text
    mockAboutAnalyticsItems[0]!.text = '<img src=x> [<script>alert(1)</script>](https://example.com) [不可](javascript:alert(1))'
    let wrapper: ReturnType<typeof mountPage> | undefined
    try {
      wrapper = mountPage()
      const item = wrapper.findAll('section')[3]!.get('ul.about-notice-list > li')
      expect(item.element.textContent).toBe('利用目的：<img src=x> <script>alert(1)</script> [不可](javascript:alert(1))')
      expect(item.find('img').exists()).toBe(false)
      expect(item.find('script').exists()).toBe(false)
      expect(item.findAll('a').map(a => [a.text(), a.attributes('href')])).toEqual([
        ['<script>alert(1)</script>', 'https://example.com'],
      ])
    } finally {
      mockAboutAnalyticsItems[0]!.text = original
      wrapper?.unmount()
    }
  })
})
