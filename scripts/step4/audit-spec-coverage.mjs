/**
 * 4단계: 3단계 계획 파일의 *후보 데이터 필드 커버리지*를 오프라인 집계.
 * Firestore SDK 사용/쓰기 없음. 실제 부품 조합(pass) 수로 해석하면 안 됨.
 * 실행: node scripts/step4/audit-spec-coverage.mjs --plan reports/step3/migration-plan-...
 */
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import {createHash} from 'node:crypto'

const at = process.argv.indexOf('--plan')
if (at < 0 || !process.argv[at+1] || process.argv[at+1].startsWith('--'))
  throw new Error('--plan 다음에 3단계 계획 디렉터리를 입력하세요.')
const dir = path.resolve(process.argv[at+1])
const summary = JSON.parse(fs.readFileSync(path.join(dir,'migration-plan-summary.json'),'utf8'))
if (summary.format !== 'computerzone-step3-migration-plan-v1') throw new Error('3단계 계획 요약이 아닙니다.')
const keys = {
  Cpu:['socket','ddr','hasIntegratedGpu','cpuTdpW'],
  'M.B':['socket','ddr','formFactor','memorySlots','maxMemoryGb','m2Slots'],
  Memory:['ddr','capacityGb','moduleCount'],
  Vga:['gpuLengthMm','gpuRecommendedPsuW','powerConnectors','gpuThicknessSlots'],
  SSD:['capacityGb','interfaceType','pcieGeneration'],
  Power:['psuWatt','psuFormFactor','psuLengthMm'],
  Case:['supportedMotherboards','caseSize','maxGpuLengthMm','maxCoolerHeightMm','maxPsuLengthMm','supportedPsuFormFactors','supportedRadiatorClassesMm'],
  Cooler:['sockets','coolerType','coolerHeightMm','radiatorClassMm','radiatorLengthMm','radiatorThicknessMm'],
}
const result=Object.fromEntries(Object.entries(keys).map(([category,fields])=>[category,{candidate:0,unverified:0,excluded:0,fields:Object.fromEntries(fields.map(f=>[f,0]))}]))
const hash=createHash('sha256'); const src=fs.createReadStream(path.join(dir,'migration-plan.jsonl'),{encoding:'utf8'})
let count=0
for await (const line of readline.createInterface({input:src,crlfDelay:Infinity})) {
 if(!line.trim()) throw new Error(`계획 ${count+1}행 공백`)
 const row=JSON.parse(line)
 if(!result[row.category] || !Object.hasOwn(result[row.category],row.catalogScreening?.status))
   throw new Error(`유효하지 않은 계획 행: ${count+1}`)
 count++
 result[row.category][row.catalogScreening.status]++
 if(row.catalogScreening.status !== 'candidate') continue
 const s=row.proposedFields?.specsData || {}
 for(const field of keys[row.category]){
  const v=s[field]
  if(v!==undefined && v!==null && v!=='' && (!Array.isArray(v) || v.length>0)) result[row.category].fields[field]++
 }
}
if(count !== summary.totalDocuments) throw new Error(`행 개수 ${count} != summary ${summary.totalDocuments}`)
for(const category of Object.keys(keys)){
 const source=summary.categoryCounts?.[category]
 for(const status of ['candidate','unverified','excluded']) {
  if(source?.[status] !== result[category][status]) throw new Error(`카테고리 ${category} 상태 불일치: ${status}`)
 }
}
const rows=[]
for(const [category,data] of Object.entries(result)) for(const [field,found] of Object.entries(data.fields))
  rows.push({category,field,candidate:data.candidate,found,missing:data.candidate-found,coverage:data.candidate ? (found/data.candidate*100).toFixed(1)+'%':'0%'})
console.log(`검증된 3단계 계획: ${count}개 / 총 candidate ${summary.counts.candidate}개`)
console.table(rows)
console.log('주의: 단일 제품의 필드 충족률이며, 물리적 호환 견적의 pass 비율이 아닙니다.')
console.log('현행 스키마에 없는 중요 항목: PSU 측 GPU 커넥터 종류/개수, 케이스 허용 GPU 두께/슬롯, SATA 포트 수와 M.2 전기규격·키/지원 모드, BIOS 호환성.')
console.log('Firestore 읽기 0회 / 쓰기 0회 / 삭제 0회')
