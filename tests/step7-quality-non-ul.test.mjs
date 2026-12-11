import {test} from 'node:test';import assert from 'node:assert/strict';import {createRequire} from 'node:module';
import {pilotParts,pilotPlan,pilotDataset} from '../scripts/step7/run-blender-rendering-pilot.mjs';
import {preparePilot,evaluateSnapshot,makeRetainedSnapshot} from '../scripts/step7/run-blender-live-pilot.mjs';
import {prepareComparison,evaluateComparison} from '../scripts/step8/blender-comparison.mjs';
const {load}=createRequire(import.meta.url)('../scripts/step5/load-benchmark.cjs');
const {benchmarkPolicyForDataset,nonUlProfile,BENCHMARK_METRICS}=load('recommendation-benchmark-policy');
const {checkCoreBenchmark,assessBenchmarkPlanBuild,BLENDER_QUALITY_PILOT_DATASET}=load('recommendation-benchmark-eligibility');
const {searchRecommendationBuilds}=load('recommendation-build-search');
const {searchSingleReplacement}=load('recommendation-replacement');
const {createBenchmarkCatalog}=load('benchmark-evidence-catalog');
const {productionBenchmarkDataset}=load('benchmark-production-rights');
const {runRecommendationV2}=load('recommendation-v2-service');
const {configuredV2Selection}=load('recommendation-ai-selection');
const pass='cz-non-ul-passmark-v1-test',geek='cz-non-ul-geekbench-v1-test';
test('two explicit non-UL profiles cover all 14 workloads, no restricted metric and no automatic source fallback',()=>{
 const all={office:['basic-office','multitasking','advanced-office'],gaming:['fhd','competitive','qhd','4k'],creative:['photo-design','fhd-editing','4k-editing'],rendering:['modeling','gpu-rendering','cpu-rendering','complex-scene']};
 for(const profile of [pass,geek])for(const [purpose,workloads] of Object.entries(all))for(const workload of workloads)for(const slot of ['cpu','vga']){
  const p=benchmarkPolicyForDataset(purpose,workload,slot,profile);for(const metric of [p.primary,...p.secondary]){assert(!/^(cpu-profile|time-spy|fire-strike|steel-nomad|speed-way|port-royal|night-raid|dxr-fps)/.test(metric));assert.equal(BENCHMARK_METRICS[metric].slot,slot)}
 }
 assert.equal(nonUlProfile('not-a-policy'),null);assert.equal(benchmarkPolicyForDataset('gaming','qhd','vga',pass).primary,'passmark-g3d-mark');assert.equal(benchmarkPolicyForDataset('gaming','qhd','vga',geek).primary,'gaming-gpu-fps-controlled');assert.equal(benchmarkPolicyForDataset('office','basic-office','cpu',geek).primary,'geekbench-single-core');
});
test('quality pilot 8-core and 8GB support floor excludes weak or missing support without a fabricated score',()=>{
 const x=pilotParts(),old=preparePilot(x).catalog,q=preparePilot(x,{quality:true}).catalog,p=pilotPlan('gpu-rendering');
 assert.equal(q.datasetVersion,BLENDER_QUALITY_PILOT_DATASET);assert.equal(checkCoreBenchmark('cpu',x.cpu[0],p,old).ok,true);assert.equal(checkCoreBenchmark('cpu',x.cpu[0],p,q).code,'pilot-support-minimum');
 assert.equal(checkCoreBenchmark('cpu',x.cpu[1],p,q).primary,null);const gpu=x.vga[0],plan=pilotPlan('cpu-rendering');gpu.specsData.vramGb=2;gpu.name='ASUS 지포스 GT710 SL EVO D5 2GB';gpu.specs='지포스 GT710 / GDDR5 / 2GB / 192 CUDA 코어 / 64bit';
 // GPU identity may fail before capacity; neither condition may be treated as pass.
 assert.equal(checkCoreBenchmark('vga',gpu,plan,q).ok,false);
 const g=pilotParts().vga.find(p=>p.specsData.vramGb>=8);assert.equal(checkCoreBenchmark('vga',g,plan,q).primary,null);
 delete x.cpu[1].specsData.coreCount;x.cpu[1].specs='';assert.equal(checkCoreBenchmark('cpu',x.cpu[1],p,q).ok,false);
});
test('quality selection, canonical assessment and replacement share policy and preserve hard budget',()=>{
 const x=pilotParts(),p=pilotPlan('gpu-rendering','balanced',2500000),q=preparePilot(x,{quality:true}).catalog,r=searchRecommendationBuilds(x,p,q,{allowFixture:true,strategy:'indexed'});assert(r.ok&&r.candidates.length);const c=r.candidates[0];assert.equal(c.parts.cpu.specsData.coreCount,8);assert(c.cost.total<=p.maxBudget);assert.equal(c.assessment.coreEvidence.cpu.primary,null);
 assert.equal(assessBenchmarkPlanBuild({...c.parts,cpu:x.cpu[0]},p,q).status,'fail');const next=searchSingleReplacement(c,'cpu',x.cpu,p,q,{allowFixture:true});assert(next.candidates.every(n=>n.parts.cpu.specsData.coreCount>=8));
});
test('quality replay identifies policy; step8 evaluator uses matching profile and preserves historical inputs',()=>{
 const snap=makeRetainedSnapshot(pilotParts(),{startedAt:'2026-12-12T00:00:00.000Z',completedAt:'2026-12-12T00:00:01.000Z',captureMs:1000});
 const report=evaluateSnapshot(snap.products,{source:'retained-product-snapshot',strategy:'indexed',compareLegacy:true,quality:true,rawSnapshotRetained:true});assert.equal(report.benchmark.supportProfile,BLENDER_QUALITY_PILOT_DATASET);assert.equal(report.rows.length,17);assert.equal(report.summary.providerCalls,0);
 for(const r of report.rows.filter(r=>r.selected&&r.plan.workload==='gpu-rendering'))assert.equal(r.selected.models.cpu,'cpu:amd:ryzen-7-7700');
 const input=prepareComparison(snap,report);assert.equal(input.bindings.supportProfile,BLENDER_QUALITY_PILOT_DATASET);assert.equal(evaluateComparison(snap,report,input).rows.length,18);const wrong=structuredClone(report);wrong.benchmark.supportProfile='unknown';assert.throws(()=>prepareComparison(snap,wrong),/Unknown support profile/);
});
test('both pilot versions and renamed pilot metadata remain forbidden in production',()=>{const d=pilotDataset().dataset;for(const version of [d.datasetVersion,BLENDER_QUALITY_PILOT_DATASET,pass])assert.throws(()=>productionBenchmarkDataset({...d,kind:'reviewed',datasetVersion:version}),/Offline/)});
test('production readiness no wrong primary fallback; GPU render requires GPU data even if graphics preference auto',async()=>{
 const d={...pilotDataset().dataset,kind:'reviewed',datasetVersion:pass,series:[],activeSeries:{},observations:[]};let opens=0;
 const p={...pilotPlan('gpu-rendering'),graphicsMode:'auto'};
 const deps={loadDataset:()=>d,openReader:async()=>{opens++;throw Error('reader sentinel')}};
 assert.equal((await runRecommendationV2({plan:p},deps)).body.status,'benchmark-not-ready');assert.equal(opens,0);
 const series={...pilotDataset().dataset.series[1],id:'gpu',reuseBasis:'synthetic',reviewedBy:'test'};d.series=[series];d.activeSeries={'blender-gpu':'gpu'};d.observations=[{seriesId:'gpu',modelKey:'vga:nvidia:rtx-5070:12gb',score:1,sampleCount:5,sourceUrl:series.sourceUrl}];
 assert.equal((await runRecommendationV2({plan:p},deps)).body.code,'catalog-unavailable');assert.equal(opens,1);
 assert.equal((await runRecommendationV2({plan:pilotPlan('cpu-rendering')},deps)).body.status,'benchmark-not-ready');assert.equal(opens,1);
});
test('OpenAI adapter requires both explicit flags, model and key, lazy and fixture-blocked',async()=>{
 const env={COMPUTERZONE_V2_AI_ENABLED:'true',COMPUTERZONE_V2_AI_EVIDENCE_TRANSFER_APPROVED:'true',COMPUTERZONE_V2_AI_MODEL:'test-model',OPENAI_API_KEY:'test-key'};let calls=0;
 const complete=async(req,signal,key)=>{calls++;assert.equal(req.model,'test-model');assert.equal(key,'test-key');assert(!JSON.stringify(req).includes(key));assert(signal instanceof AbortSignal);return {choices:[{finish_reason:'stop',message:{content:'{"candidateId":"C1","reasonIds":["budget"]}'}}]}};
 for(const k of Object.keys(env)){const e={...env};delete e[k];const cfg=configuredV2Selection(e,complete);assert.equal(cfg.transport,undefined);assert.equal(cfg.allowReviewedEvidenceTransfer,false)}
 const cfg=configuredV2Selection(env,complete);assert(cfg.allowReviewedEvidenceTransfer);assert.equal(calls,0);const signal=new AbortController().signal;await assert.rejects(()=>cfg.transport({datasetKind:'fixture'},signal));assert.equal(calls,0);assert.match(await cfg.transport({datasetKind:'reviewed'},signal),/C1/);assert.equal(calls,1);
});
test('non-UL reviewed-shaped synthetic API: canonical recheck and opt-in model choice; no real SDK',async()=>{
 const {catalogPart,checkedSnapshot}=load('recommendation-v2-catalog');const x=checkedSnapshot(pilotParts());
 const source='https://example.invalid/synthetic';const series={id:'test-gpu',metric:'blender-gpu',publisher:'synthetic only',sourceUrl:source,testVersion:'4.5.0-test',configuration:'synthetic',cohort:'synthetic',statistic:'median',unit:'samples/min',scope:'component',method:'public-component-aggregate',collectedAt:'2026-12-12T00:00:00.000Z',reuseBasis:'synthetic test only',reviewedBy:'test'};
 const obs=[['vga:nvidia:rtx-5050:8gb',100],['vga:nvidia:rtx-5060:8gb',200],['vga:nvidia:rtx-5070:12gb',300],['vga:amd:rx-9070:16gb',250]].map(([modelKey,score])=>({seriesId:series.id,modelKey,score,sampleCount:5,sourceUrl:source}));
 const d={schemaVersion:1,datasetVersion:pass,kind:'reviewed',series:[series],activeSeries:{'blender-gpu':series.id},observations:obs};
 assert.throws(()=>productionBenchmarkDataset({...d,datasetVersion:'old'}),/Explicit non-UL/);
 let provider=0,canonical=0;const selection=configuredV2Selection({COMPUTERZONE_V2_AI_ENABLED:'true',COMPUTERZONE_V2_AI_EVIDENCE_TRANSFER_APPROVED:'true',COMPUTERZONE_V2_AI_MODEL:'test',OPENAI_API_KEY:'fake'},async req=>{provider++;const body=JSON.parse(req.messages[1].content);assert(body.candidates.length>=2&&body.candidates.length<=5);assert(body.candidates.every(c=>c.cpu===null));return {choices:[{finish_reason:'stop',message:{content:JSON.stringify({candidateId:body.candidates[0].candidateId,reasonIds:['budget']})}}]}});
 const deps={...selection,searchStrategy:'indexed',loadDataset:()=>productionBenchmarkDataset(d),openReader:async()=>({readCatalog:async()=>x,readSelected:async ids=>{canonical++;return Object.fromEntries(Object.entries(ids).map(([s,id])=>[s,catalogPart(s,{id,data:x[s].find(p=>p.id===id)})]))}})};
 const plan=pilotPlan('gpu-rendering','balanced',2500000),out=await runRecommendationV2({plan},deps);assert.equal(out.body.kind,'selected',JSON.stringify(out));assert.equal(canonical,1);assert.equal(provider,1);assert.equal(out.body.view.method,'ai-selected');assert.equal(out.body.meta.providerCalls,1);assert(out.body.view.componentReasons.every(r=>r.benchmark===null));
});
