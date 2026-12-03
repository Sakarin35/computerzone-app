/**
 * Step 3-A. 읽기 전용 Firestore 로컬 안전 복사.
 * node scripts/step3/backup-firestore.mjs
 * Firestore 쓰기/삭제 없음. 문서 ID 순으로 페이지네이션.
 * 동시 갱신이 발생한다면 트랜잭션 수준의 시점 일관성은 보장되지 않는다.
 */
import { mkdir, rename, writeFile } from 'node:fs/promises'
import { createWriteStream } from 'node:fs'
import { once } from 'node:events'
import { finished } from 'node:stream/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { assertProjectId, BACKUP_BASE, CATEGORIES, EXPECTED_PROJECT_ID, timestampKey } from './common.mjs'
import { encodeValue } from './firestore-codec.mjs'

if (process.argv.includes('--help')) {
  console.log('사용법: $env:GOOGLE_CLOUD_PROJECT="computerzone-176e4"; node scripts/step3/backup-firestore.mjs')
  process.exit(0)
}

assertProjectId()
const { applicationDefault, getApps, initializeApp } = await import('firebase-admin/app')
const { getFirestore, FieldPath } = await import('firebase-admin/firestore')
if (!getApps().length) initializeApp({ credential: applicationDefault(), projectId: EXPECTED_PROJECT_ID })
const db = getFirestore()

await mkdir(BACKUP_BASE, { recursive: true, mode: 0o700 })
const outputDir = path.join(BACKUP_BASE, timestampKey())
await mkdir(outputDir, { recursive: false, mode: 0o700 })
const partialPath = path.join(outputDir, 'catalog.jsonl.partial')
const finalPath = path.join(outputDir, 'catalog.jsonl')
const stream = createWriteStream(partialPath, { flags: 'wx', mode: 0o600 })
const streamDone = finished(stream)
const sha = createHash('sha256')
const manifest = {
  format: 'computerzone-firestore-jsonl-v1',
  complete: false,
  projectId: EXPECTED_PROJECT_ID,
  startedAt: new Date().toISOString(),
  completedAt: null,
  source: 'Firestore Admin SDK, crawled_components/{category}/items',
  consistency: 'paginated-live-read-not-atomic-snapshot',
  totalDocuments: 0,
  categories: {},
  sha256: null,
  bytes: 0,
}
let fatal = null
try {
  for (const category of CATEGORIES) {
    const items = db.collection('crawled_components').doc(category).collection('items')
    const before = (await items.count().get()).data().count
    let cursor = null
    let inspected = 0
    for (;;) {
      let query = items.orderBy(FieldPath.documentId()).limit(200)
      if (cursor) query = query.startAfter(cursor)
      const snap = await query.get()
      if (snap.empty) break
      for (const doc of snap.docs) {
        const record = {
          category,
          productId: doc.id,
          path: doc.ref.path,
          updateTime: doc.updateTime?.toDate()?.toISOString() || null,
          data: encodeValue(doc.data()),
        }
        const line = JSON.stringify(record) + '\n'
        const buffer = Buffer.from(line, 'utf8')
        sha.update(buffer)
        manifest.bytes += buffer.length
        if (!stream.write(buffer)) await once(stream, 'drain')
        inspected++
      }
      cursor = snap.docs.at(-1)
      if (snap.size < 200) break
    }
    const after = (await items.count().get()).data().count
    manifest.categories[category] = { before, documents: inspected, after }
    manifest.totalDocuments += inspected
    console.log(`${category}: ${inspected}개 백업 (시작 ${before}개 / 종료 ${after}개)`)
    if (before !== inspected || after !== inspected) {
      throw new Error(`${category}의 문서 수가 읽는 동안 달라졌습니다. 백업을 무효 처리합니다.`)
    }
  }
} catch (e) { fatal = e }
stream.end()
try { await streamDone } catch (e) { fatal ||= e }
if (fatal) {
  console.error('백업 실패: 완료 manifest를 만들지 않았습니다. partial 파일은 확인 후 삭제하세요.')
  console.error(fatal)
  process.exitCode = 1
} else {
  await rename(partialPath, finalPath)
  manifest.sha256 = sha.digest('hex')
  manifest.complete = true
  manifest.completedAt = new Date().toISOString()
  await writeFile(path.join(outputDir, 'manifest.json'), JSON.stringify(manifest, null, 2), { flag: 'wx', mode: 0o600 })
  console.log(`로컬 안전 복사 완료: ${outputDir}`)
  console.log(`문서 ${manifest.totalDocuments}개 / SHA-256 ${manifest.sha256}`)
  if (manifest.totalDocuments !== 5536) console.warn('참고: 기존 2026-12-03 감사 기준 5,536개와 다릅니다. 원인을 확인하세요.')
  console.log('주의: 실시간 페이지네이션 복사이며, Firestore 관리형 전체 내보내기를 대체하는 원자적 백업은 아닙니다.')
}
