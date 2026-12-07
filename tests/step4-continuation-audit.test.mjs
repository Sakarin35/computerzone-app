import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import {createCatalogAudit,addCatalogDoc,finishCatalogAudit,CATEGORIES} from '../scripts/step4/catalog-continuation-audit-core.mjs'
const base=path.resolve(import.meta.dirname,'..')
test('감사 보고서에 제품명/가격/문서 ID가 들어가지 않음',()=>{
 const a=createCatalogAudit('fixture');const track={seen:{},hash:{}}
 for(const category of CATEGORIES){
  addCatalogDoc(a,category,{id:`secretId${category}`,data:{name:'PRIVATE-PRODUCT',price:100000,catalogScreening:{status:'candidate'}}},track)
 }
 finishCatalogAudit(a,track)
 const raw=JSON.stringify(a)
 for(const secret of ['PRIVATE-PRODUCT','100000','secretId'])assert.ok(!raw.includes(secret),`leaked ${secret}`)
 assert.equal(a.total,8)
 assert.equal(a.byCategory.Case.candidate,1)
})
test('누락된 분류 상태는 후보 승격 없이 별도 집계',()=>{
 const a=createCatalogAudit();const track={seen:{},hash:{}}
 addCatalogDoc(a,'Cooler',{id:'1',data:{name:'cooler',price:1}},track)
 assert.equal(a.byCategory.Cooler.invalidScreening,1)
 assert.equal(a.byCategory.Cooler.candidate,0)
})
test('중복 ID 및 8개 미완성 보고서는 거부',()=>{
 const a=createCatalogAudit();const track={seen:{},hash:{}}
 addCatalogDoc(a,'Cpu',{id:'x',data:{name:'CPU',price:1}},track)
 assert.throws(()=>addCatalogDoc(a,'Cpu',{id:'x',data:{name:'CPU',price:1}},track),/Duplicate/)
 assert.throws(()=>finishCatalogAudit(a,track),/no documents/)
})
test('CLI는 확인 플래그 없으면 인증/조회 전에 거부',()=>{
 const r=spawnSync(process.execPath,['scripts/step4/audit-catalog-continuation.mjs','--full'],{cwd:base,encoding:'utf8'})
 assert.notEqual(r.status,0)
 assert.match(r.stderr,/FULL_SCAN/)
})
test('CLI 오프라인 집계는 8개 분류를 모두 출력',()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'step4-catalog-test-'))
 try {
  const output=path.join(temp,'out.json')
  const r=spawnSync(process.execPath,['scripts/step4/audit-catalog-continuation.mjs','--fixture','tests/fixtures/step4-continuation-mini.json','--output',output],{cwd:base,encoding:'utf8'})
  assert.equal(r.status,0,r.stderr)
  const report=JSON.parse(fs.readFileSync(output,'utf8'))
  assert.equal(report.total,24)
  assert.equal(report.byCategory.Cooler.candidate,1)
  assert.equal(report.byCategory.Cooler.excluded,1)
 }finally{fs.rmSync(temp,{force:true,recursive:true})}
})
test('실DB 감시 도구는 쓰기·삭제 관련 메서드를 호출하지 않음',()=>{
 const source=fs.readFileSync(path.join(base,'scripts/step4/audit-catalog-continuation.mjs'),'utf8')
 assert.doesNotMatch(source,/\.(?:set|update|delete|create|batch|bulkWriter|runTransaction)\s*\(/)
 assert.match(source,/\.select\(/)
})
