/** Step 7-B: reproducible offline review, not an activation tool. */
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import {isDeepStrictEqual} from 'node:util';import {createRequire} from 'node:module';
import {prepareReview,sourceIdentity} from './prepare-blender-review.mjs';
const {load}=createRequire(import.meta.url)('../step5/load-benchmark.cjs');
const {parseBenchmarkDataset,createBenchmarkCatalog,compareBenchmarkEvidence}=load('benchmark-evidence-catalog');
const {productionBenchmarkDataset}=load('benchmark-production-rights');
const hash=b=>createHash('sha256').update(b).digest('hex');
const canonical=x=>x===null||typeof x!=='object'?JSON.stringify(x):Array.isArray(x)?`[${x.map(canonical).join(',')}]`:`{${Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+canonical(x[k])).join(',')}}`;
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const URL='https://opendata.blender.org/download/';
export const POLICY={version:'4.5.0',os:'Windows',minimumSamples:5,cohorts:{CPU:'7dc3a35cf2ef1e06a5f372a19a224c2a357fd69b29203201d2ed953265908095',OPTIX:'6ce55bebf20aff265fc3e93a3745881161883434aea09dd263b42f4758d82c38',HIP:'f8e5a14f9bb3152be6e78ec750e3d9532d290344cb4a1b3385d24cf97676aeb3'}};
// GPU reference-spec hypotheses only. These don't prove measured board VRAM and cannot be activated by this tool.
const NV='https://www.nvidia.com/en-us/geforce/graphics-cards/compare/';
const AMD='https://www.amd.com/en/products/graphics/desktops/radeon.html';
const AMD6='https://www.amd.com/en/products/graphics/desktops/radeon/6000-series.html';
const AMD7='https://www.amd.com/en/products/graphics/gaming/vram.html';
const AMDS='https://www.amd.com/en/products/specifications/graphics.html';
export const REFERENCE=Object.freeze(Object.fromEntries([
 ...['rtx-5090:32gb','rtx-5080:16gb','rtx-5070-ti:16gb','rtx-5070:12gb','rtx-5060:8gb','rtx-5050:8gb','rtx-4080-super:16gb','rtx-4070-ti:12gb','rtx-4070-super:12gb','rtx-4060:8gb','rtx-3070:8gb','rtx-3070-ti:8gb','rtx-3090:24gb','rtx-2060-super:8gb','gtx-1660-super:6gb','gtx-1650-super:4gb'].map(k=>['vga:nvidia:'+k,NV]),
 ...['rx-6600-xt:8gb','rx-6600:8gb','rx-6650-xt:8gb','rx-6700-xt:12gb','rx-6800-xt:16gb','rx-6800:16gb'].map(k=>['vga:amd:'+k,AMD6]),
 ...['rx-7600:8gb','rx-7700-xt:12gb','rx-7800-xt:16gb','rx-7900-xtx:24gb'].map(k=>['vga:amd:'+k,AMD7]),['vga:amd:rx-7900-gre:16gb',AMDS],...['rx-9070-xt:16gb','rx-9070:16gb'].map(k=>['vga:amd:'+k,AMD])
]));
// Even if only one target variant exists, known globally ambiguous model labels are excluded.
const ambiguous=new Set(['rtx-3050','rtx-3060','rtx-3060-ti','rtx-3080','rtx-4060-ti','rtx-5060-ti','rtx-4070','rx-9060-xt','gtx-1650','gt-1030','gt-610','gt-710','gt-730','rx-580-2048sp']);
function selection(aggregate){
 assert(isDeepStrictEqual(aggregate.selection,{version:POLICY.version,os:POLICY.os,minimumSamples:POLICY.minimumSamples}),'Unexpected selection');
 const ids={};for(const [backend,prefix] of Object.entries(POLICY.cohorts)){const matches=Object.keys(aggregate.cohorts).filter(k=>k.startsWith(prefix));assert(matches.length===1,'Missing/ambiguous cohort');const id=matches[0],m=aggregate.cohorts[id];assert(hash(canonical(m))===id&&m.backend===backend&&m.version===POLICY.version&&m.os===POLICY.os,'Cohort integrity');ids[backend]=id;}
 const base=Object.fromEntries(Object.entries(aggregate.cohorts[ids.CPU]).filter(([k])=>k!=='backend'));
 for(const id of Object.values(ids))assert(isDeepStrictEqual(base,Object.fromEntries(Object.entries(aggregate.cohorts[id]).filter(([k])=>k!=='backend'))),'Cohort configuration differs beyond backend');return ids;
}
export function verifyInputs(t,a,r,tBytes,aBytes){
 assert(t.scope==='live-cpu-gpu-read-only'&&t.eligibilityVerified===true&&t.completeTargetCategories===true&&t.completeCatalog===false,'Expected complete CPU/GPU target read');
 assert(t.source?.consistency==='single-read-only-transaction'&&a.source?.license==='CC0-1.0','Source evidence invalid');
 assert(r.inputHashes?.targets===hash(tBytes)&&r.inputHashes?.aggregate===hash(aBytes),'Input hash mismatch');
 const {inputHashes,...rest}=r;assert(isDeepStrictEqual(prepareReview(t,a),rest),'Review cannot be reproduced');
 for(const slot of ['cpu','vga']){const ms=t.models.filter(m=>m.slot===slot),c=t.counts[slot];assert(ms.every(m=>Number.isSafeInteger(m.listingCount)&&m.listingCount>0&&Number.isSafeInteger(m.eligibleListingCount)&&m.eligibleListingCount>=0&&m.eligibleListingCount<=m.listingCount&&m.threadCounts.every(n=>Number.isSafeInteger(n)&&n>0)),'Invalid target counts');assert(ms.reduce((s,m)=>s+m.listingCount,0)===c.identifiedAfterFilters&&ms.reduce((s,m)=>s+m.eligibleListingCount,0)===c.eligibleIdentified&&c.total===t.source.categoryCounts[slot==='cpu'?'Cpu':'Vga']&&c.screeningMissing===0,'Target count mismatch');}
 assert(r.archiveSha256===a.source.archiveSha256,'Archive mismatch');return true;
}
export function buildCohortReview(t,a,r){
 const ids=selection(a), targetMap=new Map(t.models.map(x=>[x.modelKey,x]));
 const baseCounts=new Map();for(const m of t.models.filter(m=>m.slot==='vga')){const base=m.modelKey.split(':').slice(0,3).join(':');baseCounts.set(base,(baseCounts.get(base)??0)+1)}
 const rows=r.rows.map(r=>{
  const t=targetMap.get(r.modelKey);assert(t&&t.listingCount===r.listingCount&&t.eligibleListingCount===r.eligibleListingCount,'Target/review mismatch');
  const [slot,brand,model,capacity,...variant]=t.modelKey.split(':');const backend=slot==='cpu'?'CPU':brand==='nvidia'?'OPTIX':'HIP';
  const cs=r.candidates.filter(c=>c.cohortId===ids[backend]&&c.meetsMinimum);let status,chosen=null,referenceUrl=null;
  if(!t.eligibleListingCount)status='no-eligible-listing';
  else if(!r.candidates.length)status='no-label';
  else if(!cs.length)status='insufficient-in-selected-cohort';
  else if(slot==='cpu'){
   if(t.threadCounts.length!==1)status='thread-evidence-conflict';
   else if(cs.length!==1||cs[0].cpuThreads!==t.threadCounts[0]||sourceIdentity({slot,deviceName:cs[0].deviceName})!==t.modelKey)status='cpu-label-or-cohort-conflict';
   else {status='cpu-exact-review-ready';chosen=cs[0]}
  }else if(variant.length||ambiguous.has(model)||(baseCounts.get(`${slot}:${brand}:${model}`)??0)>1)status='gpu-variant-ambiguous';
  else if(!REFERENCE[t.modelKey])status='gpu-reference-missing';
  else if(cs.length!==1)status='gpu-alias-cohorts-unmerged';
  else {
   const ident=sourceIdentity({slot,deviceName:cs[0].deviceName});
   if(!ident||typeof ident==='string'||ident.base!==`${slot}:${brand}:${model}`||(ident.capacity!==null&&ident.capacity!==capacity))status='gpu-label-conflict';
   else {status='gpu-reference-conditional';chosen=cs[0];referenceUrl=REFERENCE[t.modelKey]}
  }
  return {modelKey:t.modelKey,slot,eligibleListingCount:t.eligibleListingCount,listingCount:t.listingCount,backend,status,chosen,referenceUrl};
 });
 assert(rows.length===t.models.length&&new Set(rows.map(x=>x.modelKey)).size===rows.length,'Incomplete review');
 const coverage={};for(const slot of ['cpu','vga']){const group=rows.filter(r=>r.slot===slot),eligible=group.filter(r=>r.eligibleListingCount>0);coverage[slot]={allModels:group.length,eligibleModels:eligible.length,eligibleListings:eligible.reduce((s,r)=>s+r.eligibleListingCount,0),byStatus:{}};for(const r of group){const o=coverage[slot].byStatus[r.status]??={models:0,eligibleListings:0};o.models++;o.eligibleListings+=r.eligibleListingCount}}
 const cohortMeta=Object.fromEntries(Object.entries(ids).map(([backend,id])=>[backend,{id,...a.cohorts[id]}]));
 return {format:'computerzone-blender-cohort-review-v1',activationAllowed:false,archiveSha256:a.source.archiveSha256,selection:a.selection,cohorts:cohortMeta,coverage,rows,limitations:['CPU exact label and catalog thread count; catalog truth and repeated submissions are not independently verified.','GPU reference inference is conditional, not measured VRAM confirmation. No ambiguous variant copying.','OptiX and HIP remain separate series; no cross-backend ranking authorized.','Minimum five submissions, not five independent users.','Rendering only; not a gaming, Photoshop or whole-PC score.']};
}
export function previewCatalog(staging){
 // Build parser-compatible data in memory only. Do not serialize a reviewed/active production dataset.
 assert(staging.activationAllowed===false&&staging.format==='computerzone-blender-cohort-review-v1','Invalid staging');
 const series=[],observations=[];
 for(const [backend,c] of Object.entries(staging.cohorts)){
  const id=`blender-450-${backend.toLowerCase()}`,metric=backend==='CPU'?'blender-cpu':'blender-gpu';
  series.push({id,metric,publisher:'Blender Open Data',sourceUrl:URL,testVersion:'4.5.0',configuration:`Windows; ${backend}; script ${c.scriptChecksum}; build ${c.blenderChecksum}; scene checksums ${JSON.stringify(c.sceneChecksums)}`,cohort:c.id,statistic:'median',unit:'samples/min',scope:'component',method:'public-component-aggregate',collectedAt:'2026-12-11T00:00:00.000Z',reuseBasis:'CC0-1.0; offline schema validation only',reviewedBy:'offline-schema-check-only'});
  for(const r of staging.rows.filter(r=>r.backend===backend&&r.chosen)){observations.push({seriesId:id,modelKey:r.modelKey,score:r.chosen.median,sampleCount:r.chosen.sampleCount,sourceUrl:URL})}
 }
 const dataset={schemaVersion:1,datasetVersion:'blender-450-offline-schema-preview',kind:'reviewed',series,activeSeries:{},observations};
 const parsed=productionBenchmarkDataset(dataset);const checks={series:parsed.series.length,observations:parsed.observations.length,activeSeries:Object.keys(parsed.activeSeries).length,lookups:0,crossBackendComparable:false};
 for(const s of series){const catalog=createBenchmarkCatalog({...dataset,activeSeries:{[s.metric]:s.id}});for(const o of observations.filter(o=>o.seriesId===s.id)){const e=catalog.lookup({slot:s.metric==='blender-cpu'?'cpu':'vga',key:o.modelKey},s.metric);assert(e?.observation.score===o.score,'Lookup mismatch');checks.lookups++}}
 const a=observations.find(o=>o.seriesId==='blender-450-optix'),b=observations.find(o=>o.seriesId==='blender-450-hip');
 if(a&&b){const e=o=>createBenchmarkCatalog({...dataset,activeSeries:{'blender-gpu':o.seriesId}}).lookup({slot:'vga',key:o.modelKey},'blender-gpu');assert(compareBenchmarkEvidence(e(a),e(b))===null,'Cross backend comparison allowed')}
 return checks;
}
export function compareVersions(t,comparison){
 assert(comparison.format==='computerzone-blender-version-comparison-v1'&&comparison.activationAllowed===false,'Invalid comparison');
 return Object.entries(comparison.aggregates).map(([version,a])=>{const r=prepareReview(t,a);const eligible=r.rows.filter(r=>r.eligibleListingCount>0);const summarize=(slot,filter)=>{const rows=eligible.filter(r=>r.modelKey.startsWith(slot+':')&&filter(r));return {models:rows.length,listings:rows.reduce((s,r)=>s+r.eligibleListingCount,0)}};const perCohort=Object.entries(a.cohorts).map(([id,c])=>({id,backend:c.backend,...summarize(c.backend==='CPU'?'cpu':'vga',r=>r.candidates.some(x=>x.cohortId===id&&x.meetsMinimum))}));return {version,accepted:a.summary.accepted,cpu:summarize('cpu',r=>r.candidates.some(c=>c.meetsMinimum)),gpu:summarize('vga',r=>r.candidates.some(c=>c.meetsMinimum)),perCohort};});
}
function main(){const args=process.argv.slice(2),opts={};for(let i=0;i<args.length;i+=2){const k=args[i],v=args[i+1];assert(['--targets','--aggregate','--review','--versions','--output'].includes(k)&&v&&!v.startsWith('--')&&!Object.hasOwn(opts,k),'Invalid arguments');opts[k]=v}for(const k of ['--targets','--aggregate','--review','--output'])assert(opts[k],`Missing ${k}`);const tb=fs.readFileSync(opts['--targets']),ab=fs.readFileSync(opts['--aggregate']),rb=fs.readFileSync(opts['--review']);const [t,a,r]=[tb,ab,rb].map(b=>JSON.parse(b));verifyInputs(t,a,r,tb,ab);const out=buildCohortReview(t,a,r);out.inputHashes={targets:hash(tb),aggregate:hash(ab),review:hash(rb)};out.schemaPreview=previewCatalog(out);if(opts['--versions']){const vb=fs.readFileSync(opts['--versions']),v=JSON.parse(vb);assert(Object.values(v.aggregates).every(x=>x.source.archiveSha256===a.source.archiveSha256),'Version archive mismatch');assert(isDeepStrictEqual(v.aggregates[POLICY.version],a),'Selected aggregate differs from scan');out.versionComparison=compareVersions(t,v);out.gpuDeviceFields=v.deviceFields;out.gpuSystemDeviceFields=v.systemDeviceFields;out.inputHashes.versions=hash(vb)}fs.writeFileSync(opts['--output'],JSON.stringify(out,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({coverage:out.coverage,schemaPreview:out.schemaPreview},null,2));}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{main()}catch(e){console.error(e.message);process.exitCode=1}}
