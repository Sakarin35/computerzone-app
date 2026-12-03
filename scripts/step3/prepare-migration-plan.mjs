/**
 * Step 3-D: Firestore 쓰기 이전의 오프라인 저장 계획 생성.
 * Firestore SDK/import 없음. 실제 DB 접근/수정/삭제 불가능.
 *
 * node scripts/step3/prepare-migration-plan.mjs --report "reports/step3/<dry-run>"
 *
 * Input: 원본 백업(catalog.jsonl/manifest.json) + matching dry-run summary/preview
 * Output: migration-plan.jsonl + migration-plan-summary.json
 *
 * `candidate` is NOT a successful compatibility verification. It only means
 * the source record has passed conservative data-field gates; the full build
 * must independently pass Step 4 verification prior to final recommendation.
 */
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import { createRequire } from 'node:module'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { readAndVerifyManifest, sha256, REPORT_BASE, timestampKey, CATEGORIES, CATEGORY_TO_SLOT } from './common.mjs'
import { decodeValue } from './firestore-codec.mjs'

function getArg(flag) {
  const idx = process.argv.indexOf(flag)
  if (idx < 0) return null
  if (!process.argv[idx + 1]) throw new Error(`${flag} 다음에 값이 필요합니다.`)
  return process.argv[idx + 1]
}
if (process.argv.includes('--help')) {
  console.log('node scripts/step3/prepare-migration-plan.mjs --report "reports/step3/<timestamp>" [--output "reports/step3/<new-output>"]')
  process.exit(0)
}
const reportArg = getArg('--report')
if (!reportArg) throw new Error('--report에는 최신 dry-run 보고서 폴더를 입력해야 합니다.')
const reportPath = path.resolve(reportArg)
const summary = JSON.parse(await readFile(path.join(reportPath,'summary.json'),'utf8'))
if (summary.reportFormat !== 'computerzone-step3-dryrun-v1' || summary.writeOperations !== 0 || summary.parseErrors !== 0) {
  throw new Error('성공한 읽기 전용 dry-run 보고서가 아닙니다.')
}
const backupPath = path.resolve(summary.backupDirectory)
const { manifest, filePath } = await readAndVerifyManifest(backupPath)
if (sha256(JSON.stringify(manifest)) !== summary.sourceManifestSha256 || manifest.totalDocuments !== summary.totalDocuments) {
  throw new Error('백업 manifest가 dry-run 결과와 일치하지 않습니다.')
}
const parserSource = await readFile(path.resolve('lib/component-normalization.ts'),'utf8')
if (sha256(parserSource) !== summary.parserSha256) {
  throw new Error('파서가 마지막 dry-run 이후 변경됐습니다. 먼저 dry-run을 다시 실행하세요.')
}
const screeningSource = await readFile(path.resolve('lib/step3-candidate-screening.ts'),'utf8')
const require = createRequire(import.meta.url)
const ts = require('typescript')
function transpileModule(source, filename) {
  const result = ts.transpileModule(source, {fileName:filename, reportDiagnostics:true,
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}})
  if (result.diagnostics?.some(d=>d.category===ts.DiagnosticCategory.Error)) throw new Error(`${filename} 변환 실패`)
  const mod = {exports:{}}
  new Function('module','exports',result.outputText)(mod,mod.exports)
  return mod.exports
}
const { normalizeComponent } = transpileModule(parserSource, 'component-normalization.ts')
const { assessAutoRecommendationCandidate } = transpileModule(screeningSource, 'step3-candidate-screening.ts')
if (typeof normalizeComponent!=='function' || typeof assessAutoRecommendationCandidate!=='function') throw new Error('정규화/품질 선별 함수가 없습니다.')

const previewMap = new Map()
let previewLineCount=0
for await (const line of readline.createInterface({input:fs.createReadStream(path.join(reportPath,'normalized-preview.jsonl'),{encoding:'utf8'}),crlfDelay:Infinity})) {
  if (!line.trim()) throw new Error('preview JSONL에 빈 행이 있습니다.')
  const row = JSON.parse(line)
  const key = JSON.stringify([row.category,row.productId])
  if (previewMap.has(key)) throw new Error('중복 preview: '+key)
  previewMap.set(key,row)
  previewLineCount++
}
if (previewLineCount !== manifest.totalDocuments) throw new Error('preview 문서 개수 불일치')

const outputDir = path.resolve(getArg('--output') ?? path.join(REPORT_BASE,`migration-plan-${timestampKey()}`))
await mkdir(outputDir, {recursive:true})
const destPath = path.join(outputDir,'migration-plan.jsonl')
const dest = fs.createWriteStream(destPath, {flags:'wx'})
const executedAt = new Date().toISOString()
const counts = {candidate:0,unverified:0,excluded:0}
const categoryCounts = Object.fromEntries(CATEGORIES.map(c=>[c,{candidate:0,unverified:0,excluded:0}]))
const reasonCounts = {}
let count=0, withExistingOverrides=0, withExistingSpecsData=0, errors=0
let outputError=null
try {
 for await (const line of readline.createInterface({input:fs.createReadStream(filePath,{encoding:'utf8'}),crlfDelay:Infinity})) {
  if (!line.trim()) throw new Error('백업에 빈 행이 있습니다.')
  const {category, productId, path:docPath, data:encoded}=JSON.parse(line)
  if (!CATEGORY_TO_SLOT[category] || !productId || docPath !== `crawled_components/${category}/items/${productId}`) throw new Error('유효하지 않은 문서 경로: '+docPath)
  const key=JSON.stringify([category,productId])
  const preview=previewMap.get(key)
  if (!preview) throw new Error('누락된 preview: '+key)
  previewMap.delete(key)
  const data=decodeValue(encoded)
  const item={name:data.name,specs:data.specs,description:data.description}
  const actual=normalizeComponent(CATEGORY_TO_SLOT[category],item)
  if (preview.eligible!==actual.eligibility.eligible || preview.type!==actual.eligibility.type ||
    JSON.stringify(preview.specsDataPreview)!==JSON.stringify(actual.specs)) {
    throw new Error('dry-run 결과와 재정규화 결과가 다릅니다: '+docPath)
  }
  if (data.specsOverrides != null) withExistingOverrides++
  if (data.specsData != null) withExistingSpecsData++
  const screen=assessAutoRecommendationCandidate(CATEGORY_TO_SLOT[category],item,actual)
  if (typeof data.name !== 'string' || !data.name.trim() ||
      typeof data.price !== 'number' || !Number.isFinite(data.price) || data.price<=0 ||
      typeof data.specs !== 'string' || !data.specs.trim()) {
    if (screen.status==='candidate') {
      screen.status='unverified'; screen.autoRecommendationCandidate=false
    }
    screen.reasons.push('unverified:source-name-price-or-specs')
  }
  counts[screen.status]++
  categoryCounts[category][screen.status]++
  for (const reason of screen.reasons) reasonCounts[reason]=(reasonCounts[reason]||0)+1
  const row={
    category, productId, docPath,
    sourceSpecsSha256:sha256(String(data.specs || '')),
    proposedFields:{
      specsData:actual.specs,
      specsMeta:{schemaVersion:1,parserVersion:sha256(parserSource),source:'original-specs',extractedAt:executedAt},
    },
    // 별도 검토 계획; 이 필드는 아직 Firestore에 쓰이지 않음.
    catalogScreening:{status:screen.status,autoRecommendationCandidate:screen.autoRecommendationCandidate,reasons:screen.reasons},
    hadExistingSpecsData:data.specsData!=null,
    hadExistingSpecsOverrides:data.specsOverrides!=null,
  }
  if (!dest.write(JSON.stringify(row)+'\n')) await new Promise(resolve=>dest.once('drain',resolve))
  count++
 }
 if (previewMap.size!==0 || count!==manifest.totalDocuments) throw new Error('계획 생성 중 문서 수 불일치')
} catch(e) {outputError=e}
dest.end()
await new Promise((resolve,reject)=>{dest.on('finish',resolve);dest.on('error',reject)}).catch(e=>{outputError ||= e})
if (outputError) {
 console.error('마이그레이션 계획 무효:',outputError)
 process.exitCode=1
} else {
 const report={format:'computerzone-step3-migration-plan-v1',
   createdAt:executedAt, sourceReport:reportPath, sourceBackup:backupPath,
   backupSha256:manifest.sha256, parserSha256:sha256(parserSource),
   screeningSha256:sha256(screeningSource),
   totalDocuments:count, counts, categoryCounts, reasonCounts,
   withExistingOverrides, withExistingSpecsData,
   databaseReadOperations:0, databaseWriteOperations:0, deleteOperations:0,
   warnings:[
     '이 파일은 저장 예정값의 오프라인 계획이며 Firestore 쓰기/삭제를 수행하지 않습니다.',
     'candidate는 조립 호환성 pass가 아닙니다. 실제 견적 8부품 통합 검증이 필요합니다.',
     '원본 specs와 수동 specsOverrides는 변경하거나 덮어쓰지 않습니다.',
     '후속 쓰기 전에 최신 DB 재조회/원본 해시 일치/관리형 백업/롤백 시험이 필수입니다.',
   ]}
 await writeFile(path.join(outputDir,'migration-plan-summary.json'),JSON.stringify(report,null,2),{flag:'wx'})
 console.table(CATEGORIES.map(category=>({category,...categoryCounts[category]})))
 console.log(`전체 ${count}개: candidate ${counts.candidate} / unverified ${counts.unverified} / excluded ${counts.excluded}`)
 console.log(`기존 구조화 필드 ${withExistingSpecsData}개 / 수동 정정 ${withExistingOverrides}개`)
 console.log('생성된 오프라인 계획:',outputDir)
 console.log('Firestore 읽기 0회 / 쓰기 0회 / 삭제 0회')
}
