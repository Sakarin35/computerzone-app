/**
 * STEP 4-C — 3단계 마이그레이션 계획의 구조화 규격 준비도 점검 (오프라인).
 * Firebase SDK/API/자격증명 사용하지 않음. Firestore 읽기/쓰기/삭제 0회.
 * 이것은 각 제품 필드 커버리지 검사이며, 실제 견적의 PASS 보장이 아니다.
 *
 * node scripts/step4/audit-pass-readiness.mjs --plan "reports/step3/계획폴더"
 * node scripts/step4/audit-pass-readiness.mjs --plan "..." --output "reports/step4/pass-readiness.json"
 */
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'

const getArg = (name) => {
  const idx = process.argv.indexOf(name)
  return idx < 0 ? undefined : process.argv[idx + 1]
}
const planArg = getArg('--plan')
if (!planArg || planArg.startsWith('--')) {
  console.error('사용법: node scripts/step4/audit-pass-readiness.mjs --plan "3단계 계획 폴더" [--output "보고서.json"]')
  process.exit(2)
}
const planDir = path.resolve(planArg)
const planPath = path.join(planDir, 'migration-plan.jsonl')
const sumPath = path.join(planDir, 'migration-plan-summary.json')
if (!fs.existsSync(planPath) || !fs.existsSync(sumPath)) throw new Error('지정한 폴더에 migration-plan.jsonl 과 migration-plan-summary.json 이 있어야 합니다.')
const summary = JSON.parse(fs.readFileSync(sumPath, 'utf8'))
if (summary.format !== 'computerzone-step3-migration-plan-v1') throw new Error('인식할 수 없는 3단계 계획 파일 형식')

const categoryNames = ['Cpu', 'M.B', 'Memory', 'Vga', 'SSD', 'Power', 'Case', 'Cooler']
const examined = Object.fromEntries(categoryNames.map(c => [c, { candidate:0,unverified:0,excluded:0,fields:{},checks:{} }]))
const requiredFields = {
  Cpu: ['socket','ddr'],
  'M.B': ['socket','ddr','formFactor','m2Slots','m2SlotCapabilities','m2SlotInventoryComplete'],
  Memory: ['ddr','moduleCount','capacityGb'],
  Vga: ['gpuLengthMm','gpuThicknessSlots','gpuRequiresAuxPower','gpuAuxConnectors'],
  SSD: ['interfaceType','ssdM2Protocol','ssdM2LengthMm'],
  Power: ['psuWatt','psuFormFactor','psuGpuConnectors'],
  Case: ['supportedMotherboards','maxGpuLengthMm','maxGpuThicknessSlots','supportedPsuFormFactors'],
  Cooler: ['sockets','coolerType'],
}
const has = (x) => x !== null && x !== undefined && x !== '' && (!Array.isArray(x) || x.length>0)
const pos = (x) => typeof x === 'number' && Number.isFinite(x) && x>0
const connectorTypes = new Set(['PCIE_6','PCIE_8','12VHPWR','12V_2X6'])
const connectorsValid = (v) => Array.isArray(v) && v.length>0 &&
  v.every(e => e && typeof e==='object' && connectorTypes.has(e.type) && Number.isSafeInteger(e.count) && e.count>0) &&
  new Set(v.map(e=>e.type)).size===v.length
const slotValid = (v) => Array.isArray(v) && v.length>0 && v.every(x=>x &&
  Array.isArray(x.supportedProtocols) && x.supportedProtocols.length>0 &&
  x.supportedProtocols.every(p=>p==='NVMe'||p==='SATA') &&
  Array.isArray(x.supportedLengthsMm) && x.supportedLengthsMm.length>0 &&
  x.supportedLengthsMm.every(pos))
const increment = (stats, key, hit) => {stats.checks[key] ??= { present:0,missing:0 };stats.checks[key][hit?'present':'missing']++}
let total=0
const stream = fs.createReadStream(planPath,{encoding:'utf8'})
for await (const line of readline.createInterface({input:stream,crlfDelay:Infinity})) {
  if (!line.trim()) continue
  const row = JSON.parse(line)
  const stats = examined[row.category]
  const status = row.catalogScreening?.status
  if (!stats || !['candidate','unverified','excluded'].includes(status)) throw new Error(`알 수 없는 카테고리/상태: ${total+1}행`)
  total++
  stats[status]++
  if (status !== 'candidate') continue
  const field = row.proposedFields ?? {}
  const s = {...(field.specsData || {}), ...(field.specsOverrides || {})}
  for (const name of requiredFields[row.category]) {
    stats.fields[name] ??= 0
    if (has(s[name])) stats.fields[name]++
  }
  if (row.category === 'Vga') {
    increment(stats,'gpuThicknessSlots',pos(s.gpuThicknessSlots))
    increment(stats,'gpuConnectorEvidence',s.gpuRequiresAuxPower===false ||
      (s.gpuRequiresAuxPower===true && connectorsValid(s.gpuAuxConnectors)))
  }
  if (row.category === 'Case') increment(stats,'caseMaxGpuThicknessSlots',pos(s.maxGpuThicknessSlots))
  if (row.category === 'Power') increment(stats,'psuIndependentGpuCables',connectorsValid(s.psuGpuConnectors))
  if (row.category === 'M.B') increment(stats,'boardM2Capabilities',slotValid(s.m2SlotCapabilities) &&
    (typeof s.m2Slots!=='number' || s.m2Slots>0 && s.m2SlotCapabilities.length<=s.m2Slots))
  if (row.category === 'SSD') increment(stats,'ssdM2ProtocolAndLength',/M\.?2/i.test(String(s.interfaceType||'')) &&
    ['NVMe','SATA'].includes(s.ssdM2Protocol) && pos(s.ssdM2LengthMm))
}
if (total!==summary.totalDocuments) throw new Error(`행 수 불일치 ${total}/${summary.totalDocuments}: 계획 파일이 불완전합니다.`)
for (const [category, stats] of Object.entries(examined)) for (const status of ['candidate','unverified','excluded']) {
  if (stats[status]!==summary.categoryCounts?.[category]?.[status])
    throw new Error(`계획 요약과 실제 목록 불일치: ${category}/${status}`)
}
const bottlenecks = [
  {category:'Vga',check:'gpuThicknessSlots'},
  {category:'Case',check:'caseMaxGpuThicknessSlots'},
  {category:'Vga',check:'gpuConnectorEvidence'},
  {category:'Power',check:'psuIndependentGpuCables'},
  {category:'M.B',check:'boardM2Capabilities'},
  {category:'SSD',check:'ssdM2ProtocolAndLength'},
].map(({category,check}) => ({category,check,candidate:examined[category].candidate,
   ready:examined[category].checks[check]?.present||0,
   missing:examined[category].checks[check]?.missing||0}))
const report = {
  format:'computerzone-step4-pass-readiness-v1',source:'step3-migration-plan-offline',
  analyzedAt:new Date().toISOString(),documents:total,
  candidateTotal:Object.values(examined).reduce((s,v)=>s+v.candidate,0),
  categories:examined,bottlenecks,
  notes:[
    '이 보고서는 3단계 계획의 스냅샷을 분석하며, 이후 Firestore 수동 정정이나 새 제품 추가는 반영하지 않음.',
    'ready는 단일 후보의 필드 확보 건수. 실제 조합의 호환 가능성이나 PASS 수량이 아님.',
    '제품명/가격으로 규격을 자동 추정하거나 DB를 수정하지 않음.',
    '실제 견적은 Firestore 원본/가격 검증과 전체 공학적 조합 검사를 별도로 통과해야 함.',
    'Firestore 읽기 0 / 쓰기 0 / 삭제 0.',
  ]
}
const outputArg=getArg('--output')
const output=outputArg ? path.resolve(outputArg) : path.resolve('reports/step4/pass-readiness.json')
fs.mkdirSync(path.dirname(output),{recursive:true})
fs.writeFileSync(output,JSON.stringify(report,null,2),'utf8')
console.log(`계획 검증: ${total}개, candidate: ${report.candidateTotal}개`)
console.table(bottlenecks)
console.log(`결과: ${output}`)
console.log('주의: 단일 제품 준비도이지 실DB 견적 PASS 입증이 아닙니다. Firestore 읽기/쓰기/삭제: 0회.')
