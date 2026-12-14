import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createServer } from 'node:net'
import path from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright-core'

const root = fileURLToPath(new URL('..', import.meta.url))
const faultMode = process.argv.includes('--consent-faults')
const appMode = faultMode || process.argv.includes('--app')
const target = appMode ? root : path.join(root, 'tests', 'fixtures', 'consent-browser')
const browserPath = process.env.ANALYTICS_BROWSER_PATH
  || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'

async function localPort() {
  const server = createServer()
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const { port } = server.address()
  server.close()
  await once(server, 'close')
  return port
}

async function waitForFixture(origin, server, logs) {
  for (let attempt = 0; attempt < 150; attempt++) {
    if (server.exitCode !== null) break
    try {
      if ((await fetch(origin, { signal: AbortSignal.timeout(1200) })).ok) return
    } catch {
      // 起動直後はHTTP応答がまだない。
    }
    await delay(200)
  }
  throw new Error('Consent fixture did not start:\n' + logs.value)
}

async function fixtureContext(browser, origin, region = 'non_jp', { regionDelay = 0, regionStatus = 200, locale = 'en-US', viewport } = {}) {
  const context = await browser.newContext({ serviceWorkers: 'block', locale, viewport })
  const external = []
  const regionRequests = []
  let currentRegion = region
  await context.route('**/*', async route => {
    const url = new URL(route.request().url())
    if (url.origin !== origin) {
      // ローカルのセキュリティ製品が挿入する通信も遮断する。アプリの要求とは別に扱う。
      if (url.hostname !== 'me.kis.v2.scr.kaspersky-labs.com') external.push(url.origin + url.pathname)
      return route.abort()
    }
    if (url.pathname === '/api/consent-region') {
      regionRequests.push(route.request())
      if (regionDelay) await delay(regionDelay)
      return route.fulfill({ status: regionStatus, json: { region: currentRegion }, headers: { 'cache-control': 'no-store' } })
    }
    return route.continue()
  })
  return { context, external, regionRequests, setRegion: value => { currentRegion = value } }
}


async function expectState(page, expected) {
  await page.waitForFunction(values => Object.entries(values).every(([name, value]) =>
    document.querySelector('[data-testid="' + name + '"]')?.textContent === String(value)), expected)
}

async function record(page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('monsearch_consent')))
}

function savedChoice(categories, { revision = 1, expiresIn = 60_000 } = {}) {
  const timestamp = new Date().toISOString()
  return {
    categories,
    revision,
    expirationTime: Date.now() + expiresIn,
    consentId: 'fixture-choice',
    consentTimestamp: timestamp,
    lastConsentTimestamp: timestamp,
    services: { analytics: [], calendar: [] },
    languageCode: 'en',
  }
}

async function injectStorage(context, seed) {
  await context.addInitScript((item) => {
    const write = Storage.prototype.setItem
    const read = Storage.prototype.getItem
    if (item && read.call(localStorage, 'monsearch_consent') === null) {
      write.call(localStorage, 'monsearch_consent', JSON.stringify(item))
    }
    Storage.prototype.getItem = function (key) {
      if (this === localStorage && key === 'monsearch_consent' && window.fixtureBlockRead) {
        throw new DOMException('test read failure', 'SecurityError')
      }
      return read.call(this, key)
    }
    Storage.prototype.setItem = function (key, value) {
      if (this === localStorage && key === 'monsearch_consent' && window.fixtureBlockWrite) {
        throw new DOMException('test write failure', 'QuotaExceededError')
      }
      return write.call(this, key, value)
    }
  }, seed)
}

async function withFixture(browser, origin, name, config, scenario) {
  const { region = 'non_jp', seed = null } = config
  const fixture = await fixtureContext(browser, origin, region, config)
  const { context, external } = fixture
  try {
    await injectStorage(context, seed)
    const page = await context.newPage()
    page.setDefaultTimeout(9000)
    const pageErrors = []
    page.on('pageerror', error => pageErrors.push(error.message))
    try {
      await scenario(page, fixture)
    } catch (error) {
      if (pageErrors.length) console.error('Browser errors:', pageErrors)
      console.error(name + ': ' + (await page.locator('body').innerText()).slice(0, 800))
      throw error
    }
    if (appMode) {
      assert(!external.some(url => /google-analytics|googletagmanager|calendar\.google/.test(url)))
    } else {
      assert.deepEqual(external, [], 'unexpected application request to an external origin')
    }
    console.log('PASS ' + name)
  } finally {
    await context.close()
  }
}

function button(page, name) {
  return page.getByRole('button', { name, exact: true })
}

async function expectCmpCopy(page, { title, banner, open, descriptions, calendar, close }) {
  const description = page.locator('.cm__desc')
  await description.waitFor()
  assert.equal(await description.innerHTML(), banner.join('<br>'))
  assert.equal(await page.locator('.cm__title').textContent(), title)
  await button(page, open).click()
  const preferenceDescriptions = page.locator('.pm__section-desc')
  await preferenceDescriptions.first().waitFor({ state: 'attached' })
  assert.deepEqual(await preferenceDescriptions.allTextContents(), descriptions)
  assert.equal(await page.locator('.pm__title').textContent(), title)
  await page.getByRole('checkbox', { name: calendar, exact: true }).waitFor()
  await button(page, close).waitFor()
  await page.keyboard.press('Escape')
}

async function jumpPastExpiry(page, expires) {
  await page.clock.setFixedTime(new Date(expires))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expectState(page, { analytics: false, calendar: false })
  await page.clock.setFixedTime(new Date(expires + 1))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
}

async function expectAppConsent(page, expected) {
  await page.waitForFunction(values => {
    const app = document.getElementById('__nuxt')?.__vue_app__
    const view = app?.config.globalProperties.$nuxt?.$consent?.view.value
    if (!view?.hydrated) return false
    const actual = { region: view.region, error: view.error, ...view.allowed }
    return Object.entries(values).every(([key, value]) => actual[key] === value)
  }, expected, { timeout: 20_000 })
}

async function appNavigate(page, url) {
  await page.evaluate(target => {
    const { $router } = document.getElementById('__nuxt').__vue_app__.config.globalProperties
    return $router.push(target)
  }, url)
}

async function verifyApp(browser, origin) {
  const missing = '/phase-three-not-found'
  const access = page => page.locator('.consent-access')
  const settings = page => access(page).getByRole('button', { name: 'Consent settings', exact: true })
  async function expectSettingsDesign(control) {
    const styles = await control.evaluate(el => {
      const { backgroundColor, color, border, display } = getComputedStyle(el)
      const icon = el.querySelector('.mdi-cog')
      return {
        backgroundColor, color, border, display,
        height: el.getBoundingClientRect().height,
        iconColor: icon ? getComputedStyle(icon).color : null,
      }
    })
    assert.equal(styles.backgroundColor, 'rgb(255, 255, 255)')
    assert.equal(styles.color, 'rgb(97, 97, 97)')
    assert.equal(styles.iconColor, styles.color)
    assert.equal(styles.border, '1px solid rgb(189, 189, 189)')
    assert(styles.height >= 44)
    assert(styles.display.startsWith('inline-'))
  }
  const assets = page => {
    const requests = []
    page.on('request', request => { if (/cmp-ui|cookieconsent/i.test(request.url())) requests.push(request.url()) })
    return requests
  }

  await withFixture(browser, origin, 'app JP has no consent controls or CMP JS/CSS', { region: 'jp' }, async (page, f) => {
    const chunks = assets(page)
    await page.goto(origin + '/about')
    await expectAppConsent(page, { region: 'jp', analytics: true, calendar: true })
    await appNavigate(page, '/cards/search')
    await page.waitForURL('**/cards/search')
    assert.equal(await access(page).count(), 0)
    assert.deepEqual(chunks, [])
    assert.equal(f.regionRequests.length, 1)
    const [request] = f.regionRequests
    assert.equal(request.method(), 'GET')
    assert.equal(new URL(request.url()).search, '')
    assert.equal((await request.allHeaders()).referer, undefined)
  })

  await withFixture(browser, origin, 'app direct JP 404 respects a previous non-JP rejection and keyboard settings',
    {}, async (page, f) => {
    const initial = await page.goto(origin + '/about')
    assert.equal(initial.status(), 200)
    await button(page, 'Reject all').click()
    await expectAppConsent(page, { region: 'non_jp', analytics: false, calendar: false })
    const saved = await record(page)
    f.setRegion('jp')
    const chunks = assets(page)
    const response = await page.goto(origin + missing)
    assert.equal(response.status(), 404)
    await page.getByRole('heading', { name: 'ページが見つかりません' }).waitFor()
    await expectAppConsent(page, { region: 'jp', analytics: false, calendar: false })
    await settings(page).waitFor()
    assert.deepEqual(await record(page), saved, 'changing region must not rewrite consent')
    assert.deepEqual(chunks, [], 'showing the settings link must not fetch the CMP')
    const control = settings(page)
    await expectSettingsDesign(control)
    await page.getByRole('link', { name: 'トップページへ戻る' }).focus()
    await page.keyboard.press('Tab')
    const focused = await control.evaluate(el => ({
      keyboardFocus: el.matches(':focus-visible'),
      outline: getComputedStyle(el).outlineStyle,
    }))
    assert.deepEqual(focused, { keyboardFocus: true, outline: 'solid' })
    await page.keyboard.press('Enter')
    const analytics = page.getByRole('checkbox', { name: 'Analytics' })
    await analytics.waitFor()
    assert.equal(await analytics.isChecked(), false)
    await analytics.focus()
    await page.keyboard.press('Space')
    const calendar = page.getByRole('checkbox', { name: 'Calendar' })
    assert.equal(await calendar.isChecked(), false)
    const save = button(page, 'Save settings')
    await save.focus()
    await page.keyboard.press('Enter')
    await expectAppConsent(page, { analytics: true, calendar: false })
    await page.waitForFunction(() => document.activeElement?.textContent?.trim() === 'Consent settings')
    await settings(page).click()
    await button(page, 'Reject all').click()
    await expectAppConsent(page, { analytics: false, calendar: false })
    assert.deepEqual((await record(page)).categories, [])
    assert.equal(f.regionRequests.length, 2, 'one lookup per document')
  })

  for (const outcome of ['reject after expiry', 'cancel after expiry', 'failed save after removal']) {
    const expires = outcome !== 'failed save after removal'
    await withFixture(browser, origin, 'app JP default permission: ' + outcome, {
      region: 'jp', seed: savedChoice(['calendar']),
    }, async (page, f) => {
      await page.goto(origin + '/about')
      await expectAppConsent(page, { region: 'jp', analytics: false, calendar: true })
      await settings(page).waitFor()
      if (expires) {
        const expirationTime = (await record(page)).expirationTime
        // 設定を開く操作とCMPの初回ロードの間に、有効期限を越える。
        await page.route(url => url.pathname.endsWith('/cmp-ui.ts'), async route => {
          await page.clock.setFixedTime(new Date(expirationTime + 1000))
          await route.continue()
        }, { times: 1 })
      } else {
        const other = await f.context.newPage()
        await other.goto(origin + '/about')
        await page.route(url => url.pathname.endsWith('/cmp-ui.ts'), async route => {
          await other.evaluate(() => localStorage.removeItem('monsearch_consent'))
          await route.continue()
        }, { times: 1 })
      }
      await settings(page).click()
      const analytics = page.getByRole('checkbox', { name: 'Analytics' })
      const calendar = page.getByRole('checkbox', { name: 'Calendar' })
      await analytics.waitFor()
      await expectAppConsent(page, { region: 'jp', analytics: true, calendar: true })
      assert.equal(await analytics.isChecked(), false)
      assert.equal(await calendar.isChecked(), false)
      assert.equal(await record(page), null)

      if (outcome === 'cancel after expiry') {
        await button(page, 'Close').click()
        await analytics.waitFor({ state: 'hidden' })
        await expectAppConsent(page, { analytics: true, calendar: true, error: null })
        assert.equal(await record(page), null)
        const withdrawal = await page.evaluate(() =>
          document.getElementById('__nuxt').__vue_app__.config.globalProperties.$nuxt.$consent.analyticsWithdrawal.value)
        assert.equal(withdrawal, undefined)
      } else if (expires) {
        await button(page, 'Reject all').click()
        await expectAppConsent(page, { analytics: false, calendar: false })
        assert.deepEqual((await record(page)).categories, [])
        const confirmed = await page.evaluate(() =>
          document.getElementById('__nuxt').__vue_app__.config.globalProperties.$nuxt.$consent.analyticsWithdrawal.value)
        assert.deepEqual(confirmed, { confirmed: true })
      } else {
        await calendar.check()
        await page.evaluate(() => { window.fixtureBlockWrite = true })
        await button(page, 'Save settings').click()
        await expectAppConsent(page, { error: 'save', analytics: false, calendar: true })
        assert.equal(await record(page), null)
        await page.evaluate(value => {
          window.fixtureBlockWrite = false
          localStorage.setItem('monsearch_consent', JSON.stringify(value))
          document.dispatchEvent(new Event('visibilitychange'))
        }, savedChoice(['analytics', 'calendar']))
        await expectAppConsent(page, { error: 'save', analytics: false, calendar: true })
      }
    })
  }

  await withFixture(browser, origin, 'app non-JP banner and SPA 404 share state in Japanese', {
    locale: 'ja-JP', viewport: { width: 390, height: 844 },
  }, async (page, f) => {
    const response = await page.goto(origin + '/about')
    assert.doesNotMatch(await response.text(), /<details\b[^>]*lang="en"/)
    await expectCmpCopy(page, {
      banner: [
        '当サイトでは、Google AnalyticsやGoogle カレンダーの表示に伴い、アクセスに関する情報がGoogleへ送信されます。',
        '各サービスについて、情報をGoogleへ送信するかどうかを個別に設定できます。',
      ],
      title: '同意設定',
      open: '個別設定',
      calendar: 'カレンダー',
      descriptions: [
        'Google Analyticsによるサイト利用の計測を許可します。',
        'Google カレンダーの読み込みによる、アクセス情報の送信を許可します。',
      ],
      close: '閉じる',
    })
    assert.equal(await page.getByText('Privacy information in English', { exact: true }).count(), 0)
    await button(page, 'すべて拒否').click()
    await expectAppConsent(page, { region: 'non_jp', analytics: false, calendar: false })
    await page.evaluate(() => { window.phaseThreeDocument = true })
    // Nuxtの未登録パスはserverPathFallbackで別の文書になる。同文書のエラーはNuxtの公開APIで起こす。
    await page.evaluate(async (moduleURL) => {
      const { createError, showError } = await import(moduleURL)
      const app = document.getElementById('__nuxt').__vue_app__.config.globalProperties.$nuxt
      app.runWithContext(() => showError(createError({ statusCode: 404 })))
    }, '/_nuxt/@fs/' + root.replaceAll('\\', '/') + 'node_modules/nuxt/dist/app/composables/error.js')
    await page.getByRole('heading', { name: 'ページが見つかりません' }).waitFor()
    assert.equal(await page.evaluate(() => window.phaseThreeDocument), true)
    await expectAppConsent(page, { analytics: false, calendar: false })
    const openSettings = access(page).getByRole('button', { name: '同意設定', exact: true })
    await openSettings.click()
    await button(page, 'すべて許可').click()
    await expectAppConsent(page, { analytics: true, calendar: true })
    await openSettings.click()
    await button(page, 'すべて拒否').click()
    await expectAppConsent(page, { analytics: false, calendar: false })
    await page.evaluate(() => {
      window.fixtureBlockRead = true
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await expectAppConsent(page, { error: 'storage', analytics: false, calendar: false })
    await page.evaluate(() => { window.fixtureBlockRead = false })
    await access(page).getByRole('button', { name: '同意設定を再読み込み', exact: true }).click()
    await button(page, '設定を保存').click()
    await expectAppConsent(page, { error: null, analytics: false, calendar: false })
    assert.equal(f.regionRequests.length, 1)
  })

  await withFixture(browser, origin, 'app unknown on missing API, English fallback and recovery controls', {
    regionStatus: 404, locale: 'fr-FR',
  }, async (page, f) => {
    await page.goto(origin + '/about')
    await expectAppConsent(page, { region: 'unknown', analytics: false, calendar: false })
    await button(page, 'Reject all').click()
    const english = page.locator('details[lang="en"]')
    const summary = english.getByText('Privacy information in English', { exact: true })
    await summary.waitFor()
    assert.equal(await english.getAttribute('open'), null)
    await summary.press('Enter')
    await english.getByText('Region and consent', { exact: false }).waitFor()
    assert.notEqual(await english.getAttribute('open'), null)
    await summary.press('Enter')
    assert.equal(await english.getAttribute('open'), null)
    await expectSettingsDesign(settings(page))
    assert.equal(f.regionRequests.length, 1)
  })

  await withFixture(browser, origin, 'app corrupt JP 404 stays closed until recovery is confirmed', {
    region: 'jp', seed: { ...savedChoice(['analytics']), expirationTime: String(Date.now() + 60_000) },
  }, async (page, f) => {
    const chunks = assets(page)
    await page.goto(origin + missing)
    await expectAppConsent(page, { region: 'jp', error: 'storage', analytics: false, calendar: false })
    const retry = access(page).getByRole('button', { name: 'Reload consent settings' })
    await retry.waitFor()
    assert.deepEqual(chunks, [])
    await retry.click()
    await button(page, 'Close').click()
    assert.equal(await record(page), null)
    await expectAppConsent(page, { error: 'storage', analytics: false, calendar: false })
    await retry.click()
    await button(page, 'Allow all').click()
    await expectAppConsent(page, { error: null, analytics: true, calendar: true })
    assert.equal(f.regionRequests.length, 1)
  })

  await withFixture(browser, origin, 'app unreadable JP storage retries explicitly', {
    region: 'jp', seed: savedChoice(['calendar']),
  }, async (page) => {
    await page.addInitScript(() => { window.fixtureBlockRead = true })
    await page.goto(origin + '/about')
    await expectAppConsent(page, { region: 'jp', error: 'storage', analytics: false, calendar: false })
    await page.evaluate(() => { window.fixtureBlockRead = false })
    await access(page).getByRole('button', { name: 'Reload consent settings' }).click()
    await button(page, 'Save settings').click()
    await expectAppConsent(page, { error: null, analytics: false, calendar: true })
    await settings(page).waitFor()
  })

  const searchPath = '/cards?nm=' + encodeURIComponent('の')
  const count = page => page.locator('.result-count-zone .font-weight-bold').first()
  const cards = page => page.locator('.card-search-result-item')
  let jpResults
  await withFixture(browser, origin, 'app JP search supplies a URL, count and result baseline', {
    region: 'jp',
  }, async (page, f) => {
    await page.goto(origin + searchPath)
    await cards(page).first().waitFor()
    await expectAppConsent(page, { region: 'jp' })
    jpResults = { cards: await cards(page).allTextContents(), count: await count(page).textContent() }
    assert.equal(new URL(page.url()).searchParams.get('nm'), 'の')
    assert(Number(jpResults.count) > jpResults.cards.length, 'test query needs multiple result pages')
    assert.equal(f.regionRequests.length, 1)
  })

  await withFixture(browser, origin, 'app delayed region does not disturb search, navigation or IME focus', {
    regionDelay: 500,
  }, async (page, f) => {
    await page.goto(origin + searchPath, { waitUntil: 'domcontentloaded' })
    const input = page.locator('input[placeholder="簡易検索..."]:visible').first()
    await input.focus()
    await input.fill('の')
    await input.dispatchEvent('compositionstart', { data: 'の' })
    await cards(page).first().waitFor()
    assert.deepEqual(await cards(page).allTextContents(), jpResults.cards)
    assert.equal(await count(page).textContent(), jpResults.count)
    await expectAppConsent(page, { region: 'non_jp', analytics: false, calendar: false })
    assert.equal(await input.evaluate(element => document.activeElement === element), true)
    assert.equal(await input.inputValue(), 'の')
    await input.dispatchEvent('compositionend', { data: 'の' })
    await input.blur()
    await button(page, 'Reject all').click()

    const second = page.locator('.zone-center-pagination .v-pagination__item button').filter({ hasText: /^2$/ })
    await second.click()
    await page.waitForFunction(({ firstCard, firstIndex }) => {
      const range = document.querySelector('.result-count-zone .text-grey-darken-1')?.textContent?.trim()
      const first = document.querySelector('.card-search-result-item')?.textContent
      return range?.startsWith(firstIndex + ' ～') && first != null && first !== firstCard
    }, { firstCard: jpResults.cards[0], firstIndex: jpResults.cards.length + 1 })
    assert.notDeepEqual(await cards(page).allTextContents(), jpResults.cards)
    assert.equal(await count(page).textContent(), jpResults.count)
    assert.equal(new URL(page.url()).searchParams.get('nm'), 'の')

    await input.fill('位相確認用の存在しない検索語')
    await input.press('Enter')
    await page.getByText('該当するカードはありません', { exact: true }).waitFor()
    assert.equal(new URL(page.url()).searchParams.get('nm'), '位相確認用の存在しない検索語')
    await page.goBack()
    await cards(page).first().waitFor()
    assert.equal(new URL(page.url()).searchParams.get('nm'), 'の')
    assert.deepEqual(await cards(page).allTextContents(), jpResults.cards)
    assert.equal(await count(page).textContent(), jpResults.count)
    assert.equal(f.regionRequests.length, 1)
  })

  await withFixture(browser, origin, 'app dataset retry works after a failed region lookup', {
    regionStatus: 503, seed: savedChoice([]),
  }, async (page, f) => {
    let datasetRequests = 0
    await page.route('**/data/cards.json', route => {
      if (++datasetRequests === 1) return route.fulfill({ status: 503, body: 'test failure' })
      return route.fallback()
    })
    await page.goto(origin + searchPath)
    await button(page, '再試行').click()
    await cards(page).first().waitFor()
    await expectAppConsent(page, { region: 'unknown', analytics: false, calendar: false })
    assert.deepEqual(await cards(page).allTextContents(), jpResults.cards)
    assert.equal(await count(page).textContent(), jpResults.count)
    assert.equal(datasetRequests, 2)
    assert.equal(f.regionRequests.length, 1)
  })

  await withFixture(browser, origin, 'app initialization failure keeps the existing recovery link', {}, async (page, f) => {
    const chunks = assets(page)
    await page.route(/\/plugins\/consent\.client\.ts(?:\?|$)/, route => route.fulfill({
      contentType: 'application/javascript',
      body: 'export default function () { throw new Error("Injected consent setup failure"); }',
    }))
    await page.goto(origin + missing)
    const status = access(page).getByRole('status')
    await status.waitFor()
    assert.match(await status.textContent(), /could not load/)
    assert.equal(await access(page).getByRole('button').count(), 0)
    assert.equal(await page.getByRole('link', { name: 'トップページへ戻る' }).getAttribute('href'), '/')
    assert.equal(f.regionRequests.length, 0)
    assert.deepEqual(chunks, [])
  })
}

async function verifyConsentFaultApp(browser, origin) {
  const cases = [
    { locale: 'ja-JP', viewport: { width: 390, height: 844 }, settings: '同意設定',
      retry: '同意設定を再読み込み', notice: '同意設定を読み取れませんでした。', close: '閉じる', save: '設定を保存' },
    { locale: 'en-US', viewport: { width: 1280, height: 900 }, settings: 'Consent settings',
      retry: 'Reload consent settings', notice: 'Consent settings could not be read.', close: 'Close', save: 'Save settings' },
  ]
  const typography = element => {
    const { fontFamily, fontSize, fontWeight, color, lineHeight } = getComputedStyle(element)
    return { fontFamily, fontSize, fontWeight, color, lineHeight }
  }
  const buttonStyle = (element, iconClass) => {
    const style = getComputedStyle(element)
    const icon = element.querySelector(iconClass)
    const properties = ['backgroundColor', 'color', 'border', 'fontFamily', 'fontSize', 'fontWeight', 'borderRadius', 'padding']
    return {
      ...Object.fromEntries(properties.map(property => [property, style[property]])),
      height: element.getBoundingClientRect().height,
      iconSize: getComputedStyle(icon).fontSize,
    }
  }

  for (const copy of cases) {
    await withFixture(browser, origin, 'app corrupt consent layout and keyboard recovery: ' + copy.locale,
      { region: 'jp', seed: savedChoice([]), locale: copy.locale, viewport: copy.viewport }, async (page, f) => {
        await page.goto(origin + '/tournaments')
        await expectAppConsent(page, { region: 'jp', error: null, analytics: false, calendar: false })
        const pageAccess = page.locator('#tournament-calendar .consent-access')
        const reference = await pageAccess.getByRole('button', { name: copy.settings, exact: true })
          .evaluate(buttonStyle, '.mdi-cog')
        const noticeStyle = await page.locator('.calendar-placeholder > p').evaluate(typography)
        const noteSpacing = await page.locator('.calendar-link-note').evaluate(el =>
          el.getBoundingClientRect().top - el.previousElementSibling.getBoundingClientRect().bottom)
        await page.evaluate(() => {
          const saved = JSON.parse(localStorage.getItem('monsearch_consent'))
          saved.expirationTime = String(saved.expirationTime)
          localStorage.setItem('monsearch_consent', JSON.stringify(saved))
          document.dispatchEvent(new Event('visibilitychange'))
        })
        await expectAppConsent(page, { error: 'storage', analytics: false, calendar: false })
        const notices = page.locator('.consent-access .consent-notice')
        assert.deepEqual(await notices.allTextContents(), [copy.notice, copy.notice])
        assert.equal(await page.locator('.consent-access [role="status"]').count(), 1)
        assert.equal(await pageAccess.getByRole('status').textContent(), copy.notice)
        const buttons = page.getByRole('button', { name: copy.retry, exact: true })
        assert.equal(await buttons.count(), 2)

        for (const [index, retry] of (await buttons.all()).entries()) {
          assert.deepEqual(await retry.evaluate(buttonStyle, '.mdi-reload'), reference)
          const layout = await retry.evaluate(el => {
            const control = el.getBoundingClientRect()
            const notice = el.nextElementSibling
            return { gap: notice.getBoundingClientRect().top - control.bottom,
              inViewport: control.left >= 0 && control.right <= document.documentElement.clientWidth }
          })
          assert(reference.height >= 44)
          assert.equal(noteSpacing, 8)
          assert.deepEqual(layout, { gap: noteSpacing, inViewport: true })
          assert.deepEqual(await notices.nth(index).evaluate(typography), noticeStyle)
          await retry.focus()
          await page.keyboard.press('Tab')
          await page.keyboard.press('Shift+Tab')
          assert(await retry.evaluate(el => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle === 'solid'))
          await page.keyboard.press('Enter')
          await button(page, copy.save).waitFor()
          await button(page, copy.close).click()
          await button(page, copy.save).waitFor({ state: 'hidden' })
          await expectAppConsent(page, { error: 'storage' })
        }
        await buttons.last().click()
        await button(page, copy.save).click()
        await expectAppConsent(page, { error: null, analytics: false, calendar: false })
        assert.equal(typeof (await record(page)).expirationTime, 'number')
        assert.equal(f.regionRequests.length, 1, 'retry must stay in the current document')
      })
  }
}

async function verifyCalendarApp(browser, origin) {
  const tournaments = '/tournaments'
  const privacy = 'https://policies.google.com/privacy'
  const calendarFrame = page => page.locator('#tournament-calendar iframe')
  const calendarLink = page => page.getByRole('link', { name: 'カレンダーを別タブで開く', exact: true })
  const calendarSettings = page => page.locator('.calendar-placeholder').getByRole('button', { name: 'Consent settings', exact: true })

  async function interceptCalendar(context) {
    const requests = []
    await context.route('https://calendar.google.com/**', async route => {
      requests.push(route.request())
      await route.fulfill({ contentType: 'text/html', body: '<p>Calendar test response</p>' })
    })
    return requests
  }

  async function expectFrame(page, visible) {
    const frame = calendarFrame(page)
    if (!visible) {
      await frame.waitFor({ state: 'detached' })
      return
    }
    await frame.waitFor()
    assert.equal(await frame.count(), 1)
    assert.equal(await frame.getAttribute('src'), await calendarLink(page).getAttribute('href'))
    assert.equal(await frame.getAttribute('title'), 'モンコレスケジュール（Googleカレンダー）')
    assert.equal(await frame.getAttribute('referrerpolicy'), 'no-referrer')
    await page.frameLocator('#tournament-calendar iframe').getByText('Calendar test response').waitFor()
  }

  await withFixture(browser, origin, 'app Calendar SSR is inert, and JP embeds only on the tournament route', {
    region: 'jp',
  }, async (page, f) => {
    const requests = await interceptCalendar(f.context)
    const response = await page.goto(origin + tournaments)
    assert.equal(response.status(), 200)
    const html = await response.text()
    assert.doesNotMatch(html, /<iframe\b/i)
    assert.doesNotMatch(html, /<link\b[^>]*calendar\.google\.com/i)
    await expectFrame(page, true)
    assert.equal(requests.length, 1)
    assert.equal((await requests[0].allHeaders()).referer, undefined)
    assert.equal(await page.locator('.consent-access').count(), 0)

    await appNavigate(page, '/about')
    await expectFrame(page, false)
    assert.equal(await page.locator('iframe').count(), 0)
    assert.equal(requests.length, 1)
    await appNavigate(page, tournaments)
    await expectFrame(page, true)
    assert.equal(requests.length, 2)
    assert.equal(f.regionRequests.length, 1)
  })

  await withFixture(browser, origin, 'app Calendar purposes, cancellation, withdrawal and expiry are independent', {}, async (page, f) => {
    const requests = await interceptCalendar(f.context)
    await page.goto(origin + tournaments)
    await expectAppConsent(page, { region: 'non_jp', analytics: false, calendar: false })
    await page.getByText(/The embedded calendar is hidden/).waitFor()
    await expectFrame(page, false)
    await button(page, 'Reject all').click()
    assert.equal(requests.length, 0)

    const analytics = page.getByRole('checkbox', { name: 'Analytics' })
    const calendar = page.getByRole('checkbox', { name: 'Calendar' })
    await calendarSettings(page).click()
    await analytics.check()
    await button(page, 'Save settings').click()
    await expectAppConsent(page, { analytics: true, calendar: false })
    await expectFrame(page, false)
    assert.equal(requests.length, 0)

    await calendarSettings(page).click()
    await analytics.uncheck()
    await calendar.check()
    await button(page, 'Save settings').click()
    await expectAppConsent(page, { analytics: false, calendar: true })
    await expectFrame(page, true)
    assert.equal(requests.length, 1)
    const layoutSettings = page.getByRole('button', { name: 'Consent settings', exact: true })
    await layoutSettings.click()
    await calendar.uncheck()
    await page.keyboard.press('Escape')
    await expectFrame(page, true)
    assert.equal(requests.length, 1, 'closing without saving must keep the current iframe')

    await layoutSettings.click()
    await button(page, 'Allow all').click()
    await expectAppConsent(page, { analytics: true, calendar: true })
    await expectFrame(page, true)
    assert.equal(requests.length, 1, 'saving analytics only must keep the current iframe')
    const visibleCalendar = await calendarFrame(page).elementHandle()
    await page.evaluate(() => { window.fixtureBlockWrite = true })
    await layoutSettings.click()
    await analytics.uncheck()
    await button(page, 'Save settings').click()
    await expectAppConsent(page, { error: 'save', analytics: false, calendar: true })
    const pageAccess = page.locator('#tournament-calendar .consent-access')
    const detailedFault = page.getByText('Consent settings could not be saved.', { exact: true })
    await detailedFault.first().waitFor()
    assert.equal(await detailedFault.count(), 2)
    assert.equal(await pageAccess.getByRole('status').textContent(), 'Consent settings could not be saved.')
    assert.equal(await page.locator('.consent-access [role="status"]').count(), 1)
    const footerAccess = page.locator('.consent-access').filter({ has: page.locator('.consent-notice:not([role="status"])') })
    const footerRetry = footerAccess.getByRole('button', { name: 'Reload consent settings', exact: true })
    await footerRetry.focus()
    await page.keyboard.press('Tab')
    await page.keyboard.press('Shift+Tab')
    const retryStyle = await footerRetry.evaluate(el => ({
      focused: el.matches(':focus-visible'),
      outline: getComputedStyle(el).outlineStyle,
      height: el.getBoundingClientRect().height,
      background: getComputedStyle(el).backgroundColor,
      text: getComputedStyle(el).color,
      border: getComputedStyle(el).border,
    }))
    assert.equal(retryStyle.focused, true)
    assert.equal(retryStyle.outline, 'solid')
    assert(retryStyle.height >= 44)
    assert.equal(retryStyle.background, 'rgb(255, 255, 255)')
    assert.equal(retryStyle.text, 'rgb(97, 97, 97)')
    assert.equal(retryStyle.border, '1px solid rgb(189, 189, 189)')
    await page.keyboard.press('Enter')
    await analytics.waitFor()
    await page.keyboard.press('Escape')
    await analytics.waitFor({ state: 'hidden' })
    await expectAppConsent(page, { error: 'save', analytics: false, calendar: true })

    await page.evaluate(() => { window.fixtureBlockWrite = false })
    await pageAccess.getByRole('button', { name: 'Reload consent settings', exact: true }).click()
    await analytics.uncheck()
    await button(page, 'Save settings').click()
    await expectAppConsent(page, { error: null, analytics: false, calendar: true })
    assert(await visibleCalendar.evaluate(el => el === document.querySelector('#tournament-calendar iframe')))
    assert.equal(requests.length, 1, 'a save failure and retry for analytics must preserve the Calendar iframe')

    await layoutSettings.click()
    await analytics.check()
    await calendar.uncheck()
    await button(page, 'Save settings').click()
    await expectAppConsent(page, { analytics: true, calendar: false })
    await expectFrame(page, false)
    assert.equal(requests.length, 1)

    await calendarSettings(page).click()
    await calendar.check()
    await button(page, 'Save settings').click()
    await expectFrame(page, true)
    assert.equal(requests.length, 2)
    await page.clock.setFixedTime(new Date((await record(page)).expirationTime + 1))
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await expectAppConsent(page, { analytics: false, calendar: false })
    await expectFrame(page, false)
    assert.equal(requests.length, 2)
    assert.equal(f.regionRequests.length, 1)
  })

  await withFixture(browser, origin, 'app Calendar remains a manual link when region lookup and CMP fail', {
    regionStatus: 503,
  }, async (page, f) => {
    const requests = await interceptCalendar(f.context)
    await page.route(url => url.pathname.endsWith('/cmp-ui.ts'), route => route.fulfill({ status: 503 }))
    await page.goto(origin + tournaments)
    await expectAppConsent(page, { region: 'unknown', error: 'cmp', analytics: false, calendar: false })
    await page.locator('.calendar-placeholder').getByRole('button', { name: 'Reload consent settings' }).waitFor()
    await expectFrame(page, false)
    const link = calendarLink(page)
    assert.equal(await link.getAttribute('target'), '_blank')
    assert.equal(await link.getAttribute('rel'), 'noopener noreferrer')
    assert.equal(await page.getByRole('link', { name: "Google's Privacy Policy" }).getAttribute('href'), privacy)
    const href = await link.getAttribute('href')
    const saved = await record(page)
    await link.scrollIntoViewIfNeeded()
    await link.hover()
    await link.focus()
    assert.equal(requests.length, 0)

    const [popup] = await Promise.all([page.waitForEvent('popup'), link.click()])
    await popup.waitForURL(href)
    assert.equal(requests.length, 1)
    assert.equal(requests[0].url(), href)
    assert(requests[0].isNavigationRequest())
    assert.equal((await requests[0].allHeaders()).referer, undefined)
    await popup.close()
    assert.deepEqual(await record(page), saved)
    await expectAppConsent(page, { analytics: false, calendar: false })
    await expectFrame(page, false)
  })
}

const port = await localPort()
const origin = 'http://127.0.0.1:' + port
const logs = { value: '' }
const server = spawn(process.execPath, [
  path.join(root, 'node_modules', 'nuxt', 'bin', 'nuxt.mjs'),
  'dev', target, '--no-fork', '--host', '127.0.0.1', '--port', String(port),
], {
  cwd: root,
  env: { ...process.env, NUXT_TELEMETRY_DISABLED: '1', NUXT_PUBLIC_ANALYTICS_ENABLED: 'false' },
  windowsHide: true,
  stdio: ['ignore', 'pipe', 'pipe'],
})
for (const stream of [server.stdout, server.stderr]) {
  stream.on('data', chunk => { logs.value = (logs.value + chunk).slice(-8000) })
}
let browser
try {
  await waitForFixture(origin, server, logs)
  const manual = process.argv.includes('--manual')
  browser = await chromium.launch({
    executablePath: browserPath,
    headless: !manual,
    ignoreDefaultArgs: ['--disable-back-forward-cache'],
  })

  if (manual) {
    const requestedRegion = process.argv.find(arg => arg.startsWith('--region='))?.slice('--region='.length)
    const region = ['jp', 'non_jp', 'unknown'].includes(requestedRegion) ? requestedRegion : 'non_jp'
    const { context } = await fixtureContext(browser, origin, region, {
      regionDelay: 1000,
    })
    await injectStorage(context, null)
    const page = await context.newPage()
    await page.goto(origin, { waitUntil: 'domcontentloaded' })
    console.log((appMode ? 'monsearch: ' : 'IME fixture: ') + origin + ' — close the browser to finish.')
    await once(browser, 'disconnected')
  } else if (faultMode) {
    await verifyConsentFaultApp(browser, origin)
  } else if (appMode) {
    await verifyApp(browser, origin)
    await verifyConsentFaultApp(browser, origin)
    await verifyCalendarApp(browser, origin)
  } else {
    await withFixture(browser, origin, 'JP gating and lazy CMP', { region: 'jp' }, async (page, f) => {
      const assets = []
      page.on('request', request => assets.push(request.url()))
      await page.goto(origin)
      await expectState(page, { region: 'jp', analytics: true, calendar: true })
      assert.equal(f.regionRequests.length, 1)
      assert(!assets.some(url => /cookieconsent|cmp-ui/.test(url)), 'JP must not request the CMP chunk')
      await page.getByTestId('search').fill('検索')
      await page.getByTestId('attempt').click()
      await expectState(page, { 'analytics-starts': 1, 'calendar-starts': 1 })
    })

    await withFixture(browser, origin, 'initial choice, cancel, unchanged save, independent withdrawal', {}, async page => {
      await page.goto(origin)
      await page.clock.setFixedTime(new Date())
      await expectCmpCopy(page, {
        banner: [
          'When you use Google Analytics or view Google Calendar on this site, information about your visit is sent to Google.',
          'You can choose separately for each service whether to allow this information to be sent to Google.',
        ],
        title: 'Consent settings',
        open: 'Settings',
        calendar: 'Calendar',
        descriptions: [
          'Allow Google Analytics to measure how this site is used.',
          'Allow information about your visit to be sent to Google when Google Calendar is loaded.',
        ],
        close: 'Close',
      })
      await button(page, 'Allow all').click()
      await expectState(page, { analytics: true, calendar: true })
      const allowance = await record(page)
      assert.equal(allowance.expirationTime - Date.parse(allowance.lastConsentTimestamp), 182 * 86400000)
      await page.clock.setFixedTime(new Date(Date.parse(allowance.lastConsentTimestamp) + 1000))
      await page.getByTestId('settings').click()
      await page.getByRole('checkbox', { name: 'Analytics' }).uncheck()
      await page.keyboard.press('Escape')
      await expectState(page, { analytics: true, calendar: true })
      assert.deepEqual(await record(page), allowance, 'discarding edits must not write a record')

      await page.getByTestId('settings').click()
      await button(page, 'Save settings').click()
      await expectState(page, { analytics: true, calendar: true })
      assert.deepEqual(await record(page), allowance, 'unchanged save must not extend the expiry')

      await page.getByTestId('settings').click()
      await page.getByRole('checkbox', { name: 'Analytics' }).uncheck()
      const cursor = JSON.parse(await page.getByTestId('events').textContent()).length
      await button(page, 'Save settings').click()
      await expectState(page, { analytics: false, calendar: true })
      const withdrawalCallback = 'callback-change:' + JSON.stringify([['analytics'], ['calendar']])
      await page.waitForFunction(({ start, callback }) => {
        const events = JSON.parse(document.querySelector('[data-testid="events"]').textContent).slice(start)
        return events.includes('analytics-off') && events.includes(callback)
      }, { start: cursor, callback: withdrawalCallback })
      const events = JSON.parse(await page.getByTestId('events').textContent()).slice(cursor)
      const off = events.indexOf('analytics-off')
      const change = events.indexOf(withdrawalCallback)
      assert(off >= 0 && change >= 0 && off < change, 'this withdrawal must precede its onChange')
      await page.getByTestId('attempt').click()
      await expectState(page, { 'analytics-starts': 0, 'calendar-starts': 1 })
    })

    await withFixture(browser, origin, 'failed write latches withdrawal and the same selection can be retried',
      { seed: savedChoice(['analytics', 'calendar']) }, async page => {
        await page.goto(origin)
        await expectState(page, { analytics: true, calendar: true })
        const old = await record(page)
        await page.evaluate(() => { window.fixtureBlockWrite = true })
        await page.getByTestId('settings').click()
        await button(page, 'Reject all').click()
        await expectState(page, { analytics: false, calendar: false, error: 'save' })
        assert.deepEqual(await record(page), old, 'old permission must really remain for this test')
        await page.getByTestId('attempt').click()
        await expectState(page, { 'analytics-starts': 0, 'calendar-starts': 0 })
        await page.evaluate(() => { window.fixtureBlockWrite = false })
        await page.getByTestId('retry').click()
        await button(page, 'Reject all').click()
        await expectState(page, { analytics: false, calendar: false, error: 'none' })
        assert.deepEqual((await record(page)).categories, [])
      })

    await withFixture(browser, origin, 'expiry equality closes the gate and shows a re-consent UI',
      { region: 'unknown', seed: savedChoice(['analytics', 'calendar']) }, async page => {
        await page.goto(origin)
        await expectState(page, { analytics: true, calendar: true })
        await jumpPastExpiry(page, (await record(page)).expirationTime)
        await button(page, 'Allow all').click()
        await expectState(page, { analytics: true, calendar: true })
        assert((await record(page)).expirationTime > await page.evaluate(() => Date.now()))
      })

    await withFixture(browser, origin, 'revision mismatch requires a new choice',
      { seed: savedChoice(['analytics', 'calendar'], { revision: 0 }) }, async page => {
        await page.goto(origin)
        await expectState(page, { region: 'non_jp', analytics: false, calendar: false })
        await button(page, 'Allow all').click()
        await expectState(page, { analytics: true, calendar: true })
        assert.equal((await record(page)).revision, 1)
      })

    await withFixture(browser, origin, 'another tab updates the effective gate',
      { seed: savedChoice(['analytics', 'calendar']) }, async (page, { context }) => {
        await page.goto(origin)
        const other = await context.newPage()
        await other.goto(origin)
        await expectState(other, { analytics: true, calendar: true })
        await other.getByTestId('settings').click()
        await button(other, 'Reject all').click()
        await expectState(page, { analytics: false, calendar: false })
        await page.getByTestId('settings').click()
        assert.equal(await page.getByRole('checkbox', { name: 'Analytics' }).isChecked(), false)
      })

    await withFixture(browser, origin, 'initialization racing a grant does not publish it before reinitializing',
      { seed: savedChoice(['calendar']) }, async (page, { context }) => {
        // run 本体は実CMPに委譲し、fixtureでだけPromiseの完了を遅らせる。
        await page.addInitScript(() => {
          window.fixtureCmpRuns = 0
          window.fixtureStorageEvents = 0
          window.addEventListener('storage', event => {
            if (event.key === 'monsearch_consent') window.fixtureStorageEvents++
          })
          window.fixturePauseCmp = () => new Promise(resolve => {
            window.fixtureCmpRuns++
            window.fixtureResumeCmp = resolve
          })
        })
        await page.route(url => url.pathname.endsWith('/cmp-ui.ts'), async route => {
          const res = await route.fetch()
          const source = await res.text()
          const signature = 'export function run(lifecycle)'
          assert(source.includes(signature), 'fixture must instrument the real CMP adapter')
          const body = source.replace(signature, 'function runActual(lifecycle)')
            + '\nexport async function run(lifecycle) { await runActual(lifecycle); await window.fixturePauseCmp(); }'
          await route.fulfill({ response: res, body })
        })
        await page.goto(origin)
        await page.waitForFunction(() => window.fixtureCmpRuns === 1)
        await expectState(page, { analytics: false, calendar: false })
        const other = await context.newPage()
        await other.goto(origin)
        await other.evaluate(value => localStorage.setItem('monsearch_consent', JSON.stringify(value)), savedChoice(['analytics', 'calendar']))
        await page.waitForFunction(() => window.fixtureStorageEvents === 1)
        // 更新の通知が先に処理される場合も、古いrunの完了は許可を確定できない。
        await page.evaluate(() => window.fixtureResumeCmp())
        await page.waitForFunction(() => window.fixtureCmpRuns === 2)
        await expectState(page, { analytics: false, calendar: false })
        const events = JSON.parse(await page.getByTestId('events').textContent())
        assert(!events.includes('analytics-on'), 'a stale CMP instance must not grant analytics')
        await page.evaluate(() => window.fixtureResumeCmp())
        await expectState(page, { analytics: true, calendar: true })
        await page.getByTestId('settings').click()
        assert.equal(await page.getByRole('checkbox', { name: 'Analytics' }).isChecked(), true)
      })

    await withFixture(browser, origin, 'read recovery requires saving, and unchanged confirmation preserves expiry',
      { seed: savedChoice(['analytics', 'calendar']) }, async page => {
        await page.addInitScript(() => { window.fixtureBlockRead = true })
        await page.goto(origin)
        await expectState(page, { analytics: false, calendar: false, error: 'storage' })
        await page.evaluate(() => { window.fixtureBlockRead = false })
        const saved = await record(page)
        await page.getByTestId('retry').click()
        await button(page, 'Close').click()
        await expectState(page, { analytics: false, calendar: false, error: 'storage' })
        await page.getByTestId('retry').click()
        await button(page, 'Save settings').click()
        await expectState(page, { analytics: true, calendar: true, error: 'none' })
        assert.deepEqual(await record(page), saved)
      })

    const corrupt = savedChoice(['analytics'])
    corrupt.expirationTime = String(corrupt.expirationTime)
    await withFixture(browser, origin, 'explicit retry replaces a corrupt record accepted by the CMP',
      { seed: corrupt }, async page => {
        await page.goto(origin)
        await expectState(page, { analytics: false, calendar: false, error: 'storage' })
        assert.deepEqual(await record(page), corrupt)
        await page.getByTestId('retry').click()
        const analytics = page.getByRole('checkbox', { name: 'Analytics' })
        await analytics.waitFor()
        assert.equal(await analytics.isChecked(), false, 'corrupt grant must not be presented as a current selection')
        await expectState(page, { analytics: false, calendar: false })
        await analytics.check()
        await button(page, 'Save settings').click()
        await expectState(page, { analytics: true, calendar: false, error: 'none' })
        assert.equal(typeof (await record(page)).expirationTime, 'number')
      })

    await withFixture(browser, origin, 'late automatic focus leaves the search input and composition in place',
      {}, async page => {
        await page.goto(origin, { waitUntil: 'domcontentloaded' })
        await button(page, 'Allow all').waitFor()
        const search = page.getByTestId('search')
        await search.focus()
        await search.fill('検索')
        await search.dispatchEvent('compositionstart')
        await delay(350)
        assert.equal(await search.evaluate(element => document.activeElement === element), true)
        assert.equal(await search.inputValue(), '検索')
        await search.dispatchEvent('compositionend')
      })

    await withFixture(browser, origin, 'BFCache restores the document and rechecks an expired decision',
      { seed: savedChoice(['analytics', 'calendar']) }, async (page, f) => {
        await page.addInitScript(() => {
          window.addEventListener('pageshow', event => {
            if (event.persisted) {
              const out = document.querySelector('[data-testid="persisted"]')
              if (out) out.textContent = 'yes'
            }
          })
        })
        await page.goto(origin)
        await expectState(page, { analytics: true, calendar: true })
        const expires = await page.evaluate(() => {
          const cache = JSON.parse(localStorage.getItem('monsearch_consent'))
          cache.expirationTime = Date.now() + 3000
          localStorage.setItem('monsearch_consent', JSON.stringify(cache))
          document.dispatchEvent(new Event('visibilitychange'))
          return cache.expirationTime
        })
        await page.goto(origin + '/away')
        await expectState(page, { region: 'non_jp' })
        const calls = f.regionRequests.length
        await page.waitForFunction(deadline => Date.now() > deadline, expires)
        await page.goBack({ waitUntil: 'commit' })
        await expectState(page, { persisted: 'yes', analytics: false, calendar: false })
        await button(page, 'Allow all').waitFor()
        assert.equal(f.regionRequests.length, calls)
      })
  }
} catch (error) {
  if (logs.value && !browser) console.error(logs.value)
  throw error
} finally {
  if (browser?.isConnected()) await browser.close()
  server.kill()
}
