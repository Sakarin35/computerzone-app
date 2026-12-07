import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import {createKReport,tallyK,finalizeK} from '../scripts/step4/k-case-psu-plan-core.mjs'
import {validateKPlan,verifyCurrentKEntry,encodeFirestore,writeSnapshotBundle,verifySnapshotFolder} from '../scripts/step4/l-case-psu-backup-core.mjs'

const input=()=>({
 id:'example_case',name:'가상 케이스',price:50000,
 specs:'케이스 크기 미들타워 지원파워규격 ATX 파워 장착 길이 최대 200mm',
 specsData:{caseSize:'미들타워'},specsMeta:{source:'original-specs'},
 catalogScreening:{status:'unverified',autoRecommendationCandidate:false,reasons:['unverified:maxPsuLengthMm']},
 createdAt:new Date('2026-01-01T00:00:00Z'),
})
const normalize=()=>({specsData:{caseSize:'미들타워',maxPsuLengthMm:200},catalogScreening:{status:'candidate',autoRecommendationCandidate:true,reasons:[]}})
const time='2026-12-08T00:00:00.000Z'
function setup(){
 const summary=createKReport('fixture'),entries=[];tallyK(summary,entries,'example_case',input(),normalize,time)
 const {report,plan}=finalizeK(summary,entries)
 return {report,plan,entry:plan.entries[0],record:{id:'example_case',path:'crawled_components/Case/items/example_case',exists:true,data:input(),updateTime:time}}
}
const copy=x=>structuredClone(x)
const withTemp=fn=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'step4l-'));try{return fn(dir)}finally{fs.rmSync(dir,{recursive:true,force:true})}}

test('K 전체 감사와 동일 시점인 1~10개 문서만 계획으로 인정한다',()=>{
 const {report,plan}=setup();assert.equal(validateKPlan(plan,report,{fixture:true}).length,1)
 const invalid=copy(plan);invalid.projectId='other-project';assert.throws(()=>validateKPlan(invalid,report,{fixture:true}),/프로젝트/)
 const changed=copy(plan);changed.createdAt='2026-12-08T00:00:00.000Z';assert.throws(()=>validateKPlan(changed,report,{fixture:true}),/시점/)
})
test('현재 Firestore 문서 데이터를 K와 재정규화 결과로 이중 검증',()=>{
 const {entry,record}=setup();assert.equal(verifyCurrentKEntry(entry,record,normalize).id,'example_case')
})
test('계획 후 수정되었거나 삭제된 문서를 거부한다',()=>{
 const {entry,record}=setup();assert.throws(()=>verifyCurrentKEntry(entry,{...record,exists:false},normalize),/없거나/)
 assert.throws(()=>verifyCurrentKEntry(entry,{...record,updateTime:'2026-12-08T00:00:01.000Z'},normalize),/업데이트/)
})
test('이름·가격·원문·규격·수동값·추천 상태 변경 시 모두 거부',()=>{
 const modifications=[
  d=>{d.name='다른 모델'},d=>{d.price=60000},d=>{d.specs+=' 문구 추가'},
  d=>{d.specsData.other=10},d=>{d.specsOverrides={maxPsuLengthMm:185}},
  d=>{d.catalogScreening.reasons=['unverified:maxPsuLengthMm','unverified:caseSize']},
 ]
 for(const change of modifications){const {entry,record}=setup();change(record.data);assert.throws(()=>verifyCurrentKEntry(entry,record,normalize))}
})
test('다른 길이 추출 결과, 다른 대상, 파서 오류를 거부한다',()=>{
 const {entry,record}=setup()
 assert.throws(()=>verifyCurrentKEntry(entry,record,()=>({...normalize(),specsData:{caseSize:'미들타워',maxPsuLengthMm:210}})),/불일치/)
 assert.throws(()=>verifyCurrentKEntry(entry,{...record,id:'wrong'},normalize),/경로/)
 assert.throws(()=>verifyCurrentKEntry(entry,record,()=>{throw Error('parser failed')}),/재검사 실패/)
})
test('PSU 길이 외 새 DB 변경값 제안 금지 및 수동 근거 미확인 강제',()=>{
 const {plan,report}=setup();const p=copy(plan)
 p.entries[0].proposed['specsData.maxGpuLengthMm']=400
 assert.throws(()=>validateKPlan(p,report,{fixture:true}),/대상 이외/)
 const q=copy(plan);q.entries[0].manualManufacturerEvidenceConfirmed=true
 assert.throws(()=>validateKPlan(q,report,{fixture:true}),/승인/)
})
test('문서 경로 중복 및 Case 외 경로 차단',()=>{
 const {plan,report}=setup();const p=copy(plan)
 p.entries[0].documentPath='crawled_components/Power/items/x'
 assert.throws(()=>validateKPlan(p,report,{fixture:true}),/Case 외/)
 const q=copy(plan);q.entries.push(copy(plan.entries[0]));report.readyForManualApproval=2;report.inspected=2
 assert.throws(()=>validateKPlan(q,report,{fixture:true}),/중복/)
})
test('Firestore Timestamp 및 Map/Array/Bytes를 손실 구분 가능한 형태로 저장한다',()=>{
 class Timestamp{constructor(){this.seconds=1765000000;this.nanoseconds=123456789}}
 const data={time:new Timestamp(),array:[1,{kind:'보통 객체 값'}],image:Buffer.from([0,255]),tag:{__type:'timestamp'}}
 const encoded=encodeFirestore(data)
 assert.equal(encoded.fields.time.kind,'timestamp')
 assert.equal(encoded.fields.array.kind,'array')
 assert.equal(encoded.fields.image.base64,Buffer.from([0,255]).toString('base64'))
 assert.equal(encoded.fields.tag.kind,'map')
})
test('지원하지 않는 Firestore 타입은 백업 성공 처리하지 않는다',()=>{
 assert.throws(()=>encodeFirestore({notOk:new Map()}),/지원하지 않는/)
 assert.throws(()=>encodeFirestore({bad:Infinity}),/숫자/)
})
test('대상 문서 원본 스냅샷과 SHA-256 manifest를 생성하고 직접 확인한다',()=>withTemp(dir=>{
 const {plan,record}=setup();const out=writeSnapshotBundle([record],plan,dir,{fixture:true})
 assert.equal(out.manifest.targetCount,1)
 assert.equal(out.manifest.dbWritesPerformed,0)
 assert.equal(out.manifest.restoreAvailable,false)
 assert.equal(verifySnapshotFolder(out.folder).count,1)
 const backup=fs.readFileSync(path.join(out.folder,out.manifest.dataFile),'utf8')
 assert.ok(backup.includes('createdAt'))
 assert.ok(backup.includes('가상 케이스'))
}))
test('백업 파일 내용 변경 또는 manifest 조작을 SHA-256으로 탐지',()=>withTemp(dir=>{
 const {plan,record}=setup();const out=writeSnapshotBundle([record],plan,dir,{fixture:true})
 const f=path.join(out.folder,out.manifest.dataFile)
 fs.appendFileSync(f,'corrupt')
 assert.throws(()=>verifySnapshotFolder(out.folder),/위변조/)
}))
test('대상 문서 누락은 완료 스냅샷을 생성하지 않는다',()=>withTemp(dir=>{
 const {plan}=setup()
 assert.throws(()=>writeSnapshotBundle([],plan,dir),/문서 수/)
 assert.equal(fs.readdirSync(dir).length,0)
}))
test('명시적 확인 플래그 없이 Firestore에 접속할 수 없다',()=>{
 const call=spawnSync(process.execPath,['scripts/step4/backup-case-psu-pilot.mjs','--full'],{encoding:'utf8'})
 assert.notEqual(call.status,0);assert.match(call.stderr,/LOCAL_SNAPSHOT/)
})
test('DB 쓰기·삭제·복원 API를 제공하지 않는다',()=>{
 const src=fs.readFileSync('scripts/step4/backup-case-psu-pilot.mjs','utf8')
 assert.doesNotMatch(src,/\.(?:set|update|delete|create|commit)\s*\(/)
 for(const flag of ['--apply','--write','--delete','--restore']){
  const proc=spawnSync(process.execPath,['scripts/step4/backup-case-psu-pilot.mjs',flag],{encoding:'utf8'})
  assert.notEqual(proc.status,0)
  assert.match(proc.stderr,/변경\/복원\/승인 모드/)
 }
})

test('기존 full 계획은 48시간을 넘어도 유효하며 실제 문서가 다르면 차단한다',()=>{
 const {plan,report}=setup();report.mode='full'
 assert.equal(validateKPlan(plan,report).length,1)
 const old=copy(plan);const oldSummary=copy(report)
 old.createdAt='2024-01-01T00:00:00.000Z';oldSummary.generatedAt=old.createdAt
 assert.equal(validateKPlan(old,oldSummary).length,1)
})
