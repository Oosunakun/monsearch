import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import AboutPage from './index.vue'
import { mockAboutAnalyticsItems } from '~~/app/utils/mockData/about'

const mountPage = () => mount(AboutPage, { global: { stubs: {
  ContentMaxWidthContainer: { template: '<main><slot /></main>' },
  SectionCardShell: { template: '<section><header><slot name="header" /></header><div class="content"><slot /></div></section>' },
  SectionHeader: { props: ['title'], template: '<h2>{{ title }}</h2>' },
  HistoryTable: true, ExternalLinkCard: true,
  VRow: { template: '<div><slot /></div>' }, VCol: { template: '<div><slot /></div>' },
} } })

describe('Aboutのアクセス解析説明', () => {
  it('日本語のプライバシー説明で地域、目的別同意、保存障害、外部サービスを区別する', () => {
    const wrapper = mountPage()
    try {
      const content = wrapper.findAll('section')[3]!.get('.content')
      const list = content.get(':scope > ul.about-notice-list')
      const labels = list.findAll('li > span').map(label => label.text())
      expect(labels).toEqual([
        '利用目的：', '収集情報：', '地域と同意：', '同意の保存・変更：', '保存できない場合：', 'データ保持：',
        '個人情報：', '詳細情報：', 'Googleカレンダー：', 'その他の外部通信：', 'GA4のオプトアウト：',
      ])
      expect(list.text()).toContain('日本と判定されても有効な拒否設定は尊重します')
      expect(list.text()).toContain('182日間')
      expect(list.text()).toContain('14か月')
      expect(list.text()).toContain('手動で再読み込みすると以前の設定が適用されることがあります')
      expect(list.text()).toContain('検索欄に個人情報を入力しないでください')
      expect(list.text()).toContain('埋め込みへの同意は変更されません')
      expect(list.text()).toContain('Google Fonts')
      expect(list.text()).toContain('jsDelivr')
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

  it('英語でも同じ選択・保存・外部通信の条件を確認できる', () => {
    const wrapper = mountPage()
    try {
      const details = wrapper.get('details[lang="en"]')
      expect(details.get('summary').text()).toBe('Privacy information in English')
      const list = details.get('ul.about-notice-list')
      expect(list.findAll('li')).toHaveLength(11)
      for (const description of [
        'A valid saved refusal is respected even when your region is Japan',
        '182 days',
        '14 months',
        'manual reload may restore a previous choice',
        'Do not enter personal information',
        'does not change your consent for the embedded calendar',
        'Google Fonts and jsDelivr',
      ]) {
        expect(list.text()).toContain(description)
      }
      expect(list.find('a[href="https://policies.google.com/privacy"]').exists()).toBe(true)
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
