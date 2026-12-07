import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import {classifyRawSignal,createSignalAudit,addSignalDocument,finalizeSignalAudit,toSignalMarkdown} from '../scripts/step4/unverified-source-signals-core.mjs'
const doc=(reasons,specs,description='')=>({specs,description,catalogScreening:{status:'unverified',reasons}})
test('파워 장착 길이는 PSU 최대 길이 단서지만 지원 PSU 폼팩터는 아니다',()=>{
 const d=doc(['unverified:maxPsuLengthMm','unverified:supportedPsuFormFactors'],'지원보드규격 ATX 파워 장착 길이 180mm')
 assert.equal(classifyRawSignal('maxPsuLengthMm',d),'explicitClue')
 assert.equal(classifyRawSignal('supportedPsuFormFactors',d),'noRecognizedClue')
})
test('지원 파워 규격에 ATX가 명시되면 폼팩터 패턴 단서가 있다',()=>{
 assert.equal(classifyRawSignal('supportedPsuFormFactors',doc([], '지원 파워 규격 ATX')),'explicitClue')
})
test('CPU 보드 ATX를 PSU ATX로 오인하지 않는다',()=>{
 assert.equal(classifyRawSignal('supportedPsuFormFactors',doc([], '제품 분류 ATX 케이스 지원보드규격 ATX')),'noRecognizedClue')
})
test('GPU 보조전원 표기를 구분해 단서만 기록한다',()=>{
 assert.equal(classifyRawSignal('powerConnectors',doc([], '보조전원 8핀 x2')),'explicitClue')
 assert.equal(classifyRawSignal('powerConnectors',doc([], '보조전원 확인 필요')),'relatedClue')
})
test('라디에이터 치수 묶음은 두께와 길이를 자동 단정하지 않는다',()=>{
 assert.equal(classifyRawSignal('radiatorLengthMm',doc([], '라디에이터 규격 397 x 120 x 27mm')),'relatedClue')
 assert.equal(classifyRawSignal('radiatorThicknessMm',doc([], '라디에이터 규격 397 x 120 x 27mm')),'relatedClue')
})
test('설명에만 단서가 나타나면 descriptionOnlyClue',()=>{
 assert.equal(classifyRawSignal('powerConnectors',doc([], '제조회사 안내', '보조전원 PCIe 8핀')),'descriptionOnlyClue')
})
test('빈 원문과 알 수 없는 사유를 분리',()=>{
 assert.equal(classifyRawSignal('psuLengthMm',doc([], '')),'sourceEmpty')
 assert.equal(classifyRawSignal('nonexistent',doc([], 'anything')),'unsupportedReason')
})
test('8개 카테고리 지원 및 추천 후보·제외 데이터는 미확인 분석에서 제외',()=>{
 const report=createSignalAudit()
 assert.equal(Object.keys(report.categoryStats).length,8)
 addSignalDocument(report,'Case',doc(['unverified:maxPsuLengthMm'],'파워 장착 길이 180mm'))
 addSignalDocument(report,'Cpu',{specs:'DDR5',catalogScreening:{status:'candidate',reasons:[]}})
 addSignalDocument(report,'Cooler',{specs:'라디에이터',catalogScreening:{status:'excluded',reasons:['product-type:fan']}})
 assert.equal(report.inspected,3)
 assert.equal(report.unverified,1)
 assert.equal(report.signalTotal.explicitClue,1)
})
test('중복 원인은 문서당 한 번만 센다',()=>{
 const r=createSignalAudit()
 addSignalDocument(r,'Case',doc(['unverified:maxPsuLengthMm','unverified:maxPsuLengthMm'],'파워 장착 길이 180mm'))
 assert.equal(r.reasons['unverified:maxPsuLengthMm'].count,1)
})
test('원인 두 개 있는 동일 제품은 제품 수 한 개, 이유 수 두 개',()=>{
 const r=createSignalAudit()
 addSignalDocument(r,'Case',doc(['unverified:maxPsuLengthMm','unverified:supportedPsuFormFactors'],'파워 장착 길이 180mm'))
 assert.equal(r.unverified,1)
 assert.equal(r.reasons['unverified:maxPsuLengthMm'].count,1)
 assert.equal(r.reasons['unverified:supportedPsuFormFactors'].count,1)
})
test('보고서에는 상품 이름·URL·원문·ID가 포함되지 않는다',()=>{
 const r=createSignalAudit()
 addSignalDocument(r,'Case',{...doc(['unverified:maxPsuLengthMm'],'파워 장착 길이 180mm'),name:'PRIVATE_MODEL_123',id:'private_doc',url:'https://prod.danawa.com/info/?pcode=123456'})
 finalizeSignalAudit(r)
 const content=JSON.stringify(r)+toSignalMarkdown(r)
 for(const secret of ['PRIVATE_MODEL_123','private_doc','pcode=123456','파워 장착 길이 180mm'])assert.ok(!content.includes(secret))
})
test('임의의 이유 문구를 집계에 저장하지 않는다',()=>{
 const r=createSignalAudit()
 addSignalDocument(r,'Case',doc(['unverified:abc@example.com','unverified:maxPsuLengthMm'],'파워 장착 길이 180mm'))
 assert.equal(Object.keys(r.reasons).length,1)
 assert.equal(r.reasons['unverified:maxPsuLengthMm'].count,1)
})
test('CLI fixture가 오프라인 보고서를 만들며 데이터 원본 변경 없음',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cz-step4h-'))
 try {
  const input='tests/fixtures/step4-h/mini.json'
  const original=fs.readFileSync(input)
  const json=path.join(dir,'result.json'),md=path.join(dir,'result.md')
  const result=spawnSync(process.execPath,['scripts/step4/audit-unverified-source-signals.mjs','--fixture',input,'--output',json,'--markdown',md],{cwd:process.cwd(),encoding:'utf8',env:{...process.env,FIRESTORE_EMULATOR_HOST:'localhost:8080'}})
  assert.equal(result.status,0,result.stderr)
  const data=JSON.parse(fs.readFileSync(json,'utf8'))
  assert.equal(data.inspected,4)
  assert.equal(data.unverified,3)
  assert.equal(data.reasons['unverified:maxPsuLengthMm'].signals.explicitClue,1)
  assert.deepEqual(fs.readFileSync(input),original)
  assert.match(fs.readFileSync(md,'utf8'),/읽기 전용/)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
test('실DB 전체 조회는 명시적 확인이 없으면 차단',()=>{
 const r=spawnSync(process.execPath,['scripts/step4/audit-unverified-source-signals.mjs','--full'],{cwd:process.cwd(),encoding:'utf8'})
 assert.notEqual(r.status,0)
 assert.match(r.stderr,/FULL_SCAN/)
})
test('새 도구에 DB 수정 함수 및 다른 저장소 절대 경로 없음',()=>{
 const script=fs.readFileSync('scripts/step4/audit-unverified-source-signals.mjs','utf8')
 assert.doesNotMatch(script,/\.\s*(?:set|update|delete|create|add)\s*\(/)
 assert.doesNotMatch(script,/COMPUTERZONE_APP_DIR|danawa-crawler[\\/]/)
})
test('다른 카테고리에 잘못된 reason이 있을 때 조용히 잘못 집계하지 않는다',()=>{
 const r=createSignalAudit()
 addSignalDocument(r,'Memory',doc(['unverified:maxPsuLengthMm','unverified:ddr'],'메모리 DDR5 16GB'))
 assert.deepEqual(Object.keys(r.reasons),['unverified:ddr'])
 assert.equal(r.signalTotal.explicitClue,1)
})
