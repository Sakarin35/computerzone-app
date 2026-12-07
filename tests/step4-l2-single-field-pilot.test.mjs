import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import {createKReport,tallyK,finalizeK} from '../scripts/step4/k-case-psu-plan-core.mjs'
import {writeSnapshotBundle} from '../scripts/step4/l-case-psu-backup-core.mjs'
import {loadL2Context,makeApprovalTemplate,validateManualEvidence,verifyAgainstSnapshot,expectedAfterFieldOnly,verifyAfterFieldOnly,applySingleField} from '../scripts/step4/l2-case-psu-core.mjs'
const fresh=()=>({id:'test_case',name:'가상 케이스 ATX',price:59000,
 specs:'케이스 크기 미들타워 지원파워규격 ATX 파워 장착 길이 최대 200mm',
 specsData:{caseSize:'미들타워'},specsMeta:{source:'original-specs'},
 specsOverrides:{},catalogScreening:{status:'unverified',autoRecommendationCandidate:false,reasons:['unverified:maxPsuLengthMm']},
 createdAt:new Date('2025-01-01T00:00:00.000Z')})
const normalize=()=>({specsData:{caseSize:'미들타워',maxPsuLengthMm:200},catalogScreening:{status:'candidate',autoRecommendationCandidate:true,reasons:[]}})
const time='2026-12-08T00:00:00.000Z'
const withCtx=async(fn)=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'step4-l2-'))
 try{
  const report=createKReport('fixture'),plans=[]
  tallyK(report,plans,'test_case',fresh(),normalize,time)
  const {report:summary,plan}=finalizeK(report,plans)
  const entry=plan.entries[0]
  const record={id:'test_case',path:entry.documentPath,exists:true,updateTime:time,data:fresh()}
  const {folder}=writeSnapshotBundle([record],plan,dir,{fixture:true})
  const context=loadL2Context({plan,summary,snapshotFolder:folder,fixture:true})
  return await fn({context,record,plan,summary,folder,dir,entry})
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
const approve=e=>{const x=structuredClone(e);const a=x.entries[0]
 a.decision='APPROVE_SINGLE_FIELD';a.manufacturerOfficialUrl='https://maker.example.com/products/case';
 a.manufacturerProductName='가상 케이스 ATX';a.evidenceExcerpt='PSU mounting length maximum 200 mm';
 a.reviewedBy='검토자';a.productModelConfirmed=true;return x}
const copy=x=>structuredClone(x)
function mockedFirestore(record){
 let current=copy(record),updates=[],getCount=0,txCount=0
 const ref={path:record.path,get:async()=>asDoc()}
 const asDoc=()=>({id:current.id,ref:{path:current.path},exists:current.exists,data:()=>copy(current.data),updateTime:{toDate:()=>new Date(current.updateTime)}})
 return {doc:p=>{assert.equal(p,record.path);return ref},runTransaction:async fn=>{
  txCount++
  const changes=[]
  const out=await fn({get:async r=>{assert.equal(r,ref);getCount++;return asDoc()},update:(r,patch)=>{assert.equal(r,ref);changes.push(patch)}})
  for(const patch of changes){
   updates.push(copy(patch));if('specsData.maxPsuLengthMm' in patch)current.data.specsData.maxPsuLengthMm=patch['specsData.maxPsuLengthMm']
   current.updateTime='2026-12-08T00:00:01.000Z'
  }
  return out
 },get updates(){return updates},get current(){return current},get getCount(){return getCount},get txCount(){return txCount},set current(v){current=v}}
}

test('L2는 9개 K 계획과 해당 L1 백업을 한 쌍으로만 허용한다',()=>withCtx(({context})=>{
 assert.equal(context.entries.length,1);assert.equal(context.manifest.targetCount,1)
 assert.equal(context.byPath.size,1)
}))
test('기본 승인 서식은 PENDING이며 자동 승인하지 않는다',()=>withCtx(({context})=>{
 const a=makeApprovalTemplate(context)
 assert.equal(a.entries[0].decision,'PENDING')
 assert.equal(validateManualEvidence(context,a).length,0)
}))
test('제조사 URL/모델/검토자/원문 근거가 모두 있어야 승인할 수 있다',()=>withCtx(({context})=>{
 const a=approve(makeApprovalTemplate(context))
 assert.equal(validateManualEvidence(context,a).length,1)
 for(const [key,value] of [['manufacturerOfficialUrl',''],['manufacturerProductName',''],['evidenceExcerpt','짧음'],['reviewedBy',''],['productModelConfirmed',false]]){
  const bad=copy(a);bad.entries[0][key]=value
  assert.throws(()=>validateManualEvidence(context,bad))
 }
}))
test('근거 발췌에 승인 길이와 mm 단위가 정확히 존재해야 한다',()=>withCtx(({context})=>{
 const a=approve(makeApprovalTemplate(context));assert.equal(validateManualEvidence(context,a).length,1)
 for(const excerpt of ['PSU length 180mm supported','PSU length 1200mm supported','PSU length 200 cm supported']){
  const bad=copy(a);bad.entries[0].evidenceExcerpt=excerpt
  assert.throws(()=>validateManualEvidence(context,bad),/정확한 길이/)
 }
}))
test('승인 URL은 HTTPS만 가능하며 로컬 인증정보 URL은 거부한다',()=>withCtx(({context})=>{
 for(const url of ['http://manufacturer.example.com/model','https://localhost/a','https://127.0.0.1/a','https://user:pass@example.com/a']){
  const bad=approve(makeApprovalTemplate(context));bad.entries[0].manufacturerOfficialUrl=url
  assert.throws(()=>validateManualEvidence(context,bad),/HTTPS|URL|자료/)
 }
}))
test('길이 값이나 문서 경로 변조, 중복 기록, 스냅샷 지문 불일치 차단',()=>withCtx(({context})=>{
 const a=approve(makeApprovalTemplate(context))
 for(const change of [
  b=>{b.entries[0].expectedLengthMm=220},
  b=>{b.entries[0].documentPath='crawled_components/Case/items/other'},
  b=>{b.snapshotSha256='0'.repeat(64)},
  b=>{b.entries.push(copy(b.entries[0]))},
 ]){const bad=copy(a);change(bad);assert.throws(()=>validateManualEvidence(context,bad))}
}))
test('선택 문서는 수동 승인 상태여야 한다',()=>withCtx(({context,entry})=>{
 const a=makeApprovalTemplate(context)
 assert.throws(()=>validateManualEvidence(context,a,{selectedPath:entry.documentPath}),/승인되지/)
 assert.equal(validateManualEvidence(context,approve(a),{selectedPath:entry.documentPath}).length,1)
}))
test('현재 문서가 K/L1 백업과 동일하면 재검증 성공',()=>withCtx(({context,record,entry})=>{
 assert.equal(verifyAgainstSnapshot(context,entry,record,normalize),true)
}))
test('K 이후 가격, 원문, 수동 값, 기타 규격, 상태가 변경되면 반영 차단',()=>withCtx(({context,record,entry})=>{
 for(const change of [
  d=>{d.price++},d=>{d.specs+=' 추가'},d=>{d.specsOverrides.maxPsuLengthMm=190},
  d=>{d.specsData.other=1},d=>{d.catalogScreening.reasons=[]}
 ]){const r=copy(record);change(r.data);assert.throws(()=>verifyAgainstSnapshot(context,entry,r,normalize))}
}))
test('스냅샷 시각 변경과 완전한 본문 불일치도 차단',()=>withCtx(({context,record,entry})=>{
 const a=copy(record);a.updateTime='2026-12-08T00:00:02.000Z'
 assert.throws(()=>verifyAgainstSnapshot(context,entry,a,normalize))
 const b=copy(record);b.data.ai_trend_score=70
 assert.throws(()=>verifyAgainstSnapshot(context,entry,b,normalize),/문서 전체/)
}))
test('사후 검증 기대값은 PSU 장착 길이 딱 하나만 추가한다',()=>withCtx(({context,record,entry})=>{
 const expected=expectedAfterFieldOnly(context,entry)
 assert.equal(expected.fields.specsData.fields.maxPsuLengthMm,200)
 assert.equal(expected.fields.catalogScreening.fields.status,'unverified')
 const after=copy(record);after.data.specsData.maxPsuLengthMm=200
 assert.equal(verifyAfterFieldOnly(context,entry,after),true)
}))
test('트랜잭션은 하나의 문서에 단일 specsData 필드만 갱신한다',()=>withCtx(async({context,record,entry})=>{
 const db=mockedFirestore(record)
 const out=await applySingleField(db,context,entry,normalize)
 assert.equal(out.newValue,200)
 assert.deepEqual(db.updates,[{'specsData.maxPsuLengthMm':200}])
 assert.equal(db.current.data.catalogScreening.status,'unverified')
 assert.equal(db.current.data.catalogScreening.autoRecommendationCandidate,false)
 assert.equal(db.txCount,1)
}))
test('트랜잭션 시작 시 이미 다른 값이 저장됐거나 문서가 수정되었으면 쓰기 없음',()=>withCtx(async({context,record,entry})=>{
 for(const change of [
  d=>{d.specsData.maxPsuLengthMm=210},d=>{d.price=30000},d=>{d.catalogScreening.status='candidate'}
 ]){
  const changed=copy(record);change(changed.data)
  const db=mockedFirestore(changed)
  await assert.rejects(()=>applySingleField(db,context,entry,normalize))
  assert.equal(db.updates.length,0)
 }
}))
test('재실행 시 동일 제품을 두 번 쓰지 않는다',()=>withCtx(async({context,record,entry})=>{
 const db=mockedFirestore(record)
 await applySingleField(db,context,entry,normalize)
 await assert.rejects(()=>applySingleField(db,context,entry,normalize))
 assert.equal(db.updates.length,1)
}))
test('사후 확인에서 다른 필드 변경이나 추천 상태 변경을 발견하면 검증 실패',()=>withCtx(({context,record,entry})=>{
 const r=copy(record);r.data.specsData.maxPsuLengthMm=200;r.data.price=40000
 assert.throws(()=>verifyAfterFieldOnly(context,entry,r),/사후 확인/)
 const s=copy(record);s.data.specsData.maxPsuLengthMm=200;s.data.catalogScreening.status='candidate'
 assert.throws(()=>verifyAfterFieldOnly(context,entry,s))
}))
test('CLI는 스냅샷 없거나 승인 없이 apply를 시도하면 즉시 거부한다',()=>{
 const cmd=spawnSync(process.execPath,['scripts/step4/l2-case-psu-pilot.mjs','--mode','apply'],{encoding:'utf8'})
 assert.notEqual(cmd.status,0)
 assert.match(cmd.stderr,/백업 폴더/)
})
test('CLI prepare는 유효한 L1 백업만으로 로컬 PENDING 승인 파일을 생성하며 DB에 접속하지 않는다',()=>withCtx(({dir,plan,summary,record})=>{
 const liveSummary=copy(summary);liveSummary.mode='full'
 const livePlan=copy(plan);livePlan.createdAt=new Date().toISOString();liveSummary.generatedAt=livePlan.createdAt
 const {folder}=writeSnapshotBundle([record],livePlan,dir,{fixture:false})
 const local=path.join(dir,'reports/step4/local-evidence');fs.mkdirSync(local,{recursive:true})
 fs.writeFileSync(path.join(dir,'reports/step4/case-psu-pilot-preflight-summary.json'),JSON.stringify(liveSummary))
 fs.writeFileSync(path.join(local,'case-psu-pilot-plan.json'),JSON.stringify(livePlan))
 const script=path.resolve('scripts/step4/l2-case-psu-pilot.mjs')
 const cmd=spawnSync(process.execPath,[script,'--mode','prepare','--snapshot',folder],{cwd:dir,encoding:'utf8'})
 assert.equal(cmd.status,0,cmd.stderr)
 assert.match(cmd.stdout,/PENDING/)
 const created=fs.readdirSync(local).filter(x=>x.startsWith('l2-manual-evidence-'))
 assert.equal(created.length,1)
 const approval=JSON.parse(fs.readFileSync(path.join(local,created[0]),'utf8'))
 assert.equal(approval.entries[0].decision,'PENDING')
}))
test('L2는 크롤러 경로나 전체 컬렉션 삭제 기능을 사용하지 않는다',()=>{
 const src=fs.readFileSync('scripts/step4/l2-case-psu-pilot.mjs','utf8')
 assert.doesNotMatch(src,/COMPUTERZONE_APP_DIR|danawa-crawler|\.delete\s*\(|\.set\s*\(/)
 const core=fs.readFileSync('scripts/step4/l2-case-psu-core.mjs','utf8')
 assert.doesNotMatch(core,/(?:tx|ref|db)\.(?:delete|set)\s*\(/)
 assert.match(core,/tx\.update\(ref,\{'specsData\.maxPsuLengthMm'/)
})
