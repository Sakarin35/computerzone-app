/** Offline real-score / synthetic-product experiment. Never a production dataset. */
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import {createRequire} from 'node:module';import assert from 'node:assert/strict';
const require=createRequire(import.meta.url),{load}=require('../step5/load-benchmark.cjs');
const {BLENDER_PILOT_DATASET}=load('recommendation-benchmark-eligibility');
const {createBenchmarkCatalog}=load('benchmark-evidence-catalog');
const {selectRecommendationBuild}=load('recommendation-ai-selection');
const {base,manual,balanced}=require('../step5/generate-ui-preview.cjs');
const {previewCatalog}=await import('./prepare-blender-cohort-review.mjs');
const STAGING_SHA='b12bf1e7d041dd53f5b8ff5dc16325380218eddbd78081bf534e1ccd97aa2bc2';
const source='https://opendata.blender.org/download/';
const sha=s=>createHash('sha256').update(s).digest('hex');
export function pilotDataset(mode='mixed',bytes=fs.readFileSync(new URL('../../data/benchmarks/staging/blender-cohort-review-20261211.json',import.meta.url),'utf8')){
 assert(['mixed','nvidia','amd'].includes(mode),'invalid backend policy');
 assert.equal(sha(bytes.replace(/\r\n/g,'\n')),STAGING_SHA,'staged review changed; re-review required');
 const x=JSON.parse(bytes);assert.equal(x.activationAllowed,false);assert.equal(previewCatalog(x).lookups,184);
 const {CPU,OPTIX,HIP}=x.cohorts;
 const withoutBackend=({backend,id,...rest})=>rest;
 assert.deepEqual(withoutBackend(CPU),withoutBackend(OPTIX));assert.deepEqual(withoutBackend(CPU),withoutBackend(HIP));
 const backends=mode==='mixed'?['OPTIX','HIP']:mode==='nvidia'?['OPTIX']:['HIP'];
 const series=(metric,id,cohort,configuration)=>({id,metric,publisher:'Blender Open Data',sourceUrl:source,testVersion:'4.5.0',configuration,cohort,statistic:'median',unit:'samples/min',scope:'component',method:'public-component-aggregate',collectedAt:'2026-12-11T00:00:00.000Z',reuseBasis:'CC0-1.0; offline pilot only; GPU reference mapping conditional',reviewedBy:'7-B-1 cohort review; 7-B-2 experimental policy'});
 const config=`Windows; script ${CPU.scriptChecksum}; build ${CPU.blenderChecksum}; scenes ${JSON.stringify(CPU.sceneChecksums)}; time limit ${CPU.timeLimit}; ${CPU.bitness}`;
 const cpu=series('blender-cpu','pilot-cpu',CPU.id,config+'; CPU; catalog thread count matched');
 const gpu=series('blender-gpu','pilot-gpu',backends.map(b=>x.cohorts[b].id).join('+'),config+'; selected backend '+backends.join(' / ')+'; conditional reference model; task throughput not architecture-isolated');
 const selected=x.rows.filter(r=>r.chosen&&r.eligibleListingCount>0&&(r.status==='cpu-exact-review-ready'||(r.status==='gpu-reference-conditional'&&backends.includes(r.backend))));
 const observations=selected.map(r=>({seriesId:r.slot==='cpu'?cpu.id:gpu.id,modelKey:r.modelKey,score:r.chosen.median,sampleCount:r.chosen.sampleCount,sourceUrl:source}));
 const provenance=selected.map(r=>({modelKey:r.modelKey,backend:r.backend,originalCohort:r.chosen.cohortId,deviceName:r.chosen.deviceName,sampleCount:r.chosen.sampleCount,status:r.status,referenceUrl:r.referenceUrl}));
 const dataset={schemaVersion:1,datasetVersion:BLENDER_PILOT_DATASET,kind:'fixture',series:[cpu,gpu],activeSeries:{'blender-cpu':cpu.id,'blender-gpu':gpu.id},observations};
 createBenchmarkCatalog(dataset,{allowFixture:true});return {dataset,provenance,mode,archiveSha256:x.archiveSha256,stagingSha256:STAGING_SHA};
}
export function pilotParts(){const a=base();for(const p of a.cpu){p.specsData.cpuMaxPowerW=100;p.specsData.threadCount=p.id==='cpu2'?16:12;p.specsData.coreCount=p.id==='cpu2'?8:6}for(const p of a.vga)p.specsData.gpuPowerW=200;a.memory[0].specsData.capacityGb=32;a.memory[0].name='DDR5 32GB (synthetic)';a.memory[0].price=100000;return a}
export function pilotPlan(workload,mode='balanced',budget=1600000){return {...(mode==='balanced'?balanced:manual),purpose:'rendering',workload,maxBudget:budget,minRamGB:32,...(mode==='balanced'?{}:{allocation:{mode:'custom',limits:{cpu:300000,gpu:budget-800000,ram:100000,ssd:100000,others:300000}}})}}
export async function runPilot(){const p=pilotDataset(),cat=createBenchmarkCatalog(p.dataset,{allowFixture:true}),parts=pilotParts(),rows=[];
 for(const workload of ['cpu-rendering','gpu-rendering'])for(const mode of ['balanced','custom'])for(const budget of [1000000,1500000,2500000]){const plan=pilotPlan(workload,mode,budget),r=await selectRecommendationBuild(parts,plan,cat,{allowFixture:true});assert(r.ok);const c=r.selection?.candidate;rows.push({workload,mode,budget,status:r.status,providerCalls:r.providerCalls,searchNodes:r.search.search.nodes,searchLimited:r.search.search.limited,selected:c?{models:c.modelKeys,total:c.cost.total,slots:Object.keys(c.parts).length,physical:c.assessment.status,scoreCPU:c.assessment.coreEvidence.cpu?.primary?.observation.score??null,scoreGPU:c.assessment.coreEvidence.vga?.primary?.observation.score??null,unknownChecks:c.unknownCheckIds,reasonIds:r.selection.reasonIds}:null})}
 return {format:'computerzone-blender-rendering-pilot-v1',activationAllowed:false,productData:'synthetic fixtures, not current listings or measured system performance',scoreData:'actual Blender 4.5.0 Windows representative scores; conditional GPU labels',archiveSha256:p.archiveSha256,stagingSha256:p.stagingSha256,observations:p.dataset.observations.length,rows,provenance:p.provenance};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{const report=await runPilot();const args=process.argv.slice(2);assert(args.length===0||(args.length===2&&args[0]==='--output'),'usage: --output <new JSON path>');if(args.length)fs.writeFileSync(args[1],JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({observations:report.observations,rows:report.rows},null,2))}catch(e){console.error(e);process.exitCode=1}}
