/** Offline import from manually saved, reviewed intake. No network, credentials or catalog writes. */
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import {createRequire} from 'node:module';import assert from 'node:assert/strict';
import {pilotDataset} from './run-blender-rendering-pilot.mjs';
const {load}=createRequire(import.meta.url)('../step5/load-benchmark.cjs');
const {LOCAL_RESEARCH_DATASET}=load('recommendation-benchmark-policy');
const {productionBenchmarkDataset}=load('benchmark-production-rights');
const sha=b=>createHash('sha256').update(b).digest('hex');
const intakeSha='e8decbfc2c8379814df7194996daec5b400adaf5536637850ad666e109568ad2',targetSha='bd87ba0aafdf914969be6aeb58fce7430122c95bce2b26352a0fec5ca2cce6b4';
const definitions=[
 ['ob-pybench-cpu','pts/pybench-1.1.x - Total For Average Test Times','cpu','','Milliseconds','lower','milliseconds'],
 ['ob-7zip-compress-cpu','pts/compress-7zip-1.12.x - Test: Compression Rating','cpu','','MIPS','higher','mips'],
 ['ob-7zip-decompress-cpu','pts/compress-7zip-1.12.x - Test: Decompression Rating','cpu','','MIPS','higher','mips'],
 ['ob-x264-fhd-cpu','pts/x264-2.7.x - Video Input: Bosphorus 1080p','cpu','','Frames Per Second','higher','fps'],
 ['ob-x264-4k-cpu','pts/x264-2.7.x - Video Input: Bosphorus 4K','cpu','','Frames Per Second','higher','fps'],
 ['ob-superposition-qhd-gpu','pts/unigine-super-1.0.x - Resolution: 2560 x 1440 - Mode: Fullscreen - Quality: High - Renderer: OpenGL','vga','','Frames Per Second','higher','fps'],
 ...['cpu','vga'].flatMap(slot=>[
 [`puget-photoshop-${slot==='vga'?'gpu':slot}-group`,'Photoshop 27.6-28.0 | PB for Ps 1.0',slot,'Overall Score (Standard)','score','higher','points'],
 [`puget-premiere-${slot==='vga'?'gpu':slot}-group`,'Premiere Pro 25.6-27.0 | PB for Pr 2.0-2.1',slot,'Overall Score (Standard)','score','higher','points']])
];
export function prepareResearch(intakeBytes,targetBytes){
 assert.equal(sha(intakeBytes),intakeSha,'Intake changed; explicit review needed');assert.equal(sha(targetBytes),targetSha,'Target inventory changed; explicit review needed');
 const intake=JSON.parse(intakeBytes),targets=JSON.parse(targetBytes),blender=pilotDataset(),review=JSON.parse(fs.readFileSync(new URL('../../data/benchmarks/staging/blender-cohort-review-20261211.json',import.meta.url),'utf8'));
 assert.equal(intake.activationAllowed,false);assert.equal(intake.targetSha256,targetSha);assert.equal(intake.conflicts.length,0);
 const target=new Map(targets.models.filter(x=>x.eligibleListingCount>0).map(x=>[x.modelKey,x]));
 const refs=new Map(review.rows.filter(r=>r.status==='gpu-reference-conditional'&&r.eligibleListingCount>0&&r.referenceUrl).map(r=>[r.modelKey,r.referenceUrl]));
 const threads=k=>{const t=target.get(k)?.threadCounts;return t?.length===1&&Number.isSafeInteger(t[0])&&t[0]>0?t[0]:null};
 const dataset={schemaVersion:1,datasetVersion:LOCAL_RESEARCH_DATASET,kind:'reviewed',series:[],activeSeries:{},observations:[]};
 const provenance=[],coverage=[];
 for(const s of blender.dataset.series){const id=s.metric;const obs=blender.dataset.observations.filter(o=>o.seriesId===s.id&&target.has(o.modelKey));
  const accepted=obs.filter(o=>o.modelKey.startsWith('vga:')?refs.has(o.modelKey):threads(o.modelKey)===review.rows.find(r=>r.modelKey===o.modelKey)?.chosen?.cpuThreads);
  dataset.series.push({...s,id,reuseBasis:'Blender Open Data CC0; local research only; GPU conditional reference mapping',reviewedBy:'7-B-1 source/cohort review; 7-C local research review'});dataset.activeSeries[s.metric]=id;
  for(const o of accepted){dataset.observations.push({...o,seriesId:id,...(o.modelKey.startsWith('cpu:')?{expectedThreads:threads(o.modelKey)}:{})});provenance.push({seriesId:id,modelKey:o.modelKey,source:'Blender',original:blender.provenance.find(r=>r.modelKey===o.modelKey),mapping:o.modelKey.startsWith('cpu:')?'CPU exact label/threads':'reference conditional'});}
  coverage.push({metric:s.metric,models:accepted.length,listings:accepted.reduce((n,o)=>n+target.get(o.modelKey).eligibleListingCount,0)});
 }
 for(const [metric,group,slot,label,rawUnit,direction,unit] of definitions){
  const puget=metric.startsWith('puget-'),source=puget?'Puget':'OpenBenchmarking';
  const rows=intake.observations.filter(r=>r.source===source&&r.series===group&&r.slot===slot&&(!puget||r.metric===label));
  assert(rows.length,metric+' missing source rows');const selected=new Map(),rejected={smallSample:0,ambiguousOrUnmapped:0,unconfirmedGpu:0,threadEvidence:0,invalidValue:0,duplicateAlias:0};
  // A whole-system aggregate is only a proxy. Keep raw score, no cross-series conversion.
  for(const r of rows){
   if(r.sampleCount<5){rejected.smallSample++;continue}
   if(r.conflictingRepeat||r.unit!==rawUnit||r.direction!==direction||!Number.isFinite(r.mean)||r.mean<=0||!Number.isSafeInteger(r.sampleCount)){rejected.invalidValue++;continue}
   if(r.candidateKeys.length!==1||r.eligibleCandidateKeys.length!==1||r.candidateKeys[0]!==r.eligibleCandidateKeys[0]||!target.has(r.candidateKeys[0])){rejected.ambiguousOrUnmapped++;continue}
   const key=r.candidateKeys[0];
   if(slot==='vga'&&!refs.has(key)){rejected.unconfirmedGpu++;continue}
   if(slot==='cpu'&&!threads(key)){rejected.threadEvidence++;continue}
   const prev=selected.get(key);if(prev){rejected.duplicateAlias++;if(prev.sampleCount>r.sampleCount||prev.sampleCount===r.sampleCount&&prev.label<=r.label)continue;}
   selected.set(key,r);
  }
  assert(selected.size,metric+' has no reviewed candidates');
  const first=intake.pages[rows[0].pages[0]],sourceUrl=puget?'https://www.pugetsystems.com/pugetbench/results/compare/':first.url;
  const metadata={id:metric,metric,publisher:puget?'Puget Systems':'OpenBenchmarking.org / Phoronix',sourceUrl,testVersion:group,configuration:group+'; '+(label||rawUnit)+'; publisher model-group mean; mixed system configurations; not isolated component or Windows FPS prediction; alias highest reported n only; min n=5',cohort:puget?'Result Group '+first.group+'; '+slot+'; public systems':'Public performance table; '+slot+'; operating system/driver mixture not isolated',statistic:'mean',unit,scope:'system-by-component',method:'public-system-group-aggregate',collectedAt:'2026-12-12T00:00:00.000Z',reuseBasis:puget?'2026-12-12 email permission for Photoshop/Premiere non-commercial academic use and website; manually saved results; local only':'2026-12-12 Michael Larabel email: non-commercial reuse with attribution; manually saved public results; local only',reviewedBy:'7-C intake review; exact name candidate + catalog identity guard; conditional GPU references; mixed system proxy'};
  dataset.series.push(metadata);dataset.activeSeries[metric]=metric;
  for(const [key,r] of [...selected].sort((a,b)=>a[0]<b[0]?-1:1)){
   const pages=r.pages.map(i=>intake.pages[i]);assert(pages.every(p=>p.series===group&&p.slot===slot));
   dataset.observations.push({seriesId:metric,modelKey:key,score:r.mean,sampleCount:r.sampleCount,sourceUrl:pages[0].url,...(slot==='cpu'?{expectedThreads:threads(key)}:{})});
   provenance.push({seriesId:metric,modelKey:key,rawLabel:r.label,rawUnit:r.unit,direction:r.direction,rawMean:r.mean,n:r.sampleCount,stddev:r.stddev??null,variation:r.variationRaw??null,mapping:slot==='cpu'?'name match; catalog thread count recheck; source thread count not verified':'reference conditional; source VRAM not verified',referenceUrl:refs.get(key)??null,pages:pages.map(p=>({archive:p.archive,member:p.member,sha256:p.sha256,url:p.url}))});
  }
  coverage.push({metric,models:selected.size,listings:[...selected.keys()].reduce((n,k)=>n+target.get(k).eligibleListingCount,0),rejected});
 }
 productionBenchmarkDataset(dataset,{allowLocalResearch:true});return {dataset,review:{format:'computerzone-local-research-review-v1',activation:'local development only; explicit file hash; no external AI',intakeSha,targetSha,blenderStagingSha:blender.stagingSha256,coverage,provenance,held:['After Effects / DaVinci Resolve: permission extension not confirmed','GMPbench: direction unresolved','Stockfish, GravityMark, Cyberpunk: coverage too sparse for primary','CS2 / 3DMark: excluded','GPU family ambiguity: no score transfer','professional viewport: unavailable']}};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{const [intake,target,out]=process.argv.slice(2);assert(process.argv.length===5&&intake&&target&&out,'usage: node prepare-local-research.mjs <intake.json> <targets.json> <new output dir>');const result=prepareResearch(fs.readFileSync(intake),fs.readFileSync(target));fs.mkdirSync(out);const bytes=JSON.stringify(result.dataset,null,2)+'\n';fs.writeFileSync(path.join(out,'research-dataset.json'),bytes,{flag:'wx'});fs.writeFileSync(path.join(out,'research-review.json'),JSON.stringify({...result.review,datasetSha256:sha(bytes)},null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({sha256:sha(bytes),observations:result.dataset.observations.length,coverage:result.review.coverage},null,2))}catch(e){console.error(e);process.exitCode=1}
}
