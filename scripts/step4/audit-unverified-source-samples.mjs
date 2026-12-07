#!/usr/bin/env node
/** Step 4-I: bounded source-context examples. READ-ONLY Firestore; local output gitignored. */
import fs from 'node:fs'
import path from 'node:path'
import {CATEGORIES,PROJECT_ID} from './live-pass-audit-core.mjs'
import {createSampleAudit,addSampleDocument,finalizeSampleAudit,sampleSummary,FOCUS_REASONS} from './unverified-source-samples-core.mjs'

const args=process.argv.slice(2)
const has=x=>args.includes(x)
function opt(name){const i=args.indexOf(name);if(i<0)return undefined;const v=args[i+1];if(!v||v.startsWith('--'))throw Error(`${name}: 값 누락`);return v}
function readEnv(filename){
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
  console.log('node scripts/step4/audit-unverified-source-samples.mjs [--fixture FILE] [--sample-limit 4] [--reason unverified:maxPsuLengthMm] [--full --confirm-full-read FULL_SCAN]')
  console.log('DB 조회만 수행합니다. 원문 조각은 gitignored reports/step4/local-evidence/에만 저장됩니다.')
  return
 }
 const fixture=opt('--fixture'),full=has('--full'),confirm=opt('--confirm-full-read'),sampleLimit=Number(opt('--sample-limit')||4)
 if(fixture&&full)throw Error('fixture/full 중복')
 if(full&&confirm!=='FULL_SCAN')throw Error('전체 DB 조회는 --full --confirm-full-read FULL_SCAN 필수')
 if(confirm&&!full)throw Error('--confirm-full-read는 --full에서만 사용')
 const reason=opt('--reason')
 const reasons=reason?[reason]:FOCUS_REASONS
 const samplePerCategory=Number(opt('--sample-per-category')||25)
 if(!Number.isSafeInteger(samplePerCategory)||samplePerCategory<1||samplePerCategory>250)throw Error('표본: 1~250')
 const report=createSampleAudit({mode:fixture?'fixture':full?'full':'sample',sampleLimit,reasons})
 if(fixture){
  const rows=JSON.parse(fs.readFileSync(path.resolve(fixture),'utf8'))
  if(!Array.isArray(rows)||rows.length>6500)throw Error('fixture 형식 불량: 최대 6500개 배열')
  for(const row of rows)addSampleDocument(report,row.category,row.data)
 }else{
  if(process.env.FIRESTORE_EMULATOR_HOST)throw Error('실DB 모드에서 에뮬레이터 불가')
  readEnv(path.resolve('.env.local'))
  if(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID&&process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!==PROJECT_ID)throw Error('프로젝트 불일치: NEXT_PUBLIC_FIREBASE_PROJECT_ID')
  if(process.env.GOOGLE_CLOUD_PROJECT&&process.env.GOOGLE_CLOUD_PROJECT!==PROJECT_ID)throw Error('프로젝트 불일치: GOOGLE_CLOUD_PROJECT')
  const {initializeApp,applicationDefault,cert,deleteApp}=await import('firebase-admin/app')
  const {getFirestore,FieldPath}=await import('firebase-admin/firestore')
  const credential=process.env.FIREBASE_CLIENT_EMAIL&&process.env.FIREBASE_PRIVATE_KEY
   ?cert({projectId:PROJECT_ID,clientEmail:process.env.FIREBASE_CLIENT_EMAIL,privateKey:process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g,'\n')})
   :applicationDefault()
  const app=initializeApp({credential,projectId:PROJECT_ID},'cz-step4i-local-samples-readonly')
  try{
   const db=getFirestore(app)
   if(db.projectId&&db.projectId!==PROJECT_ID)throw Error('접속한 DB 프로젝트 불일치')
   const relevant=new Set(Object.values(report.reasons).map(x=>x.category))
   for(const category of CATEGORIES.filter(x=>relevant.has(x))){
    const collection=db.collection('crawled_components').doc(category).collection('items')
    let cursor=null,read=0
    while(full||read<samplePerCategory){
     if(report.inspected>=6500)throw Error('DB 조회 상한 6500 초과')
     const take=Math.min(100,full?100:samplePerCategory-read,6500-report.inspected)
     let query=collection.orderBy(FieldPath.documentId()).select('specs','description','name','catalogScreening').limit(take)
     if(cursor)query=query.startAfter(cursor)
     const snapshot=await query.get()
     if(snapshot.empty)break
     for(const doc of snapshot.docs)addSampleDocument(report,category,doc.data())
     read+=snapshot.size;cursor=snapshot.docs.at(-1)
     if(snapshot.size<take)break
    }
    console.log(`${category}: ${read}건 읽기 전용 확인`)
   }
  }finally{await deleteApp(app)}
 }
 finalizeSampleAudit(report)
 const target=path.resolve('reports/step4/local-evidence/unverified-source-samples.json')
 fs.mkdirSync(path.dirname(target),{recursive:true})
 // Guard against symlink to outside the ignored report folder.
 if(fs.existsSync(target)&&fs.lstatSync(target).isSymbolicLink())throw Error('결과 경로 symlink 금지')
 fs.writeFileSync(target,JSON.stringify(report,null,2)+'\n',{mode:0o600})
 console.log(`\n선택 카테고리 조회 ${report.inspected}건 / 미확인 ${report.unverified}건 / 로컬 표본 상한: 이유·종류별 ${report.sampleLimit}개`)
 console.table(sampleSummary(report))
 console.log('로컬 표본 보고서:',target)
 console.log('중요: DB 쓰기/삭제 없음. 표본의 문맥을 검토하기 전에는 자동 필드 갱신이나 추천 후보 승격 금지.')
 console.log('공유 전 원문 조각에서 제품명·식별정보가 남았는지 직접 확인해 주세요.')
 if(report.mode==='sample')console.log('문서 ID 순 일부 표본이므로 전체 분포가 아닙니다.')
}
main().catch(err=>{console.error('4단계 I 중단:',err.message);process.exitCode=1})
