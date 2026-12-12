/** D10 offline migration preview. No write executor, no SDK. D3 parity required. */
import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import {createRequire} from 'node:module';
import {prepareQualityCatalog} from './prepare-quality-catalog.mjs';
import {validateRetainedSnapshot,writeReport} from './run-blender-live-pilot.mjs';
import {inspectQualityProduct} from './audit-quality-specs.mjs';
import {loadCrawlerPipeline} from '../step4/load-crawler-normalizer.mjs';
const {load}=createRequire(import.meta.url)('../step5/load-benchmark.cjs');const {BUILD_SLOTS}=load('component-categories');const {canonicalEvidenceKey:canonical}=load('recommendation-v2-catalog');
const sha=v=>createHash('sha256').update(canonical(v)).digest('hex');
export function previewQualityMigration(raw,expectedSource,expectedDerived){
 const source=validateRetainedSnapshot(raw),{derived,report}=prepareQualityCatalog(source,expectedSource);
 assert.equal(derived.sha256,expectedDerived,'D3 derived digest mismatch');
 const categories={},entries=[],legacy=loadCrawlerPipeline();
 for(const slot of BUILD_SLOTS){const stat=categories[slot]={total:0,additive:0,review:0,unchanged:0,eligibleAdditions:0,reviewAdditions:0};
  for(let i=0;i<source.products[slot].length;i++){
   const p=source.products[slot][i],q=derived.products[slot][i],changes=Object.fromEntries(Object.entries(q.specsData??{}).filter(([k])=>!Object.hasOwn(p.specsData??{},k)));
   const {issues,rawMissing,additions}=inspectQualityProduct(slot,p,legacy.extractCrawlEnrichment);
   const flags=issues.map(x=>x.field);for(const k of Object.keys(additions))if(!Object.hasOwn(changes,k))flags.push(k);if(rawMissing)flags.push('raw-missing');
   const action=flags.length?'review':Object.keys(changes).length?'additive':'unchanged';stat.total++;stat[action]++;
   if(action==='additive')stat.eligibleAdditions+=Object.keys(changes).length;else if(action==='review')stat.reviewAdditions+=Object.keys(changes).length;
   // Hash only in report, never real document IDs or update instructions. A later live
   // writer must obtain fresh docs, verify preconditions and be explicitly authorized.
   if(action!=='unchanged')entries.push({slot,listingHash:sha([slot,p.id]),beforeHash:sha(p),action,fields:Object.keys(changes).sort(),issues:[...new Set(flags)].sort()});
  }
 }
 return {format:'computerzone-step7d10-migration-preview-v1',sourceSnapshotSha256:source.sha256,derivedSnapshotSha256:derived.sha256,d3Parity:true,d3Summary:report.summary,categories,summary:Object.fromEntries(['total','additive','review','unchanged','eligibleAdditions','reviewAdditions'].map(k=>[k,Object.values(categories).reduce((s,c)=>s+c[k],0)])),entries,actualFirestoreReads:0,actualFirestoreWrites:0,providerCalls:0,limitations:['Preview only; not a Firestore write plan. Conflicting records held for review, even if some additions are valid. No raw data, document IDs or field values emitted.','D3 parity checks deterministic derivation, not current DB freshness or physical correctness.']};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))try{
 const [a,s,b,h,c,d,e,o]=process.argv.slice(2);assert(process.argv.length===10&&a==='--replay'&&b==='--source-sha'&&c==='--derived-sha'&&e==='--output'&&/^[a-f0-9]{64}$/.test(h)&&/^[a-f0-9]{64}$/.test(d),'Usage: --replay <catalog> --source-sha <digest> --derived-sha <digest> --output <new report>');
 const root=fs.realpathSync(fileURLToPath(new URL('../..',import.meta.url)));assert.equal(fs.realpathSync(process.cwd()),root,'Run from project root');const external=p=>{const rel=path.relative(root,p);assert(rel&&(rel.startsWith('..'+path.sep)||path.isAbsolute(rel)),'External paths required');};const input=fs.realpathSync(s);external(input);assert(fs.statSync(input).isFile()&&fs.statSync(input).size<=128*1024*1024);const out=path.join(fs.realpathSync(path.dirname(path.resolve(o))),path.basename(o));external(out);assert(!fs.existsSync(out),'Output exists');const result=previewQualityMigration(JSON.parse(fs.readFileSync(input,'utf8').replace(/^\uFEFF/,'')),h,d);writeReport(out,result);console.log(JSON.stringify(result.summary,null,2));console.log('D3 parity OK. No DB reads/writes. Report:',out);
}catch(e){console.error(e.message);process.exitCode=1}
