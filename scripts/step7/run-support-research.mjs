/** D6 offline replay, same catalog/dataset pins as D5. No writes except an exclusive external report. */
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createRequire} from 'node:module';import assert from 'node:assert/strict';
import {validateRetainedSnapshot,writeReport} from './run-blender-live-pilot.mjs';
import {loadResearch,RESEARCH_SHA} from './run-local-research.mjs';
import {DERIVED_SHA} from './run-ram-research.mjs';
import {evaluateSsdResearch} from './run-ssd-research.mjs';
const {load}=createRequire(import.meta.url)('../step5/load-benchmark.cjs');
const {SUPPORT_QUALITY_VERSION,AM4_SOURCE}=load('recommendation-support-quality');
const root=fs.realpathSync(fileURLToPath(new URL('../..',import.meta.url)));
export function evaluateSupportResearch(snapshot,dataset,options={}){
 const r=evaluateSsdResearch(snapshot,dataset,{...options,searchOptions:{...options.searchOptions,supportQuality:true}});
 const selected=r.rows.filter(x=>x.selected),qualityChecks={},prunedByCheck={};
 for(const row of r.rows)for(const profile of row.profiles){
  if(profile.selected){assert(profile.supportQuality&&!profile.supportQuality.some(c=>c.status==='reject'));assert(profile.selected.total<=row.plan.maxBudget)}
  for(const a of profile.attempts)for(const source of [a.conflictByCheck,a.indexPrunedByCheck])for(const [id,n] of Object.entries(source??{}))if(id.startsWith('d6-'))prunedByCheck[id]=(prunedByCheck[id]??0)+n;
 }
 for(const row of selected)for(const c of row.supportQuality){const counts=qualityChecks[c.id]??={reject:0,unverified:0,'meets-policy':0};counts[c.status]++}
 return {...r,format:'computerzone-step7d6-support-research-v1',policyVersion:SUPPORT_QUALITY_VERSION,summary:{...r.summary,qualityChecks,prunedByCheck,purchaseReady:selected.filter(x=>x.selected.purchaseReady).length},sources:[AM4_SOURCE],limitations:[...r.limitations.slice(0,-1),'D6: local experimental exclusions, not measured failures; AMD chipset general negative cells only, exact reviewed board/CPU exceptions permitted. No phase-to-watt conversion.','95W cooler evidence threshold and 200W zero-fan exclusion are provisional research selection rules, not manufacturer validated thresholds. Existing power and cooling policy still runs.','PSU rail lower-bound comparison is not total rail adequacy, transient response or independent cable verification. Case total slots only bound horizontal envelope.','No measured VRM/cooling/SSD speed, no production activation, no DB writes; 7-D7/D8 ranking unchanged.']};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))try{
 const [a,s,b,d,c,o]=process.argv.slice(2);assert(process.argv.length===8&&a==='--replay'&&b==='--dataset'&&c==='--output','Usage: --replay <quality-catalog.json> --dataset <research-dataset.json> --output <new report.json>');
 const dir=fs.realpathSync(path.dirname(path.resolve(o))),rel=path.relative(root,dir);assert(rel&&(rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel)),'Output must be outside repository');assert(!fs.existsSync(o),'Output exists');
 const snap=validateRetainedSnapshot(JSON.parse(fs.readFileSync(s,'utf8').replace(/^\uFEFF/,'')));assert.equal(snap.sha256,DERIVED_SHA,'Expected D3 quality catalog digest');const dataset=loadResearch(fs.readFileSync(d));
 const r=evaluateSupportResearch(snap.products,dataset,{onProgress:r=>console.log(r.plan.workload,r.plan.maxBudget,r.plan.allocation.mode,r.status,r.profiles.map(p=>p.mode+':'+p.status).join(' '))});writeReport(path.resolve(o),{...r,snapshotSha256:snap.sha256,datasetSha256:RESEARCH_SHA});console.log(r.summary);
}catch(e){console.error(e);process.exitCode=1}
