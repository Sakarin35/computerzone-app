import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import {loadCrawlerPipeline} from '../scripts/step4/load-crawler-normalizer.mjs'

const {extractCrawlEnrichment,normalizeCrawledPart,prepareCrawledPartUpdate}=loadCrawlerPipeline()
const source=(specs,name='ASUS RTX 5070 12GB')=>({name,price:500000,specs,description:'제품 설명'})
const when='2026-12-05T00:00:00.000Z'

test('GPU 8핀 x1 커넥터를 요구 수량으로 추출',()=>{
 const out=extractCrawlEnrichment('vga','전원 포트 8핀 x1 / 칩셋 사양 부스트클럭 2000MHz')
 assert.equal(out.fields.gpuRequiresAuxPower,true)
 assert.deepEqual(out.fields.gpuAuxConnectors,[{type:'PCIE_8',count:1}])
})
test('구분자 없는 상품 규격에서도 다음 한글 항목과 보조전원값을 분리',()=>{
 const out=extractCrawlEnrichment('vga','전원 포트 8핀 x1 칩셋 사양 부스트클럭 2000MHz 메모리 사양 GDDR6')
 assert.deepEqual(out.fields.gpuAuxConnectors,[{type:'PCIE_8',count:1}])
})
test('GPU 8핀(6+2) x2 + 6핀 x1 분류 및 합산',()=>{
 const out=extractCrawlEnrichment('vga','전원 포트 8핀(6+2) x2 + 6핀 x1 / 제품 외형')
 assert.deepEqual(out.fields.gpuAuxConnectors,[{type:'PCIE_8',count:2},{type:'PCIE_6',count:1}])
})
test('GPU 16핀(12V2x6)과 12VHPWR은 자동 동등 취급하지 않음',()=>{
 const a=extractCrawlEnrichment('vga','전원 포트 16핀(12V2x6) x1 / 사양')
 const b=extractCrawlEnrichment('vga','전원 포트 16핀(12VHPWR) x1 / 사양')
 assert.deepEqual(a.fields.gpuAuxConnectors,[{type:'12V_2X6',count:1}])
 assert.deepEqual(b.fields.gpuAuxConnectors,[{type:'12VHPWR',count:1}])
})
test('GPU 16핀의 버전 및 개수가 불분명하면 추출하지 않음',()=>{
 for(const s of ['전원 포트 16핀 x1','전원 포트 8핀','전원 포트 8핀 x1 + 어댑터 1개']){
  const out=extractCrawlEnrichment('vga',s)
  assert.equal(out.fields.gpuAuxConnectors,undefined)
  assert.ok(out.unresolved.length)
 }
})
test('GPU 보조전원 불필요가 명시되었으면 false, 재고 목록은 만들지 않음',()=>{
 const out=extractCrawlEnrichment('vga','전원 포트 없음 / 그래픽 출력')
 assert.equal(out.fields.gpuRequiresAuxPower,false)
 assert.equal(out.fields.gpuAuxConnectors,undefined)
})
test('GPU 두께는 슬롯 단위 명시가 있을 때만 추출',()=>{
 assert.equal(extractCrawlEnrichment('vga','GPU 두께 2.5 슬롯 / 가로(길이) 290mm').fields.gpuThicknessSlots,2.5)
 assert.equal(extractCrawlEnrichment('vga','PCI 슬롯 3개 / 두께 45mm').fields.gpuThicknessSlots,undefined)
})
test('케이스는 명시적인 GPU 허용 두께만 추출',()=>{
 assert.equal(extractCrawlEnrichment('case','GPU 최대 두께 3.5 슬롯 / PCI 슬롯 7개').fields.maxGpuThicknessSlots,3.5)
 assert.equal(extractCrawlEnrichment('case','PCI 슬롯(수평) 7개').fields.maxGpuThicknessSlots,undefined)
 assert.equal(extractCrawlEnrichment('case','GPU 두께 3.5슬롯').fields.maxGpuThicknessSlots,undefined)
})
test('명시된 M.2 2280 NVMe만 프로토콜+길이로 추출',()=>{
 const o=extractCrawlEnrichment('ssd','제품분류 내장형SSD 폼팩터 M.2 (2280) / 인터페이스 PCIe 4.0 x4 NVMe / 용량 1TB')
 assert.equal(o.fields.ssdM2Protocol,'NVMe')
 assert.equal(o.fields.ssdM2LengthMm,80)
})
test('구분자 없는 M.2 SSD 인터페이스에서 다음 용량 라벨과 분리',()=>{
 const o=extractCrawlEnrichment('ssd','폼팩터 M.2 (2280) 인터페이스 PCIe 4.0x4 NVMe 용량 1TB 낸드 구조 TLC')
 assert.equal(o.fields.ssdM2Protocol,'NVMe')
 assert.equal(o.fields.ssdM2LengthMm,80)
})
test('M.2 SATA의 프로토콜을 구분하며 NVMe라고 추정하지 않음',()=>{
 const o=extractCrawlEnrichment('ssd','폼팩터 M.2 (2242) / 인터페이스 SATA3 (6Gb/s) / 용량 512GB')
 assert.equal(o.fields.ssdM2Protocol,'SATA')
 assert.equal(o.fields.ssdM2LengthMm,42)
})
test('M.2 PCIe만 있는 경우 NVMe 확정 금지, 2.5형 SATA는 M2 생성 금지',()=>{
 const a=extractCrawlEnrichment('ssd','폼팩터 M.2 (2280) / 인터페이스 PCIe 4.0x4 / 용량 1TB')
 const b=extractCrawlEnrichment('ssd','폼팩터 6.4cm(2.5형) / 인터페이스 SATA3 / 용량 1TB')
 assert.equal(a.fields.ssdM2Protocol,undefined)
 assert.equal(b.fields.ssdM2Protocol,undefined)
})
test('PSU PCIe 핀 수로 독립 케이블 수 및 전체 재고 완결 여부 추정 금지',()=>{
 const o=extractCrawlEnrichment('power','PCIe 8핀(6+2) 2개 SATA 5개')
 assert.equal(o.fields.psuGpuConnectors,undefined)
 assert.equal(o.fields.psuGpuConnectorInventoryComplete,undefined)
})
test('메인보드 M.2 슬롯 수와 NVMe 표기로 전체 슬롯 사양 생성 금지',()=>{
 const o=extractCrawlEnrichment('mb','저장장치 M.2 2개 / NVMe ○ SATA3 ○')
 assert.equal(o.fields.m2SlotCapabilities,undefined)
 assert.equal(o.fields.m2SlotInventoryComplete,undefined)
})
test('기존 3단계 파서와 같은 입력을 사용하고 추가 규격만 합친다',()=>{
 const o=normalizeCrawledPart('vga',source('전원 포트 8핀 x1 / 제품 외형 GPU 두께 2.5슬롯'))
 assert.equal(o.specsData.gpuRequiresAuxPower,true)
 assert.deepEqual(o.specsData.gpuAuxConnectors,[{type:'PCIE_8',count:1}])
 assert.equal(o.catalogScreening.autoRecommendationCandidate,false) // mandatory GPU specs missing
 assert.ok(o.specsEvidence.gpuAuxConnectors.excerpt.includes('8핀'))
})
test('새 크롤링이 시작되면 구조화 필드를 일괄 재생성하고 과거 자동값을 유지하지 않는다',()=>{
 const old=source('전원 포트 8핀 x1 / 제품 외형 GPU 두께 2.5 슬롯')
 const current={...old,...normalizeCrawledPart('vga',old),specsMeta:{parserVersion:'some-legacy-hash'}}
 const next=source('전원 포트 8핀 x1 / 다른 정보')
 const result=prepareCrawledPartUpdate('vga',next,current,when)
 assert.equal(result.action,'update')
 if(result.action==='update') assert.equal(result.fields.specsData.gpuThicknessSlots,undefined)
})
test('Firestore 저장 규격에는 undefined 값이 남지 않음',()=>{
 const output=normalizeCrawledPart('vga',source('전원 포트 8핀 x1 / GPU 두께 2.5 슬롯'))
 assert.equal(Object.values(output.specsData).some(v=>v===undefined),false)
})
test('동일 수집 내용 및 파서라면 쓰기를 생략한다',()=>{
 const raw=source('전원 포트 8핀 x1 / 나머지')
 const current={...raw,...normalizeCrawledPart('vga',raw),specsMeta:{parserVersion:'step4e3-extract-v2'}}
 const result=prepareCrawledPartUpdate('vga',raw,current,when)
 assert.equal(result.action,'unchanged')
})
test('원본과 다른 기존 specsData 수정값은 자동 삭제하지 않고 검토 대상으로 분류',()=>{
 const raw=source('전원 포트 8핀 x1 / 제품 외형')
 const current={...raw,specsData:{gpuThicknessSlots:4}}
 const out=prepareCrawledPartUpdate('vga',source('전원 포트 8핀 x2 / 제품 외형'),current,when)
 assert.equal(out.action,'review')
})
test('수동 정정 규격은 1차 적격성 재계산에서 우선 적용하되 자동 필드에는 섞이지 않음',()=>{
 const raw=source('칩셋 제조사 NVIDIA / 전원 포트 8핀 x1')
 const verified={gpuLengthMm:300,vramGb:12,chipsetBrand:'NVIDIA',gpuRecommendedPsuW:650}
 const current={...raw,specsOverrides:verified}
 const out=prepareCrawledPartUpdate('vga',raw,current,when)
 assert.equal(out.action,'update')
 if(out.action==='update'){
  assert.equal(out.fields.catalogScreening.status,'candidate')
  assert.equal(out.fields.specsData.gpuLengthMm,undefined)
 }
})
test('신규 필드 업데이트는 specsOverrides나 원본 품질 필드를 절대 덮어쓰지 않는다',()=>{
 const raw=source('전원 포트 8핀 x1 / 제품 외형')
 const current={...raw,specsOverrides:{gpuThicknessSlots:2.25},anotherCustom:'keep'}
 const out=prepareCrawledPartUpdate('vga',raw,current,when)
 assert.equal(out.action,'update')
 if(out.action==='update'){
  assert.equal(Object.prototype.hasOwnProperty.call(out.fields,'specsOverrides'),false)
  assert.equal(Object.prototype.hasOwnProperty.call(out.fields,'anotherCustom'),false)
 }
})
test('가격·원본 규격이 없으면 과거 정보를 훼손하지 않고 검토',()=>{
 const raw=source('전원 포트 8핀 x1')
 assert.equal(prepareCrawledPartUpdate('vga',{...raw,price:0},null,when).action,'review')
 assert.equal(prepareCrawledPartUpdate('vga',{...raw,specs:''},null,when).action,'review')
})
test('정규화 패키지에는 Firestore 쓰기/삭제 함수가 없다',()=>{
 const files=['lib/crawler-spec-enrichment.ts','lib/crawler-normalization-pipeline.ts',
   'scripts/step4/preview-crawler-enrichment.mjs']
 for(const f of files){
  const text=fs.readFileSync(path.resolve(f),'utf8')
  assert.doesNotMatch(text,/(?:\b(?:setDoc|updateDoc|deleteDoc|writeBatch)\s*\(|\.commit\(|\brunTransaction\s*\()/)
 }
})

test('읽기 전용 CLI는 잘못된 fixture 구조를 거부하고 DB에 접근하지 않음',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'cz-e-test-'))
 try{
  const fixture=path.join(dir,'bad.json');fs.writeFileSync(fixture,JSON.stringify([{category:'NO',data:{}}]))
  const result=spawnSync(process.execPath,['scripts/step4/preview-crawler-enrichment.mjs','--fixture',fixture,'--output',path.join(dir,'o.json')],{cwd:process.cwd(),encoding:'utf8'})
  assert.notEqual(result.status,0)
  assert.match(result.stderr,/알 수 없는 카테고리/)
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
})
