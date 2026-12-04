import test from 'node:test'
import assert from 'node:assert/strict'
import { canonical, classifyLive, patchFor, pickPilotRows, validateWriteGate } from '../scripts/step3/migration-safety-core.mjs'
import { encodeValue } from '../scripts/step3/firestore-codec.mjs'
const row = {
  category:'Cpu', productId:'a', docPath:'crawled_components/Cpu/items/a',
  proposedFields:{specsData:{socket:'AM5',coreCount:6},specsMeta:{schemaVersion:1,parserVersion:'abc',source:'original-specs',extractedAt:'2026-12-03T14:42:16Z'}},
  catalogScreening:{status:'candidate',autoRecommendationCandidate:true,reasons:[]},
}
const source = encodeValue({name:'sample',specs:'소켓 AM5',price:1000,when:{seconds:12,nanoseconds:7}})
function liveWithPatch() { return encodeValue({name:'sample',price:1000,specs:'소켓 AM5',when:{nanoseconds:7,seconds:12},...patchFor(row)}) }

test('원본 전체 Map 키 순서가 달라도 동일하다고 판단',()=>{
  const current = encodeValue({price:1000,when:{nanoseconds:7,seconds:12},specs:'소켓 AM5',name:'sample'})
  assert.equal(classifyLive(source,current,row,encodeValue),'original')
})
test('정확히 승인한 세 필드만 저장된 문서는 applied',()=>{
  assert.equal(classifyLive(source,liveWithPatch(),row,encodeValue),'applied')
})
test('원본 가격, 규격, 추가 필드 중 하나라도 변경되면 중단',()=>{
  assert.equal(classifyLive(source,encodeValue({name:'sample',specs:'소켓 AM5',price:2000,when:{seconds:12,nanoseconds:7}}),row,encodeValue),'mismatch')
  assert.equal(classifyLive(source,encodeValue({name:'sample',specs:'소켓 AM5',price:1000,when:{seconds:12,nanoseconds:7},extra:1}),row,encodeValue),'mismatch')
})
test('부분 필드·다른 선별 상태는 임의로 덮지 않음',()=>{
  const partial = encodeValue({name:'sample',price:1000,specs:'소켓 AM5',when:{seconds:12,nanoseconds:7},specsData:{socket:'AM5'}})
  assert.equal(classifyLive(source,partial,row,encodeValue),'partial-fields')
  const altered = liveWithPatch(); altered.fields.catalogScreening.fields.status='excluded'
  assert.equal(classifyLive(source,altered,row,encodeValue),'different-fields')
})
test('이미 추가 필드가 있는 백업은 자동 덮어쓰기 불가',()=>{
  const protectedSource=encodeValue({name:'sample',specs:'소켓 AM5',price:1000,specsData:{manual:true}})
  assert.equal(classifyLive(protectedSource,protectedSource,row,encodeValue),'unsupported-existing-fields')
})
test('쓰기 모드는 정확한 확인 문자열과 관리형 백업 또는 검증된 로컬 증빙 필수',()=>{
  assert.throws(()=>validateWriteGate('pilot',{confirmWrite:'WRITE_PILOT',backupResource:'fake'}))
  assert.throws(()=>validateWriteGate('apply',{confirmWrite:'WRITE_PILOT',backupResource:'projects/computerzone-176e4/locations/asia-northeast3/backups/abc'}))
  assert.doesNotThrow(()=>validateWriteGate('pilot',{confirmWrite:'WRITE_PILOT',backupResource:'projects/computerzone-176e4/locations/asia-northeast3/backups/abc'}))
  assert.throws(()=>validateWriteGate('rollback-all',{confirmWrite:'WRONG'}))
  assert.doesNotThrow(()=>validateWriteGate('rollback-all',{confirmWrite:'ROLLBACK_ALL_3_FIELDS'}))
})
test('pilot은 여덟 카테고리에서 각 상태 유형을 선택',()=>{
  const wishes=[['Cpu','candidate'],['M.B','excluded'],['Memory','unverified'],['Vga','candidate'],['SSD','excluded'],['Power','unverified'],['Case','unverified'],['Cooler','excluded']]
  const rows=wishes.map(([category,status])=>({category,docPath:`crawled_components/${category}/items/example`,catalogScreening:{status}}))
  assert.deepEqual(pickPilotRows(rows).map(r=>r.category),wishes.map(x=>x[0]))
  assert.throws(()=>pickPilotRows(rows.slice(1)))
})
