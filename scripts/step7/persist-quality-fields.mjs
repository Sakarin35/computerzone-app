/** Explicit local operator tool. Never imported by web/API routes. */
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {readAndVerifyManifest,assertProjectId,EXPECTED_PROJECT_ID,CATEGORIES} from '../step3/common.mjs';
import {buildQualityPlan,classifyQualityRow,mutateQualityRow,pilotRows,rowPath} from './quality-persistence-core.mjs';
const root=fs.realpathSync(fileURLToPath(new URL('../..',import.meta.url)));
const flags=new Map(),allowed=new Set(['--mode','--backup','--plan-sha','--confirm','--output']);
try{
 if(process.argv.includes('--help')){console.log('Modes: plan (offline), preflight, pilot, verify-pilot, apply, verify, rollback. --backup <verified Step3 backup dir> --output <new external report> [--plan-sha <digest>] [--confirm WRITE_QUALITY_PILOT|WRITE_QUALITY_ALL|ROLLBACK_QUALITY_FIELDS]');process.exit(0)}
 for(let i=2;i<process.argv.length;i+=2){const k=process.argv[i],v=process.argv[i+1];assert(allowed.has(k)&&!flags.has(k)&&v&&!v.startsWith('--'),'Invalid argument');flags.set(k,v);}
 assert.equal(fs.realpathSync(process.cwd()),root,'Run from repository root');
 const mode=flags.get('--mode');assert(['plan','preflight','pilot','verify-pilot','apply','verify','rollback'].includes(mode),'Invalid mode');
 const backup=fs.realpathSync(flags.get('--backup')),output=path.resolve(flags.get('--output'));
 const dir=fs.realpathSync(path.dirname(output)),rel=path.relative(root,dir);assert(rel&&(rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel)),'Report must be outside repository');
 assert(!fs.existsSync(output),'Report already exists');
 const {manifest,filePath}=await readAndVerifyManifest(backup);
 assert(manifest.bytes<=256*1024*1024,'Backup exceeds safety bound');
 const records=fs.readFileSync(filePath,'utf8').split(/\r?\n/).filter(Boolean).map(x=>JSON.parse(x));
 const {rows,report}=buildQualityPlan(records,manifest);
 const result={...report,mode,inspectionDocumentReads:0,transactionOperations:0,written:0,already:0,completed:false};
 // Never emit raw specs, document IDs or field values in report.
 const save=()=>fs.writeFileSync(output,JSON.stringify(result,null,2),{flag:'wx',mode:0o600});
 if(mode==='plan'){result.completed=true;save();console.log(JSON.stringify({summary:report.summary,planSha:report.planSha},null,2));process.exit(0)}
 assert.equal(flags.get('--plan-sha'),report.planSha,'Plan digest mismatch');
 const confirm={pilot:'WRITE_QUALITY_PILOT',apply:'WRITE_QUALITY_ALL',rollback:'ROLLBACK_QUALITY_FIELDS'}[mode];
 assert(confirm?flags.get('--confirm')===confirm:!flags.has('--confirm'),'Explicit confirmation mismatch');
 assertProjectId();assert(!process.env.FIRESTORE_EMULATOR_HOST,'Emulator refused');
 for(const k of ['GCLOUD_PROJECT','GOOGLE_CLOUD_PROJECT','NEXT_PUBLIC_FIREBASE_PROJECT_ID','COMPUTERZONE_V2_PROJECT_ID'])if(process.env[k])assert.equal(process.env[k],EXPECTED_PROJECT_ID,'Project mismatch: '+k);
 const {applicationDefault,initializeApp,deleteApp}=await import('firebase-admin/app');
 const {getFirestore,FieldPath,FieldValue}=await import('firebase-admin/firestore');
 const app=initializeApp({credential:applicationDefault(),projectId:EXPECTED_PROJECT_ID},'cz-quality-migration');
 try{
  const db=getFirestore(app);if(db.projectId)assert.equal(db.projectId,EXPECTED_PROJECT_ID);if(db.databaseId)assert.equal(db.databaseId,'(default)');
  const pilot=pilotRows(rows);
  async function check(list,expected){
   const counts={original:0,applied:0,missing:0,mismatch:0},problems=[];
   for(let i=0;i<list.length;i+=50){
    const slice=list.slice(i,i+50),docs=await db.getAll(...slice.map(r=>db.doc(rowPath(r))));
    result.inspectionDocumentReads+=docs.length;
    for(let j=0;j<docs.length;j++){const r=slice[j],s=classifyQualityRow(r,docs[j].exists?docs[j].data():null);counts[s]++;if(!expected.includes(s))problems.push({listingHash:r.listingHash,status:s});}
   }
   result.checks??=[];result.checks.push({counts,problems});
   assert.equal(problems.length,0,'Live state differs; no unsafe writes allowed');
  }
  if(mode==='preflight'||mode==='pilot'||mode==='apply'){
   // Detect changed catalog membership before any write. Other products are untouched.
   for(const c of CATEGORIES){const count=(await db.collection('crawled_components').doc(c).collection('items').count().get()).data().count;assert.equal(count,manifest.categories[c].documents,'Catalog count changed: '+c);}
   await check(rows,['original','applied']);
  }
  if(mode==='apply'){assert(pilot.length>0,'No pilot rows');await check(pilot,['applied']);}
  if(mode==='verify-pilot')await check(pilot,['applied']);
  if(mode==='verify')await check(rows,['applied']);
  if(mode==='rollback')await check(rows,['original','applied']);
  if(confirm){
   const target=mode==='pilot'?pilot:rows;
   for(const r of target){
    // Transaction may retry; counter counts successful transaction operations, not billed reads.
    const s=await mutateQualityRow(db,r,mode==='rollback'?'rollback':'apply',(...keys)=>new FieldPath(...keys),()=>FieldValue.delete());result[s]++;result.transactionOperations++;
    if((result.written+result.already)%100===0)console.log(`Processed ${result.written+result.already}/${target.length}`);
   }
   await check(target,[mode==='rollback'?'original':'applied']);
  }
  result.completed=true;
 }catch(e){result.error='Operation stopped; inspect checks and rerun same plan only if state matches';throw e;}
 finally{save();await deleteApp(app);console.log(JSON.stringify({summary:report.summary,mode,written:result.written,already:result.already,completed:result.completed},null,2));}
}catch(e){console.error('Stopped:',e.message);process.exitCode=1}
