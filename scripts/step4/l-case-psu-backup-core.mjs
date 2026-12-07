/**
 * Step 4-L1: strict, local-only pre-write snapshot for the Step 4-K pilot.
 * NO Firestore mutations, NO auto-approval, NO restoration or promotion.
 */
import fs from 'node:fs'
import path from 'node:path'
import {createHash,randomBytes} from 'node:crypto'
import {preflightCasePsu} from './k-case-psu-plan-core.mjs'

export const PROJECT_ID='computerzone-176e4'
const SH=/^[a-f0-9]{64}$/i
const isObj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
const sha256=x=>createHash('sha256').update(x).digest('hex')
const assert=(yes,message)=>{if(!yes)throw Error(message)}
const validDate=x=>typeof x==='string'&&!Number.isNaN(Date.parse(x))&&new Date(x).toISOString()===x

/** K plan and public summary must be the same full scan. */
export function validateKPlan(plan,summary,{fixture=false}={}){
 assert(isObj(plan)&&plan.format==='computerzone-step4k-local-review-plan-v1','K 계획 파일 형식 오류')
 assert(isObj(summary)&&summary.format==='computerzone-step4k-case-psu-pilot-preflight-v1','K 요약 파일 형식 오류')
 assert(plan.projectId===PROJECT_ID&&summary.projectId===PROJECT_ID,'Firebase 프로젝트 불일치')
 assert(summary.mode===(fixture?'fixture':'full'),'K 전체 DB 감사 결과가 아닙니다. K --full을 다시 실행하세요')
 assert(plan.createdAt===summary.generatedAt&&validDate(plan.createdAt),'K 계획/요약 생성 시점 불일치')
 assert(plan.backupExists===false&&plan.firestoreWritesPermitted===false,'예상 외 K 승인 플래그')
 assert(Array.isArray(plan.entries)&&plan.entries.length>=1&&plan.entries.length<=10,'대상 개수는 1~10개로 제한')
 assert(summary.readyForManualApproval===plan.entries.length,'K 준비 건수와 대상 수 불일치')
 assert(summary.inspected>=summary.readyForManualApproval,'K 조회 건수 오류')
 // K 계획에는 만료 시한을 두지 않습니다. 시간 대신 L1 원본과 최신 Firestore 문서의
 // updateTime + 데이터 지문 + 전체 스냅샷을 check/apply 직전에 대조합니다.
 const paths=new Set()
 for(const entry of plan.entries){
  assert(isObj(entry),'대상 문서 정보 오류')
  assert(typeof entry.documentPath==='string'&&/^crawled_components\/Case\/items\/[^/\\\x00-\x1f]{1,1500}$/.test(entry.documentPath),'Case 외 문서나 잘못된 경로 차단')
  assert(!paths.has(entry.documentPath),'K 대상 중복 경로 차단')
  paths.add(entry.documentPath)
  assert(validDate(entry.capturedUpdateTime),'대상 문서의 버전(updateTime) 누락')
  assert(isObj(entry.expected)&&['sourceSha256','specsDataSha256','screeningSha256','overridesSha256'].every(k=>SH.test(entry.expected[k])),'K 문서 지문 누락')
  assert(entry.authorization==='NOT_APPROVED'&&entry.manualManufacturerEvidenceConfirmed===false,'승인 여부가 임의로 변경된 K 계획입니다')
  const p=entry.proposed
  assert(isObj(p)&&Object.keys(p).sort().join(',')===['specsData.maxPsuLengthMm','catalogScreening.status','catalogScreening.autoRecommendationCandidate','catalogScreening.reasons'].sort().join(','),'대상 이외 필드 변경 제안 차단')
  assert(Number.isFinite(p['specsData.maxPsuLengthMm'])&&p['specsData.maxPsuLengthMm']>=50&&p['specsData.maxPsuLengthMm']<=500,'규격 값 오류')
  assert(p['catalogScreening.status']==='candidate'&&p['catalogScreening.autoRecommendationCandidate']===true&&Array.isArray(p['catalogScreening.reasons'])&&p['catalogScreening.reasons'].length===0,'K 예상 판정 오류')
 }
 return plan.entries
}

/** Recompute all safety conditions on FULL current Firestore data before saving. */
export function verifyCurrentKEntry(entry,record,normalize){
 assert(isObj(record)&&record.exists===true&&isObj(record.data),'대상 문서가 없거나 데이터가 손상됨')
 const docId=entry.documentPath.split('/').at(-1)
 assert(record.id===docId&&record.path===entry.documentPath,'대상 문서 ID/경로 불일치')
 assert(record.updateTime===entry.capturedUpdateTime,'K 계획 이후 문서 업데이트가 감지됐습니다. K 전체 재실행 필요')
 const result=preflightCasePsu(docId,record.data,normalize,record.updateTime)
 assert(result.action==='ready','최신 정규화 재검사 실패: '+result.reason)
 const current=result.entry
 for(const [key,value] of Object.entries(entry.expected))assert(current.expected[key]===value,'K 계획 이후 원본/규격/수동 정정/추천 상태 변경: '+key)
 assert(current.proposed['specsData.maxPsuLengthMm']===entry.proposed['specsData.maxPsuLengthMm'],'추출된 PSU 길이 값 불일치')
 return record
}

// Represent Firestore special values with tagged wrappers, including every ordinary Map.
// JSON.stringify(doc.data()) alone may lose Firestore Timestamp / reference types.
export function encodeFirestore(value){
 if(value===null||typeof value==='boolean'||typeof value==='string')return value
 if(typeof value==='number'){assert(Number.isFinite(value),'유효하지 않은 숫자');return value}
 if(typeof value==='undefined')throw Error('undefined 데이터 직렬화 거부')
 if(Buffer.isBuffer(value)||value instanceof Uint8Array)return {kind:'bytes',base64:Buffer.from(value).toString('base64')}
 if(value instanceof Date)return {kind:'date',iso:value.toISOString()}
 if(Array.isArray(value))return {kind:'array',values:value.map(encodeFirestore)}
 if(isObj(value)){
  const ctor=value.constructor?.name
  if(ctor==='Timestamp'&&Number.isInteger(value.seconds)&&Number.isInteger(value.nanoseconds)&&value.nanoseconds>=0&&value.nanoseconds<1e9)return {kind:'timestamp',seconds:value.seconds,nanoseconds:value.nanoseconds}
  if(ctor==='GeoPoint'&&Number.isFinite(value.latitude)&&Number.isFinite(value.longitude))return {kind:'geo',latitude:value.latitude,longitude:value.longitude}
  if(ctor==='DocumentReference'&&typeof value.path==='string')return {kind:'reference',path:value.path}
  if(ctor==='VectorValue'&&typeof value.toArray==='function')return {kind:'vector',values:value.toArray().map(encodeFirestore)}
  assert(Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null,'지원하지 않는 Firestore 데이터 형식: '+ctor)
  const fields=Object.create(null)
  for(const [key,child] of Object.entries(value))fields[key]=encodeFirestore(child)
  return {kind:'map',fields}
 }
 throw Error('지원하지 않는 Firestore 타입: '+typeof value)
}
export function backupRow(record){
 assert(record.exists===true&&validDate(record.updateTime),'백업 대상 문서 버전 오류')
 return {documentPath:record.path,updateTime:record.updateTime,data:encodeFirestore(record.data)}
}
const stable=(x)=>JSON.stringify(x)
/** Write only to new ignored local directory and create manifest last. */
export function writeSnapshotBundle(records,plan,baseDir,{fixture=false}={}){
 assert(Array.isArray(records)&&records.length===plan.entries.length,'백업 문서 수 불일치')
 const seen=new Set(),rows=[]
 for(const record of records){
  const row=backupRow(record)
  assert(!seen.has(row.documentPath),'중복 스냅샷 경로')
  seen.add(row.documentPath);rows.push(row)
 }
 assert(plan.entries.every(e=>seen.has(e.documentPath)),'K 계획 일부 문서 누락')
 rows.sort((a,b)=>a.documentPath.localeCompare(b.documentPath))
 const body=rows.map(stable).join('\n')+'\n'
 fs.mkdirSync(baseDir,{recursive:true,mode:0o700})
 const folder=path.resolve(baseDir,`step4-l-${new Date().toISOString().replace(/[:.]/g,'-')}-${randomBytes(4).toString('hex')}`)
 fs.mkdirSync(folder,{recursive:false,mode:0o700})
 const partial=path.join(folder,'case-psu-target-documents.jsonl.partial')
 const final=path.join(folder,'case-psu-target-documents.jsonl')
 fs.writeFileSync(partial,body,{flag:'wx',mode:0o600})
 fs.renameSync(partial,final)
 const manifest={format:'computerzone-step4l-case-psu-target-snapshot-v1',complete:true,readOnly:true,
  projectId:PROJECT_ID,generatedAt:new Date().toISOString(),targetCount:rows.length,bytes:Buffer.byteLength(body),
  dataFile:path.basename(final),sha256:sha256(body),kPlanCreatedAt:plan.createdAt,
  scope:'Only K-approved-for-review target documents; NOT entire Firestore',
  restoreAvailable:false,manufacturerEvidenceVerified:false,dbWritesPerformed:0,fixture}
 fs.writeFileSync(path.join(folder,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx',mode:0o600})
 verifySnapshotFolder(folder)
 return {folder,manifest}
}
export function verifySnapshotFolder(folder){
 const manifest=JSON.parse(fs.readFileSync(path.join(folder,'manifest.json'),'utf8'))
 assert(manifest.format==='computerzone-step4l-case-psu-target-snapshot-v1'&&manifest.complete===true&&manifest.projectId===PROJECT_ID,'스냅샷 manifest 형식 오류')
 assert(manifest.readOnly===true&&manifest.dbWritesPerformed===0,'예상 외 백업 manifest')
 assert(manifest.dataFile==='case-psu-target-documents.jsonl','백업 파일 이름 오류')
 const body=fs.readFileSync(path.join(folder,manifest.dataFile))
 assert(body.length===manifest.bytes&&sha256(body)===manifest.sha256,'백업 파일 위변조 또는 손상 발견')
 const lines=body.toString('utf8').trimEnd().split('\n')
 assert(lines.length===manifest.targetCount,'백업 저장 건수 불일치')
 const seen=new Set()
 for(const line of lines){
  const row=JSON.parse(line)
  assert(/^crawled_components\/Case\/items\/[^/]+$/.test(row.documentPath),'백업 문서 경로 오류')
  assert(!seen.has(row.documentPath),'백업 중복 문서 발견')
  seen.add(row.documentPath)
  assert(validDate(row.updateTime)&&isObj(row.data)&&row.data.kind==='map','백업 데이터 형식 오류')
 }
 return {count:lines.length,sha256:manifest.sha256,projectId:manifest.projectId}
}
