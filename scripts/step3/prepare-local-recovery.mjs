/**
 * Generate independently hashed local recovery material for Spark tier.
 * No Firebase import and NO DB access; only copies existing verified offline artifacts.
 * Usage: node scripts/step3/prepare-local-recovery.mjs --plan <plan folder> --destination <outside project folder>
 */
import path from 'node:path'
import os from 'node:os'
import {readFile, copyFile, mkdir, writeFile} from 'node:fs/promises'
import {constants as fsConstants} from 'node:fs'
import {createHash} from 'node:crypto'
import {readAndVerifyManifest, EXPECTED_PROJECT_ID, sha256} from './common.mjs'
import {encodeValue,decodeValue} from './firestore-codec.mjs'
import {classifyLive,patchFor} from './migration-safety-core.mjs'
import {ARCHIVE_FILES, RECOVERY_FORMAT, digestFile, assertOutsideProject,verifyLocalRecoveryProof} from './local-recovery-core.mjs'

function arg(flag) {
  const i=process.argv.indexOf(flag)
  if(i<0) return null
  if(!process.argv[i+1]||process.argv[i+1].startsWith('--')) throw new Error(`${flag} 인수가 비어 있습니다.`)
  return process.argv[i+1]
}
if(process.argv.includes('--help')) {
  console.log('node scripts/step3/prepare-local-recovery.mjs --plan "reports/step3/migration-plan-..." --destination "$HOME\\Computerzone-step3-recovery"')
  process.exit(0)
}
const planArg=arg('--plan')
if(!planArg) throw new Error('--plan을 지정하세요.')
const planDir=path.resolve(planArg)
const destination=path.resolve(arg('--destination') || path.join(os.homedir(),'Computerzone-step3-recovery'))
await assertOutsideProject(destination,process.cwd())
const summary=JSON.parse(await readFile(path.join(planDir,'migration-plan-summary.json'),'utf8'))
if(summary.format!=='computerzone-step3-migration-plan-v1'||summary.totalDocuments!==5536||summary.withExistingSpecsData!==0||summary.withExistingOverrides!==0)
  throw new Error('기존 필드가 없는 5,536개 기준의 승인된 마이그레이션 계획이 아닙니다.')
const {manifest}=await readAndVerifyManifest(path.resolve(summary.sourceBackup))
if(manifest.sha256!==summary.backupSha256) throw new Error('계획과 원본 백업의 해시가 다릅니다.')
const report=JSON.parse(await readFile(path.join(summary.sourceReport,'summary.json'),'utf8'))
if(report.totalDocuments!==5536||report.parseErrors!==0||report.parserSha256!==summary.parserSha256||sha256(JSON.stringify(manifest))!==report.sourceManifestSha256)
  throw new Error('원본 백업과 정규화 보고서가 일치하지 않습니다.')
const parser=await readFile(path.resolve('lib/component-normalization.ts'),'utf8')
const screening=await readFile(path.resolve('lib/step3-candidate-screening.ts'),'utf8')
if(sha256(parser)!==summary.parserSha256||sha256(screening)!==summary.screeningSha256)
  throw new Error('계획 작성 이후 정규화 코드가 달라졌습니다.')
const planFile=path.join(planDir,'migration-plan.jsonl')
const planHash=(await digestFile(planFile)).sha256
const plans=new Map()
for(const line of (await readFile(planFile,'utf8')).trimEnd().split(/\r?\n/)) {
  const r=JSON.parse(line)
  if(plans.has(r.docPath)||!r.docPath||r.docPath!==`crawled_components/${r.category}/items/${r.productId}`) throw new Error('계획 중복 또는 문서 경로 문제')
  patchFor(r)
  plans.set(r.docPath,r)
}
if(plans.size!==5536) throw new Error('계획에 5,536개 문서가 없습니다.')
let applyCount=0, rollbackCount=0
for(const line of (await readFile(path.join(summary.sourceBackup,'catalog.jsonl'),'utf8')).trimEnd().split(/\r?\n/)) {
  const original=JSON.parse(line)
  const planned=plans.get(original.path)
  if(!planned || original.path!==`crawled_components/${original.category}/items/${original.productId}` ||
     sha256(String(decodeValue(original.data).specs||''))!==planned.sourceSpecsSha256 ||
     planned.proposedFields?.specsMeta?.parserVersion!==summary.parserSha256 ||
     classifyLive(original.data,original.data,planned,encodeValue)!=='original') {
    throw new Error('원본 문서/규격 해시와 계획이 맞지 않습니다: '+original.path)
  }
  const updated={kind:'map',fields:{...original.data.fields,...encodeValue(patchFor(planned)).fields}}
  if(classifyLive(original.data,updated,planned,encodeValue)!=='applied') throw new Error('필드 추가 모의 검사 실패: '+original.path)
  applyCount++
  for(const k of ['specsData','specsMeta','catalogScreening']) delete updated.fields[k]
  if(classifyLive(original.data,updated,planned,encodeValue)!=='original') throw new Error('필드 롤백 모의 검사 실패: '+original.path)
  rollbackCount++
  plans.delete(original.path)
}
if(applyCount!==5536||rollbackCount!==5536||plans.size!==0) throw new Error('5,536개 모의 검증 수량 불일치')

const locations={
 'backup/catalog.jsonl':path.join(summary.sourceBackup,'catalog.jsonl'),
 'backup/manifest.json':path.join(summary.sourceBackup,'manifest.json'),
 'report/summary.json':path.join(summary.sourceReport,'summary.json'),
 'report/normalized-preview.jsonl':path.join(summary.sourceReport,'normalized-preview.jsonl'),
 'plan/migration-plan.jsonl':planFile,
 'plan/migration-plan-summary.json':path.join(planDir,'migration-plan-summary.json'),
 'source/component-normalization.ts':path.resolve('lib/component-normalization.ts'),
 'source/step3-candidate-screening.ts':path.resolve('lib/step3-candidate-screening.ts'),
 'source/migration-safety-core.mjs':path.resolve('scripts/step3/migration-safety-core.mjs'),
 'source/apply-firestore-migration.mjs':path.resolve('scripts/step3/apply-firestore-migration.mjs'),
 'source/local-recovery-core.mjs':path.resolve('scripts/step3/local-recovery-core.mjs'),
 'source/prepare-local-recovery.mjs':path.resolve('scripts/step3/prepare-local-recovery.mjs'),
}
const archiveDir=path.join(destination,`recovery-${planHash.slice(0,16)}-${new Date().toISOString().replace(/[:.]/g,'-')}`)
await mkdir(archiveDir,{recursive:true})
const files={}
for(const name of ARCHIVE_FILES) {
  const src=locations[name]
  const dest=path.join(archiveDir,...name.split('/'))
  await mkdir(path.dirname(dest),{recursive:true})
  const before=await digestFile(src)
  await copyFile(src,dest,fsConstants.COPYFILE_EXCL)
  const after=await digestFile(dest)
  if(before.sha256!==after.sha256||before.bytes!==after.bytes) throw new Error('복구 사본 복사 검증 실패: '+name)
  files[name]=after
}
const expected={projectId:EXPECTED_PROJECT_ID,planHash,backupSha256:summary.backupSha256,parserSha256:summary.parserSha256,screeningSha256:summary.screeningSha256,totalDocuments:5536}
const proof={format:RECOVERY_FORMAT,createdAt:new Date().toISOString(),...expected,rehearsal:{apply:applyCount,rollback:rollbackCount},files,
 warnings:['이 백업은 실시간 페이지네이션 수집본이며 원자적 시점 스냅샷이 아닙니다.', '관리형 백업/PITR을 제공하지 않습니다.', '복원은 직접 검증한 추가 필드 3개에만 제한됩니다.']}
const proofPath=path.join(archiveDir,'recovery-proof.json')
await writeFile(proofPath,JSON.stringify(proof,null,2),{flag:'wx'})
const validation=await verifyLocalRecoveryProof(proofPath,expected,process.cwd())
console.log('로컬 원본 보존 및 추가 필드 롤백 모의 시험 완료:',JSON.stringify({documents:5536,files:validation.verifiedFiles},null,2))
console.log('복구 증빙 경로:',proofPath)
console.log('중요: 별도 폴더 사본은 관리형 백업이나 완전 복구의 대체물이 아닙니다. USB/외장 드라이브에 추가 보관 권장.')
console.log('Firestore 읽기 0회 / 쓰기 0회 / 삭제 0회')
