#!/usr/bin/env node
/** Step 4-L1: strictly read-only live refetch + local snapshots. NO DB writes. */
import fs from 'node:fs'
import path from 'node:path'
import {loadCrawlerPipeline} from './load-crawler-normalizer.mjs'
import {createKReport,tallyK,finalizeK} from './k-case-psu-plan-core.mjs'
import {validateKPlan,verifyCurrentKEntry,writeSnapshotBundle,verifySnapshotFolder,PROJECT_ID} from './l-case-psu-backup-core.mjs'
const args=process.argv.slice(2)
const has=x=>args.includes(x)
const opt=x=>{const index=args.indexOf(x);if(index===-1)return undefined;const value=args[index+1];if(!value||value.startsWith('--'))throw Error(`${x} 값 누락`);return value}
function loadEnv(file){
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
 if(has('--help')){
  console.log('오프라인: node scripts/step4/backup-case-psu-pilot.mjs --fixture tests/fixtures/step4-k/cases.json')
  console.log('실DB 읽기 전용: node scripts/step4/backup-case-psu-pilot.mjs --full --confirm-full-read FULL_SCAN --confirm-backup LOCAL_SNAPSHOT')
  console.log('백업 검증: node scripts/step4/backup-case-psu-pilot.mjs --verify <백업 폴더>');return
 }
 if(args.some(x=>/^--(?:apply|write|delete|commit|upload|restore|approve)/.test(x)))throw Error('이 도구에는 DB 변경/복원/승인 모드가 없습니다')
 const fixture=opt('--fixture'),full=has('--full'),confirm=opt('--confirm-full-read'),backupConfirm=opt('--confirm-backup'),verify=opt('--verify')
 if(verify){if(fixture||full||confirm||backupConfirm)throw Error('검증 모드는 다른 모드와 조합 불가');const result=verifySnapshotFolder(path.resolve(verify));console.log(`로컬 스냅샷 검증 성공: ${result.count}개, SHA-256 ${result.sha256}`);return}
 if(fixture&&full)throw Error('fixture와 full 동시 사용 금지')
 if(!fixture&&!full)throw Error('fixture 또는 --full 옵션 필요')
 if(full&&(confirm!=='FULL_SCAN'||backupConfirm!=='LOCAL_SNAPSHOT'))throw Error('실DB 백업은 --confirm-full-read FULL_SCAN --confirm-backup LOCAL_SNAPSHOT을 모두 요구합니다')
 if(fixture&&(confirm||backupConfirm))throw Error('fixture에서 실DB 확인 플래그 사용 금지')
 if(process.env.FIRESTORE_EMULATOR_HOST&&full)throw Error('에뮬레이터 접속 차단')
 const {normalizeCrawledPart}=loadCrawlerPipeline()
 let plan,summary,records=[]
 if(fixture){
  const rows=JSON.parse(fs.readFileSync(path.resolve(fixture),'utf8'))
  if(!Array.isArray(rows)||rows.length>100)throw Error('fixture 배열 상한 100')
  const r=createKReport('fixture'),plans=[]
  for(const row of rows){
   if(row.category!=='Case')throw Error('fixture는 Case만 가능')
   tallyK(r,plans,row.id,row.data,normalizeCrawledPart,'2026-12-08T00:00:00.000Z')
  }
  const all=finalizeK(r,plans);plan=all.plan;summary=all.report
  validateKPlan(plan,summary,{fixture:true})
  for(const entry of plan.entries){
   const row=rows.find(x=>`crawled_components/Case/items/${x.id}`===entry.documentPath)
   const record={id:row.id,path:entry.documentPath,exists:true,data:row.data,updateTime:entry.capturedUpdateTime}
   records.push(verifyCurrentKEntry(entry,record,normalizeCrawledPart))
  }
 }else{
  const summaryFile=path.resolve('reports/step4/case-psu-pilot-preflight-summary.json')
  const planFile=path.resolve('reports/step4/local-evidence/case-psu-pilot-plan.json')
  plan=JSON.parse(fs.readFileSync(planFile,'utf8'))
  summary=JSON.parse(fs.readFileSync(summaryFile,'utf8'))
  const entries=validateKPlan(plan,summary)
  loadEnv(path.resolve('.env.local'))
  if(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID&&process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!==PROJECT_ID)throw Error('환경변수 프로젝트 ID 불일치')
  const {initializeApp,applicationDefault,cert,deleteApp}=await import('firebase-admin/app')
  const {getFirestore}=await import('firebase-admin/firestore')
  const credential=process.env.FIREBASE_CLIENT_EMAIL&&process.env.FIREBASE_PRIVATE_KEY
   ?cert({projectId:PROJECT_ID,clientEmail:process.env.FIREBASE_CLIENT_EMAIL,privateKey:process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g,'\n')})
   :applicationDefault()
  const app=initializeApp({credential,projectId:PROJECT_ID},'cz-step4l-snapshot-readonly')
  try{
   const db=getFirestore(app)
   if(db.projectId&&db.projectId!==PROJECT_ID)throw Error('Firestore 프로젝트가 예상과 다릅니다')
   for(const entry of entries){
    const doc=await db.doc(entry.documentPath).get()
    const record={id:doc.id,path:doc.ref.path,exists:doc.exists,data:doc.data(),updateTime:doc.updateTime?.toDate().toISOString()??null}
    verifyCurrentKEntry(entry,record,normalizeCrawledPart)
    records.push(record)
   }
  }finally{await deleteApp(app)}
 }
 const output=writeSnapshotBundle(records,plan,path.resolve('reports/step4/local-evidence'),{fixture:!!fixture})
 const pub={format:'computerzone-step4l-snapshot-readiness-summary-v1',projectId:PROJECT_ID,mode:fixture?'fixture':'full',
  targetCount:records.length,rechecked:records.length,backedUp:records.length,integrityVerified:true,
  awaitingManufacturerEvidence:true,awaitingApproval:true,dbWritesPerformed:0,
  notes:['로컬 대상 문서 스냅샷으로, Firestore 전체 백업이 아닙니다.','백업은 자동 복원 기능을 제공하지 않으며 DB 갱신을 승인하지 않습니다.']}
 const publicPath=path.resolve('reports/step4/case-psu-l1-snapshot-summary.json')
 fs.mkdirSync(path.dirname(publicPath),{recursive:true})
 fs.writeFileSync(publicPath,JSON.stringify(pub,null,2)+'\n')
 console.log(`재조회·지문·로컬 백업·SHA-256 검증: ${records.length}/${plan.entries.length}개 완료`)
 console.log('로컬 백업 폴더 (GitHub 업로드 금지):',output.folder)
 console.log('공유 가능한 건수 요약:',publicPath)
 console.log('중요: Firestore 수정 0건 · K 대상 문서만 로컬 백업 · 제조사 승인/복원 기능 없음')
}
run().catch(e=>{console.error('4단계 L1 중단:',e.message);process.exitCode=1})
