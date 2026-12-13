/** Offline diagnostic on the same retained source and reviewed dataset; no external calls. */
import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';import {createRequire} from 'node:module';
import {validateRetainedSnapshot,writeReport} from './run-blender-live-pilot.mjs';
import {loadResearch,RESEARCH_SHA} from './run-local-research.mjs';
const {load}=createRequire(import.meta.url)('../step5/load-benchmark.cjs');
const {overlayCatalog}=load('recommendation-quality-overlay'),{searchSystemPortfolio}=load('recommendation-system-search'),{prepareBenchmarkRecommendation}=load('recommendation-benchmark-eligibility'),{compareBenchmarkEvidence}=load('benchmark-evidence-catalog'),{utilityCore}=load('recommendation-system-utility'),{parseRecommendationPlan}=load('recommendation-plan');
const SOURCE_SHA='ee9879b34e787294184658a630bf20131ad97fb06d59a3d1bd3b38d05024f4cc';
function best(entries){let chosen=null;for(const entry of entries){if(!entry.e)continue;if(!chosen||compareBenchmarkEvidence(entry.e,chosen.e)===1||compareBenchmarkEvidence(entry.e,chosen.e)===0&&entry.p.price<chosen.p.price)chosen=entry}return chosen?{name:chosen.p.name,price:chosen.p.price,modelKey:chosen.e.modelKey,series:chosen.e.series.id,score:chosen.e.observation.score,unit:chosen.e.series.unit}:null}
export function compareGamingTargets(snapshot,dataset,input){
 const overlay=overlayCatalog(snapshot),rows=[];
 for(const fps of [60,144]){
  const parsed=parseRecommendationPlan({...input,gamingTargetFps:fps});assert(parsed.ok&&parsed.value.purpose==='gaming','Expected gaming plan');const p=parsed.value;
  const result=searchSystemPortfolio(overlay.catalog,dataset,p,{calibrated:true});const pre=prepareBenchmarkRecommendation(overlay.catalog,p,result.benchmarks);assert(pre.ok);
  const summarize=r=>r?{total:r.candidate.cost.total,remaining:p.maxBudget-r.candidate.cost.total,utility:r.utility,parts:Object.fromEntries(Object.entries(r.candidate.parts).map(([s,v])=>[s,{name:v.name,price:v.price,...(s==='memory'?{quantity:v.ramPurchase?.quantity}: {})}])),coreRatios:r.ratios}:null;
  const core={};for(const s of ['cpu','vga']){
   const individuallyAffordable=pre.candidates[s].filter(v=>v.price<=p.maxBudget);
   const pick=rs=>best(rs.flatMap(r=>r.candidate.parts[s]?[{p:r.candidate.parts[s],e:utilityCore(r.candidate,s,result.benchmarks,p)}]:[]));
   core[s]={preflight:pre.diagnostics[s],individuallyAffordable:individuallyAffordable.length,bestIndividual:best(individuallyAffordable.map(v=>({p:v,e:pre.coreEvidence[s].get(v.id)?.primary}))),bestPortfolio:pick(result.ranked),bestRetentionEligible:pick(result.guard?.eligible??result.ranked)};
  }
  rows.push({plan:p,status:result.status,core,portfolioCount:result.portfolio.size,retentionExcluded:result.guard?.excluded??{},attempts:result.attempts,base:summarize(result.choice.base),improved:summarize(result.choice.improved)});
 }
 return {format:'computerzone-gaming-target-diagnostics-v1',datasetVersion:dataset.datasetVersion,heldListings:overlay.excluded,rows,actualFirestoreReads:0,actualFirestoreWrites:0,providerCalls:0,limitations:['Retained snapshot, not current live DB.','Best individual listings do not establish whole-build budget or compatibility. Portfolio is bounded; individual/portfolio gap does not establish the exact rejection reason.','Same-series proxy scores only; no actual game FPS or 1% lows.']};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))try{
 const [s,d,o,...extra]=process.argv.slice(2);assert(s&&d&&o&&!extra.length,'Usage: node scripts/step7/audit-gaming-targets.mjs <original catalog.json> <research-dataset.json> <new report.json>');
 const root=fs.realpathSync(fileURLToPath(new URL('../..',import.meta.url)));assert.equal(fs.realpathSync(process.cwd()),root,'Run from project root');const external=p=>{const rel=path.relative(root,p);assert(rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel),'Use files outside repository')};
 const source=fs.realpathSync(s),datasetPath=fs.realpathSync(d),output=path.join(fs.realpathSync(path.dirname(path.resolve(o))),path.basename(o));[source,datasetPath,output].forEach(external);assert(!fs.existsSync(output),'Output already exists');assert(fs.statSync(source).size<=128*1024*1024&&fs.statSync(datasetPath).size<=16*1024*1024,'Input too large');
 const snapshot=validateRetainedSnapshot(JSON.parse(fs.readFileSync(source,'utf8').replace(/^\uFEFF/,'')));assert.equal(snapshot.sha256,SOURCE_SHA,'Expected retained original catalog');const dataset=loadResearch(fs.readFileSync(datasetPath));
 const report=compareGamingTargets(snapshot.products,dataset,{schemaVersion:2,purpose:'gaming',workload:'4k',maxBudget:2500000,minRamGB:16,minSsdGB:1000,caseSize:'no-preference',cpuBrand:'any',gpuBrand:'any',graphicsMode:'auto',allocation:{mode:'balanced'},coolingPreference:'any'});
 writeReport(output,{...report,snapshotSha256:snapshot.sha256,datasetSha256:RESEARCH_SHA});console.log(JSON.stringify(report.rows.map(r=>({fps:r.plan.gamingTargetFps,status:r.status,core:r.core,portfolioCount:r.portfolioCount,base:r.base,improved:r.improved})),null,2));
}catch(e){console.error(e.message);process.exitCode=1}
