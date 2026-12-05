/** 오프라인 스냅샷 감사기가 계획 요약과 후보 분류를 일관되게 읽는지 검증. */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const cp = require('node:child_process')
const file = path.join(__dirname,'../scripts/step4/audit-pass-readiness.mjs')
const cats=['Cpu','M.B','Memory','Vga','SSD','Power','Case','Cooler']
test('가상 8카테고리 계획 파일에서 필드 준비도 집계, DB 접근 없음',()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'cz4c-'))
 try {
  const catCounts=Object.fromEntries(cats.map(c=>[c,{candidate:1,unverified:0,excluded:0}]))
  const specs={
   Cpu:{socket:'AM5',ddr:'DDR5'},
   'M.B':{socket:'AM5',ddr:'DDR5',m2Slots:1,m2SlotCapabilities:[{supportedProtocols:['NVMe'],supportedLengthsMm:[80]}]},
   Memory:{ddr:'DDR5',capacityGb:32,moduleCount:2},
   Vga:{gpuLengthMm:280,gpuThicknessSlots:2.5,gpuRequiresAuxPower:true,gpuAuxConnectors:[{type:'PCIE_8',count:2}]},
   SSD:{interfaceType:'M.2 (2280)',ssdM2Protocol:'NVMe',ssdM2LengthMm:80},
   Power:{psuWatt:750,psuFormFactor:'ATX',psuGpuConnectors:[{type:'PCIE_8',count:2}]},
   Case:{supportedMotherboards:['MATX'],maxGpuLengthMm:320,maxGpuThicknessSlots:3,supportedPsuFormFactors:['ATX']},
   Cooler:{sockets:['AM5'],coolerType:'air'}
  }
  fs.writeFileSync(path.join(temp,'migration-plan-summary.json'), JSON.stringify({
    format:'computerzone-step3-migration-plan-v1',totalDocuments:8,categoryCounts:catCounts}))
  fs.writeFileSync(path.join(temp,'migration-plan.jsonl'), cats.map(c=>JSON.stringify({
    category:c,catalogScreening:{status:'candidate'},proposedFields:{specsData:specs[c]}})).join('\n'))
  const out=path.join(temp,'out.json')
  const output=cp.execFileSync(process.execPath,[file,'--plan',temp,'--output',out],{encoding:'utf8'})
  const report=JSON.parse(fs.readFileSync(out,'utf8'))
  assert.match(output,/Firestore 읽기\/쓰기\/삭제: 0회/)
  assert.equal(report.candidateTotal,8)
  assert.equal(report.bottlenecks.every(x=>x.ready===1),true)
 } finally {fs.rmSync(temp,{recursive:true,force:true})}
})
test('행 개수와 요약 불일치 시 중단',()=>{
 const temp=fs.mkdtempSync(path.join(os.tmpdir(),'cz4cbad-'))
 try {
  fs.writeFileSync(path.join(temp,'migration-plan-summary.json'),JSON.stringify({format:'computerzone-step3-migration-plan-v1',totalDocuments:8,categoryCounts:{}}))
  fs.writeFileSync(path.join(temp,'migration-plan.jsonl'),'')
  assert.throws(()=>cp.execFileSync(process.execPath,[file,'--plan',temp],{stdio:'pipe'}))
 } finally {fs.rmSync(temp,{recursive:true,force:true})}
})
