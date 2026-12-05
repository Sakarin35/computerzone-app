/**
 * Step 4-E: READ-ONLY preview of fields that future crawler ingestion could
 * automatically populate. No Firestore write/delete path anywhere in this file.
 * Requires Step 4-D live-pass-audit-core.mjs and repo TypeScript dependency.
 */
import fs from 'node:fs'
import path from 'node:path'
import {loadCrawlerPipeline} from './load-crawler-normalizer.mjs'
import {REQUIRED_CHECKS,CATEGORIES,PROJECT_ID} from './live-pass-audit-core.mjs'

function option(name) {
  const at=process.argv.indexOf(name)
  if(at<0) return undefined
  const v=process.argv[at+1]
  if(!v || v.startsWith('--')) throw new Error(`${name} 다음 값이 없습니다`)
  return v
}
const has = flag=>process.argv.includes(flag)
function loadEnvFile(file) {
  if(!fs.existsSync(file))return
  for(const line of fs.readFileSync(file,'utf8').split(/\r?\n/)){
    const m=line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/)
    if(!m || process.env[m[1]]!==undefined)continue
    let value=m[2]
    if((value.startsWith('"')&&value.endsWith('"'))||(value.startsWith("'")&&value.endsWith("'")))value=value.slice(1,-1)
    process.env[m[1]]=value
  }
}
function makeReport(mode,sample) {
  return {format:'computerzone-step4e-crawl-extraction-preview-v1',projectId:PROJECT_ID,mode,
    samplePerCategory:mode==='sample'?sample:null,generatedAt:null,inspected:0,
    summary:{wouldUpdate:0,unchanged:0,review:0,invalid:0},
    categories:Object.fromEntries(CATEGORIES.map(k=>[k,{inspected:0,eligible:0,
      readyBefore:{},readyAfter:{},newlyReady:{},review:0,unresolved:0}])),
    notes:['Firestore 원문에 규격 단서가 얼마나 있는지 추정하는 읽기 전용 보고서입니다.',
      '새 필드 존재 여부는 실제 부품 조합의 PASS와 다릅니다.',
      '크롤링 원문으로 검증 불가능한 독립 케이블 수·완전한 M.2 슬롯 목록은 추론하지 않습니다.',
      '기존 수동 정정값은 우선 적용하며, 제품명·ID·원본 텍스트·키는 보고서에 저장하지 않습니다.']}
}
const SLOT_BY_CAT={Cpu:'cpu','M.B':'mb',Memory:'memory',Vga:'vga',SSD:'ssd',Power:'power',Case:'case',Cooler:'cooler'}
function tally(report,cat,data,pipeline){
  const catReport=report.categories[cat]
  report.inspected++
  catReport.inspected++
  const slot=SLOT_BY_CAT[cat]
  const clean={name:data?.name,price:data?.price,specs:data?.specs,description:data?.description}
  let fields
  try {fields=pipeline.normalizeCrawledPart(slot,clean,data.specsOverrides)} catch {report.summary.invalid++;return}
  const update=pipeline.prepareCrawledPartUpdate(slot,clean,data,new Date().toISOString())
  const before={...(data.specsData ?? {}),...(data.specsOverrides ?? {})}
  const after=update.action==='review'?before:{...fields.specsData,...(data.specsOverrides??{})}
  if(data.catalogScreening?.status==='candidate' && data.catalogScreening?.autoRecommendationCandidate===true){
    catReport.eligible++
    for(const [key,fn] of Object.entries(REQUIRED_CHECKS[cat])){
      const was=fn(before),now=fn(after)
      catReport.readyBefore[key]=(catReport.readyBefore[key]||0)+(was?1:0)
      catReport.readyAfter[key]=(catReport.readyAfter[key]||0)+(now?1:0)
      catReport.newlyReady[key]=(catReport.newlyReady[key]||0)+(!was&&now?1:0)
    }
  }
  report.summary[update.action==='update'?'wouldUpdate':update.action]++
  if(update.action==='review')catReport.review++
  // 'unresolved' counts only the text patterns handled by E, not all missing fields.
  const enrichment = pipeline.extractCrawlEnrichment(slot,clean.specs)
  if(enrichment)catReport.unresolved+=enrichment.unresolved.length
}
async function main(){
  if(has('--help')){
    console.log('node scripts/step4/preview-crawler-enrichment.mjs [--fixture FILE] [--sample-per-category 25] [--full --confirm-full-read FULL_SCAN]')
    return
  }
  const fixture=option('--fixture')
  const full=has('--full')
  if(full && option('--confirm-full-read')!=='FULL_SCAN')throw new Error('전체 DB 확인에는 --full --confirm-full-read FULL_SCAN 필요')
  if(fixture && full)throw new Error('fixture와 full 동시 사용 불가')
  const sample=Number(option('--sample-per-category')||25)
  if(!Number.isInteger(sample)||sample<1||sample>250)throw new Error('표본 수는 1~250')
  const mode=fixture?'fixture':full?'full':'sample'
  const pipeline=loadCrawlerPipeline()
  const report=makeReport(mode,sample)
  if(fixture){
    const rows=JSON.parse(fs.readFileSync(path.resolve(fixture),'utf8'))
    if(!Array.isArray(rows))throw new Error('fixture는 {category,data} 배열')
    for(const row of rows){
      if(!CATEGORIES.includes(row.category))throw new Error(`알 수 없는 카테고리: ${row.category}`)
      tally(report,row.category,row.data,pipeline)
    }
  }else{
    if(process.env.FIRESTORE_EMULATOR_HOST)throw new Error('실제 DB 진단에서 에뮬레이터 사용 불가')
    loadEnvFile(path.resolve('.env.local'))
    if(process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID && process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID!==PROJECT_ID)
      throw new Error('Firebase 프로젝트 ID 불일치')
    const {applicationDefault,cert,initializeApp}=await import('firebase-admin/app')
    const {getFirestore,FieldPath}=await import('firebase-admin/firestore')
    const credential=process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY
      ? cert({projectId:PROJECT_ID,clientEmail:process.env.FIREBASE_CLIENT_EMAIL,
          privateKey:process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g,'\n')})
      : applicationDefault()
    const app=initializeApp({credential,projectId:PROJECT_ID},'computerzone-step4e-preview-read-only')
    const db=getFirestore(app)
    if(db.projectId && db.projectId!==PROJECT_ID)throw new Error('연결 DB 불일치')
    const cap=6500
    for(const cat of CATEGORIES){
      let last=null,read=0
      while(full || read<sample){
        if(report.inspected>=cap)throw new Error('안전 최대 조회 건수 초과')
        const n=Math.min(100,full?100:sample-read,cap-report.inspected)
        let query=db.collection('crawled_components').doc(cat).collection('items')
          .orderBy(FieldPath.documentId())
          .select('name','price','specs','description','specsData','specsOverrides','catalogScreening','specsMeta','specsEvidence').limit(n)
        if(last)query=query.startAfter(last)
        const snap=await query.get()
        if(snap.empty)break
        for(const doc of snap.docs)tally(report,cat,doc.data(),pipeline)
        read+=snap.size
        last=snap.docs[snap.docs.length-1]
        if(snap.size<n)break
      }
      console.log(`${cat}: ${read}건 확인`)
    }
  }
  report.generatedAt=new Date().toISOString()
  const file=path.resolve(option('--output')||'reports/step4/live-crawl-enrichment-preview.json')
  fs.mkdirSync(path.dirname(file),{recursive:true})
  fs.writeFileSync(file,JSON.stringify(report,null,2))
  console.log(`\n총 ${report.inspected}건 / 업데이트 후보 ${report.summary.wouldUpdate} / 검토 ${report.summary.review} / 유효하지 않은 원문 ${report.summary.invalid}`)
  const diffs=Object.entries(report.categories).flatMap(([category,v])=>
    Object.entries(v.newlyReady).filter(([,count])=>count>0).map(([field,count])=>({category,field,newlyReady:count,eligible:v.eligible})))
  console.table(diffs.sort((a,b)=>b.newlyReady-a.newlyReady))
  console.log('보고서:',file)
  console.log('이 도구는 DB 쓰기/삭제를 하지 않습니다.')
}
main().catch(e=>{console.error('진단 실패:',e.message);process.exitCode=1})
