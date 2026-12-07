#!/usr/bin/env node
/** Step 4-G: aggregate catalogScreening unverified reasons and potential parser changes. READ ONLY. */
import fs from 'node:fs'
import path from 'node:path'
import {CATEGORIES,PROJECT_ID} from './live-pass-audit-core.mjs'
import {loadCrawlerPipeline} from './load-crawler-normalizer.mjs'
import {createReasonAudit,addReasonDocument,finalizeReasonAudit,toMarkdown} from './unverified-reasons-core.mjs'

const has=flag=>process.argv.includes(flag)
function arg(name){const i=process.argv.indexOf(name);if(i<0)return undefined;const value=process.argv[i+1];if(!value||value.startsWith('--'))throw Error(`${name} 뒤에 값을 지정하세요`);return value}
function envFile(filename){
 if(!fs.existsSync(filename))return
 for(const line of fs.readFileSync(filename,'utf8').split(/\r?\n/)){
  const m=line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/)
  if(!m||process.env[m[1]]!==undefined)continue
  let v=m[2];if((v.startsWith('"')&&v.endsWith('"'))||(v.startsWith("'")&&v.endsWith("'")))v=v.slice(1,-1)
  process.env[m[1]]=v
 }
}
async function main(){
 if(has('--help')){
  console.log('node scripts/step4/audit-unverified-reasons.mjs [--fixture FILE] [--sample-per-category 25] [--full --confirm-full-read FULL_SCAN] [--output FILE] [--markdown FILE]')
  console.log('실제 DB 모드는 읽기 전용이며, 기본은 각 카테고리의 문서 ID 앞부분 25개만 조회합니다.')
  return
 }
 const fixture=arg('--fixture');const full=has('--full')
 if(fixture&&full)throw Error('--fixture와 --full은 함께 사용할 수 없습니다.')
 if(full&&arg('--confirm-full-read')!=='FULL_SCAN')throw Error('전체 조회는 --full --confirm-full-read FULL_SCAN이 필요합니다.')
 const sample=Number(arg('--sample-per-category')||25)
 if(!Number.isSafeInteger(sample)||sample<1||sample>250)throw Error('--sample-per-category: 1~250')
 const mode=fixture?'fixture':full?'full':'sample'
 const report=createReasonAudit({mode,samplePerCategory:sample,source:fixture?'local-fixture':'firestore-live'})
 const parser=loadCrawlerPipeline()
 if(typeof parser.normalizeCrawledPart!=='function')throw Error('웹 정규화 코드 누락')
 const add=(category,data)=>addReasonDocument(report,category,data,parser.normalizeCrawledPart)
 if(fixture){
  const rows=JSON.parse(fs.readFileSync(path.resolve(fixture),'utf8'))
  if(!Array.isArray(rows))throw Error('fixture는 {category,data} 배열이어야 합니다.')
  if(rows.length>6500)throw Error('fixture 안전 상한 6500개 초과')
  for(const row of rows)add(row.category,row.data)
 }else{
  if(process.env.FIRESTORE_EMULATOR_HOST)throw Error('에뮬레이터 환경에서는 실 DB 조회를 실행하지 않습니다.')
  envFile(path.resolve('.env.local'))
  if(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID && process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!==PROJECT_ID)throw Error('Firebase 프로젝트 ID 불일치')
  if(process.env.GOOGLE_CLOUD_PROJECT&&process.env.GOOGLE_CLOUD_PROJECT!==PROJECT_ID)throw Error('Google Cloud 프로젝트 ID 불일치')
  const {initializeApp,applicationDefault,cert,deleteApp}=await import('firebase-admin/app')
  const {getFirestore,FieldPath}=await import('firebase-admin/firestore')
  const credential=process.env.FIREBASE_CLIENT_EMAIL&&process.env.FIREBASE_PRIVATE_KEY
    ? cert({projectId:PROJECT_ID,clientEmail:process.env.FIREBASE_CLIENT_EMAIL,privateKey:process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g,'\n')})
    : applicationDefault()
  const app=initializeApp({credential,projectId:PROJECT_ID},'cz-stage4g-unverified-readonly')
  try {
   const db=getFirestore(app)
   if(db.projectId&&db.projectId!==PROJECT_ID)throw Error('연결된 DB 프로젝트가 다릅니다.')
   for(const category of CATEGORIES){
    const collection=db.collection('crawled_components').doc(category).collection('items')
    let cursor=null,read=0
    while(full||read<sample){
     if(report.inspected>=6500)throw Error('안전 조회 상한 6500건 초과. 불완전한 결과는 저장하지 않습니다.')
     const count=Math.min(100,full?100:sample-read,6500-report.inspected)
     let query=collection.orderBy(FieldPath.documentId()).select('name','price','specs','description','specsOverrides','catalogScreening').limit(count)
     if(cursor)query=query.startAfter(cursor)
     const batch=await query.get()
     if(batch.empty)break
     for(const doc of batch.docs)add(category,doc.data())
     read+=batch.size
     cursor=batch.docs.at(-1)
     if(batch.size<count)break
    }
    console.log(`${category}: ${read}건 읽기 전용 확인`)
   }
  }finally{await deleteApp(app)}
 }
 finalizeReasonAudit(report)
 const target=path.resolve(arg('--output')||'reports/step4/unverified-reasons-audit.json')
 const md=path.resolve(arg('--markdown')||'reports/step4/unverified-reasons-summary.md')
 if(target===md)throw Error('JSON 출력과 Markdown 출력은 서로 다른 경로를 지정하세요.')
 for(const file of [target,md])fs.mkdirSync(path.dirname(file),{recursive:true})
 fs.writeFileSync(target,JSON.stringify(report,null,2)+'\n',{mode:0o600})
 fs.writeFileSync(md,toMarkdown(report),{mode:0o600})
 console.log(`\n전체 ${report.inspected}건 / 후보 ${report.statuses.candidate} / 미확인 ${report.statuses.unverified} / 제외 ${report.statuses.excluded}`)
 console.table(report.categoryRanking.map(x=>({category:x.category,unverified:x.unverified,topReason:x.topReasons[0]?.reason||'-'})))
 console.log('미확인 판정별:',report.classifications)
 console.log('JSON 보고서:',target)
 console.log('논문 참고 Markdown:',md)
 console.log('Firestore 쓰기/삭제 없음 · 제품 원문 및 ID 출력 없음 · 실제 호환성 PASS 아님')
 if(mode==='sample')console.log('주의: 문서 ID 순 앞부분 표본이므로 전체 분포를 대표하지 않습니다.')
}
main().catch(e=>{console.error('4단계 G 감사 실패:',e.message);process.exitCode=1})
