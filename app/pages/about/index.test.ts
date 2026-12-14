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
  it('日本語の開示を承認済みの順序と文言で表示する', async () => {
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
        '停止方法：GA4を停止するには、Google公式のオプトアウト案内をご参照ください。利用できるブラウザーには制限があります。',
        'Googleカレンダー：大会情報ページでは、Googleカレンダーの読み込みに伴い、IPアドレス等の情報がGoogleへ送信されます。',
        'その他の外部通信：フォントやアイコン等を読み込む際、IPアドレスなどの情報が各提供元へ送信されることがあります。',
        '詳細情報：Googleによる情報の利用およびGoogleのプライバシーポリシーをご確認ください。',
      ])
      expect(content.find('details').exists()).toBe(false)
      expect(list.findAll('a').map(link => link.attributes('href'))).toEqual([
        'https://support.google.com/analytics/answer/181881?hl=ja',
        'https://policies.google.com/technologies/partner-sites',
        'https://policies.google.com/privacy',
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
      expect(items).toEqual([
        'Purpose: We use Google Analytics 4 (GA4) to improve card search and help operate this site.',
        'Data sent to Google: Cookies and similar technologies are used to send Google information about the pages you visit, URLs that may contain your search criteria, your use of the search feature, and your access environment (such as your region and browser).',
        'Analytics data retention: Google Analytics 4 user- and event-level data is retained for 14 months. This setting does not apply to standard aggregated reports or cookies.',
        'Personal information: GA4 data redaction cannot catch every instance of personal information. Do not enter personal information in search fields.',
        'GA4 opt-out: To opt out of GA4, see Google\'s official opt-out instructions. Availability is limited to supported browsers.',
        'Google Calendar: When the embedded Google Calendar is loaded on the Tournaments page, information such as your IP address is sent to Google.',
        'Region and consent: Depending on your region, you may be asked to choose separately whether to allow Google Analytics and the embedded Google Calendar. Your choices are stored for 182 days and can be changed in Consent settings.',
        'Other external requests: When fonts, icons, and other resources are loaded, information such as your IP address may be sent to the respective providers.',
        'More about Google: See how Google uses information from sites that use its services and the Google Privacy Policy.',
      ])
      expect(list.findAll('a').map(link => link.attributes('href'))).toEqual([
        'https://support.google.com/analytics/answer/181881?hl=en',
        'https://policies.google.com/technologies/partner-sites',
        'https://policies.google.com/privacy',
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
