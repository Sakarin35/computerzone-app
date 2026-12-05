/** 4-C: 명시적으로 확보한 규격만으로 최종 PASS가 가능한지 확인. Firestore/네트워크 없음. */
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { test } = require('node:test')
let ts
try { ts = require('typescript') } catch { ts = require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript') }
const filename = path.join(__dirname, '../lib/engineering-compatibility.ts')
const source = fs.readFileSync(filename, 'utf8')
const compiled = ts.transpileModule(source, { fileName: filename, reportDiagnostics: true,
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } })
assert.equal((compiled.diagnostics || []).filter(d=>d.category===ts.DiagnosticCategory.Error).length,0)
const moduleObject = { exports: {} }
new Function('module', 'exports', 'require', compiled.outputText)(moduleObject, moduleObject.exports,
  () => { throw new Error('타입 외 런타임 의존성 금지') })
const { checkEngineeringCompatibility: check } = moduleObject.exports
const part = (s) => ({ id: 'sample', name: '테스트용 제품', price: 100000, specsData: s,
  catalogScreening: {status:'candidate', autoRecommendationCandidate: true} })
const base = () => ({
  cpu: part({ socket:'AM5', ddr:'DDR5' }),
  mb: part({ socket:'AM5', ddr:'DDR5', formFactor:'MATX', memorySlots:4, maxMemoryGb:128,
    m2Slots:2, m2SlotCapabilities:[
      {supportedProtocols:['NVMe'],supportedLengthsMm:[80,110]},
      {supportedProtocols:['NVMe','SATA'],supportedLengthsMm:[42,60,80]}], m2SlotInventoryComplete:true }),
  memory: part({ddr:'DDR5',capacityGb:32,moduleCount:2}),
  vga: part({gpuLengthMm:275, gpuThicknessSlots:2.5,gpuRecommendedPsuW:650,
    gpuRequiresAuxPower:true, gpuAuxConnectors:[{type:'PCIE_8',count:2}]}),
  ssd: part({interfaceType:'M.2 (2280)',ssdM2Protocol:'NVMe',ssdM2LengthMm:80,capacityGb:1024}),
  power: part({psuWatt:750,psuFormFactor:'ATX',psuLengthMm:150,
    psuGpuConnectors:[{type:'PCIE_8',count:2}],psuGpuConnectorInventoryComplete:true}),
  case: part({supportedMotherboards:['MATX','ITX'],maxGpuLengthMm:310, maxGpuThicknessSlots:3,
    maxCoolerHeightMm:165, maxPsuLengthMm:200, supportedPsuFormFactors:['ATX']}),
  cooler: part({sockets:['AM5'],coolerType:'air',coolerHeightMm:154}),
})
const by = (r,id) => r.checks.find(x=>x.id===id)

test('모든 필수 사실이 명시된 가상 정상 견적은 pass (실DB 결과 아님)',()=>{
 const r=check(base())
 assert.equal(r.status,'pass'); assert.equal(r.autoRecommendable,true)
 assert.equal(by(r,'gpu-case-thickness').status,'pass')
 assert.equal(by(r,'gpu-psu-connectors').status,'pass')
 assert.equal(by(r,'ssd-mb-interface').status,'pass')
})
test('GPU 두께 실제 허용치를 초과하면 fail',()=>{const b=base();b.case.specsData.maxGpuThicknessSlots=2
 assert.equal(by(check(b),'gpu-case-thickness').status,'fail')})
test('GPU 두께 한계가 누락되면 unverified, 전체 PASS 불가',()=>{const b=base();delete b.case.specsData.maxGpuThicknessSlots
 const r=check(b); assert.equal(r.status,'unverified');assert.equal(by(r,'gpu-case-thickness').status,'unverified')})
test('PSU 보조전원 케이블 수 부족은 fail',()=>{const b=base();b.power.specsData.psuGpuConnectors[0].count=1
 assert.equal(by(check(b),'gpu-psu-connectors').status,'fail')})
test('케이블 타입 PCIE8 vs PCIE6 불일치도 fail',()=>{const b=base();b.power.specsData.psuGpuConnectors=[{type:'PCIE_6',count:2}]
 assert.equal(by(check(b),'gpu-psu-connectors').status,'fail')})
test('12VHPWR과 12V-2x6을 자동 동급 또는 확정 비호환으로 추정하지 않음',()=>{const b=base();b.vga.specsData.gpuAuxConnectors=[{type:'12V_2X6',count:1}];b.power.specsData.psuGpuConnectors=[{type:'12VHPWR',count:1}]
 assert.equal(by(check(b),'gpu-psu-connectors').status,'unverified')})
test('GPU 보조전원 미확인, 잘못된 공급 수량, 레거시 원문만으로는 승인하지 않음',()=>{
 const b=base();delete b.vga.specsData.gpuRequiresAuxPower
 assert.equal(by(check(b),'gpu-psu-connectors').status,'unverified')
 b.vga.specsData.gpuRequiresAuxPower=true;b.power.specsData.psuGpuConnectors=[{type:'PCIE_8',count:1.5}]
 assert.equal(by(check(b),'gpu-psu-connectors').status,'unverified')
 delete b.vga.specsData.gpuAuxConnectors;b.power.specsData.psuGpuConnectors=[{type:'PCIE_8',count:2}];b.vga.specsData.powerConnectors=['8핀 x2']
 assert.equal(by(check(b),'gpu-psu-connectors').status,'unverified')
})
test('PSU 케이블 목록이 불완전하면 부족해 보여도 확정 fail 아님',()=>{
 const b=base();b.power.specsData.psuGpuConnectorInventoryComplete=false;
 b.power.specsData.psuGpuConnectors=[{type:'PCIE_8',count:1}]
 assert.equal(by(check(b),'gpu-psu-connectors').status,'unverified')
})
test('명시적으로 외부 보조전원 불필요한 GPU는 해당 검사 pass',()=>{const b=base();b.vga.specsData.gpuRequiresAuxPower=false;delete b.vga.specsData.gpuAuxConnectors
 assert.equal(by(check(b),'gpu-psu-connectors').status,'pass')})
test('GPU 보조전원 불필요 flag와 요구목록이 모순되면 unverified',()=>{
 const b=base();b.vga.specsData.gpuRequiresAuxPower=false
 assert.equal(by(check(b),'gpu-psu-connectors').status,'unverified')
})
test('M.2 NVMe/SATA 프로토콜 불일치 및 슬롯 정보 완결 시 fail',()=>{const b=base();b.mb.specsData.m2SlotCapabilities=[
 {supportedProtocols:['SATA'],supportedLengthsMm:[80]}, {supportedProtocols:['SATA'],supportedLengthsMm:[80]}]
 assert.equal(by(check(b),'ssd-mb-interface').status,'fail')})
test('전체 슬롯 정보가 불완전하면 불일치여도 fail 확정하지 않음',()=>{const b=base();b.mb.specsData.m2SlotInventoryComplete=false;
 b.mb.specsData.m2SlotCapabilities=[{supportedProtocols:['SATA'],supportedLengthsMm:[80]}]
 assert.equal(by(check(b),'ssd-mb-interface').status,'unverified')})
test('M.2 길이 지원이 다르면 검증된 전체 슬롯 기준 fail',()=>{const b=base();b.ssd.specsData.ssdM2LengthMm=42
 b.mb.specsData.m2SlotCapabilities=[{supportedProtocols:['NVMe'],supportedLengthsMm:[80]},{supportedProtocols:['NVMe'],supportedLengthsMm:[80]}]
 assert.equal(by(check(b),'ssd-mb-interface').status,'fail')})
test('M.2 전기 프로토콜이 없으면 외형만으로는 unverified',()=>{const b=base();delete b.ssd.specsData.ssdM2Protocol
 assert.equal(by(check(b),'ssd-mb-interface').status,'unverified')})
test('specsOverrides가 specsData를 덮어쓰는 기존 정책 유지',()=>{
 const b=base();b.case.specsOverrides={maxGpuThicknessSlots:2}
 assert.equal(by(check(b),'gpu-case-thickness').status,'fail')
})
test('SATA 2.5인치는 현재 요구되는 전원/데이터선/베이 확인 전까지 unverified',()=>{
 const b=base();b.ssd.specsData={interfaceType:'2.5인치 SATA',capacityGb:1024}
 assert.equal(by(check(b),'ssd-mb-interface').status,'unverified')
})
test('실DB 쓰기/모델명 기반 임의판정이 추가되지 않음',()=>{
 assert.doesNotMatch(source,/firebase\/firestore|firebase-admin|updateDoc\(|setDoc\(|deleteDoc\(/)
})
