#!/usr/bin/env node
/** Step 4-H: detailed but privacy-preserving read-only Firestore/fixture raw clue audit. */
import fs from 'node:fs'
import path from 'node:path'
import { CATEGORIES, PROJECT_ID } from './live-pass-audit-core.mjs'
import { createSignalAudit, addSignalDocument, finalizeSignalAudit, toSignalMarkdown } from './unverified-source-signals-core.mjs'
const has = flag => process.argv.includes(flag)
function arg(key) {
 const at=process.argv.indexOf(key)
 if(at<0)return undefined
 const v=process.argv[at+1]
 if(!v||v.startsWith('--'))throw Error(`${key} 뒤에 값을 지정하세요`)
 return v
}
function envFile(filename){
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
  console.log('node scripts/step4/audit-unverified-source-signals.mjs [--fixture FILE] [--sample-per-category 25] [--full --confirm-full-read FULL_SCAN] [--output FILE] [--markdown FILE]')
  return
 }
 const fixture=arg('--fixture'),full=has('--full'),confirm=arg('--confirm-full-read')
 if(fixture&&full)throw Error('fixture와 full 동시 사용 불가')
 if(full&&confirm!=='FULL_SCAN')throw Error('전체 조회는 --full --confirm-full-read FULL_SCAN 필요')
 if(confirm&&!full)throw Error('확인 플래그는 --full과 함께 사용')
 const sample=Number(arg('--sample-per-category')||25)
 if(!Number.isSafeInteger(sample)||sample<1||sample>250)throw Error('표본은 1~250 정수')
 const mode=fixture?'fixture':full?'full':'sample'
 const report=createSignalAudit({mode,source:fixture?'local-fixture':'firestore-live',samplePerCategory:sample})
 if(fixture){
  const rows=JSON.parse(fs.readFileSync(path.resolve(fixture),'utf8'))
  if(!Array.isArray(rows)||rows.length>6500)throw Error('fixture는 최대 6500개 {category,data} 배열')
  for(const x of rows)addSignalDocument(report,x.category,x.data)
 }else{
  if(process.env.FIRESTORE_EMULATOR_HOST)throw Error('실제 DB 조회에 에뮬레이터 사용 불가')
  envFile(path.resolve('.env.local'))
  if(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID&&process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!==PROJECT_ID)throw Error('Firebase 프로젝트 ID 불일치')
  if(process.env.GOOGLE_CLOUD_PROJECT&&process.env.GOOGLE_CLOUD_PROJECT!==PROJECT_ID)throw Error('Google Cloud 프로젝트 ID 불일치')
  const {initializeApp,applicationDefault,cert,deleteApp}=await import('firebase-admin/app')
  const {getFirestore,FieldPath}=await import('firebase-admin/firestore')
  const credential=process.env.FIREBASE_CLIENT_EMAIL&&process.env.FIREBASE_PRIVATE_KEY
    ? cert({projectId:PROJECT_ID,clientEmail:process.env.FIREBASE_CLIENT_EMAIL,privateKey:process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g,'\n')})
    : applicationDefault()
  const app=initializeApp({credential,projectId:PROJECT_ID},'cz-step4h-signals-readonly')
  try{
   const db=getFirestore(app)
   if(db.projectId&&db.projectId!==PROJECT_ID)throw Error('연결된 DB 프로젝트 ID 불일치')
   for(const cat of CATEGORIES){
    const ref=db.collection('crawled_components').doc(cat).collection('items')
    let cursor=null,read=0
    while(full||read<sample){
     if(report.inspected>=6500)throw Error('안전 조회 상한 6500건 초과')
     const n=Math.min(100,full?100:sample-read,6500-report.inspected)
     let q=ref.orderBy(FieldPath.documentId()).select('specs','description','catalogScreening').limit(n)
     if(cursor)q=q.startAfter(cursor)
     const snap=await q.get()
     if(snap.empty)break
     for(const doc of snap.docs)addSignalDocument(report,cat,doc.data())
     read+=snap.size;cursor=snap.docs.at(-1)
     if(snap.size<n)break
    }
    console.log(`${cat}: ${read}건 읽기 전용 확인`)
   }
  }finally{await deleteApp(app)}
 }
 finalizeSignalAudit(report)
 const out=path.resolve(arg('--output')||'reports/step4/unverified-source-signals-audit.json')
 const md=path.resolve(arg('--markdown')||'reports/step4/unverified-source-signals-summary.md')
 if(out===md)throw Error('보고서 출력 경로 중복')
 for(const file of [out,md])fs.mkdirSync(path.dirname(file),{recursive:true})
 fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n',{mode:0o600})
 fs.writeFileSync(md,toSignalMarkdown(report),{mode:0o600})
 console.log(`\n총 ${report.inspected}건 / 미확인 ${report.unverified}건`)
 console.table(report.reasonRanking.slice(0,12).map(v=>({reason:v.reason,total:v.count,explicit:v.explicitClue,keyword:v.relatedClue,descriptionOnly:v.descriptionOnlyClue,notDetected:v.noRecognizedClue})))
 console.log('JSON:',out,'\nMarkdown:',md)
 console.log('주의: 정규식 단서는 제조사 규격 확인이나 파서 개선 성공을 의미하지 않습니다. DB 쓰기/삭제 없음.')
 if(mode==='sample')console.log('표본은 문서 ID 순 앞부분이므로 전체를 대표하지 않습니다.')
}
main().catch(e=>{console.error('4H 감사 실패:',e.message);process.exitCode=1})
