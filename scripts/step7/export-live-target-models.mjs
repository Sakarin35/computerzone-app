/** Explicitly approved CPU/GPU-only read. No raw DB backup, no DB mutation. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {EXPECTED_PROJECT_ID,assertProjectId} from '../step3/common.mjs';
import {createTargetInventory} from './export-target-models.mjs';
const {load}=createRequire(import.meta.url)('../step5/load-benchmark.cjs');
const {readCompleteSlot}=load('recommendation-v2-catalog');
export const CONFIRM='READ-CPU-GPU-ONLY';
export function parseArgs(args,env=process.env){
 const opts={};for(let i=0;i<args.length;i+=2){const k=args[i],v=args[i+1];if(!['--confirm','--output'].includes(k)||Object.hasOwn(opts,k)||!v||v.startsWith('--'))throw Error('Use --confirm READ-CPU-GPU-ONLY --output <new JSON>');opts[k]=v;}
 if(opts['--confirm']!==CONFIRM||!opts['--output'])throw Error('Explicit CPU/GPU read confirmation required');
 if(env.GOOGLE_CLOUD_PROJECT!==EXPECTED_PROJECT_ID||(env.GCLOUD_PROJECT&&env.GCLOUD_PROJECT!==EXPECTED_PROJECT_ID)||env.FIRESTORE_EMULATOR_HOST)throw Error('Expected production project must be explicitly selected; conflicting project or emulator rejected');
 const output=path.resolve(opts['--output']);if(fs.existsSync(output)||!fs.statSync(path.dirname(output)).isDirectory())throw Error('Output must be a new file in an existing directory');return {output};
}
export async function buildLiveTargets(page,{startedAt=new Date().toISOString()}={}){
 const inventory=createTargetInventory(false);const categoryCounts={};
 for(const slot of ['cpu','vga']){const parts=await readCompleteSlot(slot,page);categoryCounts[slot==='cpu'?'Cpu':'Vga']=parts.length;for(const p of parts)inventory.add(slot,p);}
 if(!categoryCounts.Cpu||!categoryCounts.Vga)throw Error('Empty target category; no complete inventory');
 const report=inventory.finish({startedAt,completedAt:new Date().toISOString(),categoryCounts,projectId:EXPECTED_PROJECT_ID,consistency:'single-read-only-transaction',description:'CPU and GPU only; no raw listing data retained'});
 return {...report,scope:'live-cpu-gpu-read-only',completeCatalog:false,completeTargetCategories:true,eligibilityVerified:true,notes:['Only Cpu and Vga categories read in one read-only transaction; the six other categories were not audited.','Eligibility is historical at this read snapshot and only the existing individual candidate filter, not whole-build compatibility. Unidentified or excluded listings are separately counted.']};
}
async function main(){
 if(process.argv.slice(2).includes('--help')){console.log('Set GOOGLE_CLOUD_PROJECT and use --confirm READ-CPU-GPU-ONLY --output <new JSON>. Read-only ADC credentials required.');return;}
 const {output}=parseArgs(process.argv.slice(2));assertProjectId();
 const {initializeApp,applicationDefault,deleteApp}=await import('firebase-admin/app');
 const {getFirestore,FieldPath}=await import('firebase-admin/firestore');
 const app=initializeApp({credential:applicationDefault(),projectId:EXPECTED_PROJECT_ID},'step7-target-read');
 try{
  const db=getFirestore(app);const startedAt=new Date().toISOString();
  const report=await db.runTransaction(tx=>buildLiveTargets(async(category,afterId,limit)=>{
   if(!['Cpu','Vga'].includes(category))throw Error('Unexpected category');
   let q=db.collection('crawled_components').doc(category).collection('items').orderBy(FieldPath.documentId()).limit(limit);
   if(afterId!==null)q=q.startAfter(afterId);
   const snap=await tx.get(q);return snap.docs.map(d=>({id:d.id,data:d.data()}));
  },{startedAt}),{readOnly:true});
  fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
  console.log(JSON.stringify({scope:report.scope,categoryCounts:report.source.categoryCounts,uniqueModels:report.models.length,counts:report.counts},null,2));
 }finally{await deleteApp(app);}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(()=>{console.error('Target export stopped. Check confirmation, output path, read-only ADC/project access, and catalog evidence format. No partial output is written before successful read.');process.exitCode=1;});
