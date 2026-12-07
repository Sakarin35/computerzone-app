import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {
  sourceKeyFor,pcodeOf,legacyDocumentId,validateRow,addUnique,buildIndexes,
  identifyExisting,compareRow,CATEGORY_TO_SLOT
} from '../scripts/step4/crawl-jsonl-ingest-core.mjs'
const url='https://prod.danawa.com/info/?pcode=12345678&utm_source=ad'
const rowObj=(category='Vga',sourceUrl=url)=>({schemaVersion:'raw-crawl-v1',source:'danawa',
  sourceKey:sourceKeyFor(category,sourceUrl),collectedAt:'2026-12-05T12:01:02.000Z',
  raw:{category,url:sourceUrl,name:'테스트 RTX 그래픽 카드',price:800000,image:'https://img.danawa.com/a.png',specs:'보조전원: 8핀 x2 / 길이: 300mm',description:'상품 설명',createdAt:'2026-12-05T12:01:02.000Z'}})
const parse=(category='Vga',u=url)=>validateRow(rowObj(category,u),1)
const index=(cat='Vga',docs=[])=>buildIndexes({[cat]:docs})
const pipeline={prepareCrawledPartUpdate:(_slot,_raw,_existing)=>({action:'update',reason:'정규화 완료',fields:{
  specsData:{gpuLengthMm:300},catalogScreening:{status:'candidate',autoRecommendationCandidate:true,reasons:[]},
  specsEvidence:{},specsMeta:{schemaVersion:1,parserVersion:'step4e3-extract-v2',source:'original-specs',extractedAt:'2026-12-05T12:01:02.000Z'}
}})}
test('카테고리·다나와 pcode 기반 sourceKey가 추적 파라미터와 무관하다',()=>{
  assert.equal(sourceKeyFor('Vga',url),sourceKeyFor('Vga','https://prod.danawa.com/info/?pcode=12345678'))
  assert.notEqual(sourceKeyFor('Vga',url),sourceKeyFor('SSD',url))
})
test('외부 사이트 위장 URL은 수집 파일에서 차단',()=>{
  assert.throws(()=>sourceKeyFor('Vga','https://danawa.com.evil.test/?pcode=12345678'),/다나와/)
})
test('크롤러 raw-crawl-v1 원문을 구조화 없이 읽을 수 있다',()=>{
  const got=parse()
  assert.equal(got.category,'Vga');assert.equal(got.raw.price,800000)
  assert.equal(got.raw.description,'상품 설명')
})
test('sourceKey와 실제 제품 URL 불일치는 차단',()=>{
  const raw=rowObj();raw.sourceKey=sourceKeyFor('Vga','https://prod.danawa.com/info/?pcode=87654321')
  assert.throws(()=>validateRow(raw,3),/sourceKey/)
})
test('빈 규격·가격 0·불법 부품 카테고리는 차단',()=>{
  for(const change of [{specs:''},{price:0},{category:'Network'}]){
    const raw=rowObj();Object.assign(raw.raw,change)
    assert.throws(()=>validateRow(raw,1))
  }
})
test('한 파일에 같은 상품 두 번이면 임의로 덮지 않고 오류 처리',()=>{
  const ids=new Set();const row=parse();addUnique(ids,row)
  assert.throws(()=>addUnique(ids,row),/중복/)
})
test('상품명 기반 기존 Firestore 문서 ID 규칙과 호환',()=>{
  assert.equal(legacyDocumentId('GPU A.B [정품]'),'GPU_A_B__정품_')
})
test('제품명이 바뀌어도 동일 다나와 pcode면 이전 문서를 재사용',()=>{
  const got=identifyExisting(parse(),index('Vga',[{id:'OLD_NAME',data:{name:'이전 이름',url:'https://prod.danawa.com/info/?pcode=12345678'}}]))
  assert.equal(got.status,'match');assert.equal(got.doc.id,'OLD_NAME')
})
test('같은 다나와 pcode가 두 문서에 있으면 review',()=>{
  const docs=[{id:'old1',data:{url:'https://prod.danawa.com/info/?pcode=12345678'}},{id:'old2',data:{url:'https://prod.danawa.com/info/?pcode=12345678'}}]
  assert.equal(identifyExisting(parse(),index('Vga',docs)).status,'review')
})
test('같은 이름 문서지만 서로 다른 pcode면 덮어쓰지 않는다',()=>{
  const row=parse(),id=legacyDocumentId(row.raw.name)
  const got=identifyExisting(row,index('Vga',[{id,data:{name:row.raw.name,url:'https://prod.danawa.com/info/?pcode=77777777'}}]))
  assert.equal(got.status,'review')
})
test('동일 이름 기존 문서에 URL이 없다면 자동 매칭하지 않는다',()=>{
  const row=parse(),id=legacyDocumentId(row.raw.name)
  assert.equal(identifyExisting(row,index('Vga',[{id,data:{name:row.raw.name}}])).status,'review')
})
test('신규 제품은 변하지 않는 pcode 기반 문서 ID 후보',()=>{
  const got=identifyExisting(parse(),index())
  assert.deepEqual({status:got.status,id:got.docId},{status:'new',id:'danawa_12345678'})
})
test('pcode 미확인 신규 상품은 생성 보류',()=>{
  const got=identifyExisting(parse('Vga','https://prod.danawa.com/info/?q=x'),index())
  assert.equal(got.status,'review')
})
test('신규 상품은 would-create로만 분류하고 실제 Firestore 쓰기는 없다',()=>{
  const got=compareRow(parse(),index(),pipeline)
  assert.equal(got.action,'would-create')
  assert.match(got.docPath,/Vga\/items\/danawa_12345678$/)
})
test('기존 상품의 추천 적격성 변경은 review',()=>{
  const data={url:'https://prod.danawa.com/info/?pcode=12345678',catalogScreening:{status:'excluded'}}
  const got=compareRow(parse(),index('Vga',[{id:'old',data}]),pipeline)
  assert.equal(got.action,'review');assert.match(got.reason,/상태 변경/)
})
test('기존 수동 출처 evidence가 있으면 자동 덮어쓰기 차단',()=>{
  const data={url:'https://prod.danawa.com/info/?pcode=12345678',catalogScreening:{status:'candidate'},specsEvidence:{source:{origin:'manufacturer'}}}
  assert.equal(compareRow(parse(),index('Vga',[{id:'old',data}]),pipeline).action,'review')
})
test('기존 후보 상태가 그대로면 would-update, 문서 ID는 기존 것을 유지',()=>{
  const data={url:'https://prod.danawa.com/info/?pcode=12345678',catalogScreening:{status:'candidate'}}
  const got=compareRow(parse(),index('Vga',[{id:'OLD',data}]),pipeline)
  assert.equal(got.action,'would-update');assert.match(got.docPath,/\/OLD$/)
})
test('정규화 원문이 같다면 unchanged 반환',()=>{
  const data={url:'https://prod.danawa.com/info/?pcode=12345678',catalogScreening:{status:'candidate'}}
  const same={prepareCrawledPartUpdate:()=>({action:'unchanged',reason:'동일'})}
  assert.equal(compareRow(parse(),index('Vga',[{id:'OLD',data}]),same).action,'unchanged')
})
test('정규화 도중 예외가 나도 다른 제품 대조를 위한 review로 남긴다',()=>{
  const data={url:'https://prod.danawa.com/info/?pcode=12345678'}
  const bad={prepareCrawledPartUpdate:()=>{throw Error('원본 충돌')}}
  const got=compareRow(parse(),index('Vga',[{id:'OLD',data}]),bad)
  assert.equal(got.action,'review');assert.match(got.reason,/원본 충돌/)
})
test('스크립트 본문에는 Firestore 변경 호출이나 크롤링 코드가 없다',()=>{
  const code=fs.readFileSync(fileURLToPath(new URL('../scripts/step4/import-crawl-jsonl.mjs',import.meta.url)),'utf8')
  assert.doesNotMatch(code,/\b(?:tx|db|ref)\.(?:set|create|update|delete)\s*\(/)
  assert.doesNotMatch(code,/selenium|puppeteer|chromium/)
})
test('오프라인 preview는 실제 raw-crawl-v1 JSONL 파일로 보고서 생성 (DB 접속 없음)',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cz-step4-f-'))
  try{
    fs.writeFileSync(path.join(dir,'products.jsonl'),JSON.stringify(rowObj())+'\n')
    fs.writeFileSync(path.join(dir,'summary.json'),JSON.stringify({status:'complete'}))
    const repo=fileURLToPath(new URL('..',import.meta.url))
    const cli=path.join(repo,'scripts/step4/import-crawl-jsonl.mjs')
    const output=path.join(dir,'report.json')
    const res=spawnSync(process.execPath,[cli,'--mode','preview','--input',path.join(dir,'products.jsonl'),'--output',output],{
      cwd:repo,encoding:'utf8',env:{...process.env,GOOGLE_CLOUD_PROJECT:'unset',FIREBASE_CLIENT_EMAIL:'',FIREBASE_PRIVATE_KEY:''},timeout:30000})
    assert.equal(res.status,0,`STDERR: ${res.stderr}\nSTDOUT: ${res.stdout}`)
    const report=JSON.parse(fs.readFileSync(output,'utf8'))
    assert.equal(report.rows,1);assert.equal(report.counts.ready,1);assert.equal(report.sourceStatus,'complete')
  }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
test('추천 후보 상태는 같아도 자동추천 허용 플래그가 바뀌면 review',()=>{
  const data={url:'https://prod.danawa.com/info/?pcode=12345678',catalogScreening:{status:'candidate',autoRecommendationCandidate:false}}
  assert.equal(compareRow(parse(),index('Vga',[{id:'old',data}]),pipeline).action,'review')
})
