/** Step 7-B-3: one explicitly approved read-only product snapshot, local-only pilot. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createHash,randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {EXPECTED_PROJECT_ID,assertProjectId} from '../step3/common.mjs';
import {pilotDataset,pilotPlan} from './run-blender-rendering-pilot.mjs';
import {createTargetInventory} from './export-target-models.mjs';
const {load}=createRequire(import.meta.url)('../step5/load-benchmark.cjs');
const {BUILD_SLOTS,DB_CATEGORY_BY_SLOT}=load('component-categories');
const {readCompleteSlot,checkedSnapshot,canonicalEvidenceKey}=load('recommendation-v2-catalog');
const {createBenchmarkCatalog}=load('benchmark-evidence-catalog');
const {searchRecommendationBuilds}=load('recommendation-build-search');
const {assessBenchmarkPlanBuild,BLENDER_QUALITY_PILOT_DATASET}=load('recommendation-benchmark-eligibility');
const {searchSingleReplacement}=load('recommendation-replacement');
const {calculateSystemPower}=load('system-power');
const {assessSupportSelection}=load('recommendation-support-policy');
const {readRecommendationEvidence}=load('recommendation-spec-evidence');
const {identifyBenchmarkModel}=load('benchmark-model-identity');
const {resolveEffectiveSpecs}=load('component-specs-schema');
const {parseRecommendationPlan}=load('recommendation-plan');
const sha=v=>createHash('sha256').update(v).digest('hex');
const elapsed=t=>Math.round((performance.now()-t)*100)/100;
const root=fs.realpathSync(fileURLToPath(new URL('../..',import.meta.url)));
const staging=new URL('../../data/benchmarks/staging/blender-cohort-review-20261211.json',import.meta.url);
export const CONFIRM='READ-ALL-8-PRODUCT-CATEGORIES';
const isInside=(base,p)=>{const rel=path.relative(base,p);return !rel||(!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel))};
function externalOutput(value){
 const output=path.resolve(value),dir=fs.realpathSync(path.dirname(output));if(!fs.statSync(dir).isDirectory()||isInside(root,dir)||path.extname(output).toLowerCase()!=='.json')throw Error('Output must be a JSON file outside repository in an existing directory');
 if(fs.existsSync(output))throw Error('Output exists');return path.join(dir,path.basename(output));
}
export function parseArgs(args,env=process.env){
 const opts={};for(let i=0;i<args.length;i+=2){const k=args[i],v=args[i+1];if(!['--confirm','--output','--retain-snapshot'].includes(k)||Object.hasOwn(opts,k)||!v||v.startsWith('--'))throw Error('Use --confirm '+CONFIRM+' --output <new external JSON>');opts[k]=v}
 if(opts['--confirm']!==CONFIRM||!opts['--output'])throw Error('Explicit all-eight product read confirmation required');
 if(env.GOOGLE_CLOUD_PROJECT!==EXPECTED_PROJECT_ID||(env.GCLOUD_PROJECT&&env.GCLOUD_PROJECT!==EXPECTED_PROJECT_ID)||env.FIRESTORE_EMULATOR_HOST)throw Error('Expected project must be explicitly selected; conflicting project or emulator rejected');
 const output=externalOutput(opts['--output']),snapshotOutput=opts['--retain-snapshot']?externalOutput(opts['--retain-snapshot']):null;
 if(snapshotOutput&&output.toLowerCase()===snapshotOutput.toLowerCase())throw Error('Snapshot and report must be distinct files');
 return {output,snapshotOutput};
}
export async function captureCatalog(page){
 const rows={};for(const slot of BUILD_SLOTS){try{rows[slot]=await readCompleteSlot(slot,page);if(!rows[slot].length)throw Error('empty-category');}catch(cause){const err=new Error('Category capture failed: '+DB_CATEGORY_BY_SLOT[slot],{cause});err.category=DB_CATEGORY_BY_SLOT[slot];err.code=typeof cause?.code==='number'?cause.code:undefined;throw err;}}return checkedSnapshot(rows);
}
export function scenarioPlans(){
 const rows=[];for(const workload of ['cpu-rendering','gpu-rendering'])for(const mode of ['balanced','custom'])for(const budget of [1000000,1500000,2500000])rows.push({id:`${workload}-${mode}-${budget}`,plan:pilotPlan(workload,mode,budget)});
 for(const budget of [1000000,1500000,2500000])rows.push({id:`cpu-prefer-integrated-${budget}`,plan:{...pilotPlan('cpu-rendering','balanced',budget),graphicsMode:'prefer-integrated'}});
 for(const brand of ['nvidia','amd'])rows.push({id:`gpu-${brand}-1500000`,plan:{...pilotPlan('gpu-rendering','balanced',1500000),gpuBrand:brand}});
 for(const {plan} of rows)assert(parseRecommendationPlan(plan).ok);return rows;
}
/** Verify staged artifact first, then remove CPU observations with changed or missing thread evidence.
 * No new model mapping or fallback score is inferred from this snapshot. */
export function preparePilot(snapshot,{quality=false}={}){
 if(typeof quality!=='boolean')throw Error('invalid quality profile');
 const bytes=fs.readFileSync(staging,'utf8'),p=pilotDataset('mixed',bytes),review=JSON.parse(bytes),expected=new Map(review.rows.filter(r=>r.slot==='cpu'&&r.chosen).map(r=>[r.modelKey,r.chosen.cpuThreads]));
 const inventory=createTargetInventory(false);for(const slot of ['cpu','vga'])for(const part of snapshot[slot])inventory.add(slot,part);
 const t=inventory.finish({}),eligible=new Map(t.models.filter(r=>r.eligibleListingCount>0).map(r=>[r.modelKey,r]));
 const invalidCpu=new Set();for(const part of snapshot.cpu){const r=identifyBenchmarkModel('cpu',part);if(!r.ok||!eligible.has(r.identity.key)||!expected.has(r.identity.key))continue;
  if(readRecommendationEvidence('cpu',part).evidence.threadCount.value!==expected.get(r.identity.key))invalidCpu.add(r.identity.key);
 }
 if(quality)p.dataset.datasetVersion=BLENDER_QUALITY_PILOT_DATASET;
 p.dataset.observations=p.dataset.observations.filter(o=>eligible.has(o.modelKey)&&!invalidCpu.has(o.modelKey));
 const active=new Set(p.dataset.observations.map(o=>o.modelKey));
 const coverage=Object.fromEntries(['cpu','vga'].map(slot=>{const rows=[...eligible.values()].filter(r=>r.slot===slot),matched=rows.filter(r=>active.has(r.modelKey));return [slot,{eligibleModels:rows.length,eligibleListings:rows.reduce((n,r)=>n+r.eligibleListingCount,0),coveredModels:matched.length,coveredListings:matched.reduce((n,r)=>n+r.eligibleListingCount,0),uncoveredModels:rows.filter(r=>!active.has(r.modelKey)).map(r=>r.modelKey)}]}));
 return {...p,coverage,invalidCpu:[...invalidCpu].sort(),catalog:createBenchmarkCatalog(p.dataset,{allowFixture:true}),provenance:p.provenance.filter(x=>active.has(x.modelKey))};
}
function snapshotIndex(snapshot){return Object.fromEntries(BUILD_SLOTS.map(s=>[s,new Map(snapshot[s].map(p=>[p.id,canonicalEvidenceKey(p)]))]))}
function verifyCandidate(c,plan,benchmark,index){
 const required=BUILD_SLOTS.filter(s=>c.branch==='discrete'||s!=='vga');assert.equal(Object.keys(c.parts).length,required.length);
 for(const s of required){const p=c.parts[s];assert(p&&index[s].get(p.id)===canonicalEvidenceKey(p),'selected product differs from captured snapshot');}
 const a=assessBenchmarkPlanBuild(c.parts,plan,benchmark),power=calculateSystemPower(c.parts,{graphicsMode:c.branch}),support=assessSupportSelection(c.parts,c.branch,power);
 assert(a.status!=='fail'&&a.budget?.withinBudget&&a.budget.spent===c.cost.total&&support.canSelect,'selected build failed recheck');
 assert.equal(c.cost.total,required.reduce((n,s)=>n+c.parts[s].price,0));
 return {a,power,support};
}
function publicBuild(c,plan,benchmark,index){
 const {a,power,support}=verifyCandidate(c,plan,benchmark,index);
 const evidence=slot=>{const e=a.coreEvidence[slot]?.primary;return e?{modelKey:a.coreEvidence[slot].identity.key,score:e.observation.score,sampleCount:e.observation.sampleCount,seriesId:e.series.id,unit:e.series.unit}:null};
 const parts=Object.fromEntries(BUILD_SLOTS.filter(s=>c.parts[s]).map(s=>{const p=c.parts[s];return [s,{name:p.name,price:p.price,listingHash:sha(s+'\0'+p.id)}]}));
 return {branch:c.branch,models:c.modelKeys,parts,total:c.cost.total,remaining:a.budget.remaining,groupSpent:a.budget.used,groupChecks:a.budget.groups,physical:a.base.compatibility.status,assessment:a.status,checks:a.base.compatibility.checks.map(({id,status,slots})=>({id,status,slots})),unknownChecks:c.unknownCheckIds,ramGB:resolveEffectiveSpecs(c.parts.memory).capacityGb??null,ssdGB:resolveEffectiveSpecs(c.parts.ssd).capacityGb??null,cpuEvidence:evidence('cpu'),gpuEvidence:evidence('vga'),power:{estimatedW:power.totalPower,requiredPsuW:power.selectionFloorW,selectedPsuW:power.psuRating.value,status:power.selectionStatus,cpuBasis:power.cpu,gpuBasis:power.gpu,otherPowerW:power.otherPower,otherComplete:power.otherComplete,manufacturerRecommendedPsuW:power.manufacturerRecommendedPsu.value,issues:power.issues},support:{psuStatus:support.psu.status,declaredGrade:support.psu.efficiency.value,coolingStatus:support.cooling.status,coolingReferenceW:support.cooling.basis.watts,coolingRatedW:support.cooling.rating.value,coolingRatingSource:support.cooling.rating.source,coolingMaximumKnown:support.cooling.maximumKnown,coolingType:support.cooling.type},pairMinimumCostProven:c.pairMinimumCostProven,purchaseReady:false};
}
const snapshotDigest=snapshot=>sha(canonicalEvidenceKey(Object.fromEntries(BUILD_SLOTS.map(s=>[s,[...snapshot[s]].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0)]))));
export function makeRetainedSnapshot(input,{startedAt,completedAt,captureMs}){
 const products=checkedSnapshot(input);if(BUILD_SLOTS.some(s=>!products[s].length))throw Error('Empty product category');
 if(!Number.isFinite(captureMs)||captureMs<0||!Number.isFinite(Date.parse(startedAt))||!Number.isFinite(Date.parse(completedAt))||Date.parse(completedAt)<Date.parse(startedAt))throw Error('Invalid snapshot capture metadata');
 return {format:'computerzone-step7-product-snapshot-v1',scope:'product-catalog-only',startedAt,completedAt,captureMs,sha256:snapshotDigest(products),products};
}
export function validateRetainedSnapshot(raw){
 if(!raw||raw.format!=='computerzone-step7-product-snapshot-v1'||raw.scope!=='product-catalog-only')throw Error('Invalid retained snapshot');
 const rebuilt=makeRetainedSnapshot(raw.products,raw);
 if(rebuilt.sha256!==raw.sha256||canonicalEvidenceKey(rebuilt)!==canonicalEvidenceKey(raw))throw Error('Retained snapshot digest or schema mismatch');
 return rebuilt;
}
export function evaluateSnapshot(input,{source='synthetic',captureMs=null,startedAt=null,completedAt=null,rawSnapshotRetained=false,onProgress=()=>{},strategy='legacy',compareLegacy=false,quality=false}={}){
 assert(['synthetic','live-read-only','retained-product-snapshot'].includes(source));assert(['legacy','indexed'].includes(strategy));const snapshot=checkedSnapshot(input);if(BUILD_SLOTS.some(s=>!snapshot[s].length))throw Error('Empty product category');
 const begin=performance.now(),p=preparePilot(snapshot,{quality}),index=snapshotIndex(snapshot),rows=[];
 const counts=Object.fromEntries(BUILD_SLOTS.map(s=>[DB_CATEGORY_BY_SLOT[s],snapshot[s].length]));
 const digest=snapshotDigest(snapshot);
 for(const {id,plan} of scenarioPlans()){
  const baselineStart=performance.now(),baseline=compareLegacy?searchRecommendationBuilds(snapshot,plan,p.catalog,{allowFixture:true,strategy:'legacy'}):null;const baselineMs=baseline?elapsed(baselineStart):null;
  const start=performance.now(),r=searchRecommendationBuilds(snapshot,plan,p.catalog,{allowFixture:true,strategy});assert(r.ok,'invalid scenario');const c=r.candidates[0];
  const selected=c?publicBuild(c,plan,p.catalog,index):null;const searchMs=elapsed(start),replacements=[];
  // Only two representative 150만원 balanced scenarios; reuse the same snapshot, no network.
  if(c&&plan.maxBudget===1500000&&id===`${plan.workload}-balanced-1500000`){
   for(const slot of BUILD_SLOTS.filter(s=>c.parts[s])){const st=performance.now(),q=searchSingleReplacement(c,slot,snapshot[slot],plan,p.catalog,{allowFixture:true});
    const options=q.candidates.map(next=>{for(const s of BUILD_SLOTS.filter(s=>c.parts[s]))if(s!==slot)assert.equal(canonicalEvidenceKey(next.parts[s]),canonicalEvidenceKey(c.parts[s]));assert.notEqual(next.ids[slot],c.ids[slot]);const b=publicBuild(next,plan,p.catalog,index);return {part:b.parts[slot],total:b.total,remaining:b.remaining,physical:b.physical,unknownChecks:b.unknownChecks,cpuEvidence:b.cpuEvidence,gpuEvidence:b.gpuEvidence}});
    replacements.push({slot,cap:q.cap,scanned:q.scanned,checked:q.checked,eligible:q.eligible,exhaustive:q.exhaustive,rejected:q.rejected,options,elapsedMs:elapsed(st)});
   }
  }
  const legacy=baseline?(assert(baseline.ok),{searchVersion:baseline.version,status:baseline.candidates.length?'selected':baseline.status,selected:baseline.candidates[0]?publicBuild(baseline.candidates[0],plan,p.catalog,index):null,search:baseline.search,searchMs:baselineMs}):null;
  rows.push({id,plan,searchVersion:r.version,legacy,status:c?'selected':r.status,selectionMethod:c?'deterministic-first-verified-candidate':null,providerCalls:0,search:r.search,branches:r.branches,diagnostics:r.diagnostics,searchMs,replacements,selected});onProgress({id,status:rows.at(-1).status,nodes:r.search.nodes,limited:r.search.limited,searchMs});
 }
 return {format:compareLegacy?'computerzone-step7b4ab-comparison-v1':'computerzone-step7b3-live-pilot-v1',source,strategy,comparisonSameSnapshot:compareLegacy,activationAllowed:false,purchaseReady:false,productData:source==='synthetic'?'Synthetic products; not actual market data':source==='retained-product-snapshot'?'Offline replay of retained product catalog; origin not independently authenticated':'Actual product snapshot; not a purchase-time recheck',benchmarkData:'Blender 4.5.0 Windows; conditional GPU reference mapping; mixed OptiX/HIP task throughput; offline-only fixture policy'+(quality?'; research support floor: 8 CPU cores / 8 GB discrete VRAM':''),snapshot:{startedAt,completedAt,counts,total:Object.values(counts).reduce((a,b)=>a+b,0),sha256:digest,captureMs,rawSnapshotRetained},benchmark:{...(quality?{supportProfile:BLENDER_QUALITY_PILOT_DATASET}:{}),archiveSha256:p.archiveSha256,stagingSha256:p.stagingSha256,observations:p.dataset.observations.length,coverage:p.coverage,cpuThreadEvidenceExcluded:p.invalidCpu,provenance:p.provenance},summary:{scenarios:rows.length,selected:rows.filter(r=>r.selected).length,limited:rows.filter(r=>r.search.limited).length,providerCalls:0,maxNodes:Math.max(...rows.map(r=>r.search.nodes)),totalEvaluationMs:elapsed(begin)},rows,limitations:['Local pilot, not production, not physical assembly, not global optimality.',rawSnapshotRetained?'Canonical product snapshot retained separately; not a complete Firestore backup or proof of source authenticity.':'No full snapshot retained; hash identifies input but cannot reconstruct historical catalog.','Custom caps are fixed experimental values, not user preference; no automatic budget relaxation.','GPU reference variants are conditional; application support and measured cooling remain unverified.',...(quality?['Research floor: GPU-rendering support CPU >=8 cores; CPU-rendering support discrete GPU >=8GB VRAM; integrated support remains unverified. Not official minimum requirements.']:[]),'Any current listing with a conflicting or missing CPU thread value conservatively excludes that model score, even if another listing is valid.','Only product catalog read; no account, quote, writes or external LLM.']};
}
export function writeReport(output,report){
 const temp=path.join(path.dirname(output),'.step7b3-'+randomUUID()+'.tmp');try{fs.writeFileSync(temp,JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});fs.linkSync(temp,output)}finally{if(fs.existsSync(temp))fs.unlinkSync(temp)}
}
async function main(){
 const args=process.argv.slice(2);if(args.length===1&&args[0]==='--help'){console.log('Use --confirm '+CONFIRM+' --output <new external JSON> [--retain-snapshot <new external JSON>] OR --replay <retained JSON> --output <new external JSON> [--quality]. No DB writes or LLM.');return;}
 if(args[0]==='--replay'){
  const quality=args.length===5&&args[4]==='--quality';
  if((args.length!==4&&!quality)||args[2]!=='--output')throw Error('Use --replay <retained JSON> --output <new external JSON> [--quality]');
  const input=fs.realpathSync(path.resolve(args[1])),output=externalOutput(args[3]),stat=fs.statSync(input);
  if(!stat.isFile()||stat.size>128*1024*1024||isInside(root,input))throw Error('Retained snapshot must be an external regular file, at most 128 MiB');
  const saved=validateRetainedSnapshot(JSON.parse(fs.readFileSync(input,'utf8')));
  const report=evaluateSnapshot(saved.products,{source:'retained-product-snapshot',strategy:'indexed',compareLegacy:true,quality,startedAt:saved.startedAt,completedAt:saved.completedAt,captureMs:saved.captureMs,rawSnapshotRetained:true,onProgress:r=>console.log(JSON.stringify(r))});
  writeReport(output,report);console.log(JSON.stringify({snapshot:report.snapshot,summary:report.summary,output},null,2));return;
 }
 const {output,snapshotOutput}=parseArgs(args);assertProjectId();pilotDataset(); // before SDK / reads
 const {initializeApp,applicationDefault,deleteApp}=await import('firebase-admin/app');const {getFirestore,FieldPath}=await import('firebase-admin/firestore');
 const app=initializeApp({credential:applicationDefault(),projectId:EXPECTED_PROJECT_ID},'step7b3-live-pilot');let snapshot,startedAt,completedAt,captureMs;
 try{const db=getFirestore(app),t=performance.now();startedAt=new Date().toISOString();
  snapshot=await db.runTransaction(tx=>captureCatalog(async(category,afterId,limit)=>{
   assert(Object.values(DB_CATEGORY_BY_SLOT).includes(category));let q=db.collection('crawled_components').doc(category).collection('items').orderBy(FieldPath.documentId()).limit(limit);if(afterId!==null)q=q.startAfter(afterId);
   const snap=await tx.get(q);return snap.docs.map(d=>({id:d.id,data:d.data()}));
  }),{readOnly:true});completedAt=new Date().toISOString();captureMs=elapsed(t);
 }finally{await deleteApp(app)}
 console.log('Product snapshot complete; evaluating locally. No further DB calls.');
 console.log(JSON.stringify({categoryCounts:Object.fromEntries(BUILD_SLOTS.map(s=>[DB_CATEGORY_BY_SLOT[s],snapshot[s].length])),captureMs}));
 if(snapshotOutput){writeReport(snapshotOutput,makeRetainedSnapshot(snapshot,{startedAt,completedAt,captureMs}));console.log('Canonical product snapshot saved locally; keep outside GitHub.');}
 const report=evaluateSnapshot(snapshot,{source:'live-read-only',strategy:'indexed',compareLegacy:true,startedAt,completedAt,captureMs,rawSnapshotRetained:!!snapshotOutput,onProgress:r=>console.log(JSON.stringify(r))});writeReport(output,report);console.log(JSON.stringify({snapshot:report.snapshot,summary:report.summary,output},null,2));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))main().catch(e=>{console.error('Pilot stopped; no completed report generated. '+(Object.values(DB_CATEGORY_BY_SLOT).includes(e.category)?`Category: ${e.category}. `:'')+(e.code!==undefined?`Error code: ${String(e.code).replace(/[^A-Za-z0-9_-]/g,'').slice(0,50)}. `:'')+'Check explicit approval, ADC/project, output, and catalog evidence.');process.exitCode=1});
