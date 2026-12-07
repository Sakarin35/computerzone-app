#!/usr/bin/env node
/** Step 4-L2: evidence-gated pilot. Default is local prepare, no DB writes. */
import fs from 'node:fs'
import path from 'node:path'
import {randomBytes} from 'node:crypto'
import {loadL2Context,makeApprovalTemplate,validateManualEvidence,verifyAgainstSnapshot,applySingleField,safeWriteJsonLocal,bundleKContext,loadBundledKContext,makeManufacturerReviewQueue} from './l2-case-psu-core.mjs'
import {loadCrawlerPipeline} from './load-crawler-normalizer.mjs'
import {PROJECT_ID} from './l-case-psu-backup-core.mjs'
const args=process.argv.slice(2)
const allowed=new Set(['--mode','--snapshot','--approval','--document-path','--confirm-read','--confirm-write','--confirm-project','--confirm-manufacturer','--help'])
const parse=()=>{
 const o={}
 for(let i=0;i<args.length;i++){
  const key=args[i];if(!allowed.has(key))throw Error(`지원하지 않는 인자: ${key}`)
  if(key==='--help'){o.help=true;continue}
  if(Object.hasOwn(o,key))throw Error('중복 인자: '+key)
  const value=args[++i]
  if(!value||value.startsWith('--'))throw Error(`${key}의 값이 필요합니다`)
  o[key]=value
 }
 return o
}
const loadEnv=file=>{
 if(!fs.existsSync(file))return
 for(const line of fs.readFileSync(file,'utf8').split(/\r?\n/)){
  const m=line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/)
  if(!m||process.env[m[1]]!==undefined)continue
  let val=m[2]
  if((val.startsWith('"')&&val.endsWith('"'))||(val.startsWith("'")&&val.endsWith("'")))val=val.slice(1,-1)
  process.env[m[1]]=val
 }
}
async function run(){
 const o=parse()
 if(o.help){
  console.log('LOCAL bundle: node scripts/step4/l2-case-psu-pilot.mjs --mode bundle --snapshot "<L1 백업폴더>"')
  console.log('LOCAL review: node scripts/step4/l2-case-psu-pilot.mjs --mode review --snapshot "<L1 백업폴더>"')
  console.log('LOCAL prepare: node scripts/step4/l2-case-psu-pilot.mjs --mode prepare --snapshot "<L1 백업폴더>"')
  console.log('READ-ONLY check: node scripts/step4/l2-case-psu-pilot.mjs --mode check --snapshot "<L1 백업폴더>" --approval "<수동근거.json>" --confirm-read READ_ONLY')
  console.log('선택 문서 1건 반영: --mode apply --snapshot "<백업폴더>" --approval "<승인파일>" --document-path "crawled_components/Case/items/<id>" --confirm-project computerzone-176e4 --confirm-write SINGLE_FIELD_ONLY --confirm-manufacturer MANUALLY_VERIFIED')
  return
 }
 const mode=o['--mode']||'prepare'
 if(!['bundle','review','prepare','check','apply'].includes(mode))throw Error('모드는 bundle/review/prepare/check/apply만 지원')
 if(!o['--snapshot'])throw Error('L1 백업 폴더를 --snapshot으로 지정해야 합니다')
 if(o['--snapshot'].includes('\0'))throw Error('잘못된 경로')
 if(process.env.FIRESTORE_EMULATOR_HOST)throw Error('에뮬레이터 연결은 지원하지 않습니다')
 const snapshotFolder=path.resolve(o['--snapshot'])
 const bundled=loadBundledKContext(snapshotFolder)
 const summary=bundled?.summary??JSON.parse(fs.readFileSync(path.resolve('reports/step4/case-psu-pilot-preflight-summary.json'),'utf8'))
 const plan=bundled?.plan??JSON.parse(fs.readFileSync(path.resolve('reports/step4/local-evidence/case-psu-pilot-plan.json'),'utf8'))
 const context=loadL2Context({plan,summary,snapshotFolder})
 const localRoot=path.resolve('reports/step4/local-evidence')
 if(mode==='bundle'){
  if(o['--approval']||o['--document-path']||o['--confirm-write']||o['--confirm-read']||o['--confirm-project']||o['--confirm-manufacturer'])throw Error('bundle에는 승인/쓰기 인자를 사용할 수 없습니다')
  if(bundled){console.log('K 계획/요약이 이미 L1 백업에 묶여 있으며 무결성 확인 완료');return}
  bundleKContext(context,summary)
  console.log('K 계획/요약을 L1 백업 폴더에 보관했습니다. 새 PC에서도 이 폴더와 승인 서식만 복사하면 됩니다.')
  console.log('Firestore 조회/수정 없음 · 원본 계획/요약은 삭제되지 않음')
  return
 }
 if(mode==='review'){
  if(o['--approval']||o['--document-path']||o['--confirm-write']||o['--confirm-read']||o['--confirm-project']||o['--confirm-manufacturer'])throw Error('review에는 승인/쓰기 인자를 사용할 수 없습니다')
  const queue=makeManufacturerReviewQueue(context)
  const file=safeWriteJsonLocal(path.join(localRoot,`l2-manufacturer-review-${new Date().toISOString().replace(/[:.]/g,'-')}-${randomBytes(3).toString('hex')}.json`),queue)
  console.log(`제조사 확인용 로컬 검토 목록 ${queue.rows.length}건 생성 (전부 PENDING)`)
  console.log('로컬 파일 (제품명·문서 ID 포함, GitHub 업로드 금지):',file)
  console.log('Firestore 조회/수정 없음 · 제조사 공식 규격 미확인')
  return
 }
 if(mode==='prepare'){
  if(o['--approval']||o['--document-path']||o['--confirm-write']||o['--confirm-read']||o['--confirm-project']||o['--confirm-manufacturer'])throw Error('prepare에는 추가 승인 인자를 사용할 수 없습니다')
  const template=makeApprovalTemplate(context)
  const name=`l2-manual-evidence-${new Date().toISOString().replace(/[:.]/g,'-')}-${randomBytes(3).toString('hex')}.json`
  const file=safeWriteJsonLocal(path.join(localRoot,name),template)
  console.log(`제조사 근거 기록용 서식 ${template.entries.length}건 생성 (전부 PENDING)`)
  console.log('GitHub에 올리면 안 되는 로컬 파일:',file)
  console.log('DB 조회/수정 없음 · 제품의 공식 규격 근거는 사람이 모델별로 확인해야 함')
  return
 }
 if(!o['--approval'])throw Error('승인 파일 --approval 필요')
 const evidence=JSON.parse(fs.readFileSync(path.resolve(o['--approval']),'utf8'))
 const pathToApply=o['--document-path']
 if(mode==='check'){
  if(o['--confirm-read']!=='READ_ONLY')throw Error('읽기 전용 검사에는 --confirm-read READ_ONLY 필요')
  if(o['--confirm-write']||o['--confirm-project']||o['--confirm-manufacturer'])throw Error('check와 쓰기 인자 혼합 금지')
 }else{
  if(o['--confirm-project']!==PROJECT_ID||o['--confirm-write']!=='SINGLE_FIELD_ONLY'||o['--confirm-manufacturer']!=='MANUALLY_VERIFIED'||!pathToApply||o['--confirm-read'])throw Error('쓰기: 문서 경로 + 프로젝트 + 단일필드 + 제조사 검토 확인 세 가지 필수')
 }
 const approved=validateManualEvidence(context,evidence,{selectedPath:pathToApply})
 if(approved.length===0)throw Error('제조사 자료를 검토해 수동 승인한 제품이 0건입니다. 쓰기 불가')
 if(mode==='apply'&&!approved.some(x=>x.entry.documentPath===pathToApply))throw Error('반영 대상이 승인되지 않았습니다')
 if(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID&&process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!==PROJECT_ID)throw Error('Firebase 프로젝트 ID가 예상과 다름')
 loadEnv(path.resolve('.env.local'))
 if(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID&&process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!==PROJECT_ID)throw Error('Firebase 환경 파일의 프로젝트 ID 불일치')
 const {normalizeCrawledPart}=loadCrawlerPipeline()
 const {initializeApp,applicationDefault,cert,deleteApp}=await import('firebase-admin/app')
 const {getFirestore}=await import('firebase-admin/firestore')
 const credential=process.env.FIREBASE_CLIENT_EMAIL&&process.env.FIREBASE_PRIVATE_KEY
  ?cert({projectId:PROJECT_ID,clientEmail:process.env.FIREBASE_CLIENT_EMAIL,privateKey:process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g,'\n')})
  :applicationDefault()
 const app=initializeApp({projectId:PROJECT_ID,credential},'cz-step4l2-field-only')
 try{
  const db=getFirestore(app)
  if(db.projectId&&db.projectId!==PROJECT_ID)throw Error('Firestore 프로젝트가 예상과 다릅니다')
  if(mode==='check'){
   let count=0
   for(const {entry} of approved.filter(x=>!pathToApply||x.entry.documentPath===pathToApply)){
    const doc=await db.doc(entry.documentPath).get()
    const record={id:doc.id,path:doc.ref.path,exists:doc.exists,data:doc.data(),updateTime:doc.updateTime?.toDate().toISOString()??null}
    verifyAgainstSnapshot(context,entry,record,normalizeCrawledPart);count++
   }
   console.log(`읽기 전용 재검증 완료: ${count}건 / 데이터 변경 0건`)
   console.log('주의: 근거 URL의 공식성·제품 모델 일치는 프로그램이 판정하지 않으며, 검토자가 직접 확인해야 합니다.')
  }else{
   const {entry}=approved.find(x=>x.entry.documentPath===pathToApply)
   const result=await applySingleField(db,context,entry,normalizeCrawledPart)
   const receipt={format:'computerzone-step4l2-single-field-receipt-v1',projectId:PROJECT_ID,
    executedAt:new Date().toISOString(),documentPath:result.documentPath,
    field:'specsData.maxPsuLengthMm',value:result.newValue,
    manufacturerSourceManuallyReviewed:true,postReadVerified:true,
    catalogScreeningModified:false,otherFieldsModified:false,
    recommendedNextStep:'Review screening policy before any candidate promotion'}
   const filepath=safeWriteJsonLocal(path.join(localRoot,`l2-receipt-${new Date().toISOString().replace(/[:.]/g,'-')}-${randomBytes(3).toString('hex')}.json`),receipt)
   console.log('1개 문서, PSU 장착 길이 1개 필드 업데이트 · 사후 재조회 일치')
   console.log('추천 상태는 unverified 유지, 다른 필드 변경 없음')
   console.log('로컬 영수증 (GitHub 제외):',filepath)
  }
 }finally{await deleteApp(app)}
}
run().catch(e=>{console.error('4단계 L2 중단:',e.message);process.exitCode=1})
