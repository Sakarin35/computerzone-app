/** No fuzzy assignment, no activation. Source labels are suggestions only; GPU variants need evidence. */
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createRequire} from 'node:module';import {createHash} from 'node:crypto';
const {load}=createRequire(import.meta.url)('../step5/load-benchmark.cjs');
const {identifyBenchmarkModel,validBenchmarkModelKey,BENCHMARK_MODEL_IDENTITY_VERSION}=load('benchmark-model-identity');
const hash=b=>createHash('sha256').update(b).digest('hex');
const norm=s=>s.normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ');
export function sourceIdentity(row){
 const n=norm(row.deviceName);
 if(/\b(?:laptop|mobile|notebook|engineering sample|es|qs|max-q)\b/.test(n))return null;
 if(row.slot==='cpu'){
  const brand=/\bamd\b/.test(n)&&!/\bintel\b/.test(n)?'AMD':/\bintel\b/.test(n)&&!/\bamd\b/.test(n)?'Intel':null;
  if(!brand)return null;const r=identifyBenchmarkModel('cpu',{name:row.deviceName,specsData:{cpuBrand:brand}});return r.ok?r.identity.key:null;
 }
 // Only base model proposal, never derive capacity or memory variant from a product list.
 const s=n.replace(/^(?:(?:nvidia|amd|geforce|radeon)\s+)+/,'');
 const m=s.match(/^(rtx|gtx|rx|gt)\s*(\d{3,4})\s*(ti\s+super|ti|super|d\s*v2|d|2048sp|xtx|xt|gre)?(?:\s*\(?([1-9]\d{0,2})\s*gb\)?)?$/);
 if(!m)return null;const brand=m[1]==='rx'?'amd':'nvidia';if((brand==='amd'&&/\bnvidia\b/.test(n))||(brand==='nvidia'&&/\bamd\b/.test(n)))return null;
 return {base:`vga:${brand}:${m[1]}-${m[2]}${m[3]?'-'+m[3].replace(/\s+/g,'-'):''}`,capacity:m[4]?`${m[4]}gb`:null};
}
export function prepareReview(targets,aggregate){
 if(targets.format!=='computerzone-step7-targets-v1'||targets.identityVersion!==BENCHMARK_MODEL_IDENTITY_VERSION||!Array.isArray(targets.models)||aggregate.format!=='computerzone-blender-staging-v1'||aggregate.activationAllowed!==false||!Array.isArray(aggregate.rows)||!aggregate.cohorts)throw Error('Invalid input format');
 const index=new Map(),seen=new Set();
 for(const r of aggregate.rows){
  if(!['cpu','vga'].includes(r.slot)||typeof r.deviceName!=='string'||!Object.hasOwn(aggregate.cohorts,r.cohortId)||!Number.isSafeInteger(r.sampleCount)||r.sampleCount<=0||!Number.isFinite(r.median)||r.median<=0||typeof r.meetsMinimum!=='boolean'||r.meetsMinimum!==(r.sampleCount>=aggregate.selection.minimumSamples))throw Error('Invalid aggregate row');
  const k=JSON.stringify([r.cohortId,r.slot,r.deviceName,r.cpuThreads]);if(seen.has(k))throw Error('Duplicate aggregate row');seen.add(k);const identity=sourceIdentity(r);if(!identity)continue;const base=typeof identity==='string'?identity:identity.base;
  if(!index.has(base))index.set(base,[]);index.get(base).push({...r,explicitCapacity:typeof identity==='string'?null:identity.capacity});
 }
 const keys=new Set();const rows=targets.models.map(t=>{
  if(!validBenchmarkModelKey(t.modelKey,t.slot)||keys.has(t.modelKey)||!Array.isArray(t.threadCounts))throw Error('Invalid or duplicate target key');keys.add(t.modelKey);
  const base=t.slot==='cpu'?t.modelKey:t.modelKey.split(':').slice(0,3).join(':');const capacity=t.modelKey.split(':')[3];
  const candidates=(index.get(base)??[]).filter(r=>t.slot==='cpu'?(!t.threadCounts.length||t.threadCounts.includes(r.cpuThreads)):(!r.explicitCapacity||r.explicitCapacity===capacity)).map(r=>({cohortId:r.cohortId,deviceName:r.deviceName,cpuThreads:r.cpuThreads,median:r.median,sampleCount:r.sampleCount,meetsMinimum:r.meetsMinimum,explicitCapacity:r.explicitCapacity}));
  return {modelKey:t.modelKey,listingCount:t.listingCount,eligibleListingCount:t.eligibleListingCount,reviewStatus:'PENDING',notes:t.slot==='vga'?'Exact VRAM/memory variant requires independent source evidence; never copy ambiguous aggregate.':'Confirm exact label, thread count and common cohort; alias cohorts not merged.',candidates};
 });
 return {format:'computerzone-blender-review-v1',activationAllowed:false,targetScope:targets.scope,completeCatalog:targets.completeCatalog,archiveSha256:aggregate.source.archiveSha256,selection:aggregate.selection,summary:{targets:rows.length,withLabelCandidates:rows.filter(r=>r.candidates.length).length,withMinimumSamples:rows.filter(r=>r.candidates.some(c=>c.meetsMinimum)).length,approved:0},rows};
}
function main(){const args=process.argv.slice(2),opts={};for(let i=0;i<args.length;i+=2){const k=args[i],v=args[i+1];if(!['--targets','--aggregate','--output'].includes(k)||!v||v.startsWith('--')||Object.hasOwn(opts,k))throw Error('Use --targets <json> --aggregate <json> --output <new json>');opts[k]=v}if(Object.keys(opts).length!==3)throw Error('Missing arguments');const t=fs.readFileSync(opts['--targets']),a=fs.readFileSync(opts['--aggregate']);const r=prepareReview(JSON.parse(t),JSON.parse(a));r.inputHashes={targets:hash(t),aggregate:hash(a)};fs.writeFileSync(opts['--output'],JSON.stringify(r,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(r.summary,null,2));}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{main()}catch(e){console.error(e.message);process.exitCode=1}}
