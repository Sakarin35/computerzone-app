/**
 * Step 3-B. Firestore 접속이 전혀 없는 오프라인 품질 검사.
 * node scripts/step3/dry-run-normalization.mjs
 * node scripts/step3/dry-run-normalization.mjs --backup backups/firestore-step3/<timestamp>
 */
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import { createRequire } from 'node:module'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { CATEGORY_TO_SLOT, CATEGORIES, REPORT_BASE, latestBackupDirectory, readAndVerifyManifest, sha256, timestampKey } from './common.mjs'
import { decodeValue } from './firestore-codec.mjs'

if (process.argv.includes('--help')) {
  console.log('node scripts/step3/dry-run-normalization.mjs [--backup 백업폴더]')
  process.exit(0)
}
let backupDir
const pos = process.argv.indexOf('--backup')
if (pos >= 0) {
  if (!process.argv[pos + 1]) throw new Error('--backup 다음에 백업 폴더 경로가 필요합니다.')
  backupDir = path.resolve(process.argv[pos + 1])
} else {
  backupDir = await latestBackupDirectory()
}
const { manifest, filePath } = await readAndVerifyManifest(backupDir)
console.log(`해시 검증된 백업 사용: ${backupDir} (${manifest.totalDocuments}개)`)

const sourcePath = path.resolve('lib/component-normalization.ts')
const source = await readFile(sourcePath, 'utf8')
const require = createRequire(import.meta.url)
const ts = require('typescript')
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } })
if (compiled.diagnostics?.some((d) => d.category === ts.DiagnosticCategory.Error)) {
  throw new Error('component-normalization.ts 변환 오류. 원본 소스를 확인하세요.')
}
const mod = { exports: {} }
new Function('module', 'exports', compiled.outputText)(mod, mod.exports)
const { normalizeComponent } = mod.exports
if (typeof normalizeComponent !== 'function') throw new Error('normalizeComponent 내보내기가 없습니다.')

// 필드별 추출률은 이들 필드가 모든 제품에 필수라는 뜻이 아님.
export const FIELDS = {
  Cpu: ['socket','ddr','cpuBrand','coreCount','threadCount','hasIntegratedGpu','cpuTdpW'],
  'M.B': ['socket','ddr','formFactor','memorySlots','maxMemoryGb','m2Slots'],
  Memory: ['ddr','capacityGb','moduleCount','speedMtS'],
  Vga: ['gpuModel','chipsetBrand','vramGb','gpuLengthMm','gpuPowerW','gpuRecommendedPsuW','powerConnectors','gpuThicknessSlots'],
  SSD: ['capacityGb','interfaceType','pcieGeneration','advertisedReadMBps','advertisedWriteMBps'],
  Power: ['psuWatt','psuFormFactor','psuLengthMm'],
  Case: ['supportedMotherboards','caseSize','maxGpuLengthMm','maxCoolerHeightMm','maxPsuLengthMm','supportedPsuFormFactors','supportedRadiatorClassesMm'],
  Cooler: ['sockets','coolerType','coolerHeightMm','radiatorClassMm','radiatorLengthMm','radiatorThicknessMm'],
}

const RANGE = {
  coreCount: [1,256], threadCount:[1,512], cpuTdpW:[1,1500], memorySlots:[1,32], maxMemoryGb:[1,4096], m2Slots:[0,32],
  capacityGb:[1,131072], moduleCount:[1,32], speedMtS:[100,25000], vramGb:[1,256], gpuThicknessSlots:[1,10],
  gpuLengthMm:[30,1000], gpuPowerW:[1,2000], gpuRecommendedPsuW:[100,4000],
  pcieGeneration:[1,7], advertisedReadMBps:[1,50000], advertisedWriteMBps:[1,50000],
  maxGpuLengthMm:[50,1500], maxCoolerHeightMm:[20,500], maxPsuLengthMm:[30,700],
  psuLengthMm:[30,700], psuWatt:[100,4000], coolerHeightMm:[10,600],
  radiatorClassMm:[120,600], radiatorLengthMm:[100,1000], radiatorThicknessMm:[5,200],
}
export function checkAnomalies(category, data, result) {
  const issues = []
  const specs = result.specs || {}
  if (typeof data.name !== 'string' || !data.name.trim()) issues.push('missing-name')
  if (typeof data.price !== 'number' || !Number.isFinite(data.price) || data.price <= 0) issues.push('invalid-price')
  if (typeof data.specs !== 'string' || !data.specs.trim()) {
    if (typeof data.description === 'string' && data.description.trim()) issues.push('using-description-fallback')
    else issues.push('missing-source-specs')
  }
  if (!result.eligibility || typeof result.eligibility.eligible !== 'boolean') issues.push('invalid-eligibility-return')
  if (result.eligibility?.type === 'unknown') issues.push('unknown-product-type')
  for (const [key, value] of Object.entries(specs)) {
    if (value === undefined) continue
    if (typeof value === 'number' && RANGE[key]) {
      const [lo, hi] = RANGE[key]
      if (!Number.isFinite(value) || value < lo || value > hi) issues.push(`suspicious-range:${key}=${value}`)
    }
  }
  if (specs.coreCount && specs.threadCount && specs.threadCount < specs.coreCount) issues.push('cpu-threads-less-than-cores')
  if (specs.gpuPowerW && specs.gpuRecommendedPsuW && specs.gpuRecommendedPsuW < specs.gpuPowerW) issues.push('gpu-recommended-psu-below-power')
  if (category === 'Case' && result.eligibility?.eligible && (!Array.isArray(specs.supportedMotherboards) || specs.supportedMotherboards.length === 0)) issues.push('case-board-support-unknown')
  if (category === 'Vga' && Array.isArray(specs.powerConnectors)) {
    for (const value of specs.powerConnectors) {
      if (typeof value !== 'string' || /\b(?:mm|HDMI|DisplayPort)\b|가로|세로|출력\s*단자/i.test(value)) issues.push('gpu-connector-contaminated')
      if (/12V2\s+x6/i.test(value)) issues.push('gpu-12v2x6-corrupted')
    }
  }
  return [...new Set(issues)]
}

const outputFlag = process.argv.indexOf("--report-dir")
if (outputFlag >= 0 && !process.argv[outputFlag + 1]) throw new Error("--report-dir 다음에 폴더 경로가 필요합니다.")
const reportDir = outputFlag >= 0 ? path.resolve(process.argv[outputFlag + 1]) : path.join(REPORT_BASE, timestampKey())
await mkdir(reportDir, { recursive: true })
const preview = fs.createWriteStream(path.join(reportDir, 'normalized-preview.jsonl'), { flags: 'wx' })
const findings = fs.createWriteStream(path.join(reportDir, 'review-items.jsonl'), { flags: 'wx' })
const stats = {
  reportFormat: 'computerzone-step3-dryrun-v1',
  executedAt: new Date().toISOString(),
  writeOperations: 0,
  backupDirectory: backupDir,
  sourceManifestSha256: sha256(JSON.stringify(manifest)),
  parserSha256: sha256(source),
  totalDocuments: 0,
  parseErrors: 0,
  totalReviewItems: 0,
  categories: {},
  notes: [
    '분석은 검증된 로컬 백업에서만 수행하며 Firestore에 접속하지 않는다.',
    '필드별 추출률은 해당 필드가 모든 모델에 필수라는 뜻이 아니다.',
    '의심 범위값/분류 불명은 검토 항목이지 자동으로 오류 판정하지 않는다.',
    '제품이 읽는 동안 갱신될 수 있어 로컬 페이지네이션 복사는 원자적 시점 스냅샷이 아니다.',
  ],
}
for (const category of CATEGORIES) {
  stats.categories[category] = {
    expectedBackupDocuments: manifest.categories[category].documents,
    documents: 0, eligible: 0, ineligible: 0,
    unknownType: 0, withOverrides: 0, withSpecsData: 0,
    fieldFoundAmongEligible: Object.fromEntries(FIELDS[category].map(f => [f, 0])),
    fieldFoundAmongAll: Object.fromEntries(FIELDS[category].map(f => [f, 0])),
    issueCounts: {},
    reviewSamples: [],
  }
}
let fatal = null
try {
  const input = readline.createInterface({ input: fs.createReadStream(filePath, { encoding: 'utf8' }), crlfDelay: Infinity })
  for await (const line of input) {
    if (!line.trim()) throw new Error('빈 JSONL 행이 있습니다.')
    let record
    try { record = JSON.parse(line) } catch { throw new Error('백업 JSONL에 JSON 구문 오류가 있습니다.') }
    const { category, productId, path: refPath, data: encoded } = record
    if (!CATEGORY_TO_SLOT[category] || typeof productId !== 'string' || !productId ||
      refPath !== `crawled_components/${category}/items/${productId}`) {
      throw new Error(`백업 문서 경로가 유효하지 않습니다: ${refPath}`)
    }
    const data = decodeValue(encoded)
    const cat = stats.categories[category]
    cat.documents++
    stats.totalDocuments++
    if (data.specsOverrides !== undefined && data.specsOverrides !== null) cat.withOverrides++
    if (data.specsData !== undefined && data.specsData !== null) cat.withSpecsData++
    let result, issues
    try {
      result = normalizeComponent(CATEGORY_TO_SLOT[category], {
        name: data.name, specs: data.specs, description: data.description,
      })
      issues = checkAnomalies(category, data, result)
    } catch (e) {
      stats.parseErrors++
      result = { eligibility: { eligible: false, type: 'parser-error', reason: String(e.message) }, specs: {} }
      issues = ['parser-exception']
    }
    if (result.eligibility?.eligible) cat.eligible++
    else cat.ineligible++
    if (result.eligibility?.type === 'unknown') cat.unknownType++
    for (const field of FIELDS[category]) {
      const v = result.specs?.[field]
      const present = v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0)
      if (present) {
        cat.fieldFoundAmongAll[field]++
        if (result.eligibility?.eligible) cat.fieldFoundAmongEligible[field]++
      }
    }
    const row = {
      category, productId, name: data.name ?? null,
      eligible: result.eligibility?.eligible ?? false,
      type: result.eligibility?.type ?? 'unknown',
      reason: result.eligibility?.reason ?? '',
      specsDataPreview: result.specs,
      issues,
    }
    preview.write(JSON.stringify(row) + '\n')
    if (issues.length) {
      stats.totalReviewItems++
      findings.write(JSON.stringify({ ...row, sourceExcerpt: String(data.specs || data.description || '').slice(0, 700) }) + '\n')
      for (const issue of issues) cat.issueCounts[issue] = (cat.issueCounts[issue] || 0) + 1
      if (cat.reviewSamples.length < 15) cat.reviewSamples.push({ productId, name: data.name ?? null, issues })
    }
  }
  for (const cat of CATEGORIES) {
    if (stats.categories[cat].documents !== stats.categories[cat].expectedBackupDocuments) {
      throw new Error(`${cat}의 백업 개수와 분석 개수가 다릅니다.`)
    }
  }
  if (stats.totalDocuments !== manifest.totalDocuments) throw new Error('전체 문서 수가 백업과 다릅니다.')
} catch (e) { fatal = e }
preview.end(); findings.end()
try {
  await Promise.all([
    new Promise((resolve, reject) => { preview.on('finish', resolve); preview.on('error', reject) }),
    new Promise((resolve, reject) => { findings.on('finish', resolve); findings.on('error', reject) }),
  ])
} catch (e) { fatal ||= e }
if (fatal) {
  console.error('dry-run 무효:', fatal)
  process.exitCode = 1
} else {
  // 보고서에는 원본 규격 원문 전체를 복사하지 않음.
  await writeFile(path.join(reportDir, 'summary.json'), JSON.stringify(stats, null, 2), { flag: 'wx' })
  const table = CATEGORIES.map(category => ({
    category, total: stats.categories[category].documents,
    eligible: stats.categories[category].eligible,
    ineligible: stats.categories[category].ineligible,
    unknown: stats.categories[category].unknownType,
    issueFlags: Object.values(stats.categories[category].issueCounts).reduce((a,b) => a+b,0),
  }))
  console.table(table)
  console.log(`총 ${stats.totalDocuments}개 / 파서 예외 ${stats.parseErrors}개 / 검토 대상 ${stats.totalReviewItems}개`)
  console.log(`품질 검사 보고서: ${reportDir}`)
  console.log('Firestore 읽기 0회 / 쓰기 0회 (로컬 백업만 분석)')
  if (stats.parseErrors) {
    console.error('파서 예외가 있습니다. 3단계 DB 쓰기 진행 금지.')
    process.exitCode = 2
  }
}
