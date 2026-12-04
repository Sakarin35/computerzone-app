/**
 * Local recovery evidence for Spark/no-billing Firestore migrations.
 * Filesystem ONLY. Never reads/writes Firestore.
 * A local copy is NOT a transactional/PITR/managed Firestore backup.
 */
import path from 'node:path'
import fs from 'node:fs'
import { readFile, realpath, stat } from 'node:fs/promises'
import { createHash } from 'node:crypto'

export const LOCAL_ACK = 'I_ACCEPT_LIMITED_LOCAL_RECOVERY'
export const RECOVERY_FORMAT = 'computerzone-step3-local-recovery-v1'
export const ARCHIVE_FILES = Object.freeze([
  'backup/catalog.jsonl',
  'backup/manifest.json',
  'report/summary.json',
  'report/normalized-preview.jsonl',
  'plan/migration-plan.jsonl',
  'plan/migration-plan-summary.json',
  'source/component-normalization.ts',
  'source/step3-candidate-screening.ts',
  'source/migration-safety-core.mjs',
  'source/apply-firestore-migration.mjs',
  'source/local-recovery-core.mjs',
  'source/prepare-local-recovery.mjs',
])

export async function digestFile(filename) {
  const hash = createHash('sha256')
  let bytes = 0
  for await (const chunk of fs.createReadStream(filename)) {
    hash.update(chunk)
    bytes += chunk.length
  }
  return {sha256: hash.digest('hex'), bytes}
}

export function within(base, dest) {
  const relative = path.relative(path.resolve(base), path.resolve(dest))
  return relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative))
}

export async function assertOutsideProject(destination, projectRoot) {
  const existingRoot = await realpath(projectRoot)
  const resolved = path.resolve(destination)
  // Check raw path, plus nearest existing ancestor's resolved path to detect symlinks.
  if (within(existingRoot,resolved)) throw new Error('복구 사본은 반드시 프로젝트 폴더 밖에 저장해야 합니다.')
  let parent = resolved
  const tails=[]
  for (;;) {
    try {
      const real = await realpath(parent)
      const effective = path.resolve(real,...tails.reverse())
      if (within(existingRoot,effective)) throw new Error('심볼릭 링크로 프로젝트 내부를 가리키는 복구 폴더는 허용되지 않습니다.')
      return effective
    } catch(e) {
      if(e.code !== 'ENOENT') throw e
      const next=path.dirname(parent)
      if(next === parent) throw new Error('복구 경로를 확인할 수 없습니다.')
      tails.push(path.basename(parent))
      parent=next
    }
  }
}

function expectedEq(received, expected, name) {
  if (received !== expected) throw new Error(`로컬 복구 증빙이 현재 계획과 다릅니다: ${name}`)
}

export async function verifyLocalRecoveryProof(proofPath, expected, projectRoot) {
  if(typeof proofPath!=='string' || !proofPath.trim()) throw new Error('로컬 복구 증빙 경로를 지정하세요.')
  const abs=path.resolve(proofPath)
  await assertOutsideProject(path.dirname(abs),projectRoot)
  if(path.basename(abs)!=='recovery-proof.json') throw new Error('recovery-proof.json 경로가 아닙니다.')
  const proof=JSON.parse(await readFile(abs,'utf8'))
  expectedEq(proof.format,RECOVERY_FORMAT,'format')
  for(const field of ['projectId','planHash','backupSha256','parserSha256','screeningSha256','totalDocuments']) {
    expectedEq(proof[field],expected[field],field)
  }
  if(proof.totalDocuments!==5536 || proof.rehearsal?.apply!==5536 || proof.rehearsal?.rollback!==5536)
    throw new Error('5,536개 문서 복구 모의 검증 완료 증빙이 없습니다.')
  const archiveDir=path.dirname(abs)
  const names=Object.keys(proof.files||{})
  if(names.length!==ARCHIVE_FILES.length || names.some(name=>!ARCHIVE_FILES.includes(name))) throw new Error('로컬 복구 증빙 파일 목록 불일치')
  for(const name of ARCHIVE_FILES) {
    const entry=proof.files?.[name]
    if(!entry || !/^[a-f0-9]{64}$/.test(entry.sha256) || !Number.isInteger(entry.bytes) || entry.bytes<=0)
      throw new Error(`복구 파일 메타데이터 오류: ${name}`)
    const f=path.join(archiveDir,...name.split('/'))
    const stats=await stat(f)
    if(!stats.isFile()) throw new Error(`복구 사본이 일반 파일이 아닙니다: ${name}`)
    const check=await digestFile(f)
    if(check.sha256!==entry.sha256 || check.bytes!==entry.bytes)
      throw new Error(`복구 사본 파일 훼손/불일치: ${name}`)
  }
  for (const [source,active] of [
    ['source/migration-safety-core.mjs','scripts/step3/migration-safety-core.mjs'],
    ['source/apply-firestore-migration.mjs','scripts/step3/apply-firestore-migration.mjs'],
    ['source/local-recovery-core.mjs','scripts/step3/local-recovery-core.mjs'],
    ['source/prepare-local-recovery.mjs','scripts/step3/prepare-local-recovery.mjs'],
    ['source/component-normalization.ts','lib/component-normalization.ts'],
    ['source/step3-candidate-screening.ts','lib/step3-candidate-screening.ts'],
  ]) {
    const actual=await digestFile(path.resolve(projectRoot,active))
    if(actual.sha256!==proof.files[source].sha256 || actual.bytes!==proof.files[source].bytes)
      throw new Error('복구 증빙 생성 이후 실행 코드가 변경됐습니다: '+active)
  }
  const planFile=proof.files['plan/migration-plan.jsonl']
  expectedEq(planFile.sha256,expected.planHash,'저장계획 내용 해시')
  expectedEq(proof.files['backup/catalog.jsonl'].sha256,expected.backupSha256,'카탈로그 원본 해시')
  const manifest=JSON.parse(await readFile(path.join(archiveDir,'backup','manifest.json'),'utf8'))
  if(manifest.complete!==true || manifest.projectId!==expected.projectId || manifest.totalDocuments!==5536 || manifest.sha256!==expected.backupSha256)
    throw new Error('보관한 원본 백업 manifest 검증 실패')
  const archivedSummary=JSON.parse(await readFile(path.join(archiveDir,'plan','migration-plan-summary.json'),'utf8'))
  for(const name of ['parserSha256','screeningSha256','backupSha256','totalDocuments']) expectedEq(archivedSummary[name],expected[name],`저장계획 요약 ${name}`)
  return {verifiedFiles:ARCHIVE_FILES.length,proofPath:abs,createdAt:proof.createdAt}
}
