/**
 * Step 4-L2: guarded, single-field pilot for a verified case PSU mounting length.
 * Manufacturer evidence remains a HUMAN assertion, never established by this script.
 * The only possible Firestore write is specsData.maxPsuLengthMm (one document).
 */
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {PROJECT_ID, validateKPlan, verifyCurrentKEntry, encodeFirestore, verifySnapshotFolder} from './l-case-psu-backup-core.mjs'

const assert=(ok,message)=>{if(!ok)throw Error(message)}
const isObj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
const canonical=x=>Array.isArray(x)?`[${x.map(canonical).join(',')}]`:isObj(x)?`{${Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')}}`:JSON.stringify(x)
const docPathValid=p=>typeof p==='string'&&/^crawled_components\/Case\/items\/[^/\\\x00-\x1f]{1,1500}$/.test(p)
const str=x=>typeof x==='string'&&x.trim().length>0

export function loadL2Context({plan,summary,snapshotFolder,fixture=false}){
 const entries=validateKPlan(plan,summary,{fixture})
 const check=verifySnapshotFolder(snapshotFolder)
 const manifest=JSON.parse(fs.readFileSync(path.join(snapshotFolder,'manifest.json'),'utf8'))
 assert(manifest.complete===true&&manifest.fixture===fixture&&manifest.projectId===PROJECT_ID,'L1 스냅샷 출처/모드 불일치')
 assert(manifest.kPlanCreatedAt===plan.createdAt&&manifest.targetCount===entries.length,'L1 백업과 K 계획 불일치')
 assert(check.count===entries.length&&check.sha256===manifest.sha256,'L1 스냅샷 무결성 불일치')
 const rows=fs.readFileSync(path.join(snapshotFolder,manifest.dataFile),'utf8').trimEnd().split('\n').map(x=>JSON.parse(x))
 const byPath=new Map()
 for(const row of rows){
  assert(docPathValid(row.documentPath)&&!byPath.has(row.documentPath),'L1 백업 중복/경로 오류')
  byPath.set(row.documentPath,row)
 }
 for(const entry of entries){
  const row=byPath.get(entry.documentPath)
  assert(row&&row.updateTime===entry.capturedUpdateTime,'K 계획과 L1 대상 문서 시각 불일치')
  assert(row.data?.kind==='map'&&row.data.fields?.specsData?.kind==='map','L1 백업 필드 형식 오류')
  assert(!Object.hasOwn(row.data.fields.specsData.fields,'maxPsuLengthMm'),'L1 시점에 대상 필드가 이미 존재합니다')
 }
 return {plan,entries,manifest,byPath,snapshotFolder}
}

export function makeApprovalTemplate(context){
 return {
  format:'computerzone-step4l2-manual-evidence-v1',projectId:PROJECT_ID,
  kPlanCreatedAt:context.plan.createdAt,snapshotSha256:context.manifest.sha256,
  notes:'각 항목을 제품 모델과 제조사 공식 근거로 직접 확인한 뒤 수동 승인하세요. PENDING 상태는 반영 불가.',
  entries:context.entries.map(e=>({documentPath:e.documentPath,expectedLengthMm:e.proposed['specsData.maxPsuLengthMm'],
   decision:'PENDING',manufacturerOfficialUrl:'',manufacturerProductName:'',evidenceExcerpt:'',reviewedBy:'',productModelConfirmed:false}))
 }
}

export function validateManualEvidence(context,evidence,{selectedPath}={}){
 assert(isObj(evidence)&&evidence.format==='computerzone-step4l2-manual-evidence-v1'&&evidence.projectId===PROJECT_ID,'승인 기록 형식/프로젝트 오류')
 assert(evidence.kPlanCreatedAt===context.plan.createdAt&&evidence.snapshotSha256===context.manifest.sha256,'증거 파일이 현재 K/L1 기록과 다릅니다')
 assert(Array.isArray(evidence.entries)&&evidence.entries.length===context.entries.length,'승인 기록 건수 불일치')
 const planByPath=new Map(context.entries.map(e=>[e.documentPath,e]))
 const seen=new Set(),approved=[]
 for(const row of evidence.entries){
  assert(isObj(row)&&docPathValid(row.documentPath)&&!seen.has(row.documentPath),'승인 대상 경로 오류 또는 중복')
  seen.add(row.documentPath)
  const original=planByPath.get(row.documentPath)
  assert(original,'승인 파일에 K 대상 외 제품이 포함됐습니다')
  assert(row.expectedLengthMm===original.proposed['specsData.maxPsuLengthMm'],'승인 값과 K 추출값 불일치')
  assert(['PENDING','REJECT','APPROVE_SINGLE_FIELD'].includes(row.decision),'알 수 없는 승인 상태')
  if(row.decision!=='APPROVE_SINGLE_FIELD')continue
  assert(row.productModelConfirmed===true,'제조사 자료의 대상 모델 확인이 필요합니다')
  assert(str(row.manufacturerProductName)&&row.manufacturerProductName.trim().length>=3,'제조사 제품명 확인 누락')
  assert(str(row.reviewedBy)&&row.reviewedBy.trim().length>=2,'검토자 기록 누락')
  assert(str(row.evidenceExcerpt)&&row.evidenceExcerpt.trim().length>=8&&row.evidenceExcerpt.length<=1000,'공식 자료의 근거 문구 누락')
  const expectedNumber=String(row.expectedLengthMm).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')
  const excerptNumber=new RegExp(`(?:^|[^0-9])${expectedNumber}(?:\\.0+)?\\s*(?:mm|㎜)(?![0-9a-z])`,'i')
  assert(excerptNumber.test(row.evidenceExcerpt),'제조사 근거 문장에 승인하려는 정확한 길이(mm)가 없습니다')
  let url;try{url=new URL(row.manufacturerOfficialUrl)}catch{throw Error('제조사 근거 URL 오류')}
  assert(url.protocol==='https:'&&str(url.hostname)&&!url.username&&!url.password&&!/^(?:localhost|127\.|10\.|192\.168\.|172\.|169\.254\.|0\.)/i.test(url.hostname),'제조사 공식 HTTPS 자료 주소가 필요합니다')
  approved.push({entry:original,evidence:row})
 }
 assert(seen.size===context.entries.length,'승인 기록에 누락된 제품이 있습니다')
 if(selectedPath){assert(docPathValid(selectedPath),'선택 문서 경로 오류');assert(approved.some(x=>x.entry.documentPath===selectedPath),'선택 제품이 수동 승인되지 않았습니다')}
 return approved
}

export function verifyAgainstSnapshot(context,entry,record,normalize){
 verifyCurrentKEntry(entry,record,normalize)
 const snapshot=context.byPath.get(entry.documentPath)
 assert(snapshot&&snapshot.updateTime===record.updateTime,'L1 백업의 대상/버전 불일치')
 assert(canonical(snapshot.data)===canonical(encodeFirestore(record.data)),'L1 백업 이후 문서 전체가 변경되었습니다')
 return true
}

export function expectedAfterFieldOnly(context,entry){
 const snapshot=context.byPath.get(entry.documentPath)
 assert(snapshot,'L1 백업에 대상 문서 없음')
 const desired=structuredClone(snapshot.data)
 desired.fields.specsData.fields.maxPsuLengthMm=entry.proposed['specsData.maxPsuLengthMm']
 return desired
}

export function verifyAfterFieldOnly(context,entry,record){
 assert(record.exists===true&&record.path===entry.documentPath,'사후 확인 대상 누락')
 const actual=encodeFirestore(record.data)
 assert(canonical(actual)===canonical(expectedAfterFieldOnly(context,entry)),'사후 확인 실패: PSU 길이 외 필드 변경 또는 예상 값 불일치')
 assert(record.data.specsData.maxPsuLengthMm===entry.proposed['specsData.maxPsuLengthMm'],'PSU 길이 검증 실패')
 assert(record.data.catalogScreening?.status==='unverified'&&record.data.catalogScreening?.autoRecommendationCandidate===false,'추천 상태 자동 승격 감지')
 return true
}

/** Optional guarded pilot, max ONE document per invocation. Caller must verify evidence. */
export async function applySingleField(db,context,entry,normalize){
 assert(context.entries.some(x=>x.documentPath===entry.documentPath),'K 대상 외 문서')
 const ref=db.doc(entry.documentPath)
 const outcome=await db.runTransaction(async tx=>{
  const doc=await tx.get(ref)
  const record={id:doc.id,path:doc.ref.path,exists:doc.exists,data:doc.data(),updateTime:doc.updateTime?.toDate().toISOString()??null}
  verifyAgainstSnapshot(context,entry,record,normalize)
  tx.update(ref,{'specsData.maxPsuLengthMm':entry.proposed['specsData.maxPsuLengthMm']})
  return {documentPath:entry.documentPath,newValue:entry.proposed['specsData.maxPsuLengthMm']}
 })
 const after=await ref.get()
 const verified={id:after.id,path:after.ref.path,exists:after.exists,data:after.data(),updateTime:after.updateTime?.toDate().toISOString()??null}
 verifyAfterFieldOnly(context,entry,verified)
 return outcome
}

export function safeWriteJsonLocal(file,data){
 fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700})
 fs.writeFileSync(file,JSON.stringify(data,null,2)+'\n',{flag:'wx',mode:0o600})
 return file
}

/**
 * Keep the K plan + K public summary with the exact L1 backup that was based on them.
 * This is a local, ignored archive, not an approval, a Firestore write, or a signature.
 */
const lockNames=['k-plan.json','k-summary.json','k-context-lock.json']
const sha256=x=>createHash('sha256').update(x).digest('hex')
const lockFormat='computerzone-step4l2-context-lock-v1'
const encodePlan=x=>JSON.stringify(x,null,2)+'\n'

/**
 * New L2.1 bundle mode: copies K inputs into the existing L1 snapshot folder.
 * `wx` prevents overwriting previously frozen evidence.
 */
export function bundleKContext(context,summary){
 validateKPlan(context.plan,summary,{fixture:context.manifest.fixture})
 const folder=context.snapshotFolder
 assert(lockNames.every(name=>!fs.existsSync(path.join(folder,name))),
  'K 묶음 파일이 이미 있거나 일부 생성되었습니다. 기존 파일을 덮어쓰지 않습니다')
 const planBytes=encodePlan(context.plan),summaryBytes=encodePlan(summary)
 const lock={format:lockFormat,projectId:PROJECT_ID,fixture:context.manifest.fixture,
  snapshotSha256:context.manifest.sha256,kPlanCreatedAt:context.plan.createdAt,
  targetCount:context.entries.length,planSha256:sha256(planBytes),summarySha256:sha256(summaryBytes)}
 fs.writeFileSync(path.join(folder,'k-plan.json'),planBytes,{flag:'wx',mode:0o600})
 fs.writeFileSync(path.join(folder,'k-summary.json'),summaryBytes,{flag:'wx',mode:0o600})
 fs.writeFileSync(path.join(folder,'k-context-lock.json'),encodePlan(lock),{flag:'wx',mode:0o600})
 return loadBundledKContext(folder,{requireBundle:true})
}

/**
 * Returns null for untouched L1 snapshots. A partial/tampered bundle fails closed.
 * K material is never fetched from a different Git repository or remote server.
 */
export function loadBundledKContext(snapshotFolder,{requireBundle=false}={}){
 const folder=path.resolve(snapshotFolder)
 const present=lockNames.map(name=>fs.existsSync(path.join(folder,name)))
 if(!present.some(Boolean)){
  assert(!requireBundle,'L1 백업에 K 계획 묶음이 없습니다. 기존 K 계획을 이용해 먼저 bundle 실행')
  return null
 }
 assert(present.every(Boolean),'K 묶음 파일이 일부만 있습니다. 백업 폴더를 수동 확인하세요')
 const lock=JSON.parse(fs.readFileSync(path.join(folder,'k-context-lock.json'),'utf8'))
 const planBytes=fs.readFileSync(path.join(folder,'k-plan.json'))
 const summaryBytes=fs.readFileSync(path.join(folder,'k-summary.json'))
 const snap=verifySnapshotFolder(folder)
 assert(lock.format===lockFormat&&lock.projectId===PROJECT_ID&&
  lock.snapshotSha256===snap.sha256&&lock.targetCount===snap.count&&
  sha256(planBytes)===lock.planSha256&&sha256(summaryBytes)===lock.summarySha256,
  'K 계획 묶음 무결성/스냅샷 연계 오류')
 const plan=JSON.parse(planBytes.toString('utf8'))
 const summary=JSON.parse(summaryBytes.toString('utf8'))
 const manifest=JSON.parse(fs.readFileSync(path.join(folder,'manifest.json'),'utf8'))
 assert(lock.fixture===manifest.fixture&&lock.kPlanCreatedAt===plan.createdAt,'K 계획 묶음 모드/생성일 불일치')
 validateKPlan(plan,summary,{fixture:manifest.fixture})
 assert(manifest.kPlanCreatedAt===plan.createdAt&&manifest.targetCount===plan.entries.length,
  'L1 백업과 K 계획 묶음 대상 불일치')
 return {plan,summary,source:'snapshot-bundle'}
}

/** Read only the existing local L1 snapshots; no Firestore, no manufacturer claims. */
export function makeManufacturerReviewQueue(context){
 const rows=context.entries.map(entry=>{
  const encoded=context.byPath.get(entry.documentPath)?.data
  assert(encoded?.kind==='map','L1 검토 목록에 백업 대상이 없습니다')
  const d=encoded.fields
  const name=typeof d.name==='string'?d.name:'(제품 이름 없음)'
  const original=typeof d.specs==='string'?d.specs:''
  const hit=original.search(/파워\s*장착\s*길이/i)
  const excerpt=hit<0?'(해당 표기 없음)':original.slice(Math.max(0,hit-45),Math.min(original.length,hit+125)).replace(/\s+/g,' ').trim()
  const sourceUrl=typeof d.url==='string'&&/^https:\/\/prod\.danawa\.com\/info\//i.test(d.url)?d.url:null
  return {documentPath:entry.documentPath,productName:name,expectedLengthMm:entry.proposed['specsData.maxPsuLengthMm'],
   originalSourceUrl:sourceUrl,originalExcerpt:excerpt,
   reviewStatus:'PENDING',manufacturerOfficialSourceConfirmed:false,
   manufacturerPageUrl:null,notes:'원본은 다나와 수집값이며 제조사 공식 자료 검증이 아닙니다.'}
 })
 return {format:'computerzone-step4l21-local-manufacturer-review-queue-v1',projectId:PROJECT_ID,
  kPlanCreatedAt:context.plan.createdAt,snapshotSha256:context.manifest.sha256,
  note:'로컬 전용 제품 식별·원문 검토용입니다. 자동 승인, DB 수정, 후보 승격을 수행하지 않습니다.',rows}
}
