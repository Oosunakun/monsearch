import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { lstatSync, readdirSync, readFileSync } from 'node:fs'
import { posix, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const entry = 'functions/api/consent-region.ts'
const contract = 'shared/consent/region.ts'

export function verifyConsentRoutes(text) {
  assert.deepEqual(JSON.parse(text), { version: 1, include: ['/api/consent-region'], exclude: [] }, 'Functionsの実行範囲は地域APIのみ')
}

export function pagesFingerprint(source = process.cwd()) {
  const hash = createHash('sha256')
  const read = name => {
    const path = resolve(source, name)
    assert(lstatSync(path).isFile(), `通常ファイルのみ: ${name}`)
    return readFileSync(path)
  }
  function list(folder) {
    assert(lstatSync(resolve(source, folder)).isDirectory(), `通常ディレクトリのみ: ${folder}`)
    return readdirSync(resolve(source, folder), { withFileTypes: true })
      .flatMap(dirent => {
        const name = folder + '/' + dirent.name
        assert(dirent.isDirectory() || dirent.isFile(), `通常ファイルのみ: ${name}`)
        return dirent.isDirectory() ? list(name) : [name]
      }).sort()
  }
  function inspect(name) {
    const text = read(name).toString()
    const code = ts.createSourceFile(name, text, ts.ScriptTarget.ESNext, true)
    assert.equal(code.referencedFiles.length + code.typeReferenceDirectives.length, 0, `Function参照が許可リスト外: ${name}`)
    function dependencies(node) {
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
        if (node.moduleSpecifier) {
          assert(ts.isStringLiteral(node.moduleSpecifier), 'Function依存は静的に解決する')
          const dependency = posix.normalize(posix.join(posix.dirname(name), node.moduleSpecifier.text + '.ts'))
          assert(name === entry && dependency === contract, `Function依存が許可リスト外: ${dependency}`)
        }
      }
      assert(!ts.isImportEqualsDeclaration(node) && !ts.isImportTypeNode(node) && node.kind !== ts.SyntaxKind.ImportKeyword
        && !(ts.isIdentifier(node) && node.text === 'require'), `Functionの別形式の依存は許可しない: ${name}`)
      ts.forEachChild(node, dependencies)
    }
    dependencies(code)
  }
  assert.deepEqual(list('functions'), [entry], 'Function入口が許可リストと異なる')
  inspect(entry)
  inspect(contract)
  for (const name of ['public/_routes.json', '.output/public/_routes.json']) verifyConsentRoutes(read(name).toString())
  assert.deepEqual(read('.output/public/_routes.json'), read('public/_routes.json'), '_routes.jsonのコピー不一致')
  for (const name of [entry, contract, 'wrangler.toml', 'package-lock.json', 'public/_routes.json', ...list('.output/public')]) {
    hash.update(JSON.stringify([name, createHash('sha256').update(read(name)).digest('hex')]))
  }
  return hash.digest('hex')
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { console.log(pagesFingerprint()) }
  catch (error) { console.error(error.message); process.exitCode = 1 }
}
