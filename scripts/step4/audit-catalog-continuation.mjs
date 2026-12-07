#!/usr/bin/env node
/**
 * Stage 4 continuation: 8-category complete Firestore inventory audit.
 * READ ONLY: query.get/select only. Produces aggregate counts and document-ID digests, no raw records.
 */
import fs from 'node:fs'
import path from 'node:path'
import {createCatalogAudit,addCatalogDoc,finishCatalogAudit,CATEGORIES} from './catalog-continuation-audit-core.mjs'
const PROJECT_ID='computerzone-176e4'
const cli=process.argv.slice(2)
const has=flag=>cli.includes(flag)
function arg(flag){const i=cli.indexOf(flag);if(i<0)return undefined;const v=cli[i+1];if(!v||v.startsWith('--'))throw Error(`Missing ${flag} value`);return v}
function envFile(file){
 if(!fs.existsSync(file))return
 for(const line of fs.readFileSync(file,'utf8').split(/\r?\n/)){
  const m=line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/);if(!m||process.env[m[1]]!==undefined)continue
  let v=m[2];if((v.startsWith('"')&&v.endsWith('"'))||(v.startsWith("'")&&v.endsWith("'")))v=v.slice(1,-1)
  process.env[m[1]]=v
 }
}
async function main(){
 if(has('--help')){console.log('node scripts/step4/audit-catalog-continuation.mjs --full --confirm-full-read FULL_SCAN [--output reports/step4/catalog-continuation-audit.json]');console.log('Offline: --fixture tests/fixtures/step4-continuation-mini.json');return}
 const fixture=arg('--fixture');const full=has('--full')
 if(Boolean(fixture)===Boolean(full))throw Error('Select exactly one of --fixture and --full')
 if(full&&arg('--confirm-full-read')!=='FULL_SCAN')throw Error('Live Firestore full scan requires --confirm-full-read FULL_SCAN')
 const audit=createCatalogAudit(fixture?'fixture':'firestore-live')
 const tracking={seen:{},hash:{}}
 if(fixture){
  const rows=JSON.parse(fs.readFileSync(path.resolve(fixture),'utf8'))
  if(!Array.isArray(rows)||rows.length>10000)throw Error('Fixture must be an array with <= 10000 rows')
  for(const row of rows)addCatalogDoc(audit,row.category,{id:row.id,data:row.data},tracking)
 }else{
  if(process.env.FIRESTORE_EMULATOR_HOST)throw Error('Emulator is not allowed for live inventory audit')
  envFile(path.resolve('.env.local'))
  if(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID&&process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!==PROJECT_ID)throw Error('Firebase project mismatch')
  if(process.env.GOOGLE_CLOUD_PROJECT&&process.env.GOOGLE_CLOUD_PROJECT!==PROJECT_ID)throw Error('Google Cloud project mismatch')
  const {initializeApp,applicationDefault,cert,deleteApp}=await import('firebase-admin/app')
  const {getFirestore,FieldPath}=await import('firebase-admin/firestore')
  const credential=process.env.FIREBASE_CLIENT_EMAIL&&process.env.FIREBASE_PRIVATE_KEY
   ? cert({projectId:PROJECT_ID,clientEmail:process.env.FIREBASE_CLIENT_EMAIL,privateKey:process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g,'\n')})
   : applicationDefault()
  const app=initializeApp({credential,projectId:PROJECT_ID},'cz-step4-continuation-inventory-readonly')
  try{
   const db=getFirestore(app)
   if(db.projectId&&db.projectId!==PROJECT_ID)throw Error('Active Firestore project mismatch')
   for(const category of CATEGORIES){
    const collection=db.collection('crawled_components').doc(category).collection('items')
    let last=null
    for(let pages=0;pages<61;pages++){
     let query=collection.orderBy(FieldPath.documentId()).select('catalogScreening','name','price').limit(200)
     if(last)query=query.startAfter(last)
     const result=await query.get()
     if(result.docs.length>200)throw Error('Oversized Firestore page')
     for(const doc of result.docs)addCatalogDoc(audit,category,{id:doc.id,data:doc.data()},tracking)
     if(audit.byCategory[category].total>12000)throw Error(`${category} category safety limit exceeded`)
     if(result.docs.length<200)break
     last=result.docs.at(-1)
     if(pages===60)throw Error(`${category} max page count exceeded`)
    }
    console.log(`${category}: ${audit.byCategory[category].total}개 (읽기 전용)`)
   }
  }finally{await deleteApp(app)}
 }
 finishCatalogAudit(audit,tracking)
 audit.generatedAt=new Date().toISOString()
 audit.warning = 'Firebase Admin SDK 결과입니다. 실제 브라우저 SDK 조회·캐시·보안 규칙은 별도 검증이 필요합니다.'
 const output=path.resolve(arg('--output')||'reports/step4/catalog-continuation-audit.json')
 fs.mkdirSync(path.dirname(output),{recursive:true})
 fs.writeFileSync(output,JSON.stringify(audit,null,2)+'\n',{mode:0o600})
 console.log(`전체 ${audit.total}개 / ${CATEGORIES.length} 카테고리`)
 console.table(CATEGORIES.map(name=>({category:name,...Object.fromEntries(['total','candidate','unverified','excluded','invalidScreening'].map(k=>[k,audit.byCategory[name][k]]))})))
 console.log('보고서:',output)
 console.log('Firestore 읽기 전용 · 제품 데이터 쓰기 0건 · 웹 브라우저 조회와 별도 대조 필요')
}
main().catch(e=>{console.error('4단계 전체 감사 실패:',e.message);process.exitCode=1})
