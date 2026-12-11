/** Offline-only target inventory. Verified full backup OR explicitly incomplete diagnostic preview. */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {readAndVerifyManifest,CATEGORY_TO_SLOT,CATEGORIES,sha256File} from '../step3/common.mjs';
import {decodeValue} from '../step3/firestore-codec.mjs';
const {load}=createRequire(import.meta.url)('../step5/load-benchmark.cjs');
const {identifyBenchmarkModel,benchmarkScopeExclusion,BENCHMARK_MODEL_IDENTITY_VERSION}=load('benchmark-model-identity');
const {checkSurveyCandidate}=load('step5-survey-constraints');
const {catalogPart,validDocumentId}=load('recommendation-v2-catalog');
const {isExplicitNonNewProduct}=load('recommendation-plan-constraints');
const {readRecommendationEvidence}=load('recommendation-spec-evidence');
export function createTargetInventory(preview=false){
 const models=new Map(),counts={cpu:{total:0,identifiedAfterFilters:0,eligibleIdentified:0,screeningMissing:0,reasons:{},candidateReasons:{}},vga:{total:0,identifiedAfterFilters:0,eligibleIdentified:0,screeningMissing:0,reasons:{},candidateReasons:{}}};
 function add(slot,part){
  if(!['cpu','vga'].includes(slot))return;
  if(!part||typeof part!=='object'||Array.isArray(part))throw Error('Invalid product record');
  const c=counts[slot];c.total++;const reject=reason=>{c.reasons[reason]=(c.reasons[reason]??0)+1};
  if(isExplicitNonNewProduct(part.name))return reject('explicit-nonnew');
  const scope=benchmarkScopeExclusion(slot,part);if(scope)return reject(scope);
  const r=identifyBenchmarkModel(slot,part);if(!r.ok)return reject(r.reason);
  c.identifiedAfterFilters++;
  const key=r.identity.key,old=models.get(key)??{modelKey:key,slot,listingCount:0,eligibleListingCount:preview?null:0,threadCounts:[]};old.listingCount++;
  if(!preview){
   if(!part.catalogScreening)c.screeningMissing++;
   const issues=checkSurveyCandidate(slot,part,{maxBudget:Number.MAX_SAFE_INTEGER,cpuBrand:'any',gpuBrand:'any',caseSize:'no-preference'});
   if(issues.length){const reason=issues[0].code;c.candidateReasons[reason]=(c.candidateReasons[reason]??0)+1;}else{c.eligibleIdentified++;old.eligibleListingCount++;}
  }
  if(slot==='cpu'){const t=readRecommendationEvidence(slot,part).evidence.threadCount.value;if(Number.isSafeInteger(t)&&t>0&&!old.threadCounts.includes(t))old.threadCounts.push(t)}
  models.set(key,old);
 }
 function finish(source){const rows=[...models.values()].sort((a,b)=>a.modelKey.localeCompare(b.modelKey));for(const r of rows)r.threadCounts.sort((a,b)=>a-b);return {format:'computerzone-step7-targets-v1',scope:preview?'diagnostic-preview':'verified-historical-backup',completeCatalog:!preview,eligibilityVerified:!preview,source,notes:['Model inventory includes in-scope identifiable non-used listings independently of candidate status; eligibleListingCount is the separate historical hard-filter count (null in diagnostic preview). No current DB eligibility claim.'],identityVersion:BENCHMARK_MODEL_IDENTITY_VERSION,counts,models:rows};}
 return {add,finish};
}
async function main(){
 const args=process.argv.slice(2),opts={};if(args.includes('--help')){console.log('node scripts/step7/export-target-models.mjs (--backup <verified directory> | --diagnostic-preview) --output <new JSON>');return;}
 for(let i=0;i<args.length;i++){const k=args[i];if(!['--backup','--diagnostic-preview','--output'].includes(k)||Object.hasOwn(opts,k))throw Error('Unknown or duplicate option: '+k);opts[k]=k==='--diagnostic-preview'?true:args[++i];if(!opts[k]||String(opts[k]).startsWith('--'))throw Error('Missing option value: '+k)}
 if(Boolean(opts['--backup'])===Boolean(opts['--diagnostic-preview'])||!opts['--output'])throw Error('Choose exactly one source and an output');
 const output=path.resolve(opts['--output']);if(fs.existsSync(output))throw Error('Output exists');
 const preview=Boolean(opts['--diagnostic-preview']),inv=createTargetInventory(preview);let source;
 if(preview){const file=path.resolve('tests/fixtures/step5e3-identity-failures.json');const raw=JSON.parse(fs.readFileSync(file,'utf8'));for(const r of raw.rows)inv.add(r.slot,r);source={description:raw.source,sha256:(await sha256File(file)).digest,limitations:'Selected historical diagnostic excerpts; screening, price, coverage and complete target universe NOT verified'};}
 else{
  const {manifest,filePath}=await readAndVerifyManifest(path.resolve(opts['--backup']));const seen=new Set(),counts=Object.fromEntries(CATEGORIES.map(c=>[c,0]));
  for await(const line of readline.createInterface({input:fs.createReadStream(filePath),crlfDelay:Infinity})){
   if(!line.trim())continue;const r=JSON.parse(line);const slot=Object.hasOwn(CATEGORY_TO_SLOT,r.category)?CATEGORY_TO_SLOT[r.category]:null;if(!slot||!validDocumentId(r.productId)||r.path!==`crawled_components/${r.category}/items/${r.productId}`||seen.has(r.path))throw Error('Invalid or duplicate backup record');seen.add(r.path);counts[r.category]++;const data=decodeValue(r.data);if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Invalid backup document');if(slot==='cpu'||slot==='vga')inv.add(slot,catalogPart(slot,{id:r.productId,data}));
  }
  if(seen.size!==manifest.totalDocuments||CATEGORIES.some(c=>counts[c]!==manifest.categories[c].documents)||(await sha256File(filePath)).digest!==manifest.sha256)throw Error('Backup count or hash mismatch');source={sha256:manifest.sha256,completedAt:manifest.completedAt,totalDocuments:seen.size,categoryCounts:counts};
 }
 const report=inv.finish(source);fs.writeFileSync(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({scope:report.scope,counts:report.counts,uniqueModels:report.models.length},null,2));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){main().catch(e=>{console.error(e.message);process.exitCode=1})}
