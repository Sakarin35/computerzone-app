#!/usr/bin/env node
/** Step 4-K: read-only Firestore pilot PLAN. Never writes to the DB. */
import fs from 'node:fs'
import path from 'node:path'
import {loadCrawlerPipeline} from './load-crawler-normalizer.mjs'
import {PROJECT_ID} from './live-pass-audit-core.mjs'
import {createKReport,tallyK,finalizeK} from './k-case-psu-plan-core.mjs'
const args=process.argv.slice(2)
const has=x=>args.includes(x)
const opt=name=>{const i=args.indexOf(name);if(i<0)return undefined;const v=args[i+1];if(!v||v.startsWith('--'))throw Error(`${name} 값 누락`);return v}
const env=filename=>{
 if(!fs.existsSync(filename))return
 for(const line of fs.readFileSync(filename,'utf8').split(/\r?\n/)){
  const m=line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/)
  if(!m||process.env[m[1]]!==undefined)continue
  let v=m[2];if((v.startsWith('"')&&v.endsWith('"'))||(v.startsWith("'")&&v.endsWith("'")))v=v.slice(1,-1)
  process.env[m[1]]=v
 }
}
async function main(){
 if(has('--help')){console.log('node scripts/step4/preflight-case-psu-pilot.mjs --fixture tests/fixtures/step4-k/cases.json');console.log('node scripts/step4/preflight-case-psu-pilot.mjs --full --confirm-full-read FULL_SCAN');return}
 const fixture=opt('--fixture'),full=has('--full'),confirm=opt('--confirm-full-read')
 if(fixture&&full)throw Error('fixture와 --full 동시 사용 금지')
 if(full&&confirm!=='FULL_SCAN')throw Error('전체 조회에 --confirm-full-read FULL_SCAN 필요')
 if(confirm&&!full)throw Error('확인 플래그는 --full 전용')
 const sample=Number(opt('--sample')||25)
 if(!Number.isSafeInteger(sample)||sample<1||sample>250)throw Error('표본 1~250 제한')
 if(args.some(a=>/^--(?:apply|write|delete|commit|upload)/.test(a)))throw Error('DB 쓰기 모드 지원하지 않음')
 const {normalizeCrawledPart}=loadCrawlerPipeline()
 const report=createKReport(fixture?'fixture':full?'full':'sample'),plans=[]
 if(fixture){
  const rows=JSON.parse(fs.readFileSync(path.resolve(fixture),'utf8'))
  if(!Array.isArray(rows)||rows.length>1000)throw Error('fixture 배열 1000건 이하만 허용')
  for(const row of rows){if(row.category!=='Case')throw Error('Case 외 카테고리 금지');tallyK(report,plans,row.id,row.data,normalizeCrawledPart,null)}
 }else{
  if(process.env.FIRESTORE_EMULATOR_HOST)throw Error('에뮬레이터 연결 차단')
  env(path.resolve('.env.local'))
  if(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID&&process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!==PROJECT_ID)throw Error('Firebase 프로젝트가 예상과 다름')
  const {initializeApp,applicationDefault,cert,deleteApp}=await import('firebase-admin/app')
  const {getFirestore,FieldPath}=await import('firebase-admin/firestore')
  const credential=process.env.FIREBASE_CLIENT_EMAIL&&process.env.FIREBASE_PRIVATE_KEY
    ?cert({projectId:PROJECT_ID,clientEmail:process.env.FIREBASE_CLIENT_EMAIL,privateKey:process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g,'\n')})
    :applicationDefault()
  const app=initializeApp({credential,projectId:PROJECT_ID},'cz-step4k-case-psu-readonly')
  try{
   const db=getFirestore(app)
   if(db.projectId&&db.projectId!==PROJECT_ID)throw Error('Firestore 프로젝트 ID 불일치')
   const col=db.collection('crawled_components').doc('Case').collection('items')
   let last=null,seen=0
   while(full||seen<sample){
    if(seen>=1500)throw Error('Case 조회 상한 초과')
    const take=Math.min(100,full?100:sample-seen,1500-seen)
    let q=col.orderBy(FieldPath.documentId()).select('id','name','price','specs','description','specsData','specsOverrides','specsMeta','catalogScreening').limit(take)
    if(last)q=q.startAfter(last)
    const snap=await q.get()
    if(snap.empty)break
    for(const doc of snap.docs)tallyK(report,plans,doc.id,doc.data(),normalizeCrawledPart,doc.updateTime?.toDate().toISOString()??null)
    seen+=snap.size;last=snap.docs.at(-1)
    if(snap.size<take)break
   }
  }finally{await deleteApp(app)}
 }
 const {report:summary,plan}=finalizeK(report,plans)
 const summaryPath=path.resolve('reports/step4/case-psu-pilot-preflight-summary.json')
 const localPath=path.resolve('reports/step4/local-evidence/case-psu-pilot-plan.json')
 fs.mkdirSync(path.dirname(summaryPath),{recursive:true})
 fs.mkdirSync(path.dirname(localPath),{recursive:true})
 fs.writeFileSync(summaryPath,JSON.stringify(summary,null,2)+'\n')
 fs.writeFileSync(localPath,JSON.stringify(plan,null,2)+'\n',{mode:0o600})
 console.log(`Case 조회 ${report.inspected} / 대상 ${report.focus} / 수동 승인 전 준비 ${report.readyForManualApproval} / 재검토 ${report.review} / 여전히 미확인 ${report.stillMissing}`)
 console.table(report.reviewReasons)
 console.log('요약 (공유 가능):',summaryPath)
 console.log('로컬 전용 계획 (Git 업로드 금지):',localPath)
 console.log('DB 읽기만 수행 · 백업 미생성 · 실제 수정 0건 · 자동 승인/승격 없음')
}
main().catch(e=>{console.error('4단계 K 중단:',e.message);process.exitCode=1})
