/** 4단계 M1.1 — 실제 사용 중 발견된 크기 '상관없음'/논문 실험 집계 오류 회귀검증. */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const cp = require('node:child_process')
const ts = require('typescript')
const root=path.resolve(__dirname,'..')
const source=fs.readFileSync(path.join(root,'lib/engineering-compatibility.ts'),'utf8')
const out=ts.transpileModule(source,{fileName:'engineering-compatibility.ts',compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true})
assert.equal((out.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error).length,0)
const loaded={exports:{}}
new Function('module','exports','require',out.outputText)(loaded,loaded.exports,()=>{throw Error('unexpected import')})
const {checkEngineeringCompatibility}=loaded.exports
const part=(specsData)=>({id:'fixture',name:'오프라인 가상 제품',price:10000,specsData,catalogScreening:{status:'candidate',autoRecommendationCandidate:true,reasons:[]}})
const fixture=()=>({
  cpu:part({socket:'AM5',ddr:'DDR5'}),
  mb:part({socket:'AM5',ddr:'DDR5',formFactor:'MATX',m2Slots:1,memorySlots:4,maxMemoryGb:192}),
  memory:part({ddr:'DDR5',capacityGb:32,moduleCount:2}),
  vga:part({gpuLengthMm:280,gpuRecommendedPsuW:650}),
  ssd:part({interfaceType:'M.2 (2280)',capacityGb:1000}),
  power:part({psuWatt:750,psuFormFactor:'ATX',psuLengthMm:140}),
  case:part({caseSize:'미들타워',supportedMotherboards:['MATX','ITX'],maxGpuLengthMm:330,maxCoolerHeightMm:175,maxPsuLengthMm:200,supportedPsuFormFactors:['ATX']}),
  cooler:part({coolerType:'air',sockets:['AM5'],coolerHeightMm:160}),
})
const sizeChecks=(value)=>checkEngineeringCompatibility(fixture(),{requestedSize:value}).checks.filter(x=>x.id==='requested-size' || x.id==='requested-mini-itx-board')

test('크기 상관없음 no-preference는 0건 검사/경고이며 크기 공란과 동등',()=>{
  assert.deepEqual(sizeChecks('no-preference'),[])
  assert.equal(checkEngineeringCompatibility(fixture(),{requestedSize:'no-preference'}).status,
    checkEngineeringCompatibility(fixture(),{requestedSize:''}).status)
})
test('대소문자/공백 no-preference 및 dont-care도 크기 요청으로 해석하지 않음',()=>{
  for(const value of [' NO-PREFERENCE ','dont-care','  DONT-CARE ']) assert.deepEqual(sizeChecks(value),[])
})
test('실제 크기 요청 mid-tower는 기존대로 검사하여 통과',()=>{
  assert.equal(sizeChecks('mid-tower')[0]?.status,'pass')
})
test('명시된 크기가 실제 케이스와 충돌하면 여전히 fail',()=>{
  assert.equal(sizeChecks('full-tower')[0]?.status,'fail')
})
test('알 수 없는 비중립 크기 요청은 안전하게 unverified 유지',()=>{
  assert.equal(sizeChecks('alien-size')[0]?.status,'unverified')
})
test('기존 CPU/메인보드 실제 소켓 충돌은 무시되지 않음',()=>{
  const build=fixture();build.cpu.specsData.socket='LGA1851'
  const r=checkEngineeringCompatibility(build,{requestedSize:'no-preference'})
  assert.equal(r.status,'fail')
  assert.equal(r.checks.find(x=>x.id==='cpu-mb-socket')?.status,'fail')
})
test('실험 입력 폴더가 없으면 ENOENT 스택이 아닌 실행 안내와 함께 중단',()=>{
  const missing=path.join(os.tmpdir(),`step4-m11-nonexistent-${process.pid}`)
  const result=cp.spawnSync(process.execPath,['scripts/step4/summarize-build-experiments.mjs','--input',missing,'--output',path.join(missing,'summary.json')],{cwd:root,encoding:'utf8'})
  assert.equal(result.status,2)
  assert.match(result.stderr,/입력 경로가 없습니다/)
  assert.match(result.stderr,/JSON 저장/)
  assert.doesNotMatch(result.stderr,/ENOENT|node:fs/)
})
test('빈 폴더로 논문 실험 표본 0개를 성공처럼 집계하지 않음',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'step4-m11-empty-'))
  try {
    const result=cp.spawnSync(process.execPath,['scripts/step4/summarize-build-experiments.mjs','--input',dir,'--output',path.join(dir,'summary.json')],{cwd:root,encoding:'utf8'})
    assert.equal(result.status,2)
    assert.match(result.stderr,/실험 기록 JSON이 없습니다/)
    assert.equal(fs.existsSync(path.join(dir,'summary.json')),false)
  } finally {fs.rmSync(dir,{recursive:true,force:true})}
})
test('입력 실험 JSON 파일을 출력 경로로 지정하면 원본 훼손 방지',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'step4-m11-input-'))
  try {
    const file=path.join(dir,'step4-m1-experiment-quote-example.json')
    const marker='important-original-experiment'
    fs.writeFileSync(file,marker)
    const result=cp.spawnSync(process.execPath,['scripts/step4/summarize-build-experiments.mjs','--input',file,'--output',file],{cwd:root,encoding:'utf8'})
    assert.equal(result.status,2)
    assert.match(result.stderr,/원본 보호/)
    assert.equal(fs.readFileSync(file,'utf8'),marker)
  } finally {fs.rmSync(dir,{recursive:true,force:true})}
})
