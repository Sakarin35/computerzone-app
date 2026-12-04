import test from 'node:test'
import assert from 'node:assert/strict'
import os from 'node:os'
import path from 'node:path'
import {mkdtemp,mkdir,writeFile,rm,readFile,appendFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import {validateWriteGate,patchFor,classifyLive} from '../scripts/step3/migration-safety-core.mjs'
import {verifyLocalRecoveryProof, assertOutsideProject} from '../scripts/step3/local-recovery-core.mjs'
import {encodeValue} from '../scripts/step3/firestore-codec.mjs'

const sha = value=>createHash('sha256').update(value).digest('hex')
const testDir=path.dirname(fileURLToPath(import.meta.url))
const root=path.resolve(testDir,'..')

test('무료 복구 승인 없이 쓰기 불가, 유료 백업과 혼합도 거부',()=>{
  const good={confirmWrite:'WRITE_PILOT',localProof:'X:/some/recovery-proof.json',acceptLocalRisk:'I_ACCEPT_LIMITED_LOCAL_RECOVERY'}
  assert.doesNotThrow(()=>validateWriteGate('pilot',good))
  assert.throws(()=>validateWriteGate('pilot',{...good,acceptLocalRisk:'YES'}))
  assert.throws(()=>validateWriteGate('pilot',{...good,backupResource:'projects/computerzone-176e4/locations/asia-northeast3/backups/id'}))
  assert.throws(()=>validateWriteGate('pilot',{...good,confirmWrite:'WRITE_ALL_5536'}))
  assert.throws(()=>validateWriteGate('apply',{confirmWrite:'WRITE_ALL_5536'}))
})

test('프로젝트 내부 복구 폴더는 금지',async()=>{
  await assert.rejects(()=>assertOutsideProject(path.join(root,'backups','unsafe'),root),/프로젝트 폴더 밖/)
})

test('5,536개 계획의 독립 사본+모의 필드 복구, 사본 훼손 거부 (Firestore 접속 없음)',async()=>{
  const work=await mkdtemp(path.join(os.tmpdir(),'computerzone-spark-test-'))
  const repo=path.join(work,'repo')
  const external=path.join(work,'independent-backup')
  try {
    for(const f of ['common.mjs','firestore-codec.mjs','migration-safety-core.mjs','local-recovery-core.mjs','apply-firestore-migration.mjs','prepare-local-recovery.mjs']) {
      await mkdir(path.join(repo,'scripts','step3'),{recursive:true})
      const src=await readFile(path.join(root,'scripts','step3',f))
      await writeFile(path.join(repo,'scripts','step3',f),src)
    }
    const parserSource='export function normalizeComponent() {return null}\n'
    const screeningSource='export function assessAutoRecommendationCandidate(){return null}\n'
    await mkdir(path.join(repo,'lib'),{recursive:true})
    await writeFile(path.join(repo,'lib','component-normalization.ts'),parserSource)
    await writeFile(path.join(repo,'lib','step3-candidate-screening.ts'),screeningSource)
    const backupDir=path.join(repo,'backups','firestore-step3','sample')
    const reportDir=path.join(repo,'reports','step3','dryrun')
    const planDir=path.join(repo,'reports','step3','migration-plan')
    for(const dir of [backupDir,reportDir,planDir]) await mkdir(dir,{recursive:true})
    const cats=['Cpu','M.B','Memory','Vga','SSD','Power','Case','Cooler']
    const categories=Object.fromEntries(cats.map(c=>[c,{before:692,after:692,documents:692}]))
    const docs=[];const plans=[]
    const parserSha=sha(parserSource);const screeningSha=sha(screeningSource)
    for(let i=0;i<5536;i++) {
      const category=cats[i%8],productId='example-'+String(i).padStart(5,'0')
      const docPath=`crawled_components/${category}/items/${productId}`
      const data=encodeValue({name:productId,specs:'소켓 AM5',price:10+i})
      docs.push(JSON.stringify({category,productId,path:docPath,updateTime:null,data}))
      plans.push(JSON.stringify({category,productId,docPath,sourceSpecsSha256:sha('소켓 AM5'),proposedFields:{specsData:{socket:'AM5'},specsMeta:{parserVersion:parserSha,source:'original-specs',schemaVersion:1,extractedAt:'2026-12-04'}},catalogScreening:{status:'candidate',autoRecommendationCandidate:true,reasons:[]},hadExistingSpecsData:false,hadExistingSpecsOverrides:false}))
    }
    const catalog=docs.join('\n')+'\n'
    const manifest={format:'computerzone-firestore-jsonl-v1',complete:true,projectId:'computerzone-176e4',totalDocuments:5536,categories,sha256:sha(catalog),bytes:Buffer.byteLength(catalog)}
    await writeFile(path.join(backupDir,'catalog.jsonl'),catalog)
    await writeFile(path.join(backupDir,'manifest.json'),JSON.stringify(manifest))
    const report={reportFormat:'computerzone-step3-dryrun-v1',parseErrors:0,totalDocuments:5536,parserSha256:parserSha,sourceManifestSha256:sha(JSON.stringify(manifest))}
    await writeFile(path.join(reportDir,'summary.json'),JSON.stringify(report))
    await writeFile(path.join(reportDir,'normalized-preview.jsonl'),docs.join('\n')+'\n')
    const plan=plans.join('\n')+'\n'
    await writeFile(path.join(planDir,'migration-plan.jsonl'),plan)
    const planSummary={format:'computerzone-step3-migration-plan-v1',totalDocuments:5536,withExistingSpecsData:0,withExistingOverrides:0,sourceBackup:backupDir,sourceReport:reportDir,backupSha256:manifest.sha256,parserSha256:parserSha,screeningSha256:screeningSha}
    await writeFile(path.join(planDir,'migration-plan-summary.json'),JSON.stringify(planSummary))
    const result=spawnSync(process.execPath,['scripts/step3/prepare-local-recovery.mjs','--plan',planDir,'--destination',external],{cwd:repo,encoding:'utf8',timeout:30000})
    assert.equal(result.status,0,(result.stdout||'')+'\n'+(result.stderr||''))
    const pathMatch=result.stdout.match(/복구 증빙 경로:\s*(.*recovery-proof\.json)/)
    assert.ok(pathMatch,'복구 경로 출력 누락: '+result.stdout)
    const proofPath=pathMatch[1].trim()
    const proof=JSON.parse(await readFile(proofPath,'utf8'))
    assert.deepEqual(proof.rehearsal,{apply:5536,rollback:5536})
    const expected={projectId:'computerzone-176e4',planHash:sha(plan),backupSha256:manifest.sha256,parserSha256:parserSha,screeningSha256:screeningSha,totalDocuments:5536}
    const valid=await verifyLocalRecoveryProof(proofPath,expected,repo)
    assert.equal(valid.verifiedFiles,12)
    await assert.rejects(()=>verifyLocalRecoveryProof(proofPath,{...expected,planHash:sha('wrong')},repo),/현재 계획/)
    await appendFile(path.join(path.dirname(proofPath),'backup','catalog.jsonl'),'tampered\n')
    await assert.rejects(()=>verifyLocalRecoveryProof(proofPath,expected,repo),/훼손/)
  } finally { await rm(work,{recursive:true,force:true}) }
})
