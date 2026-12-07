#!/usr/bin/env node
/** Step 4-J: READ-ONLY Case PSU clearance preview. No DB writes, no crawl. */
import fs from 'node:fs'
import path from 'node:path'
import {loadCrawlerPipeline} from './load-crawler-normalizer.mjs'
import {PROJECT_ID} from './live-pass-audit-core.mjs'
import {createCaseReport,tallyCase,finalizeCaseReport} from './j-case-psu-core.mjs'
const args=process.argv.slice(2)
const has=x=>args.includes(x)
function opt(name){const i=args.indexOf(name);if(i<0)return undefined;const v=args[i+1];if(!v||v.startsWith('--'))throw Error(`${name} 값 누락`);return v}
function readEnv(filename){
 if(!fs.existsSync(filename))return
 for(const line of fs.readFileSync(filename,'utf8').split(/\r?\n/)){
  const m=line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/)
  if(!m||process.env[m[1]]!==undefined)continue
  let v=m[2]
  if((v.startsWith('"')&&v.endsWith('"'))||(v.startsWith("'")&&v.endsWith("'")))v=v.slice(1,-1)
  process.env[m[1]]=v
 }
}
async function main(){
 if(has('--help')){
  console.log('node scripts/step4/preview-case-psu-length.mjs [--fixture tests/fixtures/step4-j/mini.json] [--full --confirm-full-read FULL_SCAN]')
  console.log('Case 원문 읽기 전용, 실제 DB 쓰기/추천 상태 변경 없음')
  return
 }
 const fixture=opt('--fixture'),full=has('--full'),confirm=opt('--confirm-full-read')
 if(fixture&&full)throw Error('fixture와 --full은 함께 사용할 수 없음')
 if(full&&confirm!=='FULL_SCAN')throw Error('전체 조회에 --confirm-full-read FULL_SCAN 필요')
 if(confirm&&!full)throw Error('확인 플래그는 전체 조회에서만 사용')
 const limit=Number(opt('--sample')||25)
 if(!Number.isSafeInteger(limit)||limit<1||limit>250)throw Error('표본 범위: 1~250')
 const {normalizeCrawledPart}=loadCrawlerPipeline()
 const report=createCaseReport(fixture?'fixture':full?'full':'sample')
 if(fixture){
  const rows=JSON.parse(fs.readFileSync(path.resolve(fixture),'utf8'))
  if(!Array.isArray(rows)||rows.length>1000)throw Error('fixture 배열 오류')
  for(const row of rows){if(row.category!=='Case')throw Error('Case 이외 입력 금지');tallyCase(report,row.data,normalizeCrawledPart)}
 }else{
  if(process.env.FIRESTORE_EMULATOR_HOST)throw Error('에뮬레이터 연결 차단')
  readEnv(path.resolve('.env.local'))
  if(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID&&process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!==PROJECT_ID)throw Error('프로젝트 불일치')
  const {initializeApp,applicationDefault,cert,deleteApp}=await import('firebase-admin/app')
  const {getFirestore,FieldPath}=await import('firebase-admin/firestore')
  const credential=process.env.FIREBASE_CLIENT_EMAIL&&process.env.FIREBASE_PRIVATE_KEY
    ?cert({projectId:PROJECT_ID,clientEmail:process.env.FIREBASE_CLIENT_EMAIL,privateKey:process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g,'\n')})
    :applicationDefault()
  const app=initializeApp({credential,projectId:PROJECT_ID},'cz-step4j-case-psu-readonly')
  try{
   const db=getFirestore(app)
   if(db.projectId&&db.projectId!==PROJECT_ID)throw Error('DB 프로젝트 불일치')
   const col=db.collection('crawled_components').doc('Case').collection('items')
   let last=null,seen=0
   while(full||seen<limit){
    if(seen>=1500)throw Error('Case 조회 상한 초과')
    const take=Math.min(100,full?100:limit-seen,1500-seen)
    let q=col.orderBy(FieldPath.documentId()).select('name','price','specs','description','specsData','specsOverrides','catalogScreening').limit(take)
    if(last)q=q.startAfter(last)
    const snap=await q.get()
    if(snap.empty)break
    for(const doc of snap.docs)tallyCase(report,doc.data(),normalizeCrawledPart)
    seen+=snap.size;last=snap.docs.at(-1)
    if(snap.size<take)break
   }
  }finally{await deleteApp(app)}
 }
 finalizeCaseReport(report)
 const dest=path.resolve('reports/step4/case-psu-length-preview.json')
 fs.mkdirSync(path.dirname(dest),{recursive:true})
 fs.writeFileSync(dest,JSON.stringify(report,null,2)+'\n')
 console.log(`Case 조회 ${report.caseInspected} / 기존 PSU 장착 길이 미확인 ${report.focus}`)
 console.table({새로추출가능:report.newlyExtractable,여전히미확인:report.stillMissing,기존값이미존재:report.alreadyPresent,원문부족:report.missingSource,파서오류:report.normalizationError,가상후보가능성:report.screenWouldBeCandidate,여전히추천미확인:report.screenRemainsUnverified})
 console.log('읽기 전용 보고서:',dest)
 console.log('주의: 이 수치는 장착 길이의 제조사 검증이나 실제 8부품 PASS가 아님. Firestore 수정 없음.')
}
main().catch(e=>{console.error('4단계 J 진단 중단:',e.message);process.exitCode=1})
