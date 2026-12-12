/** E1/E2: same server API handler with a simulated reader over pinned ORIGINAL catalog. No DB/provider calls. */
import fs from 'node:fs';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createRequire} from 'node:module';import assert from 'node:assert/strict';import {performance} from 'node:perf_hooks';
import {validateRetainedSnapshot,writeReport} from './run-blender-live-pilot.mjs';
import {loadResearch,RESEARCH_SHA} from './run-local-research.mjs';
import {ramResearchPlans} from './run-ram-research.mjs';
const {load}=createRequire(import.meta.url)('../step5/load-benchmark.cjs');
const {handleSystemRequest}=load('recommendation-system-api'),{overlayCatalog}=load('recommendation-quality-overlay');
const SOURCE_SHA='ee9879b34e787294184658a630bf20131ad97fb06d59a3d1bd3b38d05024f4cc';
export async function replaySystemApi(snapshot,dataset,{plans=ramResearchPlans(),onProgress=()=>{}}={}){
 const overlay=overlayCatalog(snapshot),rows=[];let opens=0,catalogReads=0,selectedReads=0;
 for(const plan of plans){const start=performance.now();const request=new Request('http://localhost/api/recommendation/v2/system',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({plan})});
  const result=await handleSystemRequest(request,{loadDataset:()=>dataset,openReader:async()=>{opens++;return {ownerUid:'offline-test',readCatalog:async()=>{catalogReads++;return snapshot},readSelected:async ids=>{selectedReads++;return Object.fromEntries(Object.entries(ids).map(([slot,id])=>[slot,snapshot[slot].find(p=>p.id===id)]).filter(([,p])=>!!p))}}}});
  const row={plan,httpStatus:result.status,result:result.body,elapsedMs:Math.round((performance.now()-start)*100)/100};rows.push(row);onProgress(row);
 }
 const selected=rows.filter(r=>r.result.kind==='system-selected');
 return {format:'computerzone-step7e12-system-api-replay-v1',datasetVersion:dataset.datasetVersion,summary:{scenarios:rows.length,selected:selected.length,improved:selected.filter(r=>r.result.improved).length,errors:rows.filter(r=>r.httpStatus!==200).length,limited:rows.filter(r=>r.result.meta?.searchLimited).length,heldListings:overlay.excluded,addedValues:overlay.added,simulatedReaderOpens:opens,simulatedCatalogReads:catalogReads,simulatedSelectedReads:selectedReads,actualFirestoreReads:0,actualFirestoreWrites:0,providerCalls:0},rows,limitations:['Actual API handler on a simulated retained-catalog reader; not HTTP route/auth integration or current database freshness.','D10 holds all conflict/raw-missing listings. D9 retained nonconflicting portions of such listings, so recommendations may change.','No public activation, handoff, purchase or persistence.']};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))try{
 const [a,s,b,d,c,o,...extra]=process.argv.slice(2);assert(!extra.length&&a==='--replay'&&b==='--dataset'&&c==='--output'&&o,'Usage: --replay <original catalog.json> --dataset <research-dataset.json> --output <new report.json>');
 const root=fs.realpathSync(fileURLToPath(new URL('../..',import.meta.url)));assert.equal(fs.realpathSync(process.cwd()),root,'Run from project root');const external=p=>{const rel=path.relative(root,p);assert(rel&&(rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel)),'Paths must be outside repository')};const input=fs.realpathSync(s),df=fs.realpathSync(d),out=path.join(fs.realpathSync(path.dirname(path.resolve(o))),path.basename(o));external(input);external(df);external(out);assert(!fs.existsSync(out),'Output exists');assert(fs.statSync(input).isFile()&&fs.statSync(input).size<=128*1024*1024);assert(fs.statSync(df).isFile()&&fs.statSync(df).size<=16*1024*1024);
 const snap=validateRetainedSnapshot(JSON.parse(fs.readFileSync(input,'utf8').replace(/^\uFEFF/,'')));assert.equal(snap.sha256,SOURCE_SHA,'Use original D3 source catalog, not quality-catalog');const dataset=loadResearch(fs.readFileSync(df));const overlay=overlayCatalog(snap.products);assert.equal(overlay.excluded,64,'D10 review-count parity failed');assert.equal(overlay.added,35690,'D10 additive-value parity failed');
 const report=await replaySystemApi(snap.products,dataset,{onProgress:r=>console.log(r.plan.workload,r.plan.maxBudget,r.plan.allocation.mode,r.httpStatus,r.result.kind,r.elapsedMs+'ms')});writeReport(out,{...report,sourceSnapshotSha256:snap.sha256,datasetSha256:RESEARCH_SHA});console.log(report.summary);
}catch(e){console.error(e.message);process.exitCode=1}
