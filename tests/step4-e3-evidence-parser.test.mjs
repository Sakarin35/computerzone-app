import test from 'node:test'
import assert from 'node:assert/strict'
import {loadCrawlerPipeline} from '../scripts/step4/load-crawler-normalizer.mjs'
const {extractCrawlEnrichment,normalizeCrawledPart,prepareCrawledPartUpdate,INGESTION_PIPELINE_VERSION}=loadCrawlerPipeline()
const stamp='2026-12-05T00:00:00.000Z'
const product=(specs)=>({name:'TEST PRODUCT',price:150000,specs})

test('PSU 독립 케이블 전체 목록이면 종류·개수와 전체 확인 플래그를 구조화한다',()=>{
 const out=extractCrawlEnrichment('power','정격 출력 850W\n독립 GPU 전원 케이블 전체 목록: PCIe 8핀(6+2) x2, 12V-2x6 x1')
 assert.deepEqual(out.fields.psuGpuConnectors,[{type:'PCIE_8',count:2},{type:'12V_2X6',count:1}])
 assert.equal(out.fields.psuGpuConnectorInventoryComplete,true)
 assert.match(out.evidence.psuGpuConnectors.excerpt,/독립/)
})
test('6핀과 8핀의 서로 다른 독립 케이블은 정확히 분류',()=>{
 const out=extractCrawlEnrichment('power','독립 GPU 전원 케이블 전체 목록: PCIe 6핀 1개 + PCIe 8핀 x2')
 assert.deepEqual(out.fields.psuGpuConnectors,[{type:'PCIE_6',count:1},{type:'PCIE_8',count:2}])
})
test('일반 PSU PCIe 커넥터 수는 독립 케이블로 둔갑하지 않는다',()=>{
 for (const specs of ['PCIe 8핀(6+2) 2개, 12VHPWR 1개','GPU 전원 PCIe 8핀 2개','전체 커넥터 PCIe 8핀 4개','독립 GPU 전원 케이블: PCIe 8핀 x2']) {
  const out=extractCrawlEnrichment('power',specs)
  assert.equal(out.fields.psuGpuConnectors,undefined)
  assert.equal(out.fields.psuGpuConnectorInventoryComplete,undefined)
 }
})
test('PSU 전체 목록이면서 어댑터, 무표시, 모호한 16핀이 있으면 미확인',()=>{
 for(const suffix of ['PCIe 8핀 x2, 어댑터 x1','16핀 x1','PCIe 8핀 x2, 기타 x1']){
  const out=extractCrawlEnrichment('power','독립 GPU 전원 케이블 전체 목록: '+suffix)
  assert.equal(out.fields.psuGpuConnectorInventoryComplete,undefined)
  assert.ok(out.unresolved.length)
 }
})
test('PSU 전체 목록이 중복되면 충돌을 무시하지 않는다',()=>{
 const out=extractCrawlEnrichment('power','독립 GPU 전원 케이블 전체 목록: PCIe 8핀 x1\n독립 GPU 전원 케이블 전체 목록: PCIe 8핀 x2')
 assert.equal(out.fields.psuGpuConnectors,undefined)
 assert.ok(out.unresolved.some(x=>x.includes('중복')))
})
test('메인보드 M.2 전체 개별 슬롯 목록에서 각 규격을 추출',()=>{
 const s='M.2 전체 슬롯 사양: M2_1=NVMe 2242/2260/2280; M2_2=NVMe/SATA 2242/2260/2280; 총 2개'
 const out=extractCrawlEnrichment('mb',s)
 assert.equal(out.fields.m2SlotInventoryComplete,true)
 assert.deepEqual(out.fields.m2SlotCapabilities,[
   {supportedProtocols:['NVMe'],supportedLengthsMm:[42,60,80]},
   {supportedProtocols:['NVMe','SATA'],supportedLengthsMm:[42,60,80]},
 ])
 assert.match(out.evidence.m2SlotCapabilities.excerpt,/M2_2/)
})
test('M.2 슬롯별 사양에서 번호 순서를 정상 정렬한다',()=>{
 const s='M.2 슬롯별 전체 사양: M2_2=SATA 2280; M2_1=NVMe 22110/2280; 총 2개'
 const out=extractCrawlEnrichment('mb',s)
 assert.deepEqual(out.fields.m2SlotCapabilities,[
   {supportedProtocols:['NVMe'],supportedLengthsMm:[80,110]},
   {supportedProtocols:['SATA'],supportedLengthsMm:[80]},
 ])
})
test('메인보드 일반 M.2 개수·프로토콜 전체 지원 표기를 개별 슬롯으로 가정하지 않는다',()=>{
 for(const specs of ['M.2 슬롯 2개 NVMe 지원','저장장치 M.2 2개 / NVMe ○ SATA3 ○','M2_1 NVMe 2280']) {
  const out=extractCrawlEnrichment('mb',specs)
  assert.equal(out.fields.m2SlotCapabilities,undefined)
  assert.equal(out.fields.m2SlotInventoryComplete,undefined)
 }
})
test('M.2 전체 사양이라도 슬롯 목록 누락 또는 총계 없음은 미확인',()=>{
 for(const s of [
  'M.2 전체 슬롯 사양: M2_1=NVMe 2280; 총 2개',
  'M.2 전체 슬롯 사양: M2_1=NVMe 2280; M2_2=SATA 2280',
  'M.2 전체 슬롯 사양: M2_1=NVMe 2280; M2_3=SATA 2280; 총 2개',
  'M.2 전체 슬롯 사양: M2_1=NVMe 2280; M2_1=SATA 2280; 총 2개',
  'M.2 전체 슬롯 사양: M2_1=PCIe 4.0 2280; 총 1개',
 ]) {
  const out=extractCrawlEnrichment('mb',s)
  assert.equal(out.fields.m2SlotInventoryComplete,undefined,s)
  assert.ok(out.unresolved.length,s)
 }
})
test('M.2 전체 사양에서 SATA와 NVMe를 구분하고 길이 정보 없으면 보류',()=>{
 const out=extractCrawlEnrichment('mb','M.2 전체 슬롯 사양: M2_1=NVMe/SATA; 총 1개')
 assert.equal(out.fields.m2SlotCapabilities,undefined)
})
test('새 자동 필드는 기존 정규화 결과와 함께 저장 준비되고 수동 정정값은 별도 보존',()=>{
 const input=product('독립 GPU 전원 케이블 전체 목록: PCIe 8핀 x2')
 const out=normalizeCrawledPart('power',input,{psuGpuConnectorInventoryComplete:false})
 assert.deepEqual(out.specsData.psuGpuConnectors,[{type:'PCIE_8',count:2}])
 assert.equal(out.specsData.psuGpuConnectorInventoryComplete,true)
 assert.equal(INGESTION_PIPELINE_VERSION,'step4e3-extract-v2')
 const update=prepareCrawledPartUpdate('power',input,{...input,specsOverrides:{psuGpuConnectorInventoryComplete:false}},stamp)
 assert.equal(update.action,'update')
 if(update.action==='update') assert.equal(Object.hasOwn(update.fields,'specsOverrides'),false)
})
test('크롤링 원문에서 전체 목록이 사라지면 구버전 자동값을 유지하지 않는다',()=>{
 const old=product('독립 GPU 전원 케이블 전체 목록: PCIe 8핀 x2')
 const existing={...old,...normalizeCrawledPart('power',old),specsMeta:{parserVersion:'step4e-extract-v1'}}
 const next=product('PCIe 커넥터 8핀 2개')
 const updated=prepareCrawledPartUpdate('power',next,existing,stamp)
 assert.equal(updated.action,'update')
 if(updated.action==='update'){
  assert.equal(updated.fields.specsData.psuGpuConnectors,undefined)
  assert.equal(updated.fields.specsData.psuGpuConnectorInventoryComplete,undefined)
 }
})
test('변경된 자동 추출 소스를 수동 편집한 기존 필드는 REVIEW로 보존',()=>{
 const old=product('독립 GPU 전원 케이블 전체 목록: PCIe 8핀 x2')
 const existing={...old,specsData:{psuGpuConnectors:[{type:'PCIE_8',count:5}]}}
 assert.equal(prepareCrawledPartUpdate('power',old,existing,stamp).action,'review')
})
