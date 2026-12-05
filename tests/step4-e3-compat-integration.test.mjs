import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {createRequire} from 'node:module'
import {loadCrawlerPipeline} from '../scripts/step4/load-crawler-normalizer.mjs'
const require=createRequire(path.resolve('package.json'))
const ts=require('typescript')
const file=path.resolve('lib/engineering-compatibility.ts')
const transpiled=ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}})
const mod={exports:{}}
new Function('module','exports','require',transpiled.outputText)(mod,mod.exports,()=>{throw new Error('외부 모듈 호출 금지')})
const check=mod.exports.checkEngineeringCompatibility
const pipeline=loadCrawlerPipeline()
const part=s=>({id:'synthetic-test-only',specsData:s,catalogScreening:{status:'candidate',autoRecommendationCandidate:true}})
const make=()=>({
 cpu:part({socket:'AM5',ddr:'DDR5'}),
 mb:part({socket:'AM5',ddr:'DDR5',formFactor:'MATX',memorySlots:4,maxMemoryGb:128,m2Slots:2}),
 memory:part({ddr:'DDR5',capacityGb:32,moduleCount:2}),
 vga:part({gpuLengthMm:275,gpuThicknessSlots:2.5,gpuRecommendedPsuW:650,gpuRequiresAuxPower:true,gpuAuxConnectors:[{type:'PCIE_8',count:2}]}),
 ssd:part({interfaceType:'M.2 (2280)',ssdM2Protocol:'NVMe',ssdM2LengthMm:80,capacityGb:1024}),
 power:part({psuWatt:750,psuFormFactor:'ATX',psuLengthMm:150}),
 case:part({supportedMotherboards:['MATX'],maxGpuLengthMm:310,maxGpuThicknessSlots:3,maxCoolerHeightMm:165,maxPsuLengthMm:200,supportedPsuFormFactors:['ATX']}),
 cooler:part({sockets:['AM5'],coolerType:'air',coolerHeightMm:154}),
})
test('명시된 전체 케이블·슬롯 원문은 엔진에 연결되어 가상 PASS를 만든다',()=>{
 const sample=make()
 const psu=pipeline.extractCrawlEnrichment('power','독립 GPU 전원 케이블 전체 목록: PCIe 8핀 x2')
 const mb=pipeline.extractCrawlEnrichment('mb','M.2 전체 슬롯 사양: M2_1=NVMe 2280; M2_2=NVMe/SATA 2280; 총 2개')
 Object.assign(sample.power.specsData,psu.fields)
 Object.assign(sample.mb.specsData,mb.fields)
 const r=check(sample)
 assert.equal(r.status,'pass',JSON.stringify(r.unverified))
})
test('케이블 출처가 모호하면 동일 가상 견적도 승인되지 않는다',()=>{
 const sample=make()
 Object.assign(sample.power.specsData,pipeline.extractCrawlEnrichment('power','PCIe 8핀 2개').fields)
 Object.assign(sample.mb.specsData,pipeline.extractCrawlEnrichment('mb','M.2 전체 슬롯 사양: M2_1=NVMe 2280; M2_2=NVMe 2280; 총 2개').fields)
 const r=check(sample)
 assert.equal(r.status,'unverified')
 assert.equal(r.autoRecommendable,false)
})
