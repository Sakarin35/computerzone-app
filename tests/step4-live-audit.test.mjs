import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const TEST_DIR = path.dirname(fileURLToPath(import.meta.url))
import {execFileSync, spawnSync} from 'node:child_process'
import {createReport,addDocument,finalizeReport,CATEGORIES} from '../scripts/step4/live-pass-audit-core.mjs'
const c = {status:'candidate',autoRecommendationCandidate:true}
const report = () => createReport({source:'local-fixture',mode:'fixture',samplePerCategory:25})
const base = (specsData,extra={})=>({catalogScreening:c,specsData,...extra})
test('8개 카테고리 자동추천 후보 준비도 정상 집계',()=>{
 const r=report()
 const parts={
  Cpu:{socket:'AM5',ddr:'DDR5'},
  'M.B':{socket:'AM5',ddr:'DDR5',formFactor:'MATX',memorySlots:4,maxMemoryGb:192,m2Slots:1,m2SlotCapabilities:[{supportedProtocols:['NVMe'],supportedLengthsMm:[80]}],m2SlotInventoryComplete:true},
  Memory:{ddr:'DDR5',moduleCount:2,capacityGb:32},
  Vga:{gpuLengthMm:290,gpuThicknessSlots:2.5,gpuRecommendedPsuW:650,gpuRequiresAuxPower:true,gpuAuxConnectors:[{type:'PCIE_8',count:2}]},
  SSD:{interfaceType:'M.2',ssdM2Protocol:'NVMe',ssdM2LengthMm:80},
  Power:{psuWatt:850,psuFormFactor:'ATX',psuLengthMm:140,psuGpuConnectors:[{type:'PCIE_8',count:2}],psuGpuConnectorInventoryComplete:true},
  Case:{supportedMotherboards:['MATX'],maxGpuLengthMm:340,maxGpuThicknessSlots:3,supportedPsuFormFactors:['ATX'],maxPsuLengthMm:170,maxCoolerHeightMm:180},
  Cooler:{sockets:['AM5'],coolerType:'air',coolerHeightMm:160},
 }
 for(const category of CATEGORIES) addDocument(r,category,base(parts[category]))
 finalizeReport(r)
 assert.equal(r.inspectedDocuments,8)
 assert.equal(r.bottlenecks.every(x=>x.ready===1),true)
})
test('수동 specsOverrides가 specsData보다 우선',()=>{
 const r=report()
 addDocument(r,'Vga',base({gpuThicknessSlots:2.5},{specsOverrides:{gpuThicknessSlots:null}}))
 assert.equal(r.categories.Vga.fields.gpuThicknessSlots.missing,1)
})
test('candidate 자동추천 플래그가 false면 제외하고 원본 상태는 집계',()=>{
 const r=report()
 addDocument(r,'Cpu',{catalogScreening:{status:'candidate',autoRecommendationCandidate:false},specsData:{socket:'AM5'}})
 assert.equal(r.categories.Cpu.statuses.candidate,1)
 assert.equal(r.categories.Cpu.recommendationEligible,0)
 assert.equal(r.categories.Cpu.candidateWithoutAutoFlag,1)
 assert.equal(r.categories.Cpu.fields.socket.ready,0)
})
test('GPU 커넥터 불명확·PSU 누락·M2 정보 누락을 미준비 처리',()=>{
 const r=report()
 addDocument(r,'Vga',base({gpuRequiresAuxPower:true,gpuAuxConnectors:[{type:'PCIE_8',count:0}]}))
 addDocument(r,'Power',base({psuGpuConnectors:[{type:'PCIE_8',count:1},{type:'PCIE_8',count:1}]}))
 addDocument(r,'SSD',base({interfaceType:'M.2',ssdM2Protocol:'NVMe'}))
 assert.equal(r.categories.Vga.fields.gpuAuxRequirements.missing,1)
 assert.equal(r.categories.Power.fields.psuIndependentGpuCables.missing,1)
 assert.equal(r.categories.SSD.fields.m2ProtocolAndLength.missing,1)
})
test('명시적으로 보조전원이 불필요한 GPU는 요구 항목 준비',()=>{
 const r=report()
 addDocument(r,'Vga',base({gpuRequiresAuxPower:false}))
 assert.equal(r.categories.Vga.fields.gpuAuxRequirements.ready,1)
})
test('missing/excluded/unverified는 추천 적격 후보로 카운트하지 않음',()=>{
 const r=report()
 for (const status of ['excluded','unverified',undefined]) addDocument(r,'Case',{catalogScreening:{status}})
 assert.equal(r.categories.Case.recommendationEligible,0)
 assert.deepEqual([r.categories.Case.statuses.excluded,r.categories.Case.statuses.unverified,r.categories.Case.statuses.missing],[1,1,1])
})
test('fixture 모드에서 SDK 연결 없이 개인정보 없는 JSON 생성',()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'cz4d-'))
 try {
  const input=path.join(tmp,'fixture.json'),output=path.join(tmp,'report.json')
  fs.writeFileSync(input,JSON.stringify([{category:'Cpu',data:base({socket:'AM5',ddr:'DDR5'}, {name:'PRIVATE_NAME',id:'SECRET'})}]))
  const cli=path.join(TEST_DIR,'../scripts/step4/audit-firestore-pass-readiness.mjs')
  const stdout=execFileSync(process.execPath,[cli,'--fixture',input,'--output',output],{encoding:'utf8',cwd:path.join(TEST_DIR,'..')})
  const data=fs.readFileSync(output,'utf8')
  assert.match(stdout,/Firestore 읽기 0회/)
  assert.doesNotMatch(data,/PRIVATE_NAME|SECRET/)
  assert.equal(JSON.parse(data).inspectedDocuments,1)
 } finally {fs.rmSync(tmp,{recursive:true,force:true})}
})
test('전체 조회에는 명시적인 확인 플래그 필수',()=>{
 const cli=path.join(TEST_DIR,'../scripts/step4/audit-firestore-pass-readiness.mjs')
 const result=spawnSync(process.execPath,[cli,'--full'],{encoding:'utf8',cwd:path.join(TEST_DIR,'..')})
 assert.notEqual(result.status,0)
 assert.match(result.stderr,/--confirm-full-read FULL_SCAN/)
})
