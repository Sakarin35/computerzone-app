import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {preflightCasePsu,tallyK,createKReport,finalizeK} from '../scripts/step4/k-case-psu-plan-core.mjs'
const full='케이스 크기 미들타워 지원보드규격 ATX ○ 지원파워규격 표준-ATX VGA 길이 400mm CPU쿨러 높이 170mm 파워 장착 길이 최대 200mm'
const data=()=>({name:'비공개 제품명',id:'case_test',price:50000,specs:full,specsData:{caseSize:'미들타워'},specsMeta:{source:'original-specs'},catalogScreening:{status:'unverified',autoRecommendationCandidate:false,reasons:['unverified:maxPsuLengthMm']}})
const normalize=()=>({specsData:{caseSize:'미들타워',maxPsuLengthMm:200},catalogScreening:{status:'candidate',autoRecommendationCandidate:true,reasons:[]}})
const run=(d=data(),id='case_test',fn=normalize)=>preflightCasePsu(id,d,fn,'2026-12-08T00:00:00Z')
test('단일 사유와 동일 기존 자동 규격인 경우에만 승인 전 계획 작성',()=>{
 const r=run();assert.equal(r.action,'ready');assert.equal(r.entry.proposed['specsData.maxPsuLengthMm'],200)
 assert.equal(r.entry.authorization,'NOT_APPROVED');assert.equal(r.entry.manualManufacturerEvidenceConfirmed,false)
})
test('계획에는 원문·가격·제품 이름·인증정보를 쓰지 않는다',()=>{
 const json=JSON.stringify(run())
 for(const sensitive of ['비공개 제품명',full,'50000','PRIVATE_KEY'])assert.ok(!json.includes(sensitive))
})
test('추가 미확인 사유가 있으면 수동 검토',()=>{
 const d=data();d.catalogScreening.reasons.push('unverified:supportedPsuFormFactors');assert.equal(run(d).reason,'multiple-or-unknown-reasons')
})
test('수동으로 대상 필드를 수정한 경우 보존',()=>{
 const d=data();d.specsOverrides={maxPsuLengthMm:180};assert.equal(run(d).reason,'manual-target-override')
})
test('기존 목표 필드가 이미 있다면 다시 쓰지 않는다',()=>{
 const d=data();d.specsData.maxPsuLengthMm=180;assert.equal(run(d).action,'already')
})
test('기존 대상 필드에 잘못된 값은 덮지 않고 review',()=>{
 const d=data();d.specsData.maxPsuLengthMm=0;assert.equal(run(d).reason,'invalid-existing-field')
})
test('문서 ID와 기존 id 필드가 다르면 중단',()=>{
 assert.equal(run(data(),'other_id').reason,'id-field-mismatch')
})
test('원본 이름 또는 가격 누락이면 안전 차단',()=>{
 const d=data();d.price=0;assert.equal(run(d).reason,'invalid-original-source')
})
test('자동 파서의 다른 specsData 값이 변경되면 목표 한 필드만 갱신하지 않는다',()=>{
 const r=run(data(),'case_test',()=>({specsData:{caseSize:'미니타워',maxPsuLengthMm:200},catalogScreening:{status:'candidate',autoRecommendationCandidate:true,reasons:[]}}))
 assert.equal(r.reason,'other-auto-fields-differ')
})
test('기존 자동 규격의 생성 근거가 다른 경우 검토',()=>{
 const d=data();d.specsMeta={source:'manufacturer'};assert.equal(run(d).reason,'provenance-not-original-specs')
})
test('파서 오류/추천미확인은 자동 적용 대상에 들지 않는다',()=>{
 assert.equal(run(data(),'case_test',()=>{throw Error('bad')}).reason,'normalization-error')
 assert.equal(run(data(),'case_test',()=>({specsData:{caseSize:'미들타워'},catalogScreening:{status:'unverified',reasons:['unverified:maxPsuLengthMm']}})).action,'missing')
})
test('집계에는 제품 ID가 남지 않고 로컬 계획에만 보관',()=>{
 const r=createKReport('fixture'),plans=[]
 tallyK(r,plans,'case_test',data(),normalize,null)
 const finalized=finalizeK(r,plans)
 assert.equal(r.inspected,1);assert.equal(r.readyForManualApproval,1);assert.equal(finalized.plan.entries.length,1)
 assert.ok(!JSON.stringify(finalized.report).includes('case_test'))
 assert.equal(finalized.plan.firestoreWritesPermitted,false)
 assert.equal(finalized.plan.backupExists,false)
})
test('소스에 DB 쓰기 API가 없고 full 조회에 확인 플래그를 요구',async()=>{
 const source=fs.readFileSync('scripts/step4/preflight-case-psu-pilot.mjs','utf8')
 assert.doesNotMatch(source,/\b(?:setDoc|updateDoc|deleteDoc|writeBatch|runTransaction)\s*\(|\.update\s*\(|\.set\s*\(|\.delete\s*\(|\.commit\s*\(/)
 const {spawnSync}=await import('node:child_process')
 const result=spawnSync(process.execPath,['scripts/step4/preflight-case-psu-pilot.mjs','--full'],{encoding:'utf8'})
 assert.notEqual(result.status,0);assert.match(result.stderr,/FULL_SCAN/)
})
test('잘못된 문서 ID와 예상 외 스크리닝 플래그는 검토',()=>{
 assert.equal(run(data(),'../test').reason,'bad-document-id')
 const d=data();d.catalogScreening.autoRecommendationCandidate=true;assert.equal(run(d).reason,'screen-flag-inconsistent')
})
