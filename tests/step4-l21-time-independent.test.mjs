import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import {createKReport,tallyK,finalizeK} from '../scripts/step4/k-case-psu-plan-core.mjs'
import {validateKPlan,verifyCurrentKEntry,writeSnapshotBundle} from '../scripts/step4/l-case-psu-backup-core.mjs'
import {bundleKContext,loadBundledKContext,loadL2Context,makeApprovalTemplate,verifyAgainstSnapshot,makeManufacturerReviewQueue} from '../scripts/step4/l2-case-psu-core.mjs'
const oldDate='2024-01-01T00:00:00.000Z'
const oldUpdate='2024-01-01T00:00:01.000Z'
const data=()=>({id:'case_01',name:'테스트 PC 케이스',price:50000,
 specs:'케이스 크기 미들타워 지원파워규격 ATX 파워 장착 길이 최대 200mm',
 specsData:{caseSize:'미들타워'},specsOverrides:{},specsMeta:{source:'original-specs'},
 catalogScreening:{status:'unverified',autoRecommendationCandidate:false,reasons:['unverified:maxPsuLengthMm']}})
const normalize=()=>({specsData:{caseSize:'미들타워',maxPsuLengthMm:200},
 catalogScreening:{status:'candidate',autoRecommendationCandidate:true,reasons:[]}})
const setup=()=>{
 const report=createKReport('full'),plans=[]
 tallyK(report,plans,'case_01',data(),normalize,oldUpdate)
 const result=finalizeK(report,plans)
 result.plan.createdAt=oldDate;result.report.generatedAt=oldDate
 const record={exists:true,id:'case_01',path:result.plan.entries[0].documentPath,updateTime:oldUpdate,data:data()}
 return {...result,record}
}
const withTmp=async fn=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cz-l21-'));try{return await fn(dir)}finally{fs.rmSync(dir,{recursive:true,force:true})}}
const prepare=dir=>{
 const {plan,report,record}=setup()
 const {folder}=writeSnapshotBundle([record],plan,dir,{fixture:false})
 const ctx=loadL2Context({plan,summary:report,snapshotFolder:folder})
 return {plan,report,record,ctx,folder}
}
test('48시간이 아니라 2년 이상 된 K 계획도 형식·대상·버전 검증으로 사용 가능',()=>{
 const {plan,report,record}=setup()
 assert.equal(validateKPlan(plan,report).length,1)
 assert.equal(verifyCurrentKEntry(plan.entries[0],record,normalize).id,'case_01')
})
test('기간이 지나도 최신 문서가 조금이라도 바뀌면 보수적으로 중단',()=>withTmp(dir=>{
 const {plan,record,ctx}=prepare(dir)
 const entry=plan.entries[0]
 assert.equal(verifyAgainstSnapshot(ctx,entry,record,normalize),true)
 const updated={...record,updateTime:'2026-12-09T00:00:01.000Z'}
 assert.throws(()=>verifyAgainstSnapshot(ctx,entry,updated,normalize),/업데이트/)
 const changed=structuredClone(record);changed.data.price=70000
 assert.throws(()=>verifyAgainstSnapshot(ctx,entry,changed,normalize))
}))
test('원본 K 요약/계획을 L1 스냅샷 내부에 고정 보관하고 복구',()=>withTmp(dir=>{
 const {report,ctx,folder}=prepare(dir)
 const frozen=bundleKContext(ctx,report)
 assert.equal(frozen.plan.createdAt,oldDate)
 assert.equal(frozen.summary.readyForManualApproval,1)
 assert.equal(frozen.source,'snapshot-bundle')
 assert.throws(()=>bundleKContext(ctx,report),/이미 있거나/)
 assert.equal(loadL2Context({plan:frozen.plan,summary:frozen.summary,snapshotFolder:folder}).entries.length,1)
}))
test('L1 스냅샷과 묶인 계획을 변조하면 무결성 검사에서 차단',()=>withTmp(dir=>{
 const {report,ctx,folder}=prepare(dir)
 bundleKContext(ctx,report)
 fs.appendFileSync(path.join(folder,'k-plan.json'),' ')
 assert.throws(()=>loadBundledKContext(folder),/무결성/)
}))
test('K 묶음 일부만 생성된 경우 다른 K 계획으로 조용히 대체하지 않는다',()=>withTmp(dir=>{
 const {folder}=prepare(dir)
 fs.writeFileSync(path.join(folder,'k-plan.json'),'{}')
 assert.throws(()=>loadBundledKContext(folder),/일부/)
}))
test('L2 bundle 명령은 DB 접속 없이 오래된 K 계획을 묶으며 prepare는 K가 없어도 동작',()=>withTmp(dir=>{
 const {plan,report,folder}=prepare(dir)
 const local=path.join(dir,'reports','step4','local-evidence')
 fs.mkdirSync(local,{recursive:true})
 const kFile=path.join(local,'case-psu-pilot-plan.json')
 const sumFile=path.join(dir,'reports','step4','case-psu-pilot-preflight-summary.json')
 fs.writeFileSync(kFile,JSON.stringify(plan))
 fs.writeFileSync(sumFile,JSON.stringify(report))
 const script=path.resolve('scripts/step4/l2-case-psu-pilot.mjs')
 const run=args=>spawnSync(process.execPath,[script,...args],{cwd:dir,encoding:'utf8'})
 const bundled=run(['--mode','bundle','--snapshot',folder])
 assert.equal(bundled.status,0,bundled.stderr)
 assert.match(bundled.stdout,/Firestore 조회\/수정 없음/)
 fs.unlinkSync(kFile);fs.unlinkSync(sumFile)
 const pre=run(['--mode','prepare','--snapshot',folder])
 assert.equal(pre.status,0,pre.stderr)
 const approvalName=fs.readdirSync(local).find(x=>/^l2-manual-evidence-.+\.json$/.test(x))
 assert.ok(approvalName)
 const approval=JSON.parse(fs.readFileSync(path.join(local,approvalName),'utf8'))
 assert.equal(approval.entries[0].decision,'PENDING')
 assert.equal(approval.kPlanCreatedAt,oldDate)
}))
test('이미 생성한 승인 서식은 묶음 후에도 그대로 연결된다',()=>withTmp(dir=>{
 const {report,ctx,folder}=prepare(dir)
 const approval=makeApprovalTemplate(ctx)
 const frozen=bundleKContext(ctx,report)
 const restored=loadL2Context({plan:frozen.plan,summary:frozen.summary,snapshotFolder:folder})
 assert.equal(makeApprovalTemplate(restored).snapshotSha256,approval.snapshotSha256)
 assert.deepEqual(makeApprovalTemplate(restored).entries,approval.entries)
}))


test('로컬 제조사 검토 목록은 이름·원문 발췌를 표시하되 승인·쓰기와 무관',()=>withTmp(dir=>{
 const {ctx}=prepare(dir)
 const q=makeManufacturerReviewQueue(ctx)
 assert.equal(q.rows.length,1)
 assert.equal(q.rows[0].productName,'테스트 PC 케이스')
 assert.match(q.rows[0].originalExcerpt,/파워 장착 길이 최대 200mm/)
 assert.equal(q.rows[0].reviewStatus,'PENDING')
 assert.equal(q.rows[0].manufacturerOfficialSourceConfirmed,false)
 assert.equal(q.rows[0].expectedLengthMm,200)
 assert.equal(q.rows[0].manufacturerPageUrl,null)
}))

test('CLI review는 오프라인 로컬 파일만 만들고 승인이나 DB 연결을 하지 않음',()=>withTmp(dir=>{
 const {plan,report,folder}=prepare(dir)
 const local=path.join(dir,'reports','step4','local-evidence');fs.mkdirSync(local,{recursive:true})
 fs.writeFileSync(path.join(dir,'reports','step4','case-psu-pilot-preflight-summary.json'),JSON.stringify(report))
 fs.writeFileSync(path.join(local,'case-psu-pilot-plan.json'),JSON.stringify(plan))
 const script=path.resolve('scripts/step4/l2-case-psu-pilot.mjs')
 const command=spawnSync(process.execPath,[script,'--mode','review','--snapshot',folder],{cwd:dir,encoding:'utf8'})
 assert.equal(command.status,0,command.stderr)
 assert.match(command.stdout,/Firestore 조회\/수정 없음/)
 const name=fs.readdirSync(local).find(x=>x.startsWith('l2-manufacturer-review-'))
 const q=JSON.parse(fs.readFileSync(path.join(local,name),'utf8'))
 assert.equal(q.rows.length,1)
 assert.equal(q.rows[0].reviewStatus,'PENDING')
}))
