/** Offline only. Audit source text vs stored fields; never alters snapshot or writes Firestore. */
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createHash} from 'node:crypto';import {createRequire} from 'node:module';import assert from 'node:assert/strict';
import {validateRetainedSnapshot,writeReport} from './run-blender-live-pilot.mjs';
import {loadCrawlerPipeline} from '../step4/load-crawler-normalizer.mjs';
const {load}=createRequire(import.meta.url)('../step5/load-benchmark.cjs');
const {extractQualitySpecs,qualityFieldKeys,QUALITY_PARSER_VERSION}=load('component-quality-specs');
const {canonicalEvidenceKey}=load('recommendation-v2-catalog');
const {normalizeComponent}=load('component-normalization');
const {readRecommendationEvidence}=load('recommendation-spec-evidence');
const {readPsuEfficiencyGrade,readCoolerThermalRating}=load('recommendation-support-policy');
const {BUILD_SLOTS}=load('component-categories');
const root=fs.realpathSync(fileURLToPath(new URL('../..',import.meta.url)));
const sha=s=>createHash('sha256').update(s).digest('hex');
const own=(o,k)=>o!=null&&Object.prototype.hasOwnProperty.call(o,k);
const valid=v=>v!==null&&v!==undefined&&(typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)||typeof v==='string'&&v.trim()!==''||Array.isArray(v)&&v.length>0);
const core={cpu:['socket','coreCount','threadCount','ddr','hasIntegratedGpu','cpuTdpW','cpuBasePowerW','cpuMaxPowerW'],vga:['gpuModel','vramGb','gpuPowerW','gpuRecommendedPsuW','gpuAuxConnectors','gpuLengthMm','gpuThicknessSlots'],mb:['socket','ddr','formFactor','memorySlots','maxMemoryGb','m2Slots','m2SlotCapabilities'],memory:['capacityGb','moduleCount','speedMtS','ddr'],ssd:['capacityGb','interfaceType','pcieGeneration','ssdM2Protocol','ssdM2LengthMm','advertisedReadMBps','advertisedWriteMBps'],cooler:['coolerType','sockets','coolerRatedThermalW','coolerHeightMm','radiatorClassMm','radiatorLengthMm','radiatorThicknessMm'],power:['psuWatt','psuEfficiencyGrade','psuFormFactor','psuLengthMm','psuGpuConnectors'],case:['caseSize','supportedMotherboards','maxGpuLengthMm','maxGpuThicknessSlots','maxCoolerHeightMm','maxPsuLengthMm','supportedRadiatorClassesMm']};
const counter=()=>({total:0,storedPresent:0,overridePresent:0,rawParsed:0,newRawParsed:0,missingBoth:0,storedConflict:0,rawConflict:0,overrideDifference:0,additiveCandidates:0});
export const {inspectQualityProduct}=load('recommendation-quality-overlay');
export function auditQuality(products){
 const {extractCrawlEnrichment}=loadCrawlerPipeline();const categories={};
 for(const slot of BUILD_SLOTS){const keys=[...new Set([...core[slot],...qualityFieldKeys(slot)])],all=Object.fromEntries(keys.map(k=>[k,counter()])),candidate=Object.fromEntries(keys.map(k=>[k,counter()])),samples=[];let candidates=0,rawMissing=0,withAdditions=0,candidateWithAdditions=0;
  for(const p of products[slot]){const isCandidate=p.catalogScreening?.status==='candidate'&&p.catalogScreening?.autoRecommendationCandidate===true;if(isCandidate)candidates++;
   const inspected=inspectQualityProduct(slot,p,extractCrawlEnrichment),{additions,issues}=inspected;if(inspected.rawMissing)rawMissing++;
   for(const k of keys){const {hasStored,hasOverride,hasRaw,fresh,storedConflict,rawConflict,overrideDifference,add}=inspected.observations[k];
    for(const c of [all[k],...(isCandidate?[candidate[k]]:[])]){c.total++;c.storedPresent+=+hasStored;c.overridePresent+=+hasOverride;c.rawParsed+=+hasRaw;c.newRawParsed+=+(fresh&&hasRaw);c.missingBoth+=+(!hasRaw&&!hasStored&&!hasOverride);c.storedConflict+=+storedConflict;c.rawConflict+=+rawConflict;c.overrideDifference+=+overrideDifference;c.additiveCandidates+=+add;}   }
   if(Object.keys(additions).length){withAdditions++;if(isCandidate)candidateWithAdditions++;}
   // Small capped samples; no raw source, no document ID, no user info, no DB patch.
   if(samples.length<12&&(issues.length||Object.keys(additions).length))samples.push({listingHash:sha(slot+'\0'+p.id),name:p.name,candidate:isCandidate,additions,issues});
  }
  categories[slot]={total:products[slot].length,candidates,rawMissing,withAdditions,candidateWithAdditions,fields:all,candidateFields:candidate,samples};
 }
 return {format:'computerzone-step7d1-quality-audit-v1',parserVersion:QUALITY_PARSER_VERSION,total:Object.values(categories).reduce((s,c)=>s+c.total,0),categories,actualFirestoreReads:0,actualFirestoreWrites:0,providerCalls:0,limitations:['Presence is not independent validation. Raw extraction is a candidate only. Candidate status is the stored screening label, not newly assessed eligibility.','Stored conflicts and overrides are never overwritten. Null/invalid existing values need review.','No VRM watts inferred from phase count, no independent cables inferred from connector counts, no JEDEC rate inferred from advertised memory rate.','No full slot inventory inferred from generic M.2 protocol or case slots. No cooling guarantees from rated thermal W.']};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 try{const [a,s,b,o]=process.argv.slice(2);assert(process.argv.length===6&&a==='--replay'&&b==='--output','Usage: --replay <retained catalog.json> --output <new audit.json>');assert.equal(fs.realpathSync(process.cwd()),root,'Run from project root');const dir=fs.realpathSync(path.dirname(path.resolve(o))),rel=path.relative(root,dir);assert(rel&&(rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel)),'Output must be outside repository');assert(!fs.existsSync(o),'Output already exists');const input=fs.realpathSync(path.resolve(s)),stat=fs.statSync(input),inputRel=path.relative(root,input);assert(stat.isFile()&&stat.size<=128*1024*1024&&inputRel&&(inputRel.startsWith('..'+path.sep)||path.isAbsolute(inputRel)),'Input must be external regular file <=128 MiB');const snap=validateRetainedSnapshot(JSON.parse(fs.readFileSync(input,'utf8').replace(/^\uFEFF/,'')));const r=auditQuality(snap.products);writeReport(path.resolve(o),{...r,snapshotSha256:snap.sha256});console.table(Object.fromEntries(Object.entries(r.categories).map(([k,v])=>[k,{total:v.total,candidates:v.candidates,rawMissing:v.rawMissing,withAdditions:v.withAdditions,candidateWithAdditions:v.candidateWithAdditions}])));console.log('Offline audit saved:',o)}catch(e){console.error(e);process.exitCode=1}
}
