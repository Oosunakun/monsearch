import { pagesFingerprint, verifyConsentRoutes } from './verify-pages-inputs.mjs'
import { verifyPagesArtifact } from './verify-pages-artifact.mjs'
import { describe, expect, it } from 'vitest'
import { extractBuildInfo, verifyBuildInfoArtifact } from './verify-build-info-artifact.mjs'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const info = { version: 'v1.0.0', commitSha: 'a'.repeat(40), builtAtUtc: '2026-11-18T14:41:04.000Z' }
const html = (value: unknown) => `<script>window.__NUXT__={config:{public:{buildInfo:${JSON.stringify(value)}}}}</script>`
describe('静的公開buildInfo監査', () => {
  it('Nuxtの公開configから3値を抽出する', () => expect(extractBuildInfo(html(info))).toEqual(info))
  it.each([undefined, { ...info, commitSha: '' }, { ...info, builtAtUtc: 'invalid' }, { ...info, branch: 'main' }])('欠落・不正を拒否する', value => {
    expect(() => extractBuildInfo(html(value))).toThrow()
  })
  it('ページ間の日時差異を検出する', () => {
    const directory = mkdtempSync(join(tmpdir(), 'monsearch-build-info-'))
    try {
      writeFileSync(join(directory, 'a.html'), html(info))
      writeFileSync(join(directory, 'b.html'), html({ ...info, builtAtUtc: '2026-11-18T14:41:05.000Z' }))
      expect(() => verifyBuildInfoArtifact(directory, ['a.html', 'b.html'])).toThrow('不一致')
    } finally {
      rmSync(directory, { recursive: true })
    }
  })
})

it('Functions依存・設定・公開ファイルへの変更だけで配信照合が変わる', () => {
  const directory = mkdtempSync(join(tmpdir(), 'monsearch-pages-inputs-'))
  const route = '{"version":1,"include":["/api/consent-region"],"exclude":[]}'
  try {
    for (const name of ['functions/api', 'shared/consent', 'public', '.output/public']) mkdirSync(join(directory, name), { recursive: true })
    writeFileSync(join(directory, 'functions/api/consent-region.ts'), "import type { Region } from '../../shared/consent/region'")
    writeFileSync(join(directory, 'shared/consent/region.ts'), "export type Region = 'jp'")
    writeFileSync(join(directory, 'wrangler.toml'), 'name = "monsearch"')
    writeFileSync(join(directory, 'package-lock.json'), '{}')
    writeFileSync(join(directory, 'public/_routes.json'), route)
    writeFileSync(join(directory, '.output/public/_routes.json'), route)
    const result = pagesFingerprint(directory)
    writeFileSync(join(directory, 'shared/consent/region.ts'), "export type Region = 'non_jp'")
    const changed = pagesFingerprint(directory)
    expect(changed).not.toBe(result)
    writeFileSync(join(directory, '.output/public/tournaments.html'), '<title>changed</title>')
    expect(pagesFingerprint(directory)).not.toBe(changed)
    writeFileSync(join(directory, 'functions/api/unapproved.ts'), 'export {}')
    expect(() => pagesFingerprint(directory)).toThrow('Function')
  } finally {
    rmSync(directory, { recursive: true })
  }
})

it.each(['/api/*', '/*', '/api/consent-region/'])('API以外の実行範囲 %s を拒否する', route => {
  expect(() => verifyConsentRoutes(JSON.stringify({ version: 1, include: [route], exclude: [] }))).toThrow()
})

it.each(['_worker.js', 'functions/api/consent-region.ts', '.env', 'server/private.pem'])(
  '公開成果物に%sが混入した場合は拒否する', name => {
    const directory = mkdtempSync(join(tmpdir(), 'monsearch-pages-invalid-'))
    try {
      const output = join(directory, 'public')
      mkdirSync(output)
      writeFileSync(join(output, '_routes.json'), '{"version":1,"include":["/api/consent-region"],"exclude":[]}')
      const parts = name.split('/')
      if (parts.length > 1) mkdirSync(join(output, ...parts.slice(0, -1)), { recursive: true })
      writeFileSync(join(output, name), 'synthetic')
      expect(() => verifyPagesArtifact({ sourceDir: directory, outputDir: output, siteUrl: '' }))
        .toThrow(new RegExp("開発/サーバー資産|配信対象外"))
    } finally {
      rmSync(directory, { recursive: true })
    }
  },
)
