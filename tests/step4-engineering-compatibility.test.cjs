/** node tests/step4-engineering-compatibility.test.cjs */
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const {test} = require('node:test')
let ts
try { ts = require('typescript') } catch { ts = require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript') }
const filename = path.join(__dirname, '../lib/engineering-compatibility.ts')
const source = fs.readFileSync(filename,'utf8')
const compiled = ts.transpileModule(source, {fileName: filename, reportDiagnostics: true,
  compilerOptions: {module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}})
assert.equal((compiled.diagnostics || []).filter(d=>d.category===ts.DiagnosticCategory.Error).length, 0)
const moduleObject = {exports: {}}
new Function('module','exports','require',compiled.outputText)(moduleObject,moduleObject.exports,()=>{throw new Error('unexpected runtime import')})
const {checkEngineeringCompatibility} = moduleObject.exports
const screening = (status='candidate') => ({status, autoRecommendationCandidate:status==='candidate', reasons:[]})
const part = (s, status='candidate') => ({id:'id',name:'제품',price:10000,specsData:s,catalogScreening:screening(status)})
const base = () => ({
  cpu: part({socket:'AM5',ddr:'DDR5',hasIntegratedGpu:false}),
  mb: part({socket:'AM5',ddr:'DDR5',formFactor:'MATX',m2Slots:2,memorySlots:4,maxMemoryGb:128}),
  memory: part({ddr:'DDR5',capacityGb:32,moduleCount:2}),
  vga: part({gpuLengthMm:275,gpuRecommendedPsuW:650,powerConnectors:['8핀 x2']}),
  ssd: part({interfaceType:'M.2 (2280)',capacityGb:1024}),
  power: part({psuWatt:750,psuFormFactor:'ATX',psuLengthMm:150}),
  case: part({supportedMotherboards:['MATX','ITX'],caseSize:'미니타워',maxGpuLengthMm:310,maxCoolerHeightMm:165,
    maxPsuLengthMm:200,supportedPsuFormFactors:['ATX']}),
  cooler: part({sockets:['AM5'],coolerType:'air',coolerHeightMm:154}),
})
const result = x => checkEngineeringCompatibility(x)
const by = (r,id) => r.checks.find(c=>c.id === id)
test('정상처럼 보이는 8부품도 SSD 포트·GPU 보조전원·두께 미검증이면 pass가 아님',()=>{
 const r=result(base()); assert.equal(r.status,'unverified'); assert.equal(r.autoRecommendable,false)
 assert.equal(by(r,'gpu-case-length').status,'pass')
 assert.equal(by(r,'gpu-psu-connectors').status,'unverified')
 assert.equal(by(r,'gpu-case-thickness').status,'unverified')
 assert.equal(by(r,'ssd-mb-interface').status,'unverified')
})
test('CPU 소켓 불일치는 fail',()=>{const b=base();b.cpu.specsData.socket='AM4';assert.equal(by(result(b),'cpu-mb-socket').status,'fail')})
test('AM3와 AM3+는 절대 같은 소켓이 아님',()=>{const b=base();b.cpu.specsData.socket='AM3+';b.mb.specsData.socket='AM3';assert.equal(by(result(b),'cpu-mb-socket').status,'fail')})
test('CPU/보드 DDR 교집합이 없으면 fail',()=>{const b=base();b.cpu.specsData.ddr='DDR4';assert.equal(by(result(b),'cpu-mb-ddr').status,'fail')})
test('RAM DDR과 보드 DDR 불일치는 fail',()=>{const b=base();b.memory.specsData.ddr='DDR4';assert.equal(by(result(b),'mb-ram-ddr').status,'fail')})
test('메모리 모듈 개수가 슬롯을 초과하면 fail',()=>{const b=base();b.memory.specsData.moduleCount=6;assert.equal(by(result(b),'ram-slots').status,'fail')})
test('메모리 용량이 보드 지원 최대보다 많으면 fail',()=>{const b=base();b.memory.specsData.capacityGb=192;assert.equal(by(result(b),'ram-capacity').status,'fail')})
test('지원되지 않는 메인보드 폼팩터는 fail (ATX->MATX 암묵적 허용 금지)',()=>{const b=base();b.mb.specsData.formFactor='ATX';assert.equal(by(result(b),'board-case-form').status,'fail')})
test('GPU 길이 초과는 fail, 동일 길이는 pass',()=>{
 const b=base();b.vga.specsData.gpuLengthMm=311;assert.equal(by(result(b),'gpu-case-length').status,'fail')
 b.vga.specsData.gpuLengthMm=310;assert.equal(by(result(b),'gpu-case-length').status,'pass')
})
test('PSU 깊이 초과는 fail',()=>{const b=base();b.power.specsData.psuLengthMm=220;assert.equal(by(result(b),'psu-case-depth').status,'fail')})
test('PSU 규격 불일치는 fail',()=>{const b=base();b.power.specsData.psuFormFactor='SFX';assert.equal(by(result(b),'psu-case-form').status,'fail')})
test('GPU 제조사 권장 파워에 미달하면 fail',()=>{const b=base();b.power.specsData.psuWatt=600;assert.equal(by(result(b),'gpu-psu-watt').status,'fail')})
test('권장 PSU 용량이 없으면 임의 계산으로 pass하지 않음',()=>{const b=base();delete b.vga.specsData.gpuRecommendedPsuW;assert.equal(by(result(b),'gpu-psu-watt').status,'unverified')})
test('CPU 쿨러 소켓 불일치는 fail',()=>{const b=base();b.cooler.specsData.sockets=['LGA1700'];assert.equal(by(result(b),'cpu-cooler-socket').status,'fail')})
test('CPU 쿨러 높이 초과는 fail',()=>{const b=base();b.cooler.specsData.coolerHeightMm=180;assert.equal(by(result(b),'cooler-case-height').status,'fail')})
test('수랭 라디에이터 크기 미지원은 fail, 공간 간섭은 미확인',()=>{
 const b=base();b.cooler.specsData={sockets:['AM5'],coolerType:'liquid',radiatorClassMm:360,radiatorLengthMm:395,radiatorThicknessMm:27};
 b.case.specsData.supportedRadiatorClassesMm=[240,280];assert.equal(by(result(b),'liquid-radiator-size').status,'fail')
 b.case.specsData.supportedRadiatorClassesMm=[240,360];const r=result(b)
 assert.equal(by(r,'liquid-radiator-size').status,'pass')
 assert.equal(by(r,'liquid-radiator-clearance').status,'unverified')
})
test('Mini-ITX 크기 요청은 미니타워만으로 충족되지 않음',()=>{
 const b=base();const r=checkEngineeringCompatibility(b,{requestedSize:'mini-itx'})
 assert.equal(by(r,'requested-size').status,'fail')
 assert.equal(by(r,'requested-mini-itx-board').status,'fail')
})
test('임의 누락 규격은 미확인이지 pass가 아님',()=>{const b=base();delete b.mb.specsData.socket;assert.equal(by(result(b),'cpu-mb-socket').status,'unverified')})
test('catalogScreening excluded 제품은 자동 추천 불가',()=>{const b=base();b.case.catalogScreening=screening('excluded');assert.equal(by(result(b),'screening-case').status,'fail')})
test('catalogScreening unverified 및 필드 없는 제품도 자동 추천 불가',()=>{
 const b=base();b.case.catalogScreening=screening('unverified');assert.equal(by(result(b),'screening-case').status,'unverified')
 delete b.case.catalogScreening;assert.equal(by(result(b),'screening-case').status,'unverified')
})
test('수동 규격 정정값이 저장된 자동 추출값보다 우선',()=>{
 const b=base();b.cpu.specsOverrides={socket:'AM4'};assert.equal(by(result(b),'cpu-mb-socket').status,'fail')
})
test('내장 GPU 명시적 탑재만 외장 GPU 누락 예외 허용',()=>{
 const b=base();delete b.vga
 b.cpu.specsData.hasIntegratedGpu=false;assert.equal(by(checkEngineeringCompatibility(b,{allowIntegratedGpu:true}),'gpu-or-igpu').status,'fail')
 b.cpu.specsData.hasIntegratedGpu=true;assert.equal(by(checkEngineeringCompatibility(b,{allowIntegratedGpu:true}),'gpu-or-igpu').status,'pass')
 assert.equal(checkEngineeringCompatibility(b,{allowIntegratedGpu:true}).status,'unverified')
})
test('SSD M.2 슬롯이 명시적으로 0개이면 fail',()=>{
 const b=base();b.mb.specsData.m2Slots=0;assert.equal(by(result(b),'ssd-mb-interface').status,'fail')
})
test('직접 Firestore SDK를 가져오지 않음',()=>{
 assert.doesNotMatch(source,/from\s+['"](?:firebase|firebase\/firestore|firebase-admin)/)
})
