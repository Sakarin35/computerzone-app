/** Step 4-K: build a READ-ONLY, local-only pilot plan. No DB writes. */
import crypto from 'node:crypto'
const isObj = x => x!==null && typeof x==='object' && !Array.isArray(x)
const sha = x=>crypto.createHash('sha256').update(typeof x==='string'?x:canonical(x)).digest('hex')
const canonical=x=>{
  if (Array.isArray(x))return `[${x.map(canonical).join(',')}]`
  if (isObj(x))return `{${Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')}}`
  if(x===undefined)return 'undefined'
  return JSON.stringify(x)
}
export const createKReport=(mode)=>({
  format:'computerzone-step4k-case-psu-pilot-preflight-v1',
  mode,generatedAt:null,inspected:0,focus:0,readyForManualApproval:0,stillMissing:0,alreadyPresent:0,review:0,
  reviewReasons:{},projectId:'computerzone-176e4',writesPerformed:0,
  notes:['읽기 전용: 계획 생성은 Firestore 저장/백업/실제 반영이 아닙니다.',
  'readyForManualApproval은 실제 제조사 검증이나 호환성 PASS가 아닙니다.',
  '로컬 계획은 제품 문서 ID를 포함할 수 있어 GitHub에 커밋하지 않아야 합니다.']
})
const outcome=(action,reason,entry)=>({action,reason,...(entry?{entry}:{})})
function validRaw(d){return typeof d.name==='string'&&d.name.trim()&&typeof d.specs==='string'&&d.specs.trim()&&typeof d.price==='number'&&Number.isFinite(d.price)&&d.price>0}
/** Doc ID is kept ONLY in a separate ignored local file, never in public summary. */
export function preflightCasePsu(docId,d,normalize,updateTime=null){
 if(!isObj(d))return outcome('review','invalid-document')
 const screen=d.catalogScreening
 if(!isObj(screen)||screen.status!=='unverified'||!Array.isArray(screen.reasons)||!screen.reasons.includes('unverified:maxPsuLengthMm'))return outcome('skip','not-target')
 if(!/^[^/\\\x00-\x1f]{1,1500}$/.test(docId||''))return outcome('review','bad-document-id')
 if(d.id!==undefined&&d.id!==docId)return outcome('review','id-field-mismatch')
 if(screen.autoRecommendationCandidate!==false)return outcome('review','screen-flag-inconsistent')
 if(screen.reasons.length!==1||screen.reasons[0]!=='unverified:maxPsuLengthMm')return outcome('review','multiple-or-unknown-reasons')
 if(!isObj(d.specsData))return outcome('review','missing-specsdata')
 if(Object.hasOwn(d.specsData,'maxPsuLengthMm'))return Number.isFinite(d.specsData.maxPsuLengthMm)&&d.specsData.maxPsuLengthMm>0?outcome('already','field-exists'):outcome('review','invalid-existing-field')
 if(!isObj(d.specsOverrides??{}))return outcome('review','invalid-overrides')
 if(Object.hasOwn(d.specsOverrides??{},'maxPsuLengthMm'))return outcome('review','manual-target-override')
 if(!validRaw(d))return outcome('review','invalid-original-source')
 try{
  const fresh=normalize('case',{name:d.name,price:d.price,specs:d.specs,description:d.description},d.specsOverrides??{})
  const v=fresh?.specsData?.maxPsuLengthMm
  if(!Number.isFinite(v)||v<50||v>500)return outcome('missing','still-unverified')
  if(fresh.catalogScreening?.status!=='candidate'||fresh.catalogScreening?.autoRecommendationCandidate!==true||fresh.catalogScreening?.reasons?.length!==0)return outcome('review','screen-not-candidate')
  // Do not approve a narrow one-field change if other automatic fields changed.
  const oldOther=d.specsData
  const newOther={...fresh.specsData};delete newOther.maxPsuLengthMm
  if(canonical(oldOther)!==canonical(newOther))return outcome('review','other-auto-fields-differ')
  if(!isObj(d.specsMeta)||d.specsMeta.source!=='original-specs')return outcome('review','provenance-not-original-specs')
  const expected={
   sourceSha256:sha([d.name,d.price,d.specs,d.description??'']),
   specsDataSha256:sha(d.specsData),
   screeningSha256:sha(screen),
   overridesSha256:sha(d.specsOverrides??{}),
  }
  // A plan is NOT an authorization to execute writes. Future apply must refetch and revalidate.
  return outcome('ready','read-only-preflight-ready',{
   documentPath:`crawled_components/Case/items/${docId}`,
   capturedUpdateTime:updateTime,
   expected,
   proposed:{'specsData.maxPsuLengthMm':v,'catalogScreening.status':'candidate','catalogScreening.autoRecommendationCandidate':true,'catalogScreening.reasons':[]},
   manualManufacturerEvidenceConfirmed:false,
   authorization:'NOT_APPROVED',
  })
 }catch{return outcome('review','normalization-error')}
}
export function tallyK(report,plans,docId,d,normalize,updateTime){
 report.inspected++
 const result=preflightCasePsu(docId,d,normalize,updateTime)
 if(result.action==='skip')return
 report.focus++
 if(result.action==='ready'){report.readyForManualApproval++;plans.push(result.entry)}
 else if(result.action==='already')report.alreadyPresent++
 else if(result.action==='missing')report.stillMissing++
 else {report.review++;report.reviewReasons[result.reason]=(report.reviewReasons[result.reason]??0)+1}
}
export const finalizeK=(report,plans)=>{
 report.generatedAt=new Date().toISOString()
 plans.sort((a,b)=>a.documentPath.localeCompare(b.documentPath))
 return {report,plan:{format:'computerzone-step4k-local-review-plan-v1',createdAt:report.generatedAt,projectId:report.projectId,
 backupExists:false,firestoreWritesPermitted:false,entries:plans}}
}
