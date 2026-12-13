const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const ts=require('typescript')
const root=path.resolve(__dirname,'..')
function load(rel, injection={}){
 const source=fs.readFileSync(path.join(root,rel),'utf8')
 const result=ts.transpileModule(source,{fileName:rel,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}})
 assert.deepEqual((result.diagnostics||[]).filter(x=>x.category===ts.DiagnosticCategory.Error),[])
 const mod={exports:{}}
 new Function('module','exports','require',result.outputText)(mod,mod.exports,(specifier)=>{
  assert.ok(Object.hasOwn(injection,specifier), `Unexpected import: ${specifier}`)
  return injection[specifier]
 })
 return mod.exports
}
const summary=load('lib/build-verification-presentation.ts',{})
const guidance=load('lib/build-verification-guidance.ts',{'./build-verification-presentation':summary})
function data(status,checks,overrides={}) {return {status,dbStatus:'pass',dbChecks:Array.from({length:8},(_,i)=>({category:String(i),match:true})),compatibility:{status,checks},requirements:{status:'pass'},unverified:[],...overrides}}
const three=[{id:'gpu-case-thickness',status:'unverified',detail:'GPU 두께 정보 없음'}, {id:'gpu-psu-connectors',status:'unverified',detail:'PSU 케이블 확인'}, {id:'ssd-mb-interface',status:'unverified',detail:'M2 정보 부족'}]
test('추천: 20 확인·3 미확인은 추천 유지 + 구매 전 실무 확인 항목으로 안내하며 PASS 승격 금지',()=>{
 const report=data('unverified',[...Array.from({length:20},(_,i)=>({id:`pass-${i}`,status:'pass',detail:'확인'})),...three])
 const decision=guidance.getBuildNextSteps(report,'recommend')
 assert.equal(summary.summarizeBuildVerification(report).counts.unverified,3)
 assert.equal(decision.status,'unverified')
 assert.match(decision.title,/추천 견적/)
 assert.equal(decision.steps.length,3)
 assert.match(decision.steps[0].action,/케이스/)
 assert.match(decision.steps[1].action,/보조전원/)
 assert.match(decision.steps[2].action,/메인보드 M\.2/)
 assert.doesNotMatch(decision.description,/완벽|보장|100%/)
})
test('추천견적을 견적서로 옮겨도 동일 검증 응답은 동일한 안전 상태와 동일한 확인 목록',()=>{
 const report=data('unverified',three)
 const rec=guidance.getBuildNextSteps(report,'recommend')
 const quote=guidance.getBuildNextSteps(report,'quote')
 assert.equal(rec.status,quote.status)
 assert.deepEqual(rec.steps,quote.steps)
 assert.match(quote.title,/이 견적/)
})
test('직접 견적에서 명확한 소켓 불일치와 DB 불일치는 안내문을 통해 사용 보류',()=>{
 const fail=data('fail',[{id:'cpu-mb-socket',status:'fail',detail:'LGA1851 AM5 충돌'}])
 const out=guidance.getBuildNextSteps(fail,'quote')
 assert.equal(out.status,'fail')
 assert.match(out.title,/사용하지 마세요/)
 assert.equal(out.steps.length,0)
 const mismatch=data('unverified',three)
 mismatch.dbChecks[0].match=false
 assert.equal(guidance.getBuildNextSteps(mismatch,'recommend').status,'fail')
})
test('통과 판정도 실제 조립을 100% 보장한다고 표현하지 않음',()=>{
 const out=guidance.getBuildNextSteps(data('pass',[{id:'cpu-mb-socket',status:'pass',detail:'동일'}]),'recommend')
 assert.equal(out.status,'pass')
 assert.match(out.description,/보장하지/)
})
test('처음 보는 미확인 규격은 기존 실제 검증 detail을 잃지 않음',()=>{
 const out=guidance.getBuildNextSteps(data('unverified',[{id:'new-rule',status:'unverified',detail:'기타 미확인 영역'}]),'recommend')
 assert.equal(out.steps.length,1)
 assert.match(out.steps[0].action,/기타 미확인 영역/)
})
test('구형 검증 응답에 미확인 원문만 있어도 빠뜨리지 않음',()=>{
 const out=guidance.getBuildNextSteps(data('unverified',[],{unverified:['케이스 관련 조건 미확인']}),'quote')
 assert.equal(out.steps.length,1)
 assert.match(out.steps[0].action,/케이스/)
})
test('추천·견적서 UI에 동일한 구매 전 안내 컴포넌트 연결, 기존 DB 변경 로직/검증 엔진 건드리지 않음',()=>{
 const rec=fs.readFileSync(path.join(root,'legacy/recommendation/recommend-result-page.tsx'),'utf8')
 const quo=fs.readFileSync(path.join(root,'app/quote/page.tsx'),'utf8')
 const ui=fs.readFileSync(path.join(root,'components/verification-next-steps.tsx'),'utf8')
 assert.match(rec,/<VerificationNextSteps verification=\{verification\} view="recommend"/)
 assert.match(quo,/<VerificationNextSteps verification=\{verificationResult\} view="quote"/)
 assert.match(rec,/검증기의 세부 판정 원문 보기/)
 assert.match(ui,/getBuildNextSteps/)
 assert.doesNotMatch(ui,/addDoc|updateDoc|setDoc|deleteDoc|getDocs|fetch\(/)
 assert.doesNotMatch(rec,/일부 규격 확인 필요 \(추천은 참고 가능\)/)
})
test('모든 변경된 TS·TSX 구문 파싱 통과',()=>{
 for(const rel of ['lib/build-verification-guidance.ts','components/verification-next-steps.tsx','legacy/recommendation/recommend-result-page.tsx','app/quote/page.tsx']){
  const s=fs.readFileSync(path.join(root,rel),'utf8')
  const diagnostics=ts.transpileModule(s,{fileName:rel,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).diagnostics||[]
  assert.deepEqual(diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).map(d=>d.messageText),[],rel)
 }
})
