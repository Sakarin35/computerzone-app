/** Step 5-E-3 follow-up: local-only model identity diagnostic.
 * Place in scripts/step5/. Uses the existing verified backup reader and exact model parser.
 * No network/Firestore/LLM, no source or input writes. Output contains product names and limited spec excerpts.
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import {createRequire} from 'node:module';
import {readAndVerifyManifest,latestBackupDirectory,CATEGORY_TO_SLOT,CATEGORIES} from '../step3/common.mjs';
import {decodeValue} from '../step3/firestore-codec.mjs';
const {load}=createRequire(import.meta.url)('./load-benchmark.cjs');
const {identifyBenchmarkModel,benchmarkScopeExclusion}=load('benchmark-model-identity');
const {readRecommendationEvidence}=load('recommendation-spec-evidence');
const {isAutoRecommendationCandidate}=load('step4-auto-recommendation-policy');
const args=process.argv.slice(2);
if(args.includes('--help')){console.log('node scripts/step5/diagnose-benchmark-models.mjs [--backup <directory> | --fixture] [--all-core] --output <new JSON file>');process.exit(0)}
let backup=null,fixture=false,output=null,allCore=false;
for(let i=0;i<args.length;i++){
 const a=args[i];
 if(a==='--all-core'&&!allCore){allCore=true;continue}
 if(a==='--fixture'&&!fixture){fixture=true;continue}
 if(a==='--backup'&&!backup||a==='--output'&&!output){const v=args[++i];if(!v||v.startsWith('--'))throw Error('Missing argument: '+a);if(a==='--backup')backup=v;else output=v;continue}
 throw Error('Unknown/duplicate argument: '+a);
}
if(fixture&&backup)throw Error('Choose one input');
if(!output||path.extname(output).toLowerCase()!=='.json')throw Error('Specify --output <new JSON file>');
const safeText=(s,max=480)=>typeof s==='string'?s.replace(/https?:\/\/[^\s]+/gi,'[URL]').replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi,'[EMAIL]').replace(/\b(?:sk-[a-z0-9_-]{12,}|AIza[a-z0-9_-]{20,})\b/gi,'[REDACTED]').slice(0,max):null;
function simple(v){return typeof v==='string'?safeText(v):typeof v==='number'&&Number.isFinite(v)||typeof v==='boolean'?v:null}
function rawContexts(raw,slot){
 if(typeof raw!=='string')return [];
 const s=raw.normalize('NFKC');
 const re=slot==='cpu'?/CPU\s*종류|CPU\s*모델|프로세서\s*종류|소켓\s*구분|라이젠|코어\s*울트라|펜티엄|셀러론|스레드리퍼/gi:/칩셋\s*제조사|(?:NVIDIA|AMD|Intel|인텔)\s*칩셋|GPU\s*모델|메모리\s*용량|VRAM/gi;
 const matches=[];for(const m of s.matchAll(re)){const start=Math.max(0,m.index-12),end=Math.min(s.length,m.index+m[0].length+100);const chunk=safeText(s.slice(start,end),140);if(!matches.includes(chunk))matches.push(chunk);if(matches.length>=12)break}
 return matches;
}
const perCategory=Object.fromEntries(CATEGORIES.map(c=>[c,0]));
const summary=()=>({total:0,identified:0,failed:0,candidate:0,candidateIdentified:0,candidateFailed:0,screeningMissing:0,scopeExcluded:0,scopeReasons:{},scopeIncludedIdentified:0,scopeIncludedFailed:0,reasons:{}});
const report={format:'computerzone-step5e3-identity-diagnostic-v2',scope:fixture?'anonymized fixture only':'historical local backup, not live DB',source:null,totalDocuments:0,core:{cpu:summary(),vga:summary()},failures:[],...(allCore?{identifiedModels:[]}:{}),notes:['Only failed CPU/GPU model identifications are listed.','Names and limited model-related spec excerpts are included for local review; no full document, price, URL or document ID is exported.','Missing screening in a historical backup is not evidence of zero live candidates.']};
function add(category,part){
 const slot=CATEGORY_TO_SLOT[category];if(!slot||!part||typeof part!=='object'||Array.isArray(part))throw Error('Invalid input record');
 report.totalDocuments++;perCategory[category]++;
 if(slot!=='cpu'&&slot!=='vga')return;
 const s=report.core[slot],candidate=isAutoRecommendationCandidate(part);s.total++;if(candidate)s.candidate++;if(!part.catalogScreening)s.screeningMissing++;
 const scopeExclusion=benchmarkScopeExclusion(slot,part);if(scopeExclusion){s.scopeExcluded++;s.scopeReasons[scopeExclusion]=(s.scopeReasons[scopeExclusion]||0)+1}
 const r=identifyBenchmarkModel(slot,part);
 if(r.ok){s.identified++;if(candidate)s.candidateIdentified++;if(!scopeExclusion)s.scopeIncludedIdentified++;if(allCore)report.identifiedModels.push({slot,name:safeText(part.name),modelKey:r.identity.key,scopeExclusion,screeningStatus:safeText(part.catalogScreening?.status,40),autoRecommendationCandidate:candidate});return}
 if(!scopeExclusion)s.scopeIncludedFailed++;
 s.failed++;if(candidate)s.candidateFailed++;s.reasons[r.reason]=(s.reasons[r.reason]||0)+1;
 const fields=slot==='cpu'?['cpuBrand','socket','coreCount','threadCount']:['chipsetBrand','gpuModel','vramGb'];
 const ev=readRecommendationEvidence(slot,part).evidence;
 const mapFields=map=>Object.fromEntries(fields.filter(k=>map&&Object.prototype.hasOwnProperty.call(map,k)).map(k=>[k,simple(map[k])]));
 report.failures.push({slot,name:safeText(part.name),reason:r.reason,scopeExclusion,screeningStatus:safeText(part.catalogScreening?.status,40),autoRecommendationCandidate:candidate,parsedEvidence:Object.fromEntries(fields.map(k=>[k,{value:simple(ev[k]?.value),source:ev[k]?.source??'missing'}])),specsData:mapFields(part.specsData),specsOverrides:mapFields(part.specsOverrides),rawModelContext:rawContexts(part.specs,slot),...(slot==='vga'?{variantFields:typeof part.specs==='string'?[...new Set([...part.specs.matchAll(/(?:메모리\s*종류\s*[:：]?\s*(?:GDDR[34567]X?|DDR[2345]|HBM[23]E?)|쿠다\s*프로세서\s*[:：]?\s*\d+\s*개|메모리\s*버스\s*[:：]?\s*\d+\s*[- ]?bit)/gi)].map(m=>safeText(m[0],80)))]:[]}: {})});
}
if(fixture){const file='tests/fixtures/firestore-sample-specs.json';report.source={fixture:file};for(const p of JSON.parse(fs.readFileSync(file,'utf8')))add(p.category,p)}else{
 const dir=path.resolve(backup||await latestBackupDirectory());const {manifest,filePath}=await readAndVerifyManifest(dir);
 report.source={sha256:manifest.sha256,completedAt:manifest.completedAt};const seen=new Set();
 for await(const line of readline.createInterface({input:fs.createReadStream(filePath),crlfDelay:Infinity})){
  if(!line.trim())continue;const r=JSON.parse(line);
  if(!CATEGORY_TO_SLOT[r.category]||typeof r.productId!=='string'||r.path!==`crawled_components/${r.category}/items/${r.productId}`||seen.has(r.path))throw Error('Invalid or duplicate backup record');
  seen.add(r.path);add(r.category,decodeValue(r.data));
 }
 if(report.totalDocuments!==manifest.totalDocuments||CATEGORIES.some(c=>perCategory[c]!==manifest.categories[c].documents))throw Error('Backup count mismatch');
}
report.failures.sort((a,b)=>a.slot.localeCompare(b.slot)||String(a.name).localeCompare(String(b.name))||a.reason.localeCompare(b.reason));
fs.writeFileSync(path.resolve(output),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({scope:report.scope,source:report.source,totalDocuments:report.totalDocuments,core:report.core,failures:report.failures.length,output:path.resolve(output)},null,2));
