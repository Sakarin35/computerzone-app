const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const root = path.join(__dirname, '..')
function source(rel) { return fs.readFileSync(path.join(root, rel), 'utf8') }
function loadPolicy() {
  const rel = 'lib/step4-auto-recommendation-policy.ts'
  const code = ts.transpileModule(source(rel), {fileName:rel, reportDiagnostics:true, compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
  assert.deepEqual((code.diagnostics || []).filter(d => d.category === ts.DiagnosticCategory.Error), [])
  const mod={exports:{}}
  new Function('module','exports',code.outputText)(mod,mod.exports)
  return mod.exports
}
const {isAutoRecommendationCandidate,nonCandidateSlots}=loadPolicy()
const mk=(status,auto)=>({catalogScreening:{status,autoRecommendationCandidate:auto}})
test('자동추천은 candidate 와 true 표시 모두 있어야 허용',()=>{
  assert.equal(isAutoRecommendationCandidate(mk('candidate',true)),true)
  for(const item of [mk('candidate',false),mk('candidate',undefined),mk('unverified',false),mk('unverified',true),mk('excluded',false),{},null,undefined,{catalogScreening:{autoRecommendationCandidate:true}}]) {
    assert.equal(isAutoRecommendationCandidate(item),false)
  }
})
test('자동추천 검사는 조합 PASS가 아니라 상품 1차 후보 판정만 수행',()=>{
  assert.equal(isAutoRecommendationCandidate(mk('candidate',true)),true)
  assert.deepEqual(nonCandidateSlots({cpu:mk('candidate',true),vga:mk('unverified',false),case:{}}),['vga','case'])
})
test('AI 검색·선택 모두 후보 필터 적용',()=>{
  const s=source('lib/ai-tool-functions.ts')
  assert.match(s,/isEligibleComponent\([\s\S]*?component,\s*\) && isAutoRecommendationCandidate\(component\)/)
  assert.match(s,/!isAutoRecommendationCandidate\(component\)/)
})
test('프리셋과 RAM SSD 교체 후보도 후보 정책 적용',()=>{
  assert.match(source('lib/preset-based-recommender.ts'),/\.filter\(item => isAutoRecommendationCandidate\(item\.component\)/)
  assert.match(source('legacy/recommendation/recommend-result-page.tsx'),/if \(!isAutoRecommendationCandidate\(item\)/)
})
test('서버는 사용자 전달 screening 대신 Firestore 재조회한 canonical 대상으로 검증',()=>{
  assert.match(source('app/api/ai-recommend-with-tools/route.ts'),/nonCandidateSlots\(checked\.canonicalComponents\)/)
  assert.match(source('app/api/verify-recommendation/route.ts'),/nonCandidateSlots\(result\.canonicalComponents\)/)
  const verifier=source('lib/server-build-verifier.ts')
  assert.match(verifier,/await getDoc\(doc\(db,/)
  assert.match(verifier,/await readCanonical\(ids\)/)
  assert.match(verifier,/catalogScreening: asPlainRecord\(data.catalogScreening\)/)
  assert.match(verifier,/canonical\[key\] = actual/)
})
test('직접 견적 API는 자동 추천 정책으로 막지 않고 충돌·미확인 엔진 유지',()=>{
  for(const rel of ['app/api/analyze-quote/route.ts','app/api/compatibility-check/route.ts']) {
    const s=source(rel)
    assert.doesNotMatch(s,/nonCandidateSlots|step4-auto-recommendation-policy/)
    assert.match(s,/verifyBuildAgainstDb/)
  }
})
test('7개 변경 파일 타입스크립트 문법 전부 정상',()=>{
  const names=['lib/step4-auto-recommendation-policy.ts','lib/ai-tool-functions.ts','lib/preset-based-recommender.ts','legacy/recommendation/recommend-result-page.tsx','app/api/ai-recommend-with-tools/route.ts','app/api/verify-recommendation/route.ts']
  for(const rel of names){
    const transpiled=ts.transpileModule(source(rel),{fileName:rel,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}})
    assert.deepEqual((transpiled.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error),[],rel)
  }
})
