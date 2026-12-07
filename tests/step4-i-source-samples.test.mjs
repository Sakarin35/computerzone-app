import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {scrubText,extractClueContext,createSampleAudit,addSampleDocument,finalizeSampleAudit,sampleSummary} from '../scripts/step4/unverified-source-samples-core.mjs'

const here=path.dirname(fileURLToPath(import.meta.url))
const root=path.resolve(here,'..')
const script=path.join(root,'scripts/step4/audit-unverified-source-samples.mjs')
const fixture=path.join(root,'tests/fixtures/step4-i/source-sample.json')
const example=JSON.parse(fs.readFileSync(fixture,'utf8'))

const collect=(rows=example,opts={})=>{
 const report=createSampleAudit(opts)
 for(const row of rows)addSampleDocument(report,row.category,row.data)
 return finalizeSampleAudit(report)
}

test('8개 정상 카테고리만 허용한다',()=>{
 const r=createSampleAudit()
 assert.throws(()=>addSampleDocument(r,'Wrong',{catalogScreening:{status:'unverified',reasons:[]}}),/카테고리/)
})
test('미확인 아닌 후보와 제외 제품은 원문 표본에 포함하지 않는다',()=>{
 const r=collect()
 assert.equal(r.inspected,6)
 assert.equal(r.unverified,5)
})
test('하나의 제품에 복수 사유가 있을 때 원인만 각각 집계한다',()=>{
 const r=collect()
 assert.equal(r.reasons['unverified:maxPsuLengthMm'].total,1)
 assert.equal(r.reasons['unverified:supportedPsuFormFactors'].total,1)
 assert.equal(r.reasons['unverified:radiatorLengthMm'].total,1)
})
test('PSU 최대 길이와 PSU 폼팩터를 혼동하지 않는다',()=>{
 const r=collect()
 assert.equal(r.reasons['unverified:maxPsuLengthMm'].signals.explicitClue,1)
 assert.equal(r.reasons['unverified:supportedPsuFormFactors'].signals.noRecognizedClue,1)
 assert.equal(r.reasons['unverified:supportedPsuFormFactors'].samples.explicitClue.length,0)
})
test('조건부 치수는 원문을 보여줘도 수치 필드를 확정하지 않는다',()=>{
 const r=collect()
 const s=r.reasons['unverified:conditional-dimension-range'].samples.explicitClue
 assert.equal(s.length,1)
 assert.match(s[0].excerpt,/320~370mm/)
 assert.equal('specsData' in r,false)
})
test('보조전원은 단서 추출이지 자동 저장/케이블 수 추정이 아니다',()=>{
 const r=collect()
 const x=r.reasons['unverified:powerConnectors']
 assert.equal(x.total,1)
 assert.ok(Object.values(x.samples).flat().some(s=>s.excerpt.includes('8핀')))
 assert.equal(JSON.stringify(r).includes('psuIndependentGpuCables'),false)
})
test('긴 ID, API 키, 상품명, URL, 이메일을 발췌에서 가린다',()=>{
 const t='Example Case A 파워 길이 180mm pcode 20229659 email test@example.com https://prod.danawa.com/info/?pcode=20229659 AIza123456789012345678901234567890'
 const out=scrubText(t,'Example Case A')
 for(const secret of ['Example Case A','20229659','test@example.com','https://','AIza123456'])assert.equal(out.includes(secret),false)
 assert.match(out,/파워 길이 180mm/)
})
test('원문 단서 미탐지라도 보조 탐색에서는 추론하지 않는다',()=>{
 const x=extractClueContext('unverified:powerConnectors',{specs:'보조전원 없음'},'noRecognizedClue')
 assert.ok(x===null || x.exploratory)
 assert.equal(extractClueContext('unverified:supportedPsuFormFactors',{specs:'ATX 보드 지원'},'relatedClue'),null)
})
test('다른 원인·카테고리를 섞어 기록하지 않는다',()=>{
 const r=collect([{category:'Cpu',data:{specs:'ATX PSU 지원',catalogScreening:{status:'unverified',reasons:['unverified:supportedPsuFormFactors']}}}])
 assert.equal(r.unverified,1)
 assert.equal(r.reasons['unverified:supportedPsuFormFactors'].total,0)
})
test('사용자 선택 원인만 집계하고 허용된 사유만 받는다',()=>{
 const r=collect(example,{reasons:['unverified:maxPsuLengthMm']})
 assert.deepEqual(Object.keys(r.reasons),['unverified:maxPsuLengthMm'])
 assert.throws(()=>createSampleAudit({reasons:['unverified:fake']}),/사유/)
 assert.throws(()=>createSampleAudit({reasons:['unverified:maxPsuLengthMm','unverified:maxPsuLengthMm']}),/사유/)
})
test('원문에 포함된 단서는 품질 보증이 아니라 표본으로만 남는다',()=>{
 const r=collect()
 assert.equal(JSON.stringify(r).includes('autoRecommendationCandidate'),false)
 assert.equal(JSON.stringify(r).includes('would-update'),false)
 assert.equal(r.notes.some(n=>n.includes('입증하지')),true)
})
test('동일 텍스트의 표본은 중복 저장하지 않는다',()=>{
 const rows=Array.from({length:12},()=>example[0])
 const r=collect(rows,{sampleLimit:2})
 assert.equal(r.reasons['unverified:maxPsuLengthMm'].total,12)
 assert.equal(r.reasons['unverified:maxPsuLengthMm'].samples.explicitClue.length,1)
})
test('표본 제한은 이유/종류별 1~8개만 허용한다',()=>{
 assert.throws(()=>createSampleAudit({sampleLimit:0}),/상한/)
 assert.throws(()=>createSampleAudit({sampleLimit:9}),/상한/)
 const rows=Array.from({length:30},(_,i)=>({category:'Case',data:{specs:`파워 장착 길이 ${140+i}mm`,catalogScreening:{status:'unverified',reasons:['unverified:maxPsuLengthMm']}}}))
 const r=collect(rows,{sampleLimit:3})
 assert.ok(r.reasons['unverified:maxPsuLengthMm'].samples.explicitClue.length<=3)
 assert.equal(r.reasons['unverified:maxPsuLengthMm'].total,30)
})
test('표본 해시 순서는 문서 순서에 의존하지 않는다',()=>{
 const rows=Array.from({length:12},(_,i)=>({category:'Case',data:{specs:`파워 장착 길이 ${140+i}mm`,catalogScreening:{status:'unverified',reasons:['unverified:maxPsuLengthMm']}}}))
 const a=collect(rows,{sampleLimit:3}),b=collect(rows.toReversed?rows.toReversed():[...rows].reverse(),{sampleLimit:3})
 assert.deepEqual(a.reasons['unverified:maxPsuLengthMm'].samples,b.reasons['unverified:maxPsuLengthMm'].samples)
})
test('전체 조회 안전 플래그가 없으면 Firebase 연결 전에 중단한다',()=>{
 const child=spawnSync(process.execPath,[script,'--full'],{cwd:root,encoding:'utf8'})
 assert.notEqual(child.status,0)
 assert.match(child.stderr,/FULL_SCAN/)
})
test('fixture 실행: DB 인증 없이 로컬 결과 작성',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'step4i-'))
 try{
  const child=spawnSync(process.execPath,[script,'--fixture',fixture],{cwd:dir,encoding:'utf8'})
  assert.equal(child.status,0,child.stderr)
  const output=path.join(dir,'reports/step4/local-evidence/unverified-source-samples.json')
  assert.equal(fs.existsSync(output),true)
  const data=JSON.parse(fs.readFileSync(output,'utf8'))
  assert.equal(data.inspected,6)
  assert.equal(data.unverified,5)
  assert.equal(fs.readFileSync(fixture,'utf8').includes('Example Case A'),true)
  assert.equal(JSON.stringify(data).includes('Example Case A'),false)
  assert.equal(JSON.stringify(data).includes('20229659'),false)
  assert.equal(JSON.stringify(data).includes('https://'),false)
 }finally{fs.rmSync(dir,{force:true,recursive:true})}
})
test('소스에 Firestore 쓰기·삭제 호출 또는 다른 저장소 절대 경로가 없다',()=>{
 const text=fs.readFileSync(script,'utf8')+fs.readFileSync(path.join(root,'scripts/step4/unverified-source-samples-core.mjs'),'utf8')
 for(const p of [/\.set\s*\(/,/\.batch\s*\(/,/\.delete\s*\(/,/\.create\s*\(/,/\.commit\s*\(/,/COMPUTERZONE_APP_DIR/,/danawa-crawler\\src/]) assert.equal(p.test(text),false,String(p))
})
test('집계 요약에 상품명/ID/URL을 표시하지 않는다',()=>{
 const r=collect()
 const s=JSON.stringify(sampleSummary(r))
 assert.equal(s.includes('Example Case'),false)
 assert.equal(s.includes('pcode'),false)
})

test('H에서 놓친 냉각기 규격 표현을 탐색용 발췌로만 찾는다',()=>{
 const obj={specs:'수냉 냉각기 크기 397 x 120 x 27mm'}
 const clue=extractClueContext('unverified:radiatorLengthMm',obj,'noRecognizedClue')
 assert.equal(clue.exploratory,true)
 assert.match(clue.excerpt,/397 x 120 x 27mm/)
 assert.equal(clue.sourceField,'specs')
})
