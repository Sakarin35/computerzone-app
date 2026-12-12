/** D5 offline, pinned D3 catalog/D4 purchase contract. No database/provider calls. */
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createRequire} from 'node:module';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
import {validateRetainedSnapshot,writeReport} from './run-blender-live-pilot.mjs';
import {loadResearch,RESEARCH_SHA} from './run-local-research.mjs';
import {evaluateRamResearch,ramResearchPlans,DERIVED_SHA} from './run-ram-research.mjs';
const {load}=createRequire(import.meta.url)('../step5/load-benchmark.cjs');
const {classifySsd,ssdPerformanceReference,SSD_RESEARCH_VERSION}=load('recommendation-ssd-performance'),{resolveEffectiveSpecs}=load('component-specs-schema'),{checkPlanCandidate}=load('recommendation-plan-constraints'),{canonicalEvidenceKey}=load('recommendation-v2-catalog');
const {createBenchmarkCatalog}=load('benchmark-evidence-catalog'),{productionBenchmarkDataset}=load('benchmark-production-rights'),{searchSingleReplacement}=load('recommendation-replacement');
const root=fs.realpathSync(fileURLToPath(new URL('../..',import.meta.url))),sha=s=>createHash('sha256').update(s).digest('hex');
export function evaluateSsdResearch(snapshot,dataset,{plans=ramResearchPlans(),onProgress=()=>{},searchOptions={},compareProfiles=true}={}){
 const groups={nvme:snapshot.ssd.filter(p=>classifySsd(p)==='nvme'),sata:snapshot.ssd.filter(p=>classifySsd(p)==='sata'),unknown:snapshot.ssd.filter(p=>classifySsd(p)==='unknown'),conflict:snapshot.ssd.filter(p=>classifySsd(p)==='conflict')};
 const pools={nvme:groups.nvme,'nvme-4plus':groups.nvme.filter(p=>[4,5].includes(resolveEffectiveSpecs(p).pcieGeneration)),'nvme-5':groups.nvme.filter(p=>resolveEffectiveSpecs(p).pcieGeneration===5),sata:groups.sata};
 const rows=[],benchmarks=createBenchmarkCatalog(productionBenchmarkDataset(dataset,{allowLocalResearch:true}));
 for(const plan of plans){
  const profiles=[];
  const attempt=mode=>{
   let evidence=null,ssdAlternatives=null,coreEvidence=null,supportQuality=null;
   const report=evaluateRamResearch({...snapshot,ssd:pools[mode]},dataset,{plans:[plan],searchOptions,onSelected(c){const p=c.parts.ssd,b=c.parts.mb;if(searchOptions.supportQuality)supportQuality=load('recommendation-support-quality').createSupportQualityChecker()(c.parts,c.branch,true);const original=snapshot.ssd.find(x=>x.id===p.id);assert(original);assert.equal(canonicalEvidenceKey(p),canonicalEvidenceKey(original));coreEvidence=Object.fromEntries(['cpu','vga'].map(slot=>{const e=c.assessment.coreEvidence[slot]?.primary;return [slot,e?{modelKey:e.modelKey,seriesId:e.series.id,metric:e.series.metric,unit:e.series.unit,score:e.observation.score,sampleCount:e.observation.sampleCount}:null]}));evidence={listingHash:sha('ssd\0'+p.id),name:p.name,price:p.price,...ssdPerformanceReference(p,b,c.parts.cpu)};
    if(mode==='nvme'&&plan.allocation.mode==='balanced'&&[1500000,2500000].includes(plan.maxBudget)&&['qhd','4k-editing'].includes(plan.workload)){
     // Check each candidate through the existing locked-slot replacement contract.
     // Choose representative advertised improvements, not a synthetic overall SSD score.
     const choices=[];let checked=0;
     for(const alt of groups.nvme){if(alt.id===p.id||checkPlanCandidate('ssd',alt,plan).length)continue;
      const ref=ssdPerformanceReference(alt,b,c.parts.cpu);
      const improves=['capacityGb','advertisedReadMBps','advertisedWriteMBps'].some(k=>ref[k]!==null&&evidence[k]!==null&&ref[k]>evidence[k]);
      if(!improves||c.cost.total-p.price+alt.price>plan.maxBudget)continue;
      checked++;const replacement=searchSingleReplacement(c,'ssd',[alt],plan,benchmarks,{supportQuality:searchOptions.supportQuality}).candidates[0];if(!replacement)continue;
      for(const [slot,part] of Object.entries(c.parts))if(slot!=='ssd')assert.equal(canonicalEvidenceKey(replacement.parts[slot]),canonicalEvidenceKey(part));
      assert.equal(canonicalEvidenceKey(replacement.parts.ssd),canonicalEvidenceKey(alt));
      choices.push({listingHash:sha('ssd\0'+alt.id),name:alt.name,price:alt.price,total:replacement.cost.total,unknownChecks:replacement.unknownCheckIds,...ref});
     }
     const representatives=[];for(const criterion of ['capacityGb','advertisedReadMBps','advertisedWriteMBps']){const best=choices.filter(a=>a[criterion]!==null&&evidence[criterion]!==null&&a[criterion]>evidence[criterion]).sort((a,b)=>b[criterion]-a[criterion]||a.total-b.total||a.listingHash.localeCompare(b.listingHash))[0];if(best)representatives.push({criterion,...best})}
     ssdAlternatives={checked,valid:choices.length,representatives};
    }
   }});
   const row=report.rows[0];assert.equal(!!row.selected,!!evidence);const result={mode,eligibleSsdCount:pools[mode].filter(p=>!checkPlanCandidate('ssd',p,plan).length).length,...row,ssd:evidence,ssdAlternatives,coreEvidence,...(searchOptions.supportQuality?{supportQuality}: {})};profiles.push(result);return result;
  };
  let primary=attempt('nvme');
  // Do not treat bounded failure as proof of infeasibility. Never use unknown/conflicting interfaces.
  if(!primary.selected&&primary.status!=='benchmark-not-ready'&&primary.attempts.length&&primary.attempts.every(a=>!a.limited&&(a.exhaustive||a.allBranchesResolved)))primary=attempt('sata');
  // Compare high-generation cohorts, not guaranteed installed speed; no compulsory upgrade.
  if(compareProfiles&&primary.selected&&primary.mode==='nvme'&&plan.purpose!=='office'){
   for(const mode of ['nvme-4plus','nvme-5'])if(pools[mode].some(p=>!checkPlanCandidate('ssd',p,plan).length))attempt(mode);
  }
  const row={plan,status:primary.status,selectedProfile:primary.selected?primary.mode:null,selected:primary.selected,ssd:primary.ssd,coreEvidence:primary.coreEvidence,profiles,...(searchOptions.supportQuality?{supportQuality:primary.supportQuality}: {})};rows.push(row);onProgress(row);
 }
 const selected=rows.filter(r=>r.selected);
 return {format:'computerzone-step7d5-ssd-research-v1',policyVersion:SSD_RESEARCH_VERSION,datasetVersion:dataset.datasetVersion,summary:{scenarios:rows.length,selected:selected.length,nvme:selected.filter(r=>r.ssd.kind==='nvme').length,sata:selected.filter(r=>r.ssd.kind==='sata').length,limited:rows.filter(r=>r.profiles.some(p=>p.attempts.some(a=>a.limited))).length,verifiedSlotLink:selected.filter(r=>r.ssd.bestVerifiedSlotLinkMBps!==null).length,profileRuns:rows.reduce((n,r)=>n+r.profiles.length,0),sourceSsdListings:snapshot.ssd.length,selectedGeneration:Object.fromEntries([1,2,3,4,5,null].map(g=>[g??'unknown',selected.filter(r=>r.ssd.kind==='nvme'&&r.ssd.generation===g).length])),classification:Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,v.length])),actualFirestoreReads:0,actualFirestoreWrites:0,providerCalls:0},rows,limitations:['NVMe preferred in this experimental profile; SATA only after completed NVMe search without candidate. Unknown and conflicting interfaces are not selected. No claim of global optimum.','Gen4+/Gen5 profiles are independent alternatives within same original plan, not guaranteed improvements; old core-first ranking remains within each pool.','Representative locked SSD replacements checked under unchanged plan; ranking by declared capacity/read/write, not measured application speed.','Product speed declarations and theoretical link bounds are not measured throughput; no inference from chipset, GPU slot or total CPU lanes. Actual M.2 connection remains unverified without verified slot evidence.','No new DB writes, production activation, or cooler/VRM/PSU policy changes.']};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))try{
 const [a,s,b,d,c,o]=process.argv.slice(2);assert(process.argv.length===8&&a==='--replay'&&b==='--dataset'&&c==='--output','Usage: --replay <quality-catalog.json> --dataset <research-dataset.json> --output <new report.json>');const dir=fs.realpathSync(path.dirname(path.resolve(o))),rel=path.relative(root,dir);assert(rel&&(rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel)),'Output must be outside repository');assert(!fs.existsSync(o),'Output exists');const snap=validateRetainedSnapshot(JSON.parse(fs.readFileSync(s,'utf8').replace(/^\uFEFF/,'')));assert.equal(snap.sha256,DERIVED_SHA,'Expected D3 quality catalog digest');const dataset=loadResearch(fs.readFileSync(d)),r=evaluateSsdResearch(snap.products,dataset,{onProgress:r=>console.log(r.plan.workload,r.plan.maxBudget,r.plan.allocation.mode,r.status,r.ssd?.kind??'-',r.profiles.map(p=>p.mode+':'+p.status).join(' '))});writeReport(path.resolve(o),{...r,snapshotSha256:snap.sha256,datasetSha256:RESEARCH_SHA});console.log(r.summary)
}catch(e){console.error(e);process.exitCode=1}
