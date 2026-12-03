/**
 * Computerzone Step 3: 공유 상수와 경로 검증.
 * Firestore에 쓰는 코드는 이 디렉터리에 없습니다.
 */
import path from 'node:path'
import { readFile, readdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'

export const EXPECTED_PROJECT_ID = 'computerzone-176e4'
export const CATEGORY_TO_SLOT = Object.freeze({
  Cpu: 'cpu', 'M.B': 'mb', Memory: 'memory', Vga: 'vga',
  SSD: 'ssd', Power: 'power', Case: 'case', Cooler: 'cooler',
})
export const CATEGORIES = Object.freeze(Object.keys(CATEGORY_TO_SLOT))
export const BACKUP_BASE = path.resolve('backups/firestore-step3')
export const REPORT_BASE = path.resolve('reports/step3')

export function assertProjectId() {
  const actual = process.env.GOOGLE_CLOUD_PROJECT || process.env.GCLOUD_PROJECT
  if (actual !== EXPECTED_PROJECT_ID) {
    throw new Error(`예상하지 않은 Firebase 프로젝트: ${actual || '(환경변수 없음)'}. ` +
      `PowerShell: $env:GOOGLE_CLOUD_PROJECT = '${EXPECTED_PROJECT_ID}'`)
  }
  return actual
}

export function timestampKey() {
  return new Date().toISOString().replace(/[:.]/g, '-').replace(/Z$/, 'Z')
}

export function sha256(value) {
  return createHash('sha256').update(value).digest('hex')
}

export async function sha256File(filePath) {
  const { createReadStream } = await import('node:fs')
  const { pipeline } = await import('node:stream/promises')
  const { Writable } = await import('node:stream')
  const hash = createHash('sha256')
  let bytes = 0
  await pipeline(createReadStream(filePath), new Writable({
    write(chunk, _enc, done) {
      hash.update(chunk); bytes += chunk.length; done()
    },
  }))
  return { digest: hash.digest('hex'), bytes }
}

export async function latestBackupDirectory() {
  let names
  try { names = await readdir(BACKUP_BASE, { withFileTypes: true }) }
  catch { throw new Error(`백업이 없습니다: ${BACKUP_BASE}. 먼저 backup-firestore.mjs를 실행하세요.`) }
  const valid = []
  for (const entry of names) {
    if (!entry.isDirectory()) continue
    const dir = path.join(BACKUP_BASE, entry.name)
    try {
      const manifest = JSON.parse(await readFile(path.join(dir, 'manifest.json'), 'utf8'))
      if (manifest.complete === true && manifest.projectId === EXPECTED_PROJECT_ID) valid.push({ dir, createdAt: manifest.completedAt })
    } catch { /* 미완료 백업 제외 */ }
  }
  valid.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  if (!valid.length) throw new Error('완료 표시와 해시가 있는 백업을 찾을 수 없습니다.')
  return valid[valid.length - 1].dir
}

export async function readAndVerifyManifest(dir) {
  const manifest = JSON.parse(await readFile(path.join(dir, 'manifest.json'), 'utf8'))
  if (manifest.complete !== true || manifest.format !== 'computerzone-firestore-jsonl-v1') {
    throw new Error('백업이 완료되지 않았거나 지원되지 않는 형식입니다.')
  }
  if (manifest.projectId !== EXPECTED_PROJECT_ID) {
    throw new Error(`백업 프로젝트가 다릅니다: ${manifest.projectId}`)
  }
  const filePath = path.join(dir, 'catalog.jsonl')
  const hash = await sha256File(filePath)
  if (hash.digest !== manifest.sha256 || hash.bytes !== manifest.bytes) {
    throw new Error('백업 파일 SHA-256 또는 길이가 manifest와 다릅니다. 분석을 중단합니다.')
  }
  if (CATEGORIES.some((c) => !Number.isInteger(manifest.categories?.[c]?.documents))) {
    throw new Error('카테고리별 백업 문서 수 정보가 불완전합니다.')
  }
  const total = CATEGORIES.reduce((sum, c) => sum + manifest.categories[c].documents, 0)
  if (manifest.totalDocuments !== total) throw new Error('백업 전체 문서 수와 카테고리별 합계가 불일치합니다.')
  return { manifest, filePath }
}
