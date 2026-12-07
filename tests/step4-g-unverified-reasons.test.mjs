import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import {createReasonAudit,addReasonDocument,finalizeReasonAudit,toMarkdown} from '../scripts/step4/unverified-reasons-core.mjs'

const stub=(status,reasons=[])=>()=>({catalogScreening:{status,reasons}})
const caseItem=(status='unverified',reasons=['unverified:supportedPsuFormFactors'])=>({
 name:'Example Case',price:82880,specs:'지원보드규격 ATX ○ M-ATX ○ M-ITX ○ VGA 길이 425mm CPU쿨러 높이 180mm 파워 장착 길이 180mm',
 catalogScreening:{status,reasons}
})
const add=(r,cat,doc,parse=stub('unverified',['unverified:supportedPsuFormFactors']))=>addReasonDocument(r,cat,doc,parse)

test('Firestore 여덟 개 카테고리를 포함한다',()=>{
 const r=createReasonAudit()
 assert.equal(Object.keys(r.categories).length,8)
 assert.ok('Case' in r.categories)
})
test('후보/미확인/제외 상태를 구분하고 excluded를 정규화하지 않는다',()=>{
 const r=createReasonAudit()
 const forbidden=()=>{throw Error('should not be called')}
 add(r,'Case',caseItem('candidate',[]),forbidden)
 add(r,'Case',caseItem('excluded',['product-type:accessory']),forbidden)
 add(r,'Case',caseItem('unverified',[]),forbidden)
 assert.deepEqual(r.statuses,{candidate:1,unverified:1,excluded:1,missingOrUnknown:0})
 assert.equal(r.classifications.reasonMissing,1)
})
test('같은 제품에 두 이유가 있으면 둘 다 집계하며 제품 수는 하나',()=>{
 const r=createReasonAudit()
 add(r,'Case',caseItem('unverified',['unverified:supportedPsuFormFactors','unverified:maxGpuLengthMm','unverified:maxGpuLengthMm']))
 finalizeReasonAudit(r)
 assert.equal(r.unverifiedCount,1)
 assert.equal(r.reasons['unverified:supportedPsuFormFactors'],1)
 assert.equal(r.reasons['unverified:maxGpuLengthMm'],1)
})
test('현재 파서에서 여전히 누락인 케이스는 무리하게 후보 승격하지 않는다',()=>{
 const r=createReasonAudit()
 add(r,'Case',caseItem())
 assert.equal(r.classifications.stillUnverified,1)
 assert.equal(r.statuses.unverified,1)
})
test('새 파서로 원인 해소 가능하면 잠재적 해소로만 집계한다',()=>{
 const r=createReasonAudit()
 add(r,'Case',caseItem(),stub('candidate',[]))
 assert.equal(r.classifications.potentiallyResolved,1)
 assert.equal(r.statuses.unverified,1)
})
test('일부 이유만 사라지면 부분 해소로 분리한다',()=>{
 const r=createReasonAudit()
 add(r,'Case',caseItem('unverified',['unverified:maxGpuLengthMm','unverified:supportedPsuFormFactors']),stub('unverified',['unverified:supportedPsuFormFactors']))
 assert.equal(r.classifications.partiallyResolved,1)
})
test('제품 유형 재판정은 자동 승격되지 않고 별도 위험 분류',()=>{
 const r=createReasonAudit()
 add(r,'Case',caseItem(),stub('excluded',['product-type:accessory']))
 assert.equal(r.classifications.recomputedExcluded,1)
})
test('원문과 가격이 부적합하면 파서를 실행하지 않는다',()=>{
 const r=createReasonAudit()
 add(r,'Case',{...caseItem(),price:0},()=>{throw Error('must not call')})
 assert.equal(r.classifications.sourceMissing,1)
})
test('파서 예외는 안전하게 실패를 분류하고 다른 제품은 계속 집계한다',()=>{
 const r=createReasonAudit()
 add(r,'Case',caseItem(),()=>{throw Error('bad input')})
 add(r,'Cpu',{...caseItem('candidate',[]),category:'Cpu'})
 assert.equal(r.classifications.parserError,1)
 assert.equal(r.inspected,2)
})
test('잘못된 카테고리는 거부한다',()=>{
 const r=createReasonAudit()
 assert.throws(()=>add(r,'INVALID',caseItem()),/지원하지 않는 카테고리/)
})
test('자유 문장·제품 고유정보는 reason 식별자로 기록하지 않는다',()=>{
 const r=createReasonAudit()
 const malicious='unverified:customer@example.com?sku=12345'
 add(r,'Case',caseItem('unverified',[malicious]))
 const encoded=JSON.stringify(r)
 assert.ok(!encoded.includes('customer@example.com'))
 assert.equal(r.reasons['other:nonstandard-reason'],1)
})
test('문서 이름/규격/URL은 보고서에 포함하지 않는다',()=>{
 const r=createReasonAudit()
 add(r,'Case',{...caseItem(),url:'https://prod.danawa.com/info/?pcode=20229659'},stub('candidate',[]))
 finalizeReasonAudit(r)
 const report=JSON.stringify(r)+toMarkdown(r)
 assert.ok(!report.includes('Example Case'))
 assert.ok(!report.includes('20229659'))
 assert.ok(!report.includes('425mm'))
})
test('논문 참고용 Markdown은 상태값과 분석 한계를 포함한다',()=>{
 const r=createReasonAudit()
 add(r,'Case',caseItem())
 finalizeReasonAudit(r)
 const md=toMarkdown(r)
 assert.match(md,/호환성 PASS/)
 assert.match(md,/1건/)
 assert.match(md,/현 파서/)
})
test('CLI fixture 모드에서 로컬 결과만 생성하며 DB 인증이 필요 없다',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cz-step4-g-'))
 try {
  const input=path.join(dir,'fixture.json'),out=path.join(dir,'report.json'),md=path.join(dir,'summary.md')
  fs.writeFileSync(input,JSON.stringify([{category:'Case',data:caseItem()}]))
  const proc=spawnSync(process.execPath,['scripts/step4/audit-unverified-reasons.mjs','--fixture',input,'--output',out,'--markdown',md],{cwd:process.cwd(),encoding:'utf8',env:{...process.env,FIRESTORE_EMULATOR_HOST:'localhost:8080'}})
  assert.equal(proc.status,0,proc.stderr)
  const doc=JSON.parse(fs.readFileSync(out,'utf8'))
  assert.equal(doc.inspected,1)
  assert.equal(doc.statuses.unverified,1)
  assert.ok(fs.existsSync(md))
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
test('전체 DB 조회는 명시적 확인 플래그가 있어야 한다',()=>{
 const proc=spawnSync(process.execPath,['scripts/step4/audit-unverified-reasons.mjs','--full'],{cwd:process.cwd(),encoding:'utf8'})
 assert.notEqual(proc.status,0)
 assert.match(proc.stderr,/FULL_SCAN/)
})
test('다른 프로젝트 경로를 참조하지 않고 Firestore 변경 함수를 포함하지 않는다',()=>{
 const src=fs.readFileSync('scripts/step4/audit-unverified-reasons.mjs','utf8')
 assert.doesNotMatch(src,/\.\s*(?:set|update|delete|create|add)\s*\(/)
 assert.doesNotMatch(src,/COMPUTERZONE_APP_DIR|danawa-crawler[\\/]/)
})
