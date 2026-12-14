// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { identifyCmpAssets, isCmpAsset, verifyAnalyticsArtifact } from './verify-analytics-artifact.mjs'

const html = (enabled: boolean, id = '', origin = '', environment = '') =>
  `<script>window.__NUXT__.config={public:{analytics:{enabled:${enabled},measurementId:${JSON.stringify(id)},allowedOrigin:${JSON.stringify(origin)},environment:${JSON.stringify(environment)}}}}</script>`
const env = {
  NUXT_PUBLIC_ANALYTICS_ENABLED: 'true', NUXT_PUBLIC_ANALYTICS_MEASUREMENT_ID: 'G-TEST123456',
  NUXT_PUBLIC_SITE_URL: 'https://monsearch.gifumoko.net',
  NUXT_PUBLIC_ANALYTICS_ALLOWED_ORIGIN: 'https://monsearch.gifumoko.net', NUXT_PUBLIC_ANALYTICS_ENVIRONMENT: 'production',
}
describe('GA4 artifact監査', () => {
  it('Preview / 無設定はIDなし・無効。本番は生成時設定と照合', () => {
    expect(verifyAnalyticsArtifact(html(false), {})).toEqual({ enabled: false })
    expect(verifyAnalyticsArtifact(html(true, 'G-TEST123456', env.NUXT_PUBLIC_SITE_URL, 'production'), env)).toEqual({ enabled: true })
  })
  it('無効artifactに残るID、設定不一致、外部script直挿入は拒否', () => {
    expect(() => verifyAnalyticsArtifact(html(false, 'G-TEST123456'), {})).toThrow()
    expect(() => verifyAnalyticsArtifact(html(true, 'G-OTHER12345', env.NUXT_PUBLIC_SITE_URL, 'production'), env)).toThrow()
    expect(() => verifyAnalyticsArtifact(html(true, 'G-TEST123456', 'https://fork.example', 'production'), env)).toThrow()
    expect(() => verifyAnalyticsArtifact(html(false) + '<script src="https://www.googletagmanager.com/gtag/js"></script>', {})).toThrow()
  })
})

describe('静的監査とブラウザー試験で共通のCMP資産条件', () => {
  const sources: Record<string, string> = {
    '_nuxt/settings.js': 'const t={consentModal:{},preferencesModal:{sections:[{linkedCategory:"calendar"}]}}',
    '_nuxt/settings.css': '#cc-main .cm__desc{color:inherit}',
    '_nuxt/site.js': 'const t="Google Analytics measures site use."',
    '_nuxt/site.css': '.settings{color:inherit}',
  }
  const read = (path: string) => sources[path]!

  it('専用JSとCSSの両方を識別して監査に使う', () => {
    expect(identifyCmpAssets(Object.keys(sources), read)).toEqual(new Set(['_nuxt/settings.js', '_nuxt/settings.css']))
  })

  it.each([
    { present: ['_nuxt/settings.js'], missing: 'CSS' },
    { present: ['_nuxt/settings.css'], missing: 'JS' },
    { present: [], missing: 'JS, CSS' },
  ])('不足をエラーにする: $missing', ({ present, missing }) => {
    const paths = ['_nuxt/site.js', '_nuxt/site.css', ...present]
    expect(() => identifyCmpAssets(paths, read)).toThrow('CMP専用資産を特定できない: ' + missing)
  })
})

describe('対象の静的通信抑止', () => {
  it('表示文言によらずCMP設定のJSと専用CSSを特定する', () => {
    expect(isCmpAsset('const t={consentModal:{description:"任意の文言"},preferencesModal:{sections:[{linkedCategory:"analytics"}]}}')).toBe(true)
    expect(isCmpAsset('#cc-main .cm__desc{color:inherit}')).toBe(true)
    expect(isCmpAsset('const t="Google Analytics measures site use."')).toBe(false)
    expect(isCmpAsset('const t={consentModal:{},preferencesModal:{}}')).toBe(false)
  })

  it.each([
    '<iframe src="https://calendar.google.com/calendar/embed"></iframe>',
    '<link rel="preconnect" href="https://www.google-analytics.com">',
    "<link rel='dns-prefetch' href='//calendar.google.com'>",
    '<link rel=modulepreload href=//www.googletagmanager.com/gtag/js>',
  ])('生成HTML内の先行通信を拒否する %s', element => {
    expect(() => verifyAnalyticsArtifact(html(false) + element, {})).toThrow()
  })
  it('既存の明示的なCalendarリンクは許可する', () => {
    expect(verifyAnalyticsArtifact(html(false) + '<a href="https://calendar.google.com/calendar/embed">Calendar</a>', {}))
      .toEqual({ enabled: false })
  })
})
