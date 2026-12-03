/**
 * Computerzone Step 3-C — REQUIRED-FIELD COMPLETENESS AUDIT (READ-ONLY).
 *
 * Run from repository root:
 * node scripts/step3/audit-required-specs.mjs --report "reports/step3/<timestamp>"
 *
 * Reads the hash-verified local backup and a matching Step 3 dry-run report.
 * Never imports firebase-admin or connects to Firestore.
 * Does NOT infer missing hardware specifications or mark a PC build as compatible.
 */
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import { readFile, mkdir, writeFile, readdir } from 'node:fs/promises'
import { sha256, readAndVerifyManifest, REPORT_BASE, timestampKey, CATEGORIES } from './common.mjs'
import { decodeValue } from './firestore-codec.mjs'

const arg = (flag) => {
  const i = process.argv.indexOf(flag)
  if (i < 0) return null
  if (!process.argv[i + 1]) throw new Error(`${flag} 값이 없습니다.`)
  return process.argv[i + 1]
}
if (process.argv.includes('--help')) {
  console.log('node scripts/step3/audit-required-specs.mjs --report "reports/step3/<timestamp>" [--output "reports/step3/<new-folder>"]')
  process.exit(0)
}
async function latestReport() {
  const names = await readdir(REPORT_BASE, { withFileTypes: true })
  const folders = names.filter(x => x.isDirectory()).map(x => path.join(REPORT_BASE, x.name)).sort().reverse()
  for (const dir of folders) {
    if (fs.existsSync(path.join(dir,'summary.json')) && fs.existsSync(path.join(dir,'normalized-preview.jsonl'))) return dir
  }
  throw new Error('summary.json 및 normalized-preview.jsonl이 있는 보고서를 찾지 못했습니다.')
}
const report = path.resolve(arg('--report') ?? await latestReport())
const summary = JSON.parse(await readFile(path.join(report,'summary.json'), 'utf8'))
if (summary.reportFormat !== 'computerzone-step3-dryrun-v1' || summary.writeOperations !== 0 || summary.parseErrors !== 0) {
  throw new Error('정상적으로 완료된 Step3 읽기전용 dry-run 보고서가 아닙니다.')
}
const source = await readFile(path.resolve('lib/component-normalization.ts'),'utf8')
if (sha256(source) !== summary.parserSha256) throw new Error('현재 파서와 dry-run 파서가 다릅니다. dry-run을 먼저 다시 실행하세요.')
const backupDir = path.resolve(summary.backupDirectory)
const { manifest, filePath } = await readAndVerifyManifest(backupDir)
if (sha256(JSON.stringify(manifest)) !== summary.sourceManifestSha256 || manifest.totalDocuments !== summary.totalDocuments) {
  throw new Error('dry-run에 사용된 백업과 현재 백업의 무결성 정보가 다릅니다.')
}

// "이 필드를 전 제품이 반드시 가져야 한다"는 뜻이 아니다.
// 여기서 분류하는 것은 견적 검증 시 확인되지 않을 수 있는 규격이다.
const RULES = {
  Cpu: [['socket','high'],['ddr','medium'],['coreCount','medium']],
  'M.B': [['socket','high'],['ddr','high'],['formFactor','high']],
  Memory: [['ddr','high'],['capacityGb','high']],
  Vga: [['gpuLengthMm','high'],['vramGb','medium']],
  SSD: [['capacityGb','high'],['interfaceType','medium']],
  Power: [['psuWatt','high'],['psuFormFactor','high'],['psuLengthMm','medium']],
  Case: [['supportedMotherboards','high'],['caseSize','high'],['maxGpuLengthMm','medium'],['maxCoolerHeightMm','medium'],['supportedPsuFormFactors','medium']],
  Cooler: [['sockets','high'],['coolerType','high']],
}
const present = v => v !== null && v !== undefined && (!Array.isArray(v) || v.length>0) && (typeof v !== 'string' || !!v.trim())
const preview = new Map()
const previewInput = readline.createInterface({input: fs.createReadStream(path.join(report,'normalized-preview.jsonl'),{encoding:'utf8'}),crlfDelay:Infinity})
for await (const line of previewInput) {
  if (!line.trim()) throw new Error('빈 preview 행')
  const row = JSON.parse(line)
  const key = JSON.stringify([row.category,row.productId])
  if (preview.has(key)) throw new Error(`중복된 preview 항목: ${key}`)
  preview.set(key,row)
}
if (preview.size !== summary.totalDocuments) throw new Error('preview 항목 수와 요약 문서 수가 다릅니다.')

const fieldCounts = {}
const riskCounts = { high:0, medium:0 }
const categoryCounts = Object.fromEntries(CATEGORIES.map(c=>[c,{eligible:0, flaggedProducts:0, highRiskProducts:0, fieldCounts:{}}]))
const samples = {}
const findings = []
const casesWithRanges = []
let seen = 0
const catalogInput = readline.createInterface({input: fs.createReadStream(filePath,{encoding:'utf8'}),crlfDelay:Infinity})
for await (const line of catalogInput) {
  if (!line.trim()) throw new Error('빈 백업 행')
  const entry = JSON.parse(line)
  const key = JSON.stringify([entry.category,entry.productId])
  const item = preview.get(key)
  if (!item) throw new Error(`preview에 없는 백업 상품: ${key}`)
  preview.delete(key)
  seen++
  if (!item.eligible) continue
  const data = decodeValue(entry.data)
  const raw = String(data.specs || data.description || '')
  const specs = item.specsDataPreview || {}
  const category = entry.category
  categoryCounts[category].eligible++
  const gaps = []
  const add = (field, severity, why) => {
    const issue = `${category}:${field}`
    gaps.push({field,severity,why})
    fieldCounts[issue] = (fieldCounts[issue] || 0) + 1
    categoryCounts[category].fieldCounts[field] = (categoryCounts[category].fieldCounts[field] || 0) + 1
    riskCounts[severity]++
    samples[issue] ||= []
    if (samples[issue].length < 8) samples[issue].push({name:item.name,productId:entry.productId})
  }
  for (const [field,severity] of RULES[category]) {
    if (!present(specs[field])) add(field,severity,'해당 규격 미확인; 자동 호환성 PASS 불가')
  }
  if (category === 'Cooler') {
    if (specs.coolerType === 'air' && !present(specs.coolerHeightMm)) add('coolerHeightMm','high','공랭 쿨러 높이 미확인')
    if (specs.coolerType === 'liquid' && !present(specs.radiatorClassMm)) add('radiatorClassMm','high','수랭 라디에이터 규격 미확인')
  }
  if (category === 'Vga' && /전원\s*(?:포트|커넥터)\s*\d+\s*핀/i.test(raw) && !present(specs.powerConnectors)) {
    add('powerConnectors-explicit-in-source','high','원문에 명시된 GPU 보조전원 표현 미추출')
  }
  if (category === 'Case') {
    // Some hardware dimensions are conditional: 230~305 mm may vary with PSU/fans/radiator.
    const range = /(?:VGA\s*길이|CPU\s*쿨러\s*높이|파워\s*장착\s*길이)\s*\d+(?:\.\d+)?\s*[~～−–-]\s*\d+(?:\.\d+)?\s*mm/i.exec(raw)
    if (range) {
      casesWithRanges.push({name:item.name,productId:entry.productId,expression:range[0]})
      add('conditional-dimension-range','high','치수 범위는 다른 부품 장착 조건에 따라 달라질 수 있음')
    }
  }
  if (gaps.length) {
    categoryCounts[category].flaggedProducts++
    if (gaps.some(g=>g.severity==='high')) categoryCounts[category].highRiskProducts++
    // The excerpt is a short diagnostic extract, not a copy of the entire product database.
    findings.push({category,productId:entry.productId,name:item.name,gaps,
      sourceExcerpt:raw.slice(0,360).replace(/\s*\n\s*/g,' / ')})
  }
}
if (seen !== summary.totalDocuments || preview.size) throw new Error(`문서 수 불일치: ${seen}, 잔여 preview ${preview.size}`)
for (const c of CATEGORIES) {
  if (categoryCounts[c].eligible !== summary.categories[c].eligible) throw new Error(`${c}의 적격 상품 수가 요약과 일치하지 않습니다.`)
}
const out = path.resolve(arg('--output') ?? path.join(REPORT_BASE,`field-audit-${timestampKey()}`))
await mkdir(out,{recursive:true})
const result = {
  format:'computerzone-step3-required-field-audit-v1',
  sourceReport:report,sourceBackup:backupDir,totalDocuments:seen,
  eligibleDocuments:CATEGORIES.reduce((n,c)=>n+categoryCounts[c].eligible,0),
  flaggedEligibleProducts:findings.length,
  fieldGapOccurrences:riskCounts,
  categories:categoryCounts,
  fieldCounts,
  sampleProducts:samples,
  caseConditionalRanges:casesWithRanges.slice(0,60),
  notes:[
    '규격이 비었다고 제품 자체가 잘못되었다는 의미는 아닙니다.',
    '호환성을 결정하는 데 필요한 필드의 부재는 해당 검증 항목을 unverified로 처리해야 합니다.',
    '폼팩터/장착 길이 등은 제품 모델·장착 위치에 따라 달라질 수 있으며, 제조사 근거가 필요합니다.',
    '분석은 로컬 백업과 정규화 미리보기에서만 수행했습니다. Firestore 읽기/쓰기 0회.',
  ],
}
await writeFile(path.join(out,'field-audit-summary.json'),JSON.stringify(result,null,2),{flag:'wx'})
await writeFile(path.join(out,'field-audit-review.jsonl'),findings.map(x=>JSON.stringify(x)).join('\n')+'\n',{flag:'wx'})
console.log(`원본 백업 SHA-256/개수, 현재 파서 해시, ${seen}개 정규화 preview 일치 검증 완료`)
console.table(CATEGORIES.map(c=>({category:c,eligible:categoryCounts[c].eligible,
  flagged:categoryCounts[c].flaggedProducts,highRisk:categoryCounts[c].highRiskProducts})))
console.log(`검토 필요 적격 제품 ${findings.length}개 (동일 제품에 여러 누락 가능) / 조건부 치수 범위 ${casesWithRanges.length}개`)
console.log('진단 결과:',out)
console.log('Firestore 읽기 0회 / 쓰기 0회')
