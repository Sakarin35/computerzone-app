/**
 * Computerzone Step 4-D — live, read-only Firestore candidate readiness audit.
 * - firebase-admin (already a project dependency); credentials: ADC or service-account env.
 * - No collection writes/updates/deletes. Local JSON report only.
 * - Default: up to 25 documents per category; --full needs an explicit confirmation flag.
 * - Deterministic document-ID sampling, NOT a representative random sample.
 * - For local test fixtures: --fixture path/to/array.json (no Firebase connection).
 */
import fs from 'node:fs'
import path from 'node:path'
import { createReport, addDocument, finalizeReport, CATEGORIES, PROJECT_ID } from './live-pass-audit-core.mjs'

function option(name) {
  const i = process.argv.indexOf(name)
  if (i < 0) return undefined
  const v = process.argv[i + 1]
  if (!v || v.startsWith('--')) throw new Error(`${name} 옵션에 값이 없습니다.`)
  return v
}
const has = name => process.argv.includes(name)
function usage() {
  console.log(`사용법:
  node scripts/step4/audit-firestore-pass-readiness.mjs
  node scripts/step4/audit-firestore-pass-readiness.mjs --sample-per-category 50
  node scripts/step4/audit-firestore-pass-readiness.mjs --full --confirm-full-read FULL_SCAN
  node scripts/step4/audit-firestore-pass-readiness.mjs --fixture path/to/fixture.json
옵션: --output reports/step4/live-pass-readiness.json`)
}
function loadEnvFile(file) {
  if (!fs.existsSync(file)) return
  for (const line of fs.readFileSync(file,'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (!m || process.env[m[1]] !== undefined) continue
    let value = m[2]
    if (value.length >= 2 && ((value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'")))) value = value.slice(1,-1)
    process.env[m[1]] = value
  }
}
async function main() {
  if (has('--help') || has('-h')) { usage(); return }
  if (process.env.FIRESTORE_EMULATOR_HOST) throw new Error('FIRESTORE_EMULATOR_HOST가 설정되어 있습니다. 실제 DB 감사에서는 에뮬레이터 연결을 차단합니다.')
  const fixture = option('--fixture')
  const full = has('--full')
  if (full && fixture) throw new Error('--fixture와 --full은 함께 사용할 수 없습니다.')
  if (full && option('--confirm-full-read') !== 'FULL_SCAN') {
    throw new Error('전체 조회에는 --full --confirm-full-read FULL_SCAN이 필요합니다. 약 5,536개 문서 조회로 과금될 수 있습니다.')
  }
  const n = Number(option('--sample-per-category') ?? '25')
  if (!Number.isInteger(n) || n < 1 || n > 250) throw new Error('--sample-per-category는 1~250의 정수여야 합니다.')
  const mode = fixture ? 'fixture' : full ? 'full' : 'sample'
  const report = createReport({source:fixture?'local-fixture':'firestore-live',mode,samplePerCategory:n})
  const maxTotalRead = 6500 // Large accidental read protection; includes 5,536 previously measured documents.
  if (fixture) {
    const rows = JSON.parse(fs.readFileSync(path.resolve(fixture),'utf8'))
    if (!Array.isArray(rows)) throw new Error('fixture 파일은 {category,data} 배열이어야 합니다.')
    for (const item of rows) addDocument(report,item.category,item.data)
  } else {
    loadEnvFile(path.resolve('.env.local'))
    if (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID && process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID !== PROJECT_ID) {
      throw new Error('프로젝트 ID 불일치: 현재 프로젝트 대신 다른 DB에 접근하지 않습니다.')
    }
    const {applicationDefault, cert, initializeApp} = await import('firebase-admin/app')
    const {getFirestore, FieldPath} = await import('firebase-admin/firestore')
    let credential
    if (process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY) {
      credential = cert({
        projectId: PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g,'\n'),
      })
    } else {
      credential = applicationDefault()
    }
    const app = initializeApp({credential,projectId:PROJECT_ID},'computerzone-step4-audit-read-only')
    const db = getFirestore(app)
    if (db.projectId && db.projectId !== PROJECT_ID) throw new Error('연결된 Firestore 프로젝트 ID가 일치하지 않습니다.')
    console.log(`대상: ${PROJECT_ID} / ${full?'전체':'카테고리당 앞부분 '+n+'건'} / Firestore 읽기 전용`)
    for (const category of CATEGORIES) {
      const ref = db.collection('crawled_components').doc(category).collection('items')
      let last = null
      let inspected = 0
      const limit = full ? Infinity : n
      while (inspected < limit) {
        if (report.inspectedDocuments >= maxTotalRead) {
          throw new Error(`안전 상한 ${maxTotalRead}개 도달. 완전한 보고서가 아니므로 저장하지 않습니다.`)
        }
        const pageSize = Math.min(100, limit-inspected, maxTotalRead-report.inspectedDocuments)
        let query = ref.orderBy(FieldPath.documentId()).select('catalogScreening','specsData','specsOverrides').limit(pageSize)
        if (last) query = query.startAfter(last)
        const snap = await query.get()
        if (snap.empty) break
        for (const doc of snap.docs) addDocument(report,category,doc.data())
        inspected += snap.size
        last = snap.docs[snap.docs.length-1]
        if (snap.size < pageSize) break
      }
      console.log(`${category}: ${inspected}건 확인`)
    }
  }
  finalizeReport(report)
  const dest = path.resolve(option('--output') ?? 'reports/step4/live-pass-readiness.json')
  fs.mkdirSync(path.dirname(dest),{recursive:true})
  fs.writeFileSync(dest,JSON.stringify(report,null,2),'utf8')
  console.log('\n준비도 하위 항목 12개 (제품별 필드 검증, 실제 견적 PASS 아님):')
  console.table(report.bottlenecks.slice(0,12).map(x=>({category:x.category,field:x.field,eligible:x.eligible,ready:x.ready,missing:x.missing,coverage:x.coveragePercent===null?'n/a':x.coveragePercent+'%'})))
  console.log(`분석 문서: ${report.inspectedDocuments}개 / 결과: ${dest}`)
  console.log(fixture ? '로컬 Fixture 테스트, Firestore 읽기 0회' : 'Firestore는 조회만 했습니다. 과금 문서 읽기는 프로젝트 결제/캐시 정책에 따라 확인하세요.')
  if (!full && !fixture) console.log('주의: 문서 ID 정렬 앞부분 표본이며, 전체 분포를 대표하지 않습니다.')
}
main().catch(e=>{console.error('감사 실패:',e?.message || String(e));process.exitCode=1})
