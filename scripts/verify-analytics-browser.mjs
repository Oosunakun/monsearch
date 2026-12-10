import assert from 'node:assert/strict'
import { readFile, stat, readdir } from 'node:fs/promises'
import { setTimeout as delay } from 'node:timers/promises'
import { resolve, extname, sep } from 'node:path'
import { chromium } from 'playwright-core'
import { isCmpAsset } from './verify-analytics-artifact.mjs'

// 本番originをPlaywrightのrouteでローカルartifactへ差し替える。外部へ送信しない。
const root = resolve(process.argv[2] || '.output/public')
const origin = 'https://monsearch.gifumoko.net'
const enabled = process.env.NUXT_PUBLIC_ANALYTICS_ENABLED === 'true'
const browser = await chromium.launch({
  executablePath: process.env.ANALYTICS_BROWSER_PATH || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  headless: true,
})
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' }
try {
  const requests = []
  const cmpFiles = new Set()
  for (const name of await readdir(resolve(root, '_nuxt'))) {
    if (!/\.(?:js|css)$/.test(name)) continue
    const source = await readFile(resolve(root, '_nuxt', name), 'utf8')
    if (isCmpAsset(source)) cmpFiles.add('/_nuxt/' + name)
  }
  assert(cmpFiles.size > 0, 'CMP assets must be identifiable')
  let tagRequests = 0
  let blocked = false
  let datasetFailure = false
  let region = 'jp'
  let regionStatus = 200
  let calendarRequests = 0
  let measureRequests = 0
  let delayTag
  async function testContext() {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en-US', serviceWorkers: 'block' })
    await context.route('**/*', async route => {
    const url = new URL(route.request().url())
    requests.push(url.pathname)
    if (url.hostname === 'www.googletagmanager.com') {
      tagRequests++
      if (blocked) return route.abort()
      const delay = delayTag
      const fulfill = () => route.fulfill({ contentType: 'text/javascript', body: `
        window.__tagCommands = [];
        window.__fixtureMeasureRequests = [];
        const layer = window.dataLayer;
        const push = layer.push.bind(layer);
        for (const args of layer) window.__tagCommands.push(Array.from(args));
        layer.push = function(args) {
          const command = Array.from(args);
          window.__tagCommands.push(command);
          if (command[0] === 'config' && !window['ga-disable-' + command[1]]) {
            document.cookie = '_ga=synthetic; Path=/; Secure';
            document.cookie = '_ga_' + command[1].slice(2) + '=synthetic; Path=/; Secure';
          }
          if (command[0] === 'event') {
            const request = fetch('https://www.google-analytics.com/g/collect', { mode: 'no-cors' }).catch(() => {});
            window.__fixtureMeasureRequests.push(request);
          }
          return push(args);
        };
      ` })
      if (!delay) return fulfill()
      // 撤回後に実際の応答を解放する。ブラウザーが要求をキャンセルしていた場合も完了を記録する。
      const response = delay.ready.then(fulfill).catch(error => {
        if (!/closed|canceled|cancelled|invalid interception/i.test(error.message)) throw error
      })
      delay.responses.push(response)
      return response
    }
    if (url.hostname === 'calendar.google.com') {
      calendarRequests++
      return route.fulfill({ contentType: 'text/html', body: '<p>Calendar fixture</p>' })
    }
    if (url.hostname.endsWith('google-analytics.com')) {
      measureRequests++
      return route.fulfill({ status: 204 })
    }
    if (url.origin !== origin && url.origin !== 'https://fork.example') return route.abort()
    if (url.pathname === '/api/consent-region') return route.fulfill({
      status: regionStatus, json: { region }, headers: { 'Cache-Control': 'no-store' },
    })
    if (url.pathname === '/data/cards.json' && datasetFailure) return route.fulfill({ status: 503, body: 'temporary failure' })
    const path = resolve(root, '.' + decodeURIComponent(url.pathname))
    if (path !== root && !path.startsWith(root + sep)) return route.abort()
    let file
    for (const candidate of [path, path + '.html', path + '/index.html']) {
      try { if ((await stat(candidate)).isFile()) { file = candidate; break } } catch { /* 次候補 */ }
    }
    if (!file) return route.fulfill({ status: 404, contentType: 'text/html', body: await readFile(resolve(root, '404.html')) })
    return route.fulfill({ contentType: types[extname(file)] || 'application/octet-stream', body: await readFile(file) })
    })
    return context
  }
  const traffic = () => [tagRequests, measureRequests]
  // 外部iframe等のload状態から分離し、模擬fetchの完了と対象通信だけの安定を待つ。
  async function settleTraffic(page) {
    const drain = () => page.evaluate(async () => {
      await Promise.all(window.__fixtureMeasureRequests ?? [])
    })
    for (let attempt = 0; attempt < 12; attempt++) {
      await drain()
      const before = traffic()
      await delay(500)
      await drain()
      const after = traffic()
      if (before.every((count, index) => count === after[index])) return after
    }
    throw new Error('GA4 fixture traffic did not settle')
  }

  const context = await testContext()
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const events = () => page.evaluate(() => (window.__tagCommands ?? []).filter(args => args[0] === 'event'))
  const waitResults = count => page.waitForFunction(count => (window.__tagCommands ?? []).filter(args => args[1] === 'search_results').length === count, count)
  const routerPush = path => page.evaluate(path => document.querySelector('#__nuxt').__vue_app__.config.globalProperties.$router.push(path), path)
  // 最初の要求と許可確定の順序に依存せず、許可後の明示retryで直リンクの契約を確認する。
  datasetFailure = enabled
  await page.goto(origin + '/cards?nm=検証用の存在しないカード名', { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('input[placeholder="簡易検索..."]')
  if (enabled) {
    await page.getByRole('button', { name: '再試行' }).waitFor()
    await page.waitForFunction(() => window.__tagCommands?.some(args => args[1] === 'page_view'))
    datasetFailure = false
    await page.getByRole('button', { name: '再試行' }).click()
    await waitResults(1)
    assert.deepEqual(await page.evaluate(() => window.__tagCommands.slice(0, 4).map(args => args[0])),
      ['consent', 'consent', 'js', 'config'])
    const consentCommands = await page.evaluate(() => window.__tagCommands.slice(0, 2).map(args => args[2]))
    assert.deepEqual(consentCommands, [
      { analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' },
      { analytics_storage: 'granted' },
    ])
    assert.equal((await events()).filter(args => args[1] === 'page_view').length, 1, JSON.stringify(await events()))
    assert.equal((await events()).at(-1)[2].search_mode, 'direct')
    assert.equal((await events()).at(-1)[2].zero_results, 1)
    await routerPush('/about')
    await page.getByText('アクセス解析とプライバシー', { exact: true }).waitFor()
    await page.evaluate(() => {
      window.__navDiagnostics = []
      window.addEventListener('popstate', () => window.__navDiagnostics.push('popstate'), { capture: true })
      const router = document.querySelector('#__nuxt').__vue_app__.config.globalProperties.$router
      router.beforeEach((to, from) => { window.__navDiagnostics.push(['before', to.fullPath, from.fullPath]) })
      router.afterEach((to, from, failure) => { window.__navDiagnostics.push(['after', to.fullPath, from.fullPath, !!failure]) })
    })
    await page.goBack(); await waitResults(2)
    assert.equal((await events()).at(-1)[2].search_mode, 'history', JSON.stringify(await page.evaluate(() => window.__navDiagnostics)))
    const input = page.locator('input[placeholder="簡易検索..."]').first()
    await input.fill('簡易検索の検証用カード'); await input.press('Enter'); await waitResults(3)
    assert.equal((await events()).at(-1)[2].search_mode, 'quick')
    assert.equal(new URL((await events()).at(-1)[2].page_location).searchParams.get('nm'), '簡易検索の検証用カード')
    const before = await events()
    await input.press('Enter')
    await page.waitForTimeout(300)
    assert.equal((await events()).length, before.length + 1)
    assert.equal((await events()).at(-1)[1], 'search_submit')
    await routerPush('/cards/search?nm=詳細検索の検証用カード')
    await page.getByRole('button', { name: 'この条件で検索' }).click()
    await waitResults(4)
    assert.equal((await events()).at(-1)[2].search_mode, 'advanced')
    await routerPush('/cards'); await waitResults(5)
    const beforeControls = (await events()).length
    await page.locator('.zone-center-pagination .v-pagination__item button').filter({ hasText: /^2$/ }).click()
    await page.locator('.card-search-result-item').first().waitFor()
    await page.getByRole('button', { name: /カードNo/ }).first().click()
    await page.locator('.v-overlay--active .v-list-item').filter({ hasText: '攻撃力' }).click()
    await page.locator('.card-search-result-item').first().waitFor()
    assert.equal((await events()).length, beforeControls, 'ページ送り・sortは計測を増やさない')
    await routerPush('/cards?kw=' + 'あ'.repeat(200) + '&nm=長文条件の検証用カード')
    await waitResults(6)
    const long = (await events()).at(-1)[2]
    assert.equal(long.query_truncated, 1)
    assert(!new URL(long.page_location).searchParams.has('kw'))
    assert.equal(new URL(long.page_location).searchParams.get('nm'), '長文条件の検証用カード')
    // 別documentでdataset取得失敗→retryを再現する（成功済みcacheを使わない）。
    datasetFailure = true
    const retry = await context.newPage()
    retry.on('pageerror', error => errors.push(error.message))
    await retry.goto(origin + '/cards?nm=再試行の検証用カード', { waitUntil: 'domcontentloaded' })
    await retry.getByRole('button', { name: '再試行' }).waitFor()
    assert.equal(await retry.evaluate(() => (window.__tagCommands ?? []).filter(args => args[1] === 'search_results').length), 0)
    datasetFailure = false
    await retry.getByRole('button', { name: '再試行' }).click()
    await retry.waitForFunction(() => (window.__tagCommands ?? []).filter(args => args[1] === 'search_results').length === 1)
    await retry.close()
    // script通信失敗は新しいdocumentで再現し、検索の0件表示を確認する。
    blocked = true
    await page.reload({ waitUntil: 'domcontentloaded' })
    await page.getByText('該当するカードはありません', { exact: true }).waitFor()
    assert.equal((await events()).length, 0)
    blocked = false
  } else {
    await page.getByText('該当するカードはありません', { exact: true }).waitFor()
    await routerPush('/about')
    assert.equal(tagRequests, 0)
    assert.equal((await context.cookies()).filter(cookie => cookie.name.startsWith('_ga')).length, 0)
  }
  const normalJpCmpRequests = requests.filter(path => cmpFiles.has(path))
  console.log('PASS JP search events and origin policy')
  const requestsBeforeFork = tagRequests
  const fork = await context.newPage()
  await fork.goto('https://fork.example/cards?nm=別オリジンの検証用カード', { waitUntil: 'domcontentloaded' })
  await fork.getByText('該当するカードはありません', { exact: true }).waitFor()
  assert.equal(tagRequests, requestsBeforeFork, '別originでは有効artifactでもtagを読まない')
  assert.deepEqual(errors, [])
  await settleTraffic(page)
  await settleTraffic(fork)
  await context.close()
  const btn = (page, name) => page.getByRole('button', { name, exact: true })
  const consentState = (page, expected) => page.waitForFunction(values => {
    const nuxt = document.querySelector('#__nuxt')?.__vue_app__?.config.globalProperties.$nuxt
    const view = nuxt?.$consent?.view.value
    return view?.hydrated && Object.entries(values).every(([key, value]) =>
      ({ region: view.region, error: view.error, ...view.allowed })[key] === value)
  }, expected)
  const mockEvents = page => page.evaluate(() => (window.__tagCommands ?? []).filter(args => args[0] === 'event'))
  const visibleFrame = page => page.locator('#tournament-calendar iframe')
  for (const [analytics, calendar] of [[false, false], [true, false], [false, true], [true, true]]) {
    region = 'non_jp'
    regionStatus = 200
    const isolated = await testContext()
    const trial = await isolated.newPage()
    const baseline = [tagRequests, calendarRequests, measureRequests]
    await trial.goto(origin + '/tournaments')
    await consentState(trial, { region: 'non_jp', analytics: false, calendar: false })
    await settleTraffic(trial)
    assert.deepEqual([tagRequests, calendarRequests, measureRequests], baseline)
    assert.equal(await visibleFrame(trial).count(), 0)
    assert.deepEqual((await isolated.cookies()).filter(cookie => cookie.name.startsWith('_ga')), [])
    if (analytics === calendar) await btn(trial, analytics ? 'Allow all' : 'Reject all').click()
    else {
      await trial.locator('.calendar-placeholder').getByRole('button', { name: 'Consent settings', exact: true }).click()
      await trial.getByRole('checkbox', { name: analytics ? 'Analytics' : 'Tournament calendar', exact: true }).check()
      await btn(trial, 'Save settings').click()
    }
    await consentState(trial, { analytics, calendar })
    if (calendar) await trial.frameLocator('#tournament-calendar iframe').getByText('Calendar fixture').waitFor()
    if (enabled && analytics) await trial.waitForFunction(() => window.__tagCommands?.some(args => args[1] === 'page_view'))
    await settleTraffic(trial)
    assert.equal(tagRequests - baseline[0], Number(enabled && analytics))
    assert.equal(calendarRequests - baseline[1], Number(calendar))
    assert.equal(measureRequests - baseline[2], Number(enabled && analytics))
    assert.equal((await mockEvents(trial)).filter(args => args[1] === 'page_view').length, Number(enabled && analytics))
    if (!calendar) assert.equal(await visibleFrame(trial).count(), 0)
    await isolated.close()
    console.log('PASS consent matrix ' + JSON.stringify({ analytics, calendar }))
  }

  region = 'jp'
  regionStatus = 503
  const failureContext = await testContext()
  const failurePage = await failureContext.newPage()
  const baseline = [tagRequests, calendarRequests, measureRequests]
  await failurePage.goto(origin + '/cards?nm=検証用の存在しないカード名')
  await failurePage.getByText('該当するカードはありません', { exact: true }).waitFor()
  await consentState(failurePage, { region: 'unknown', analytics: false, calendar: false })
  await btn(failurePage, 'Reject all').waitFor()
  await settleTraffic(failurePage)
  assert.deepEqual([tagRequests, calendarRequests, measureRequests], baseline)
  await btn(failurePage, 'Allow all').click()
  if (enabled) {
    await failurePage.waitForFunction(() => window.__tagCommands?.some(args => args[1] === 'page_view'))
    assert.deepEqual(await settleTraffic(failurePage), [baseline[0] + 1, baseline[2] + 1])
    assert.deepEqual((await mockEvents(failurePage)).map(args => args[1]), ['page_view'])
  } else {
    assert.deepEqual(await settleTraffic(failurePage), [baseline[0], baseline[2]])
  }
  await failureContext.close()
  console.log('PASS API failure, static search and no replay')
  regionStatus = 200

  if (enabled) {
    // 実際のrouter guardとCMP操作で、許可成立と遷移確定を別のタイミングにする。
    region = 'non_jp'
    const racing = await testContext()
    const race = await racing.newPage()
    await race.goto(origin + '/about')
    await consentState(race, { analytics: false })
    await race.evaluate(() => {
      const nuxt = document.querySelector('#__nuxt').__vue_app__.config.globalProperties.$nuxt
      nuxt.$router.beforeResolve(to => {
        if (to.path !== '/cards') return
        return new Promise(resolve => { window.fixtureFinishNavigation = resolve })
      })
    })
    const quickSearch = race.locator('input[placeholder="簡易検索..."]').first()
    await quickSearch.fill('同意確定中のSPA遷移')
    await quickSearch.press('Enter')
    await race.waitForFunction(() => typeof window.fixtureFinishNavigation === 'function')
    await btn(race, 'Allow all').click()
    await race.waitForFunction(() => window.__tagCommands?.some(args => args[1] === 'page_view'))
    assert.deepEqual((await mockEvents(race)).map(args => args[1]), ['page_view'])
    assert.equal(new URL((await mockEvents(race))[0][2].page_location).pathname, '/about')
    await race.evaluate(() => window.fixtureFinishNavigation())
    await race.getByText('該当するカードはありません', { exact: true }).waitFor()
    await settleTraffic(race)
    const raceEvents = await mockEvents(race)
    assert.deepEqual(raceEvents.map(args => args[1]), ['page_view', 'page_view', 'search_results'])
    // 許可前のクイック検索intentは引き継がず、許可前に作った遷移の既存分類を保つ。
    assert.equal(raceEvents.at(-1)[2].search_mode, 'direct')
    assert.deepEqual(raceEvents.filter(args => args[1] === 'page_view')
      .map(args => new URL(args[2].page_location).pathname), ['/about', '/cards'])
    await racing.close()
    console.log('PASS consent granted during pending SPA navigation')
  }

  if (enabled) {
    const withdrawalContext = await testContext()
    const trial = await withdrawalContext.newPage()
    const path = origin + '/tournaments?probe=1#tournament-calendar'
    region = 'non_jp'
    await trial.goto(path)
    await btn(trial, 'Allow all').click()
    await trial.waitForFunction(() => window.__tagCommands?.some(args => args[1] === 'page_view'))
    await trial.getByRole('button', { name: 'Consent settings', exact: true }).click()
    await trial.getByRole('checkbox', { name: 'Analytics', exact: true }).uncheck()
    const beforeWithdrawal = await settleTraffic(trial)
    await Promise.all([trial.waitForEvent('domcontentloaded'), btn(trial, 'Save settings').click()])
    assert.equal(trial.url(), path)
    await consentState(trial, { analytics: false, calendar: true })
    await trial.frameLocator('#tournament-calendar iframe').getByText('Calendar fixture').waitFor()
    assert.deepEqual(await settleTraffic(trial), beforeWithdrawal, 'withdrawal must not start a tag or measurement')
    assert.deepEqual(await mockEvents(trial), [])
    assert.equal((await withdrawalContext.cookies()).filter(cookie => cookie.name.startsWith('_ga')).length, 0)
    await trial.getByRole('button', { name: 'Consent settings', exact: true }).click()
    await btn(trial, 'Allow all').click()
    await trial.waitForFunction(() => window.__tagCommands?.some(args => args[1] === 'page_view'))
    assert.deepEqual((await mockEvents(trial)).map(args => args[1]), ['page_view'])
    await settleTraffic(trial)
    await withdrawalContext.close()
    console.log('PASS same URL after withdrawal and fresh document')
  }
  region = 'unknown'
  const safe = await testContext()
  await safe.addInitScript(() => {
    const get = Storage.prototype.getItem
    Storage.prototype.getItem = function(key) {
      if (key === 'monsearch_consent' && this === localStorage) throw new DOMException('fixture', 'SecurityError')
      return get.call(this, key)
    }
  })
  const bad = await safe.newPage()
  const beforeBad = [tagRequests, calendarRequests, measureRequests]
  await bad.goto(origin + '/tournaments')
  await consentState(bad, { region: 'unknown', analytics: false, calendar: false, error: 'storage' })
  assert.equal(await visibleFrame(bad).count(), 0)
  await settleTraffic(bad)
  assert.deepEqual([tagRequests, calendarRequests, measureRequests], beforeBad)
  const miss = await bad.goto(origin + '/test-only-missing')
  assert.equal(miss.status(), 404)
  await bad.getByRole('heading', { name: 'ページが見つかりません' }).waitFor()
  await consentState(bad, { analytics: false, calendar: false, error: 'storage' })
  await settleTraffic(bad)
  assert.deepEqual([tagRequests, calendarRequests, measureRequests], beforeBad)
  await safe.close()
  console.log('PASS unreadable storage and 404')

  if (enabled) {
    region = 'non_jp'
    const expired = await testContext()
    const trial = await expired.newPage()
    await trial.goto(origin + '/tournaments')
    await btn(trial, 'Allow all').click()
    await trial.waitForFunction(() => window.__tagCommands?.some(args => args[1] === 'page_view'))
    const beforeExpiry = await settleTraffic(trial)
    await trial.evaluate(() => { window.fixtureDocument = true })
    const deadline = await trial.evaluate(() => JSON.parse(localStorage.getItem('monsearch_consent')).expirationTime)
    await trial.clock.setFixedTime(new Date(deadline + 1))
    await trial.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await consentState(trial, { analytics: false, calendar: false })
    await visibleFrame(trial).waitFor({ state: 'detached' })
    assert.deepEqual(await settleTraffic(trial), beforeExpiry, 'expiry must not start a tag or measurement')
    await btn(trial, 'Allow all').click()
    await consentState(trial, { analytics: true, calendar: true })
    await trial.getByText('Reload this page to resume analytics.').first().waitFor()
    assert.deepEqual(await settleTraffic(trial), beforeExpiry, 'the retired document must stay silent after re-consent')
    assert.equal(await trial.evaluate(() => window.fixtureDocument), true)
    await expired.close()

    const noWrite = await testContext()
    await noWrite.addInitScript(() => {
      const set = Storage.prototype.setItem
      Storage.prototype.setItem = function(key, value) {
        if (key === 'monsearch_consent' && window.fixtureBlockSave) throw new DOMException('fixture', 'QuotaExceededError')
        return set.call(this, key, value)
      }
    })
    const write = await noWrite.newPage()
    await write.goto(origin + '/about?probe=1')
    await btn(write, 'Allow all').click()
    await write.waitForFunction(() => window.__tagCommands?.some(args => args[1] === 'page_view'))
    await write.evaluate(() => { window.fixtureBlockSave = true; window.fixtureDocument = true })
    await btn(write, 'Consent settings').click()
    await write.getByRole('checkbox', { name: 'Analytics', exact: true }).uncheck()
    const beforeSaveFailure = await settleTraffic(write)
    await btn(write, 'Save settings').click()
    await consentState(write, { analytics: false, calendar: true, error: 'save' })
    assert.equal(await write.evaluate(() => window.fixtureDocument), true)
    assert.equal((await noWrite.cookies()).filter(cookie => cookie.name.startsWith('_ga')).length, 0)
    assert.deepEqual(await settleTraffic(write), beforeSaveFailure, 'a failed save must not resume measurement')
    await write.evaluate(() => { window.fixtureBlockSave = false })
    await btn(write, 'Retry consent settings').click()
    await write.getByRole('checkbox', { name: 'Analytics', exact: true }).uncheck()
    await Promise.all([write.waitForEvent('domcontentloaded'), btn(write, 'Save settings').click()])
    await consentState(write, { analytics: false, calendar: true, error: null })
    assert.equal(write.url(), origin + '/about?probe=1')
    assert.deepEqual(await settleTraffic(write), beforeSaveFailure, 'a persisted retry must still be denied')
    await noWrite.close()

    const late = await testContext()
    await late.addInitScript(() => {
      const descriptor = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'onload')
      Object.defineProperty(HTMLScriptElement.prototype, 'onload', {
        ...descriptor,
        set(handler) {
          if (handler && this.src.startsWith('https://www.googletagmanager.com/gtag/js?')) {
            // 要素を撤去したブラウザーがloadを配送しなくても、旧世代の通知を明示的に試す。
            window.fixtureDelayedLoad = () => handler.call(this, new Event('load'))
          }
          descriptor.set.call(this, handler)
        },
      })
    })
    const first = await late.newPage()
    const second = await late.newPage()
    await first.goto(origin + '/about')
    await second.goto(origin + '/about')
    let releaseLoad
    const delayed = { ready: new Promise(resolve => { releaseLoad = resolve }), responses: [] }
    delayTag = delayed
    const requested = [
      first.waitForRequest('https://www.googletagmanager.com/**'),
      second.waitForRequest('https://www.googletagmanager.com/**'),
    ]
    await btn(first, 'Allow all').click()
    await Promise.all(requested)
    await consentState(second, { analytics: true, calendar: true })
    await first.waitForFunction(() => typeof window.fixtureDelayedLoad === 'function')
    const beforeDelayedLoad = traffic()
    await btn(second, 'Consent settings').click()
    await second.getByRole('checkbox', { name: 'Analytics', exact: true }).uncheck()
    await Promise.all([second.waitForEvent('domcontentloaded'), btn(second, 'Save settings').click()])
    await consentState(first, { analytics: false, calendar: true })
    assert.equal(delayed.responses.length, 2, 'both planned tag responses must still be held at withdrawal')
    delayTag = undefined
    releaseLoad()
    await Promise.all(delayed.responses)
    await first.evaluate(() => window.fixtureDelayedLoad())
    await settleTraffic(second)
    assert.deepEqual(await settleTraffic(first), beforeDelayedLoad, 'completing a delayed tag after withdrawal must not send')
    assert.deepEqual(await mockEvents(first), [])
    assert.equal((await late.cookies()).filter(cookie => cookie.name.startsWith('_ga')).length, 0)
    await late.close()
    console.log('PASS expiry, save failure and cross-tab delayed tag')
  }

  if (!enabled) assert.deepEqual(traffic(), [0, 0], 'Preview全体でGA4タグ・計測要求は0件')
  assert.deepEqual(normalJpCmpRequests, [], '通常JPでCMPの専用資産を取得しない')
  console.log(JSON.stringify({ enabled, tagRequests, calendarRequests, mockMeasureRequests: measureRequests, result: 'PASS', scope: 'local artifact + mock gtag; Google実受信・自動eventは未検証' }))
} finally { await browser.close() }
