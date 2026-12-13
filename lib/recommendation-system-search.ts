/** E1: shared bounded system search, used by CLI replay and private server endpoint. */
import type {CatalogSnapshot} from './recommendation-v2-catalog'
import type {SurveyCandidate} from './step5-survey-constraints'
import type {BuildSlot} from './component-categories'
import {systemPolicy,rankSystemCandidates,chooseSystemResults,utilityCore} from './recommendation-system-utility'
import {calibratedPortfolio,highRefreshTarget} from './recommendation-system-calibration'
import {createBenchmarkCatalog,type BenchmarkDataset,type BenchmarkCatalog} from './benchmark-evidence-catalog'
import {productionBenchmarkDataset} from './benchmark-production-rights'
import {isLocalResearchDataset,benchmarkPolicyForDataset} from './recommendation-benchmark-policy'
import {isSupportOnly,pilotGpuRequired,checkCoreBenchmark} from './recommendation-benchmark-eligibility'
import {allowsIntegratedGpu} from './recommendation-requirements'
import {baseRequirementsFor,type RecommendationPlan} from './recommendation-plan'
import {createRamPurchasePool} from './recommendation-ram-configuration'
import {classifySsd} from './recommendation-ssd-performance'
import {searchRecommendationBuilds,type BuildCandidate,type BuildSearchOptions} from './recommendation-build-search'
import {checkPlanCandidate} from './recommendation-plan-constraints'
import {resolveEffectiveSpecs} from './component-specs-schema'
import {readRecommendationEvidence} from './recommendation-spec-evidence'
import {readPsuEfficiencyGrade,readCoolerThermalRating} from './recommendation-support-policy'
import {refineSupportCandidates,representativeCandidates} from './recommendation-hybrid'
type Profile={id:string;filters:Partial<CatalogSnapshot>}
type Search=Extract<ReturnType<typeof searchRecommendationBuilds>,{ok:true}>
const completed=(r:Search)=>!r.search.limited&&(r.search.exhaustive||r.branches.every(b=>b.exhaustive||b.missingSlots.length>0))
const positive=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>0
export function systemReady(dataset:BenchmarkDataset,p:RecommendationPlan){const has=(s:'cpu'|'vga')=>{if(isSupportOnly(p,s,dataset))return true;const id=dataset.activeSeries[benchmarkPolicyForDataset(p.purpose,p.workload,s,dataset.datasetVersion).primary];return !!id&&dataset.observations.some(o=>o.seriesId===id)};return has('cpu')&&((allowsIntegratedGpu(baseRequirementsFor(p))&&!pilotGpuRequired(p,dataset))||has('vga'))}
export function systemProfiles(plan:RecommendationPlan,pools:CatalogSnapshot,benchmarks:BenchmarkCatalog,{calibrated=false}={}):Profile[]{
 const policy=systemPolicy(plan),office=plan.purpose==='office',spec=(p:SurveyCandidate)=>resolveEffectiveSpecs(p),f=(slot:BuildSlot,predicate:(p:SurveyCandidate)=>boolean)=>pools[slot].filter(predicate),budget=plan.maxBudget;
 const cpuCap=office?Math.min(350000,Math.floor(budget*.40)):Math.floor(budget*(plan.workload==='cpu-rendering'?.55:plan.workload==='gpu-rendering'?.25:.37));
 const economical=f('cpu',p=>p.price<=cpuCap),economy2=f('cpu',p=>p.price<=Math.floor(cpuCap*.70));
 const gpuEconomy=f('vga',p=>p.price<=Math.floor(budget*.50));
 const fastSsd=f('ssd',p=>{const s=spec(p);return (s.pcieGeneration??0)>=4&&(s.advertisedReadMBps??0)>=Math.min(3500,policy.ssdReadTarget)&&(s.advertisedWriteMBps??0)>=Math.min(1800,policy.ssdWriteTarget)});
 const fast5=f('ssd',p=>{const s=spec(p);return s.pcieGeneration===5&&(s.advertisedReadMBps??0)>=7000&&(s.advertisedWriteMBps??0)>=5000});
 const ramTarget=f('memory',p=>(p.ramPurchase?.totalCapacityGb??0)>=policy.ramTargetGB),ssdTarget=fastSsd.filter(p=>(spec(p).capacityGb??0)>=policy.ssdTargetGB);
 const boards=f('mb',p=>{const s=spec(p);return (s.memorySlots??0)>=4||(s.m2Slots??0)>=2||(s.mbGpuPcieGeneration??0)>=4&&(s.mbUsbAPortsDeclared??0)>=6});
 const power=f('power',p=>['bronze','silver','gold','platinum','titanium'].includes(readPsuEfficiencyGrade(p).value??''));
 const cases=f('case',p=>(spec(p).caseIncludedFanCount??0)>=2),coolers=f('cooler',p=>{const w=readCoolerThermalRating(p).value;return positive(w)&&w>=150});
 const profiles:Profile[]=[{id:'core-value',filters:{cpu:economical}},{id:'core-economy',filters:{cpu:economy2,...(!office&&plan.workload!=='cpu-rendering'?{vga:gpuEconomy}:{})}},{id:'storage-known-gen4',filters:{ssd:fastSsd}},{id:'memory-target',filters:{memory:ramTarget}},{id:'board-expansion',filters:{mb:boards}},{id:'psu-efficiency',filters:{power}},{id:'case-fans',filters:{case:cases}},{id:'cooling-rating',filters:{cooler:coolers}},{id:'support-quality',filters:{power,case:cases,cooler:coolers}},{id:'balanced-reserve',filters:{cpu:economical,ssd:fastSsd,memory:ramTarget,mb:boards,power,case:cases}},{id:'capacity-and-storage',filters:{cpu:economical,memory:ramTarget,ssd:ssdTarget}}];
 if(!office&&budget>=1500000)profiles.push({id:'storage-gen5',filters:{ssd:fast5}});
 // GPU rendering CPU support remains a proxy, not a Blender CPU requirement. Explore with an explicit
 // exact-thread x264 score floor relative to the available affordable CPU cohort, not CPU age/brand.
 if(plan.workload==='gpu-rendering'){
  const evidence=economical.flatMap(p=>{if(checkPlanCandidate('cpu',p,plan).length)return [];const c=checkCoreBenchmark('cpu',p,plan,benchmarks);if(!c.ok)return [];const e=benchmarks.lookup(c.identity,'ob-x264-fhd-cpu');return e&&readRecommendationEvidence('cpu',p).evidence.threadCount.value===e.observation.expectedThreads?[{p,score:e.observation.score}]:[]});
  const max=Math.max(0,...evidence.map(x=>x.score)),adequate=evidence.filter(x=>x.score>=max*.65).map(x=>x.p);
  profiles.push({id:'gpu-render-cpu-proxy',filters:{cpu:adequate}},{id:'gpu-render-balanced',filters:{cpu:adequate,ssd:fastSsd,power,case:cases}});
 }
 if(calibrated){
  // Additional bounded seeds only, never hard chipset/brand/price exclusions.
  if(plan.workload==='basic-office')for(const cap of [150000,220000])profiles.push({id:`office-economy-${cap}`,filters:{cpu:f('cpu',p=>p.price<=cap),ssd:fastSsd}});
  const expanded=f('mb',p=>{const s=spec(p);return (s.memorySlots??0)>=4&&(s.m2Slots??0)>=2});
  profiles.push({id:'board-dual-expansion',filters:{mb:expanded}});
  const heavy=['4k-editing','cpu-rendering','gpu-rendering','complex-scene','4k'].includes(plan.workload);
  if(heavy){
   const gold=f('power',p=>['gold','platinum','titanium'].includes(readPsuEfficiencyGrade(p).value??''));
   const thermal=f('cooler',p=>{const w=readCoolerThermalRating(p).value;return positive(w)&&w>=200});
   profiles.push({id:'heavy-support-evidence',filters:{mb:expanded,power:gold,cooler:thermal,case:cases}});
   if(policy.ssdReadTarget>3500)profiles.push({id:'storage-workload-target',filters:{ssd:fastSsd.filter(p=>{const s=spec(p);return (s.advertisedReadMBps??0)>=policy.ssdReadTarget&&(s.advertisedWriteMBps??0)>=policy.ssdWriteTarget&&(s.capacityGb??0)>=policy.ssdTargetGB})}});
  }
 }
 return profiles;
}
export function searchSystemPortfolio(snapshot:CatalogSnapshot,input:BenchmarkDataset,plan:RecommendationPlan,{searchOptions={},calibrated=true,hybrid=false}:{searchOptions?:BuildSearchOptions;calibrated?:boolean;hybrid?:boolean}={}){
 if(!isLocalResearchDataset(input.datasetVersion))throw Error('D7/D8 local research only');const dataset=productionBenchmarkDataset(input,{allowLocalResearch:true}),benchmarks=createBenchmarkCatalog(dataset),two=createRamPurchasePool(snapshot.memory),all=createRamPurchasePool(snapshot.memory,true),nvme=snapshot.ssd.filter(p=>classifySsd(p)==='nvme'),sata=snapshot.ssd.filter(p=>classifySsd(p)==='sata')
 const options:BuildSearchOptions={...searchOptions,strategy:'indexed',supportQuality:true,maxResults:20}
 const policy=systemPolicy(plan),attempts:{id:string;poolCounts?:Record<string,number>;status:string;limited:boolean;exhaustive?:boolean;nodes:number;returned:number;prunedByCheck?:Record<string,number>}[]=[],portfolio=new Map<string,{candidate:BuildCandidate;profiles:string[]}>();let baseline:BuildCandidate|null=null,active=two,status='benchmark-not-ready',storage='nvme'
  const run=(id:string,pools:CatalogSnapshot,wide=false):Search=>{const counts=Object.fromEntries(Object.entries(pools).map(([k,v])=>[k,v.length]));const r=searchRecommendationBuilds(pools,plan,benchmarks,wide?{...options,minimumCoreWindow:hybrid?12:7}:options);if(!r.ok)throw Error('Invalid plan');attempts.push({id,poolCounts:counts,status:r.status,limited:r.search.limited,exhaustive:r.search.exhaustive,nodes:r.search.nodes,returned:r.candidates.length,prunedByCheck:r.search.indexPrunedByCheck});return r};
  const add=(r:Search,id:string)=>{for(const c of r.candidates){const key=JSON.stringify(c.ids);if(!portfolio.has(key))portfolio.set(key,{candidate:c,profiles:[]});portfolio.get(key)!.profiles.push(id)}};
  if(systemReady(dataset,plan)){
   let pools={...snapshot,memory:two.parts,ssd:nvme},r=run('baseline-nvme-two',pools);
   if(!r.candidates.length&&completed(r)&&all.parts.length>two.parts.length){active=all;pools={...pools,memory:all.parts};r=run('baseline-nvme-four-fallback',pools)}
   if(!r.candidates.length&&completed(r)&&sata.length){storage='sata';active=two;pools={...snapshot,memory:two.parts,ssd:sata};r=run('baseline-sata-two-fallback',pools);if(!r.candidates.length&&completed(r)&&all.parts.length>two.parts.length){active=all;pools={...pools,memory:all.parts};r=run('baseline-sata-four-fallback',pools)}}
   status=r.candidates.length?'selected':r.status;baseline=r.candidates[0]??null;add(r,attempts[attempts.length-1].id);
   if(baseline){
    // If a two-module baseline exists, all profiles preserve the two-module policy.
    // A four-module fallback is allowed only because the baseline two-module search completed unsuccessfully.
    if(hybrid)add(run('hybrid-wider-core',pools,true),'hybrid-wider-core');
    else if(calibrated&&highRefreshTarget(plan))add(run('high-refresh-wider-core',pools,true),'high-refresh-wider-core');
    const seen=new Set();
    for(const profile of systemProfiles(plan,pools,benchmarks,{calibrated})){
     const filtered={...pools,...profile.filters};if(Object.entries(profile.filters).every(([k,v])=>v.length===pools[k as BuildSlot].length))continue;const signature=JSON.stringify(Object.keys(profile.filters).sort().map(k=>[k,profile.filters[k as BuildSlot]!.map(p=>p.id)]));
     if(seen.has(signature))continue;seen.add(signature);
     if(Object.entries(profile.filters).some(([k,v])=>!v.length&&k!=='vga')){attempts.push({id:profile.id,status:'empty-profile',limited:false,nodes:0,returned:0});continue}
     // All filters are subsets; the original plan, direct caps, prices, and canonical records never change.
     const result=run(profile.id,filtered);add(result,profile.id);
    }
   }
  }
  let ranked=rankSystemCandidates([...portfolio.values()].map(v=>v.candidate),plan,benchmarks,undefined,hybrid);let supportRefinement={evaluated:0,accepted:0,limited:false};
  if(hybrid&&baseline&&ranked.length){
   const first=ranked[0],ref=(slot:'cpu'|'vga')=>ranked.map(r=>utilityCore(r.candidate,slot,benchmarks,plan)).find(e=>e&&e.series.id===first.reference[slot==='cpu'?'cpu':'gpu']?.seriesId&&e.observation.score===first.reference[slot==='cpu'?'cpu':'gpu']?.score)??null;
   const base=ranked.find(r=>JSON.stringify(r.candidate.ids)===JSON.stringify(baseline?.ids)),eligible=base?calibratedPortfolio(ranked,base,plan).eligible:ranked;
   const refined=refineSupportCandidates(eligible,snapshot,plan,benchmarks,{cpu:ref('cpu'),vga:ref('vga')});supportRefinement=refined.stats;
   for(const candidate of refined.candidates){const k=JSON.stringify(candidate.ids);if(!portfolio.has(k))portfolio.set(k,{candidate,profiles:['hybrid-support-refinement']});else portfolio.get(k)!.profiles.push('hybrid-support-refinement')}
   ranked=rankSystemCandidates([...portfolio.values()].map(v=>v.candidate),plan,benchmarks,undefined,true);
  }
  const baselineRank=ranked.find(x=>JSON.stringify(x.candidate.ids)===JSON.stringify(baseline?.ids)),guard=calibrated&&baselineRank?calibratedPortfolio(ranked,baselineRank,plan):null,choice=chooseSystemResults((guard?.eligible??ranked).filter(x=>!baselineRank||x.utility>=baselineRank.utility-1e-12));
 const representatives=hybrid?representativeCandidates(guard?.eligible??ranked,12):[];
 return {benchmarks,policy,attempts,portfolio,baselineRank,guard,choice,active,status,storage,ranked,representatives,supportRefinement}
}
