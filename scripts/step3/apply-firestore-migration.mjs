/**
 * Computerzone Step 3 — controlled Firestore additive migration.
 * No document deletion, no whole-document overwrite.
 * Modes: preflight (read only) | pilot (8 docs) | verify-pilot (read only)
 *        apply (all docs) | verify-full (read only) | rollback-pilot | rollback-all (3 added fields only)
 * Requires repo's step3/common.mjs and firestore-codec.mjs.
 */
import fs from 'node:fs'
import path from 'node:path'
import { readFile, mkdir, rename, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { assertProjectId, readAndVerifyManifest, sha256, REPORT_BASE, timestampKey, CATEGORIES, EXPECTED_PROJECT_ID } from './common.mjs'
import { decodeValue, encodeValue } from './firestore-codec.mjs'
import { CONFIRMS, canonical, classifyLive, patchFor, pickPilotRows, validateWriteGate } from './migration-safety-core.mjs'
import { verifyLocalRecoveryProof } from './local-recovery-core.mjs'

function arg(name) {
  const i = process.argv.indexOf(name)
  if (i === -1) return null
  if (!process.argv[i + 1] || process.argv[i + 1].startsWith('--')) throw new Error(`${name}에 값이 없습니다.`)
  return process.argv[i + 1]
}
const mode = arg('--mode')
const planArg = arg('--plan')
if (process.argv.includes('--help') || !mode || !planArg) {
  console.log('node scripts/step3/apply-firestore-migration.mjs --mode preflight|pilot|verify-pilot|apply|verify-full|rollback-pilot|rollback-all --plan "reports/step3/migration-plan-..." [--backup-resource "projects/.../backups/..."] [--local-proof "외부복구사본/recovery-proof.json" --accept-local-risk I_ACCEPT_LIMITED_LOCAL_RECOVERY] [--confirm-write WRITE_PILOT|WRITE_ALL_5536|ROLLBACK_PILOT_FIELDS|ROLLBACK_ALL_3_FIELDS]')
  process.exit(!mode || !planArg ? 1 : 0)
}
if (!['preflight','pilot','verify-pilot','apply','verify-full','rollback-pilot','rollback-all'].includes(mode)) throw new Error('지원하지 않는 --mode')
assertProjectId()
if (process.env.FIRESTORE_EMULATOR_HOST) throw new Error('FIRESTORE_EMULATOR_HOST가 설정되어 있습니다. 실제 운영 DB 마이그레이션에서는 에뮬레이터를 사용하지 않습니다.')
const planDir = path.resolve(planArg)
const planSummaryRaw = await readFile(path.join(planDir,'migration-plan-summary.json'),'utf8')
const summary = JSON.parse(planSummaryRaw)
if (summary.format !== 'computerzone-step3-migration-plan-v1' || summary.totalDocuments !== 5536 ||
    summary.databaseWriteOperations !== 0 || summary.deleteOperations !== 0 ||
    summary.withExistingOverrides !== 0 || summary.withExistingSpecsData !== 0) {
  throw new Error('현재 DB의 5,536건 / 기존 구조화 필드 0건 기준으로 만든 정상 마이그레이션 계획만 허용됩니다.')
}
const original = await readAndVerifyManifest(path.resolve(summary.sourceBackup))
if (sha256(JSON.stringify(original.manifest)) !== JSON.parse(await readFile(path.join(summary.sourceReport, 'summary.json'),'utf8')).sourceManifestSha256) throw new Error('dry-run과 백업 manifest 해시 불일치')
if (summary.backupSha256 !== original.manifest.sha256 || original.manifest.totalDocuments !== 5536) throw new Error('백업 해시 또는 수량 불일치')
if (sha256(await readFile(path.resolve('lib/component-normalization.ts'),'utf8')) !== summary.parserSha256 ||
    sha256(await readFile(path.resolve('lib/step3-candidate-screening.ts'),'utf8')) !== summary.screeningSha256) {
  throw new Error('계획 생성 이후 파서/후보 선별 코드가 변경됐습니다. dry-run부터 다시 하세요.')
}
const report = JSON.parse(await readFile(path.join(summary.sourceReport,'summary.json'),'utf8'))
if (report.parserSha256 !== summary.parserSha256 || report.totalDocuments !== 5536 || report.parseErrors !== 0 ||
    path.resolve(report.backupDirectory) !== path.resolve(summary.sourceBackup)) throw new Error('계획의 dry-run 출처 불일치')
const parserHash = summary.parserSha256
const previewRows=new Map()
const previewRaw=await readFile(path.join(summary.sourceReport,'normalized-preview.jsonl'),'utf8')
for (const line of previewRaw.split(/\r?\n/)) {
  if (!line) continue
  const row=JSON.parse(line)
  const p=`crawled_components/${row.category}/items/${row.productId}`
  if(previewRows.has(p)) throw new Error('중복 정규화 preview: '+p)
  previewRows.set(p,row)
}
if(previewRows.size!==5536) throw new Error('정규화 preview 5,536건 불일치')
const planPath = path.join(planDir,'migration-plan.jsonl')
const planFileBytes = await readFile(planPath)
const planHash = createHash('sha256').update(planFileBytes).digest('hex')
const plan = new Map(), sources = new Map(), categoryCounts = Object.fromEntries(CATEGORIES.map(c=>[c,{candidate:0,unverified:0,excluded:0}]))
for (const line of String(planFileBytes).split(/\r?\n/)) {
  if (!line) continue
  const row = JSON.parse(line)
  if (!row || !CATEGORIES.includes(row.category) || typeof row.productId !== 'string' ||
      row.docPath !== `crawled_components/${row.category}/items/${row.productId}`) throw new Error('계획 문서 경로 불일치')
  if (row.hadExistingSpecsData || row.hadExistingSpecsOverrides) throw new Error('기존 구조화 필드/수동 정정이 있는 계획은 자동 처리하지 않습니다.')
  patchFor(row)
  const preview=previewRows.get(row.docPath)
  if(!preview || canonical(preview.specsDataPreview)!==canonical(row.proposedFields.specsData))
    throw new Error('dry-run과 계획 specsData가 다릅니다: '+row.docPath)
  if (plan.has(row.docPath)) throw new Error('중복 계획 문서: ' + row.docPath)
  plan.set(row.docPath,row)
  categoryCounts[row.category][row.catalogScreening.status]++
}
if (plan.size !== 5536 || JSON.stringify(categoryCounts)!==JSON.stringify(summary.categoryCounts)) throw new Error('계획 문서 개수/상태 통계가 summary와 다릅니다.')
const backupText = await readFile(original.filePath,'utf8')
for (const line of backupText.split(/\r?\n/)) {
  if (!line) continue
  const row = JSON.parse(line)
  if (!plan.has(row.path) || sources.has(row.path) || row.path !== `crawled_components/${row.category}/items/${row.productId}` ||
      row.data?.kind !== 'map') throw new Error('백업 문서 경로·유형이 잘못됐습니다.')
  const planned = plan.get(row.path)
  const data = decodeValue(row.data)
  if (sha256(String(data.specs || '')) !== planned.sourceSpecsSha256 ||
      parserHash !== planned.proposedFields.specsMeta.parserVersion) {
    throw new Error('규격 원문/파서 버전이 계획과 다릅니다: ' + row.path)
  }
  sources.set(row.path,row)
}
if (sources.size !== 5536) throw new Error('백업 문서 수가 일치하지 않습니다.')
const allRows = [...plan.values()].sort((a,b)=>a.docPath.localeCompare(b.docPath))
const pilot = pickPilotRows(allRows)
const stateDir = path.join(REPORT_BASE,`live-migration-${planHash.slice(0,16)}`)
const evidence = { planHash, backupSha256:summary.backupSha256, parserSha256:summary.parserSha256,screeningSha256:summary.screeningSha256,projectId:EXPECTED_PROJECT_ID,totalDocuments:5536 }
function sameEvidence(obj) { return obj && Object.entries(evidence).every(([k,v])=>obj[k]===v) }
async function storeReceipt(filename, value) {
  await mkdir(stateDir,{recursive:true})
  const tmp = path.join(stateDir, filename + '.tmp')
  await writeFile(tmp, JSON.stringify({...evidence,...value},null,2),{flag:'w'})
  await rename(tmp,path.join(stateDir,filename))
}
async function receipt(filename) {
  try {const r=JSON.parse(await readFile(path.join(stateDir,filename),'utf8')); if(!sameEvidence(r)) throw new Error('증빙 파일의 계획 해시 불일치');return r}
  catch(e) {if(e.code==='ENOENT') return null;throw e}
}
const isWrite=['pilot','apply','rollback-pilot','rollback-all'].includes(mode)
const localProof=arg('--local-proof')
const backupResource=arg('--backup-resource')
if (isWrite) validateWriteGate(mode,{
  confirmWrite:arg('--confirm-write'),
  backupResource,
  localProof,
  acceptLocalRisk:arg('--accept-local-risk'),
})
if ((mode==='pilot'||mode==='apply') && localProof) {
  const proof=await verifyLocalRecoveryProof(localProof,{
    ...evidence, // includes planHash, parserSha256, backupSha256, screeningSha256, projectId, totalDocuments
  },process.cwd())
  console.log('무료 로컬 복구 증빙 검증 통과:',proof.verifiedFiles,'개 파일 /',proof.proofPath)
  console.warn('주의: 로컬 복구 사본은 Firestore 관리형 백업이나 PITR과 동등하지 않습니다.')
}
if (mode==='pilot' || mode==='apply') {
  const preflight = await receipt('preflight-ok.json')
  const latestPreflight = await receipt('preflight-latest.json')
  const age=preflight ? Date.now()-Date.parse(preflight.checkedAt) : NaN
  if (!preflight || !latestPreflight || latestPreflight.checkedAt !== preflight.checkedAt || !latestPreflight.ok || !Number.isFinite(age) || age<0 || age>2*60*60*1000 || preflight.mismatches!==0) {
    throw new Error('유효한 2시간 이내 전체 DB preflight 증빙이 없습니다. 먼저 --mode preflight를 다시 실행하세요.')
  }
}
if (mode==='apply') {
  const verified=await receipt('pilot-verified.json')
  const latest=await receipt('pilot-latest.json')
  if(!verified || !latest || latest.checkedAt!==verified.checkedAt || !latest.ok) throw new Error('현재 유효한 소규모 pilot 검증 증빙이 없습니다. 먼저 pilot → verify-pilot을 마치세요.')
}
if (mode==='pilot' && await receipt('pilot-verified.json')) console.warn('이미 검증한 pilot입니다. 변경사항이 없다면 재수행해도 중복 쓰지 않습니다.')
const { applicationDefault, getApps, initializeApp } = await import('firebase-admin/app')
const { getFirestore, FieldValue } = await import('firebase-admin/firestore')
if (!getApps().length) initializeApp({credential:applicationDefault(),projectId:EXPECTED_PROJECT_ID})
const activeApp = getApps().find(a=>a.options.projectId===EXPECTED_PROJECT_ID)
if (!activeApp) throw new Error('Firebase 앱 프로젝트 ID 불일치')
const db=getFirestore(activeApp)
if (db.projectId && db.projectId !== EXPECTED_PROJECT_ID) throw new Error(`연결된 DB 프로젝트 ID 불일치: ${db.projectId}`)
if (db.databaseId && db.databaseId !== '(default)') throw new Error('기본 Firestore DB가 아닙니다.')

async function inspect(rows, mustBe) {
  if(rows.length === 5536) {
    for (const c of CATEGORIES) {
      const liveCount=(await db.collection('crawled_components').doc(c).collection('items').count().get()).data().count
      if (liveCount !== original.manifest.categories[c].documents)
        throw new Error(`${c} 문서 수가 백업 이후 변경됐습니다: DB ${liveCount} / 백업 ${original.manifest.categories[c].documents}`)
    }
  }
  const statuses={original:0,applied:0,mismatch:0,'partial-fields':0,'different-fields':0,'unsupported-existing-fields':0,missing:0}
  const problems=[]
  for (let i=0;i<rows.length;i+=50) {
    const slice=rows.slice(i,i+50)
    const docs=await db.getAll(...slice.map(r=>db.doc(r.docPath)))
    for (let j=0;j<slice.length;j++) {
      const row=slice[j],doc=docs[j]
      const status=doc.exists ? classifyLive(sources.get(row.docPath).data,encodeValue(doc.data()),row,encodeValue) : 'missing'
      statuses[status]=(statuses[status]||0)+1
      if ((mustBe && status!==mustBe) || (!mustBe && !['original','applied'].includes(status))) {
        if(problems.length<25) problems.push({docPath:row.docPath,status})
      }
    }
    if ((i/50) % 20 === 0) console.log(`조회 ${Math.min(i+slice.length,rows.length)}/${rows.length}`)
  }
  return {statuses, problems, mismatchCount:Object.entries(statuses).filter(([k])=>!['original','applied'].includes(k)).reduce((s,[,v])=>s+v,0)}
}

if (mode==='preflight' || mode==='verify-pilot' || mode==='verify-full') {
  const rows=mode==='verify-pilot'?pilot:allRows
  const mustBe=mode==='preflight'?null:'applied'
  const inspected=await inspect(rows,mustBe)
  const ok=mustBe ? inspected.statuses.applied===rows.length : inspected.mismatchCount===0
  const result={mode,checkedAt:new Date().toISOString(),ok,checked:rows.length,mismatches:mustBe ? rows.length-inspected.statuses.applied : inspected.mismatchCount,...inspected}
  await storeReceipt(mode==='preflight'?'preflight-latest.json':mode==='verify-pilot'?'pilot-latest.json':'verify-full-latest.json',result)
  console.log('검증 결과:',JSON.stringify(result,null,2))
  if(!ok) { process.exitCode=1 }
  else {
    if(mode==='preflight') await storeReceipt('preflight-ok.json',result)
    if(mode==='verify-pilot') await storeReceipt('pilot-verified.json',result)
    if(mode==='verify-full') await storeReceipt('full-verified.json',result)
  }
  console.log('로컬 증빙 폴더:',stateDir,'/ Firestore 쓰기 0회')
  process.exit()
}

async function updateChunk(rows, rollback=false) {
  const changed=await db.runTransaction(async tx=>{
    const checked=[]
    for (const row of rows) {
      const ref=db.doc(row.docPath)
      const snap=await tx.get(ref)
      if (!snap.exists) throw new Error('DB 문서 삭제/누락: '+row.docPath)
      const actual=classifyLive(sources.get(row.docPath).data,encodeValue(snap.data()),row,encodeValue)
      if (!['original','applied'].includes(actual)) throw new Error(`원본 DB 또는 보유 필드가 변경됨: ${row.docPath} (${actual})`)
      checked.push({row,ref,status:actual})
    }
    const changed=[]
    for (const {row,ref,status} of checked) {
      if (!rollback && status==='original') { tx.update(ref,patchFor(row)); changed.push(row.docPath) }
      if (rollback && status==='applied') {
        tx.update(ref,{specsData:FieldValue.delete(),specsMeta:FieldValue.delete(),catalogScreening:FieldValue.delete()})
        changed.push(row.docPath)
      }
    }
    return changed
  })
  return changed
}

if (mode==='pilot' || mode==='apply' || mode==='rollback-pilot' || mode==='rollback-all') {
  const rows=(mode==='apply' || mode==='rollback-all')?allRows:pilot
  if (mode==='rollback-pilot' && (await receipt('full-verified.json') || await receipt('apply-finished.json'))) throw new Error('전체 적용 이력이 있는 상태에서는 pilot만 롤백할 수 없습니다.')
  if (mode==='rollback-pilot') {
    try { const stat=await fs.promises.stat(path.join(stateDir,'apply-progress.jsonl')); if(stat.size>0) throw new Error('전체 적용 일부 진행됨. pilot만 롤백 금지') } catch(e) { if (e.code !== 'ENOENT') throw e }
  }
  const logPath=path.join(stateDir,`${mode}-progress.jsonl`)
  await mkdir(stateDir,{recursive:true})
  let count=0, changed=0
  const chunkSize=(mode==='apply' || mode==='rollback-all')?20:8
  for(let i=0;i<rows.length;i+=chunkSize) {
    const group=rows.slice(i,i+chunkSize)
    const done=await updateChunk(group,mode==='rollback-pilot' || mode==='rollback-all')
    await fs.promises.appendFile(logPath,JSON.stringify({at:new Date().toISOString(),mode,paths:done})+'\n')
    count+=group.length;changed+=done.length
    if(i%400===0 || count===rows.length) console.log(`${mode}: ${count}/${rows.length}개 점검, ${changed}개 필드 갱신 완료`)
  }
  await storeReceipt(`${mode}-finished.json`,{mode,checkedAt:new Date().toISOString(),checked:count,changed,confirmWrite:CONFIRMS[mode],backupResource,localProof:localProof||null,recoveryMode:localProof?'local':'managed'})
  if(mode==='rollback-pilot' || mode==='rollback-all') {
    for(const name of ['pilot-verified.json','pilot-latest.json','preflight-ok.json','full-verified.json']) {
      try { await fs.promises.unlink(path.join(stateDir,name)) } catch(e) { if(e.code!=='ENOENT') throw e }
    }
  }
  console.log('트랜잭션 완료. 반드시 별도로 verify 모드를 실행하세요. 문서 삭제 없음. 증빙:',stateDir)
}
