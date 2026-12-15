const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const os=require('node:os')
const path=require('node:path')
const cp=require('node:child_process')
const ts=require('typescript')
const base=path.resolve(__dirname,'..')
function load(file, injected={}) {
 const text=fs.readFileSync(path.join(base,file),'utf8')
 const compiled=ts.transpileModule(text,{fileName:file,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}})
 assert.deepEqual((compiled.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error).map(d=>d.messageText),[],file)
 const mod={exports:{}}
 new Function('module','exports','require',compiled.outputText)(mod,mod.exports,(name)=>{
   if (!Object.hasOwn(injected,name)) throw Error(`${file}: unsupported import: ${name}`)
   return injected[name]
 })
 return mod.exports
}
const report=load('lib/build-verification-presentation.ts')
const exporter=load('lib/build-experiment-export.ts',{'./build-verification-presentation':report})
const checked=(status='unverified')=>({status,dbStatus:'pass',verifiedAt:'2026-12-08T00:00:00Z',dbChecks:Array.from({length:8},(_,i)=>({match:true,category:String(i)})),
  compatibility:{status,checks:[
   {id:'cpu-mb-socket',status:'pass',detail:'AM5 양쪽 동일'},
   {id:'gpu-case-thickness',status:status==='fail'?'fail':'unverified',detail:'장착 두께 확인 필요'},
  ]},requirements:{status:'pass'},price:{total:1000000,withinBudget:true},unverified:status==='unverified'?['장착 두께 미확인']:[],errors:[]})
const sampleParts={cpu:{name:'CPU A',price:200000},mb:{name:'MB A',price:100000},memory:{name:'RAM A',price:50000},vga:{name:'GPU A',price:400000},ssd:{name:'SSD A',price:50000},power:{name:'PSU A',price:80000},case:{name:'CASE A',price:70000},cooler:{name:'COOLER A',price:50000}}
const scenario={purpose:'gaming',budget:'mid-a'}
test('미확인은 사용자에게 공개하지만 검사 통과로 바꾸지 않음',()=>{
 const out=report.summarizeBuildVerification(checked())
 assert.equal(out.status,'unverified');assert.equal(out.canShowBuild,true);assert.equal(out.assemblyGuaranteed,false)
 assert.deepEqual(out.counts,{passed:1,unverified:1,failed:0,dbMismatch:0})
 assert.match(out.assemblyNotice,/실제 조립/)
})
test('실제 충돌, DB 불일치, 요구사항 실패는 견적 표시 불가',()=>{
 const mismatch=checked();mismatch.dbChecks[0].match=false
 assert.equal(report.summarizeBuildVerification(mismatch).canShowBuild,false)
 const fail=checked('fail');assert.equal(report.summarizeBuildVerification(fail).status,'fail')
 const req=checked();req.requirements.status='fail';assert.equal(report.summarizeBuildVerification(req).status,'fail')
})
test('미확인 없는 경우라도 조립 완전 보증이라는 표시는 하지 않음',()=>{
 const data=checked('pass');data.compatibility.checks[1].status='pass'
 const out=report.summarizeBuildVerification(data)
 assert.equal(out.status,'pass');assert.equal(out.assemblyGuaranteed,false)
 assert.match(out.explanation,/실제 조립/)
})
test('논문 표본은 실제 API 검증 판정/부품 구성만 보존, 비공개 필드 누락',()=>{
 const parts={...sampleParts,cpu:{...sampleParts.cpu,secret:'private',id:'internal-id'}}
 const row=exporter.makeBuildExperimentRecord({verification:checked(),parts,scenario,origin:'recommend-result',capturedAt:'2026-12-08T00:00:00Z'})
 assert.equal(row.result.status,'unverified');assert.equal(row.components.length,8)
 assert.equal(row.assemblyTestPerformed,false);assert.equal(row.result.counts.unverified,1)
 assert.doesNotMatch(JSON.stringify(row),/private|internal-id/)
})
test('연구용 집계: 실제 조립 성공률이라고 주장하지 않고 검사별 원인 분석',()=>{
 const work=fs.mkdtempSync(path.join(os.tmpdir(),'cz-m1-'))
 try {
  const dat1=exporter.makeBuildExperimentRecord({verification:checked(),parts:sampleParts,scenario,origin:'recommend-result'})
  const dat2=exporter.makeBuildExperimentRecord({verification:{...checked('fail'),requirements:{status:'fail'}},parts:sampleParts,scenario,origin:'quote'})
  const names=['step4-m1-experiment-recommend-result-01.json','step4-m1-experiment-quote-02.json']
  ;[dat1,dat2].forEach((o,i)=>fs.writeFileSync(path.join(work,names[i]),JSON.stringify(o)))
  const output=path.join(work,'summary.json')
  const run=cp.spawnSync(process.execPath,['scripts/step4/summarize-build-experiments.mjs','--input',work,'--output',output],{cwd:base,encoding:'utf8'})
  assert.equal(run.status,0,run.stderr)
  const actual=JSON.parse(fs.readFileSync(output,'utf8'))
  assert.equal(actual.recordCount,2);assert.equal(actual.statusCounts.fail,1);assert.equal(actual.statusCounts.unverified,1)
  assert.match(actual.disclaimer,/실제 조립/)
  assert.ok(actual.byRule.some(x=>x.ruleId==='gpu-case-thickness' && x.fail===1 && x.unverified===1))
 } finally {fs.rmSync(work,{recursive:true,force:true})}
})
test('변조된 PASS가 실제로 미확인 검사 결과를 담으면 집계에서 차단',()=>{
 const work=fs.mkdtempSync(path.join(os.tmpdir(),'cz-m1-'))
 try {
  const record=exporter.makeBuildExperimentRecord({verification:checked(),parts:sampleParts,scenario,origin:'quote'})
  record.result.status='pass'
  fs.writeFileSync(path.join(work,'step4-m1-experiment-quote-01.json'),JSON.stringify(record))
  const run=cp.spawnSync(process.execPath,['scripts/step4/summarize-build-experiments.mjs','--input',work,'--output',path.join(work,'x.json')],{cwd:base,encoding:'utf8'})
  assert.notEqual(run.status,0);assert.match(run.stderr,/PASS 선언/)
 } finally {fs.rmSync(work,{recursive:true,force:true})}
})
test('명확한 오류는 LLM 호출 전에 직접 견적 API에서 거부',async()=>{
 const res=load('app/api/analyze-quote/route.ts',{'@/lib/quote-grounded-analysis':require('../scripts/step5/load-benchmark.cjs').load('quote-grounded-analysis'),'@/lib/system-power':require('../scripts/step5/load-evidence.cjs').load('system-power'),
  'next/server':{NextResponse:{json:(data,options={})=>({data,status:options.status||200})}},
  openai:{default:class {constructor(){throw Error('LLM must not run')}}},
  '@/lib/server-build-verifier':{BUILD_CATEGORIES:{cpu:'Cpu'},verifyBuildAgainstDb:async()=>({...checked('fail'),errors:['CPU 소켓 충돌']})},
 }).POST
 const reply=await res({json:async()=>({items:[{id:'1',category:'cpu',name:'A',price:1,quantity:1}]})})
 assert.equal(reply.status,422);assert.equal(reply.data.verification.status,'fail')
})
test('단순 미확인은 직접 견적 API가 경고를 유지하며 LLM 설명을 제공',async()=>{
 const res=load('app/api/analyze-quote/route.ts',{'@/lib/quote-grounded-analysis':require('../scripts/step5/load-benchmark.cjs').load('quote-grounded-analysis'),'@/lib/system-power':require('../scripts/step5/load-evidence.cjs').load('system-power'),
  'next/server':{NextResponse:{json:(data,options={})=>({data,status:options.status||200})}},
  openai:{default:class {chat={completions:{create:async()=>({choices:[{message:{content:JSON.stringify({summary:'근거 기반 요약',strengths:[],weaknesses:[],recommendations:[]})}}]})}}}},
  '@/lib/server-build-verifier':{BUILD_CATEGORIES:{cpu:'Cpu'},verifyBuildAgainstDb:async()=>({...checked(),canonicalComponents:{cpu:{name:'CPU A',id:'1',price:1,specs:''}}})},
 }).POST
 const old=process.env.OPENAI_API_KEY;process.env.OPENAI_API_KEY='synthetic-test-key'
 try {
  const reply=await res({json:async()=>({items:[{id:'1',category:'cpu',name:'CPU A',price:1,quantity:1}]})})
  assert.equal(reply.status,200);assert.equal(reply.data.success,true);assert.equal(reply.data.verification.status,'unverified')
  assert.deepEqual(reply.data.analysis.compatibility_issues,['장착 두께 미확인'])
 } finally {if(old===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=old}
})
test('호환성 API는 미확인을 pass로 변경하지 않고 표시',async()=>{
 const route=load('app/api/compatibility-check/route.ts',{
  'next/server':{NextResponse:{json:(data,options={})=>({data,status:options.status||200})}},
  '@/lib/server-build-verifier':{verifyBuildAgainstDb:async()=>checked()},
 })
 const response=await route.POST({json:async()=>({components:{cpu:{id:'1'}}})})
 assert.equal(response.data.isCompatible,false);assert.equal(response.data.verificationStatus,'unverified')
 assert.equal(response.data.info.length,1)
})
test('추천 화면/AI 경로는 미확인만으로 중단하지 않고 확정 fail 차단',()=>{
 const ui=fs.readFileSync(path.join(base,'legacy/recommendation/recommend-result-page.tsx'),'utf8')
 const ai=fs.readFileSync(path.join(base,'app/api/ai-recommend-with-tools/route.ts'),'utf8')
 assert.match(ui,/data\.status === "fail"/);assert.doesNotMatch(ui,/if \(data\.status !== "pass"\)/)
 assert.match(ui,/window\.confirm/);assert.match(ui,/논문 실험용 검증 기록 JSON 저장/)
 assert.match(ai,/checked\.status === "fail"/);assert.doesNotMatch(ai,/checked\.status !== "pass"/)
})
test('수정 TS와 TSX 파일은 transpile 오류 없음',()=>{
 const targets=['lib/build-verification-presentation.ts','lib/build-experiment-export.ts',
  'app/api/compatibility-check/route.ts','app/api/analyze-quote/route.ts','app/api/ai-recommend-with-tools/route.ts',
  'legacy/recommendation/recommend-result-page.tsx','app/quote/page.tsx']
 for(const file of targets){
  const txt=fs.readFileSync(path.join(base,file),'utf8')
  const diagnostics=ts.transpileModule(txt,{fileName:file,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).diagnostics||[]
  assert.deepEqual(diagnostics.filter(d=>d.category===ts.DiagnosticCategory.Error).map(d=>d.messageText),[],file)
 }
})
