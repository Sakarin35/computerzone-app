/** Step 7-D3: additive local derivation, never a DB write plan. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {validateRetainedSnapshot,makeRetainedSnapshot,writeReport} from './run-blender-live-pilot.mjs';
import {inspectQualityProduct} from './audit-quality-specs.mjs';
import {loadCrawlerPipeline} from '../step4/load-crawler-normalizer.mjs';
const {load}=createRequire(import.meta.url)('../step5/load-benchmark.cjs');
const {BUILD_SLOTS}=load('component-categories');
const {canonicalEvidenceKey}=load('recommendation-v2-catalog');
const {QUALITY_PARSER_VERSION}=load('component-quality-specs');
const root=fs.realpathSync(fileURLToPath(new URL('../..',import.meta.url)));
const sha=s=>createHash('sha256').update(s).digest('hex');
const own=(o,k)=>o!=null&&Object.prototype.hasOwnProperty.call(o,k);
const candidate=p=>p.catalogScreening?.status==='candidate'&&p.catalogScreening?.autoRecommendationCandidate===true;
export function prepareQualityCatalog(raw,expectedSha){
 const source=validateRetainedSnapshot(raw);
 assert.equal(source.sha256,expectedSha,'Source snapshot does not match audited digest');
 const {extractCrawlEnrichment}=loadCrawlerPipeline(),products={},categories={};
 for(const slot of BUILD_SLOTS){
  const stats={total:source.products[slot].length,candidates:0,changed:0,candidateChanged:0,addedValues:0,candidateAddedValues:0,fields:{},issueCount:0,candidateIssueCount:0,issueListings:[],truncatedIssueListings:0};
  products[slot]=source.products[slot].map(p=>{
   const isCandidate=candidate(p);stats.candidates+=+isCandidate;
   const {additions,issues,observations}=inspectQualityProduct(slot,p,extractCrawlEnrichment);
   // A conflicting rail ratio cannot be used to certify a derived +12V rating.
   // Preserve the source declarations for review; never synthesize a replacement.
   const effectiveW=p.specsOverrides?.psuWatt??p.specsData?.psuWatt;
   if(slot==='power'&&additions.psu12vRatedW!==undefined&&typeof effectiveW==='number'&&additions.psu12vRatedW>effectiveW){
    delete additions.psu12vRatedW;observations.psu12vRatedW.storedConflict=true;issues.push({field:'psu12vRatedW',rawConflict:false,storedConflict:true,overrideDifference:false});
   }
   for(const [k,o] of Object.entries(observations)){
    const f=stats.fields[k]??={added:0,candidateAdded:0,rawConflict:0,storedConflict:0,overrideDifference:0,missingAfter:0,candidateMissingAfter:0};
    const added=own(additions,k),missing=!added&&!o.hasStored&&!o.hasOverride;
    f.added+=+added;f.candidateAdded+=+(added&&isCandidate);f.rawConflict+=+o.rawConflict;f.storedConflict+=+o.storedConflict;f.overrideDifference+=+o.overrideDifference;f.missingAfter+=+missing;f.candidateMissingAfter+=+(missing&&isCandidate);
   }
   if(issues.length){stats.issueCount+=issues.length;stats.candidateIssueCount+=isCandidate?issues.length:0;if(stats.issueListings.length<100)stats.issueListings.push({listingHash:sha(slot+'\0'+p.id),name:p.name,candidate:isCandidate,issues});else stats.truncatedIssueListings++;}
   const keys=Object.keys(additions);if(!keys.length)return p;
   for(const k of keys)assert(!own(p.specsData,k)&&!own(p.specsOverrides,k),'Non-additive change');
   stats.changed++;stats.candidateChanged+=+isCandidate;stats.addedValues+=keys.length;stats.candidateAddedValues+=isCandidate?keys.length:0;
   return {...p,specsData:{...p.specsData,...additions}};
  });categories[slot]=stats;
 }
 const derived=makeRetainedSnapshot(products,source);
 // Verify identity, raw specs, price, metadata, screening, and every pre-existing structured value.
 for(const slot of BUILD_SLOTS)for(let i=0;i<source.products[slot].length;i++){
  const before=source.products[slot][i],after=derived.products[slot][i];
  const {specsData:old,...a}=before,{specsData:next,...b}=after;
  assert.equal(canonicalEvidenceKey(a),canonicalEvidenceKey(b),'Original product changed');
  for(const [k,v] of Object.entries(old??{}))assert.equal(canonicalEvidenceKey(v),canonicalEvidenceKey(next[k]),'Existing field changed');
 }
 const sum=k=>Object.values(categories).reduce((s,c)=>s+c[k],0);
 return {derived,report:{format:'computerzone-step7d3-local-quality-derivation-v1',parserVersion:QUALITY_PARSER_VERSION,sourceSnapshotSha256:source.sha256,derivedSnapshotSha256:derived.sha256,summary:Object.fromEntries(['total','candidates','changed','candidateChanged','addedValues','candidateAddedValues','issueCount','candidateIssueCount'].map(k=>[k,sum(k)])),categories,actualFirestoreReads:0,actualFirestoreWrites:0,providerCalls:0,limitations:['Local research derivative; original catalog capture metadata is preserved. This report binds the transformation and its new digest. Not a new live capture or DB migration plan.','Add only absent unambiguous fields from explicit raw specs; do not overwrite nulls, overrides or conflicts. Existing conflicting fields are preserved for separate review, not newly validated.','PSU single-rail derived rating requires consistency with rated total and any declared availability percentage (one percentage point tolerance). Connector counts are not independent cables.','No inferred M.2 slot inventory, JEDEC speeds, VRM watts, verified thermal capacity or PSU ATX version from product names.','No candidate screening change, RAM quantity change or new recommendation policy activation.']}};
}
function external(f){const rel=path.relative(root,f);assert(rel&&(rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel)),'Path must be outside repository');}
function newPath(p){const f=path.resolve(p),dir=fs.realpathSync(path.dirname(f));external(dir);const resolved=path.join(dir,path.basename(f));assert(!fs.existsSync(resolved),'Output already exists: '+resolved);return resolved;}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))try{
 const [a,s,b,o,c,r,d,h]=process.argv.slice(2);
 assert(process.argv.length===10&&a==='--replay'&&b==='--output'&&c==='--report'&&d==='--expected-sha'&&/^[a-f0-9]{64}$/.test(h),'Usage: --replay <catalog.json> --output <new quality-catalog.json> --report <new report.json> --expected-sha <audited digest>');
 assert.equal(fs.realpathSync(process.cwd()),root,'Run from project root');
 const input=fs.realpathSync(path.resolve(s));external(input);const st=fs.statSync(input);assert(st.isFile()&&st.size<=128*1024*1024,'Input must be a regular file <=128 MiB');
 const out=newPath(o),reportPath=newPath(r);assert(out!==reportPath,'Output paths must differ');
 const result=prepareQualityCatalog(JSON.parse(fs.readFileSync(input,'utf8').replace(/^\uFEFF/,'')),h);
 writeReport(out,result.derived);writeReport(reportPath,result.report);
 console.log(JSON.stringify(result.report.summary,null,2));console.log('Source SHA:',result.report.sourceSnapshotSha256);console.log('Derived SHA:',result.report.derivedSnapshotSha256);console.log('Keep both output files outside GitHub. Send only the report.');
}catch(e){console.error(e);process.exitCode=1;}
