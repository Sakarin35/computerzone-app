import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pilotParts,pilotPlan} from '../scripts/step7/run-blender-rendering-pilot.mjs';
import {evaluateSnapshot,preparePilot} from '../scripts/step7/run-blender-live-pilot.mjs';
const {load}=createRequire(import.meta.url)('../scripts/step5/load-benchmark.cjs');
const {searchRecommendationBuilds:search}=load('recommendation-build-search');
const {assessBenchmarkPlanBuild}=load('recommendation-benchmark-eligibility');
const {assessSupportSelection}=load('recommendation-support-policy');
const plan=pilotPlan('gpu-rendering','balanced',1500000);
const single=()=>{const x=pilotParts();x.cpu=x.cpu.slice(0,1);x.vga=x.vga.filter(p=>p.id==='a1');return x};
const variant=(p,id,price,delta)=>({...structuredClone(p),id,price,specsData:{...structuredClone(p.specsData),...delta}});
const run=(x,strategy='indexed',opts={},input=plan)=>{const {catalog}=preparePilot(x);const r=search(x,input,catalog,{allowFixture:true,strategy,...opts});assert(r.ok);for(const c of r.candidates){assert.notEqual(assessBenchmarkPlanBuild(c.parts,input,catalog).status,'fail');assert(assessSupportSelection(c.parts,c.branch).canSelect);assert(c.cost.total<=input.maxBudget);}return r};
const stress=()=>{const x=single();x.power=[...Array.from({length:350},(_,i)=>variant(x.power[0],'bad-'+i,30000+i,{psuWatt:300})),...x.power];return x};
test('late PSU collision stress: legacy hits node limit, indexed preserves exact valid expensive PSU',()=>{const x=stress(),opts={maxNodes:300,maxNodesPerModelPair:300};const a=run(x,'legacy',opts),b=run(x,'indexed',opts);assert.equal(a.status,'search-limit');assert.equal(a.search.conflictByCheck['gpu-psu-watt'],292);assert.equal(b.status,'candidates-found');assert.equal(b.candidates[0].ids.power,'power');assert.equal(b.search.nodes,9);assert.equal(b.search.indexPrunedByCheck['gpu-psu-watt'],350);assert.equal(b.search.indexStats.checks,359);assert(b.search.exhaustive);assert(b.candidates[0].pairMinimumCostProven);});
test('all original 17 scenarios compare same snapshot and maintain selected models/prices and warnings',()=>{const r=evaluateSnapshot(pilotParts(),{strategy:'indexed',compareLegacy:true});assert(r.comparisonSameSnapshot);assert.equal(r.summary.selected,15);assert.equal(r.summary.limited,0);assert.equal(r.summary.providerCalls,0);for(const row of r.rows){assert.equal(row.status,row.legacy.status);assert.deepEqual(row.selected?.models,row.legacy.selected?.models);assert.equal(row.selected?.total,row.legacy.selected?.total);assert.deepEqual(row.selected?.unknownChecks,row.legacy.selected?.unknownChecks);assert.equal(row.searchVersion,'step7b4ab-indexed-v4');assert.equal(row.legacy.searchVersion,'step5e-build-search-v1');}});
test('pair-filter cache reused across distinct CPU listings, deterministic under reversed input',()=>{const x=single();x.cpu.push(variant(x.cpu[0],'cpu-alt',x.cpu[0].price,{}));const a=run(x);assert(a.search.indexStats.cacheHits>0);for(const list of Object.values(x))list.reverse();const b=run(x);assert.deepEqual(a.search,b.search);assert.deepEqual(a.candidates,b.candidates);});
test('incompatible socket, DDR, dimensions and storage pruned without removing unknown alternatives',()=>{const x=single();x.mb.unshift(variant(x.mb[0],'wrong-socket',10000,{socket:'AM4'}));x.memory.unshift(variant(x.memory[0],'wrong-ddr',10000,{ddr:'DDR4'}));x.case.unshift(variant(x.case[0],'short-case',10000,{maxGpuLengthMm:100}));const a=run(x);assert.equal(a.status,'candidates-found');for(const id of ['cpu-mb-socket','mb-ram-ddr','gpu-case-length'])assert(a.search.indexPrunedByCheck[id]>0,id);assert(a.candidates[0].unknownCheckIds.includes('cooling-actual-performance-unverified'));});
test('small multi-slot catalog agrees with exhaustive legacy minimum and selected physical listing',()=>{const x=single();for(const slot of ['mb','case','power','memory','ssd','cooler'])x[slot].push(variant(x[slot][0],slot+'-alt',x[slot][0].price+1000,{}));x.case[0].specsData.maxPsuLengthMm=100;x.power[1].specsData.psuLengthMm=90;x.memory[0].specsData.ddr='DDR4';const a=run(x,'legacy'),b=run(x);assert(a.search.exhaustive&&b.search.exhaustive);assert.deepEqual(a.candidates[0].ids,b.candidates[0].ids);assert.equal(a.candidates[0].cost.total,b.candidates[0].cost.total);assert(b.candidates[0].pairMinimumCostProven);});
test('index limit is incomplete, not infeasibility, no minimum-cost claim',()=>{const a=run(stress(),'indexed',{maxIndexChecks:1});assert.equal(a.status,'search-limit');assert(a.search.limited&&a.search.indexStats.limited);assert(!a.search.exhaustive);assert.equal(a.search.indexStats.checks,1);assert.equal(a.candidates.length,0);assert.throws(()=>run(single(),'indexed',{maxIndexChecks:0}));assert.throws(()=>run(single(),'invalid'));});
test('exhausted compatible domain reports exact cause rather than fabricated quote',()=>{const x=single();x.power[0].specsData.psuWatt=300;const a=run(x);assert.equal(a.status,'no-feasible-in-eligible-snapshot');assert(a.search.exhaustive);assert.equal(a.search.emptyDomains.power,1);assert.equal(a.search.indexPrunedByCheck['gpu-psu-watt'],1);});
test('cooling selection policy stays distinct from physical conflict and no score or cap is widened',()=>{const x=single();x.cooler[0].specsData.coolerRatedThermalW=50;const a=run(x);assert.equal(a.candidates.length,0);assert.equal(a.search.indexPrunedByCheck['cooling-below-policy'],1);assert.equal(a.search.rejected.confirmedConflict,0);const b=run(single(),'indexed',{},pilotPlan('gpu-rendering','custom',1000000));assert.equal(b.status,'missing-eligible-pool');assert.equal(b.candidates.length,0);});
test('unverified case length remains unknown and does not become a confirmed clash',()=>{const x=single();delete x.case[0].specsData.maxGpuLengthMm;const a=run(x);assert(a.candidates.length);assert(a.candidates[0].unknownCheckIds.includes('gpu-case-length'));assert.equal(a.search.indexPrunedByCheck['gpu-case-length'],undefined);});
test('5536-listing synthetic scale: same node caps, compatible quote and separate index-work accounting',()=>{const seed=pilotParts(),counts={cpu:366,vga:723,mb:635,memory:574,ssd:743,power:649,case:773,cooler:1073};const x=Object.fromEntries(Object.entries(counts).map(([slot,n])=>[slot,Array.from({length:n},(_,i)=>{const p=seed[slot][i%seed[slot].length];return variant(p,p.id+'-'+String(i).padStart(4,'0'),p.price+i*1000,{})})]));assert.equal(Object.values(x).flat().length,5536);const a=run(x,'legacy'),b=run(x);assert.equal(a.status,'candidates-found');assert.equal(b.status,'candidates-found');assert(b.search.nodes<a.search.nodes);assert(b.search.indexStats.checks<=b.search.indexStats.maxChecks);assert(!b.search.limited);assert(b.candidates[0].cost.total<=a.candidates[0].cost.total);assert(a.search.limited);});
test('identical and full-domain intersections require no repeated scans; exact narrowed domains are reused',()=>{
 const x=single();x.cpu.push(variant(x.cpu[0],'cpu-alt',x.cpu[0].price,{}));
 x.case.push(variant(x.case[0],'case-short',x.case[0].price,{maxGpuLengthMm:100}),variant(x.case[0],'case-shallow-psu',x.case[0].price,{maxPsuLengthMm:50}));
 const a=run(x,'legacy'),b=run(x);assert(a.search.exhaustive&&b.search.exhaustive);assert.deepEqual(a.candidates[0].ids,b.candidates[0].ids);
 assert(b.search.indexStats.intersectionFastPaths>0);assert(b.search.indexStats.intersectionCacheHits>0);assert(b.search.indexStats.intersectionCacheEntries<=4096);assert(b.search.indexStats.intersectionCacheReferences<=1000000);
});
test('CPU platform without any eligible RAM is rejected before GPU, PSU or case combinations; other platform survives',()=>{
 const x=single(),cpu=x.cpu[0],board=x.mb[0];
 x.cpu=[variant(cpu,'old-platform',10000,{socket:'AM4',ddr:'DDR4'}),cpu];
 // Exact identity must remain distinct to exercise model-pair traversal.
 x.cpu[0].name='AMD Ryzen 5 5600';x.cpu[0].specsData.threadCount=12;
 x.mb=[variant(board,'ddr4-board',10000,{socket:'AM4',ddr:'DDR4'}),board];
 x.mb[0].specs='CPU 소켓 AM4\n폼팩터 M-ATX';x.cooler[0].specsData.sockets=['AM4','AM5'];x.cooler[0].specs='CPU 쿨러';
 x.power=[...Array.from({length:100},(_,i)=>variant(x.power[0],'power-'+i,30000+i,{})),...x.power];
 const b=run(x,'indexed',{maxNodes:300,maxNodesPerModelPair:150});
 assert(b.candidates.length);assert.equal(b.candidates[0].ids.cpu,cpu.id);assert(b.search.indexStats.platformRejected>0);assert(b.search.indexPrunedByCheck['mb-ram-ddr']>0);
});

test('system power lower bound prunes PSU that meets GPU vendor requirement but fails total estimate',()=>{
 const x=single(); const good=x.power[0]; good.specsData.psuWatt=800;
 // GPU 200W + CPU 100W + missing other 150W -> 600W rounded policy.
 x.vga[0].specsData.gpuRecommendedPsuW=500;
 x.power=[...Array.from({length:350},(_,i)=>variant(good,'low-system-power-'+i,10000+i,{psuWatt:500})),good];
 const a=run(x,'legacy',{maxNodes:300,maxNodesPerModelPair:300}),b=run(x,'indexed',{maxNodes:300,maxNodesPerModelPair:300});
 assert.equal(a.status,'search-limit');assert.equal(b.status,'candidates-found');assert.equal(b.candidates[0].ids.power,good.id);
 assert.equal(b.search.indexStats.powerBoundPruned,350);assert(b.search.exhaustive);assert(b.candidates[0].pairMinimumCostProven);
});
test('fully measured low-power support is not pruned by the missing-evidence 150W allowance',()=>{
 const x=single();x.vga[0].specsData.gpuRecommendedPsuW=400;x.power[0].specsData.psuWatt=400;
 for(const slot of ['mb','memory','ssd','case','cooler'])for(const p of x[slot])p.specsData.maxElectricalPowerW=1;
 const a=run(x,'legacy'),b=run(x);assert.equal(a.status,'candidates-found');assert.equal(b.status,'candidates-found');assert.equal(b.candidates[0].power.recommendedPsu,400);assert.deepEqual(a.candidates[0].ids,b.candidates[0].ids);
});
test('mixed measured and unmeasured support domains preserve feasible fully measured completion',()=>{
 const x=single();x.vga[0].specsData.gpuRecommendedPsuW=400;x.power[0].specsData.psuWatt=400;
 for(const slot of ['mb','memory','ssd','case','cooler'])for(const p of x[slot])p.specsData.maxElectricalPowerW=1;
 const alt=variant(x.ssd[0],'unknown-ssd',x.ssd[0].price-1000,{});delete alt.specsData.maxElectricalPowerW;x.ssd.unshift(alt);
 const a=run(x,'legacy'),b=run(x);assert.equal(b.status,'candidates-found');assert.deepEqual(a.candidates[0].ids,b.candidates[0].ids);assert.notEqual(b.candidates[0].ids.ssd,alt.id);
});
