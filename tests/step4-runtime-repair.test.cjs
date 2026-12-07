const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const root = path.join(__dirname, '..')
const source = name => fs.readFileSync(path.join(root, name), 'utf8')

function importNames(program, spec) {
  const ast = ts.createSourceFile('fixture.tsx', program, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
  const decl = ast.statements.filter(ts.isImportDeclaration).find(item => item.moduleSpecifier.text === spec)
  assert.ok(decl, `${spec} import not found`)
  return (decl.importClause?.namedBindings && ts.isNamedImports(decl.importClause.namedBindings))
    ? decl.importClause.namedBindings.elements.map(el => ({name: el.name.text, original: el.propertyName?.text || el.name.text}))
    : []
}

test('직접 견적에서 사용하는 세 개의 카탈로그 도구가 모두 실제로 import됨', () => {
  const s = source('app/custom/page.tsx')
  const imported = importNames(s, '@/lib/step4-catalog-visibility')
  for (const name of ['selectCatalogItems', 'selectCatalogByCategory', 'reconcileSelectedCatalog']) {
    assert.ok(imported.some(item => item.name === name), name)
    assert.match(s, new RegExp(`\\b${name}\\(`))
  }
})

test('직접 견적과 부품DB는 동일한 완전 조회 캐시를 사용', () => {
  const custom = source('app/custom/page.tsx')
  const parts = source('app/parts-db/page.tsx')
  const imports = importNames(custom, '@/lib/firebase-cache-enhanced')
  assert.ok(imports.some(item => item.name === 'fetchComponents' && item.original === 'fetchComponentsWithEnhancedCache'))
  assert.match(parts, /fetchComponentsWithEnhancedCache as fetchComponents/)
  assert.doesNotMatch(custom, /import\s*\{[^}]*fetchComponents[^}]*\}\s*from\s*["']@\/lib\/fetch-components["']/)
})

test('인증 초기화 완료 전 읽기 중지, 인증 결과에 따른 재시도 및 원인 표시', () => {
  const s = source('app/custom/page.tsx')
  assert.match(s, /\[user, authLoading, authError\]\s*=\s*useAuthState\(auth\)/)
  assert.match(s, /if \(authLoading\) return/)
  assert.match(s, /\[authLoading, authError, user\?\.uid\]/)
  assert.match(s, /if \(!user\)/)
  assert.match(s, /code === 'permission-denied'/)
  assert.match(s, /console\.error\('❌ \[커스텀\] Firestore 조회 실패:', error\)/)
  assert.match(s, /setCatalogLoadError\(/)
  assert.match(s, /return \(\) => \{ cancelled = true \}/)
})

test('페이지 조회의 문서는 Firestore 스냅샷으로 타입 지정해 data()에 접근', () => {
  const s = source('lib/fetch-components.ts')
  const names = importNames(s, 'firebase/firestore')
  assert.ok(names.some(item => item.name === 'QueryDocumentSnapshot'))
  assert.ok(names.some(item => item.name === 'DocumentData'))
  assert.match(s, /collectOrderedPages<QueryDocumentSnapshot<DocumentData>>/)
  assert.match(s, /mapComponent\(document\.id, document\.data\(\), dbCategory\)/)
})

test('새 코드는 TS/TSX 구문 오류 없이 변환되고 서비스 카탈로그 쓰기 API는 없음', () => {
  for (const name of ['app/custom/page.tsx', 'lib/fetch-components.ts']) {
    const s = source(name)
    const out = ts.transpileModule(s, {
      fileName: name,
      reportDiagnostics: true,
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.Preserve },
    })
    assert.deepEqual((out.diagnostics || []).filter(d => d.category === ts.DiagnosticCategory.Error), [], name)
  }
  const fetch = source('lib/fetch-components.ts')
  assert.doesNotMatch(fetch, /\b(?:setDoc|updateDoc|deleteDoc|addDoc|runTransaction)\s*\(/)
})
