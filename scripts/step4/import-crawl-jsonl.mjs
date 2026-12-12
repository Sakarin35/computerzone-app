#!/usr/bin/env node
/**
 * Step 4-F: offline raw JSONL validation/normalization, optionally read-only Firestore matching.
 * No Firestore create/update/set/delete operations. No Danawa network requests.
 */
import fs from 'node:fs'
import path from 'node:path'
import {createReadStream} from 'node:fs'
import {createInterface} from 'node:readline'
import {createHash} from 'node:crypto'
import {loadCrawlerPipeline} from './load-crawler-normalizer.mjs'
import {createQualityCrawlerPipeline,QUALITY_INGESTION_VERSION} from './quality-crawler-pipeline.mjs'
import {PROJECT_ID,CATEGORIES,validateRow,addUnique,buildIndexes,compareRow,newCounts} from './crawl-jsonl-ingest-core.mjs'

const arg=name=>{const i=process.argv.indexOf(name);if(i<0)return null;const value=process.argv[i+1];if(!value||value.startsWith('--'))throw Error(`${name} 뒤에 경로/값 필요`);return value}
const has=name=>process.argv.includes(name)
const mode=arg('--mode')||'preview'
if(has('--help')){
  console.log('node scripts/step4/import-crawl-jsonl.mjs --mode preview|compare --input "D:\\...\\products.jsonl" [--output "reports/step4/..."] [--allow-partial] [--legacy] (quality default; --quality accepted)')
  console.log('preview는 네트워크/DB 접근이 없으며 compare는 Firestore 읽기만 합니다. DB 쓰기 기능은 없습니다.')
  process.exit(0)
}
if(!['preview','compare'].includes(mode)) throw Error('현재 지원하는 모드는 preview 또는 compare뿐입니다.')
const inputArg=arg('--input')
if(!inputArg)throw Error('수집 결과 파일을 --input 으로 지정하세요. 두 Git 저장소의 폴더 위치는 상관없습니다.')
const input=path.resolve(inputArg)
if(path.basename(input)!=='products.jsonl')throw Error('크롤러가 출력한 products.jsonl을 지정하세요.')
if(!fs.existsSync(input))throw Error(`수집 파일 없음: ${input}`)
const summaryPath=path.join(path.dirname(input),'summary.json')
const crawlSummary=fs.existsSync(summaryPath)?JSON.parse(fs.readFileSync(summaryPath,'utf8')):null
const collectionStatus=['complete','partial','failed'].includes(crawlSummary?.status)?crawlSummary.status:'unknown'
if(mode==='compare'&&collectionStatus!=='complete'&&!has('--allow-partial'))throw Error('수집 완료 증빙(summary.json status=complete)이 없습니다. 일부 수집을 비교하려면 --allow-partial 을 명시하세요.')

const rows=[], seen=new Set(), inputHash=createHash('sha256')
const stream=createReadStream(input)
stream.on('data',chunk=>inputHash.update(chunk))
const rl=createInterface({input:stream,crlfDelay:Infinity})
let lineNumber=0
for await(const line of rl){
  lineNumber++
  if (!line.trim())continue
  if(Buffer.byteLength(line,'utf8')>2_000_000)throw Error(`products.jsonl ${lineNumber}행이 너무 큽니다.`)
  let parsed
  try {parsed=JSON.parse(line)}catch{throw Error(`products.jsonl ${lineNumber}행 JSON 파손`)}
  const row=validateRow(parsed,lineNumber)
  addUnique(seen,row)
  rows.push(row)
  if(rows.length>20000)throw Error('단일 수집 파일의 제품이 20,000건을 초과하여 중단')
}
if(!rows.length)throw Error('유효한 수집 제품이 없습니다.')
if(has('--legacy')&&has('--quality'))throw Error('Choose one parser mode');
const pipeline=has('--legacy')?loadCrawlerPipeline():createQualityCrawlerPipeline()
const report={format:'computerzone-stage4-crawl-jsonl-v1',mode,projectId:PROJECT_ID,
  ...(pipeline.qualityIngestion?{qualityParserVersion:QUALITY_INGESTION_VERSION}:{}),
  inputFile:path.basename(input),sourceRunId:path.basename(path.dirname(input)),sourceStatus:collectionStatus,
  sourceSha256:inputHash.digest('hex'),createdAt:new Date().toISOString(),rows:rows.length,
  counts:mode==='compare'?newCounts():{ready:0,review:0},
  categories:Object.fromEntries(CATEGORIES.map(c=>[c,{rows:0,ready:0,review:0}])),
  results:[],
  notes:['이 도구는 다나와 접속, Firestore 쓰기/삭제 기능이 없습니다.',
    'preview의 ready는 원본을 파싱해 정규화할 수 있다는 뜻이며 호환성 PASS 또는 DB 저장 승인이 아닙니다.',
    'compare는 Firestore 목록과 실시간 대조한 읽기 전용 보고서이며 원자적 스냅샷이 아닙니다.',
    '수동 정정값 및 후보 선별 상태가 변경되는 제품은 별도 검토합니다.']}
let indexes
if(mode==='compare'){
  if(process.env.FIRESTORE_EMULATOR_HOST)throw Error('실DB 비교 시 에뮬레이터 사용 거부')
  if(process.env.GOOGLE_CLOUD_PROJECT && process.env.GOOGLE_CLOUD_PROJECT!==PROJECT_ID)throw Error('환경변수 프로젝트 ID 불일치')
  // Local CLI auth only: prefer explicit Firebase Admin environment credentials,
  // otherwise use Google Application Default Credentials. Never log credential values.
  const localEnv=path.resolve('.env.local')
  if(fs.existsSync(localEnv)){
    for(const line of fs.readFileSync(localEnv,'utf8').split(/\r?\n/)){
      const match=line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/)
      if(!match || process.env[match[1]]!==undefined)continue
      let value=match[2]
      if((value.startsWith('"')&&value.endsWith('"'))||(value.startsWith("'")&&value.endsWith("'")))value=value.slice(1,-1)
      process.env[match[1]]=value
    }
  }
  if(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID && process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!==PROJECT_ID)
    throw Error('웹앱 환경변수의 Firebase 프로젝트 ID 불일치')
  const {applicationDefault,cert,initializeApp,deleteApp}=await import('firebase-admin/app')
  const {getFirestore,FieldPath}=await import('firebase-admin/firestore')
  const credential=process.env.FIREBASE_CLIENT_EMAIL&&process.env.FIREBASE_PRIVATE_KEY
    ? cert({projectId:PROJECT_ID,clientEmail:process.env.FIREBASE_CLIENT_EMAIL,
        privateKey:process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g,'\n')})
    : applicationDefault()
  const app=initializeApp({credential,projectId:PROJECT_ID},'cz-stage4-jsonl-readonly')
  const byCat={}
  let scanned=0
  try {
    const db=getFirestore(app)
    for(const category of CATEGORIES){
      let q=db.collection('crawled_components').doc(category).collection('items')
      let cursor=null,docs=[]
      while(true){
        let query=q.orderBy(FieldPath.documentId()).limit(200)
        if(cursor)query=query.startAfter(cursor)
        const snap=await query.get()
        if(snap.empty)break
        for(const d of snap.docs){
          scanned++
          if(scanned>7000)throw Error('안전 최대 7,000건 조회를 초과하여 중단')
          docs.push({id:d.id,data:d.data(),updateTime:d.updateTime?.toDate()?.toISOString()||null})
        }
        cursor=snap.docs.at(-1)
        if(docs.length>7000)throw Error(`${category} 카테고리 문서가 안전 최대치 초과`)
        if(snap.size<200)break
      }
      byCat[category]=docs
      console.log(`${category}: Firestore ${docs.length}건 대조용 조회`)
    }
    indexes=buildIndexes(byCat)
  } finally {await deleteApp(app)}
}
for(const row of rows){
  const c=report.categories[row.category]
  c.rows++
  if(mode==='preview'){
    try {
      const out=pipeline.normalizeCrawledPart(({Cpu:'cpu','M.B':'mb',Memory:'memory',Vga:'vga',SSD:'ssd',Power:'power',Case:'case',Cooler:'cooler'})[row.category],row.raw)
      c.ready++;report.counts.ready++
      report.results.push({category:row.category,sourceKey:row.sourceKey,action:'ready',screening:out.catalogScreening.status,extractedKeys:Object.keys(out.specsData).sort()})
    }catch(e){
      c.review++;report.counts.review++
      report.results.push({category:row.category,sourceKey:row.sourceKey,action:'review',reason:e.message})
    }
  }else{
    const result=compareRow(row,indexes,pipeline)
    report.counts[result.action]++
    if(result.action==='review')c.review++;else c.ready++
    report.results.push(result)
  }
}
// Distinct raw source keys can still resolve to one legacy Firestore doc ID.
// Never allow a future apply tool to treat such a plan as unambiguous.
if(mode==='compare'){
  const byPath=new Map()
  for(const result of report.results){
    if(!result.docPath || result.action==='review')continue
    const found=byPath.get(result.docPath)||[]
    found.push(result)
    byPath.set(result.docPath,found)
  }
  for(const xs of byPath.values()){
    if(xs.length<2)continue
    for(const result of xs){
      report.counts[result.action]--
      result.action='review';result.reason='여러 수집 상품이 동일한 Firestore 문서 ID에 매칭됨'
      report.counts.review++
      report.categories[result.category].review++
      report.categories[result.category].ready--
      delete result.changedFields
    }
  }
}
const dest=path.resolve(arg('--output')||path.join('reports','step4',`crawl-jsonl-${mode}-${report.sourceSha256.slice(0,12)}.json`))
fs.mkdirSync(path.dirname(dest),{recursive:true})
fs.writeFileSync(dest,JSON.stringify(report,null,2),{flag:'w',mode:0o600})
console.log(`원본 ${rows.length}건 / 수집상태 ${collectionStatus} / 모드 ${mode}`)
console.table(report.counts)
console.log(`보고서: ${dest}`)
console.log('다나와 접속 없음 · Firestore 쓰기 없음 · 원본 JSONL 변경 없음')
