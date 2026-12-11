/** Local research intake/evaluation. No SDK, network, generated human/LLM answers or DB writes. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {validateRetainedSnapshot,scenarioPlans,preparePilot,writeReport} from '../step7/run-blender-live-pilot.mjs';
const {load}=createRequire(import.meta.url)('../step5/load-benchmark.cjs');
const {BUILD_SLOTS}=load('component-categories');
const {canonicalEvidenceKey}=load('recommendation-v2-catalog');
const {assessPlanBuild}=load('recommendation-plan-constraints');
const {checkCoreBenchmark,BLENDER_QUALITY_PILOT_DATASET}=load('recommendation-benchmark-eligibility');
const {calculateSystemPower}=load('system-power');
const {assessSupportSelection}=load('recommendation-support-policy');
const {INDEXED_BUILD_SEARCH_VERSION}=load('recommendation-build-search');
const sha=x=>createHash('sha256').update(x).digest('hex');
const hashListing=(slot,id)=>sha(slot+'\0'+id);
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>obj(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const methods=['expert','general-llm','deterministic-system'];
const primaryScenarios=()=>scenarioPlans().filter(r=>/^(cpu|gpu)-rendering-balanced-/.test(r.id));
const pending=()=>({status:'pending',ids:{},methodLabel:'',recordRef:'',elapsedMs:null});
function pilotForReport(snapshot,report){const profile=report?.benchmark?.supportProfile;if(profile!==undefined&&profile!==BLENDER_QUALITY_PILOT_DATASET)throw Error('Unknown support profile');return preparePilot(snapshot.products,{quality:profile===BLENDER_QUALITY_PILOT_DATASET});}
function bindings(snapshot,pilot,report){return {reportSha256:sha(canonicalEvidenceKey(report)),snapshotSha256:snapshot.sha256,benchmarkStagingSha256:pilot.stagingSha256,benchmarkArchiveSha256:pilot.archiveSha256,searchVersion:INDEXED_BUILD_SEARCH_VERSION,...(report.benchmark.supportProfile?{supportProfile:report.benchmark.supportProfile}:{})};}
function verifyReport(report,snapshot,pilot){
 if(report?.format!=='computerzone-step7b4ab-comparison-v1'||report.source!=='retained-product-snapshot'||report.strategy!=='indexed'||report.activationAllowed!==false||report.comparisonSameSnapshot!==true||report.snapshot?.rawSnapshotRetained!==true||report.snapshot?.sha256!==snapshot.sha256||report.benchmark?.stagingSha256!==pilot.stagingSha256||report.benchmark?.archiveSha256!==pilot.archiveSha256||!Array.isArray(report.rows)||report.rows.length!==17||new Set(report.rows.map(r=>r.id)).size!==17)throw Error('Replay report does not match frozen input');
 for(const {id,plan} of scenarioPlans()){const row=report.rows.find(r=>r.id===id);if(!row||row.searchVersion!==INDEXED_BUILD_SEARCH_VERSION||canonicalEvidenceKey(row.plan)!==canonicalEvidenceKey(plan)||row.providerCalls!==0||!Number.isFinite(row.searchMs)||row.searchMs<0)throw Error('Replay scenario/version mismatch');}
}
function systemEntry(row,snapshot){
 const out={...pending(),methodLabel:INDEXED_BUILD_SEARCH_VERSION,recordRef:'replay:'+row.id,elapsedMs:row.searchMs};
 if(!row.selected){if(row.status==='selected')throw Error('Replay selection mismatch');return {...out,status:'no-build'}}
 if(row.status!=='selected'||!obj(row.selected.parts))throw Error('Replay selection mismatch');
 const ids={};for(const [slot,item] of Object.entries(row.selected.parts)){
  if(!BUILD_SLOTS.includes(slot))throw Error('Unknown replay slot');const matches=snapshot.products[slot].filter(p=>hashListing(slot,p.id)===item.listingHash);
  if(matches.length!==1||matches[0].price!==item.price||matches[0].name!==item.name)throw Error('Replay listing mismatch');ids[slot]=matches[0].id;
 }
 if(Object.entries(ids).reduce((sum,[slot,id])=>sum+snapshot.products[slot].find(p=>p.id===id).price,0)!==row.selected.total)throw Error('Replay price mismatch');
 return {...out,status:'submitted',ids};
}
export function prepareComparison(raw,report){
 const snapshot=validateRetainedSnapshot(raw),pilot=pilotForReport(snapshot,report);verifyReport(report,snapshot,pilot);
 return {format:'computerzone-step8-blender-comparison-input-v1',bindings:bindings(snapshot,pilot,report),scenarios:primaryScenarios().map(({id,plan})=>({id,plan,methods:{expert:pending(),'general-llm':pending(),'deterministic-system':systemEntry(report.rows.find(r=>r.id===id),snapshot)}}))};
}
function evaluateEntry(entry,plan,snapshot,pilot){
 if(!exact(entry,['status','ids','methodLabel','recordRef','elapsedMs'])||!['pending','no-build','unmapped','submitted'].includes(entry.status)||!obj(entry.ids)||typeof entry.methodLabel!=='string'||entry.methodLabel.length>200||typeof entry.recordRef!=='string'||entry.recordRef.length>500||!(entry.elapsedMs===null||Number.isFinite(entry.elapsedMs)&&entry.elapsedMs>=0))throw Error('Invalid method entry');
 if(entry.status!=='pending'&&(!entry.methodLabel.trim()||!entry.recordRef.trim()))throw Error('Completed entry requires method and original record reference');
 if(entry.status!=='submitted'){
  if(Object.keys(entry.ids).length)throw Error('Non-submitted entry cannot contain ids');return {status:entry.status,methodLabel:entry.methodLabel,recordRef:entry.recordRef,elapsedMs:entry.elapsedMs,assessment:null};
 }
 const parts={};for(const [slot,id] of Object.entries(entry.ids)){
  if(!BUILD_SLOTS.includes(slot)||typeof id!=='string')throw Error('Invalid slot or ID');const part=snapshot.products[slot].find(p=>p.id===id);if(!part)throw Error('Unknown listing ID: mark as unmapped, do not substitute');parts[slot]=part;
 }
 if(!Object.keys(parts).length)throw Error('Submitted build is empty');
 const a=assessPlanBuild(parts,plan),branch=parts.vga?'discrete':'integrated',power=calculateSystemPower(parts,{graphicsMode:branch}),support=assessSupportSelection(parts,branch,power);
 const core=Object.fromEntries(['cpu','vga'].map(slot=>{
  const p=parts[slot];if(!p)return [slot,null];const r=checkCoreBenchmark(slot,p,plan,pilot.catalog);
  return [slot,r.ok?{modelKey:r.identity.key,score:r.primary?.observation.score??null,seriesId:r.primary?.series.id??null,unit:r.primary?.series.unit??null,sampleCount:r.primary?.observation.sampleCount??null}:{code:r.code}];
 }));
 const primary=plan.workload==='cpu-rendering'?core.cpu:core.vga;
 const secondary=plan.workload==='cpu-rendering'?core.vga:core.cpu;
 const pilotSupportMinimum=secondary===null?plan.workload==='cpu-rendering'&&!parts.vga:!secondary.code;
 const hard=a.status!=='fail'&&(plan.workload!=='gpu-rendering'||branch==='discrete');
 return {status:entry.status,methodLabel:entry.methodLabel,recordRef:entry.recordRef,elapsedMs:entry.elapsedMs,assessment:{total:a.budget?.spent??null,withinBudget:a.budget?.withinBudget??null,groupChecks:a.budget?.groups??[],hardRequirements:hard,physical:a.base.compatibility.status,physicalChecks:a.base.compatibility.checks.map(c=>({id:c.id,status:c.status})),requirementIssues:[...a.base.issues,...a.issues].map(x=>({slot:x.slot,code:x.code})),supportPolicy:support.canSelect,pilotSupportMinimum,psuStatus:support.psu.status,coolingStatus:support.cooling.status,unknownChecks:[...new Set([...a.base.compatibility.checks.filter(c=>c.status==='unverified').map(c=>c.id),...(a.base.extraUnverified.length?['integrated-display-and-workload']:[]),...support.unknownCheckIds])],primaryEvidenceAvailable:typeof primary?.score==='number',primaryEvidence:primary,core,eligibleForPerformanceComparison:hard&&support.canSelect&&pilotSupportMinimum&&typeof primary?.score==='number',purchaseReady:false}};
}
export function evaluateComparison(raw,report,input){
 const expected=prepareComparison(raw,report),snapshot=validateRetainedSnapshot(raw),pilot=pilotForReport(snapshot,report);
 if(!exact(input,['format','bindings','scenarios'])||input.format!==expected.format||canonicalEvidenceKey(input.bindings)!==canonicalEvidenceKey(expected.bindings)||!Array.isArray(input.scenarios)||input.scenarios.length!==expected.scenarios.length)throw Error('Comparison inputs changed');
 const rows=[];for(let i=0;i<expected.scenarios.length;i++){
  const e=expected.scenarios[i],r=input.scenarios[i];if(!exact(r,['id','plan','methods'])||r.id!==e.id||canonicalEvidenceKey(r.plan)!==canonicalEvidenceKey(e.plan)||!exact(r.methods,methods)||canonicalEvidenceKey(r.methods['deterministic-system'])!==canonicalEvidenceKey(e.methods['deterministic-system']))throw Error('Scenario or system output changed');
  for(const method of methods)rows.push({id:e.id,workload:e.plan.workload,budget:e.plan.maxBudget,method,...evaluateEntry(r.methods[method],e.plan,snapshot,pilot)});
 }
 const summary=Object.fromEntries(methods.map(method=>{const x=rows.filter(r=>r.method===method);return [method,{planned:x.length,pending:x.filter(r=>r.status==='pending').length,noBuild:x.filter(r=>r.status==='no-build').length,unmapped:x.filter(r=>r.status==='unmapped').length,submitted:x.filter(r=>r.status==='submitted').length,withinBudget:x.filter(r=>r.assessment?.withinBudget===true).length,hardRequirements:x.filter(r=>r.assessment?.hardRequirements===true).length,physicalFail:x.filter(r=>r.assessment?.physical==='fail').length,physicalUnverified:x.filter(r=>r.assessment?.physical==='unverified').length,primaryEvidence:x.filter(r=>r.assessment?.primaryEvidenceAvailable===true).length,comparable:x.filter(r=>r.assessment?.eligibleForPerformanceComparison===true).length}]}));
 return {format:'computerzone-step8-blender-comparison-result-v1',bindings:expected.bindings,summary,rows,limitations:['Proposed six balanced cases, one response per method; confirm with advisor before collecting outcomes.','Deterministic system only, not an actual LLM-assisted run. Report provenance and external responses are not independently authenticated.','Preserve original responses separately. Exact listing mapping only; no fabricated substitutions.','Physical unknown is not pass; common policy is not independent expert or actual assembly validation.','CPU and GPU scores not aggregated; conditional GPU mapping and mixed backends retain pilot limitations. Missing score is not zero.','No provider call, no database query, no purchase guarantee.']};
}
const read=p=>JSON.parse(fs.readFileSync(p,'utf8').replace(/^\uFEFF/,''));
function main(){
 const [mode,...args]=process.argv.slice(2);const opts={};for(let i=0;i<args.length;i+=2){const k=args[i],v=args[i+1];if(!['--snapshot','--report','--input','--output'].includes(k)||Object.hasOwn(opts,k)||!v||v.startsWith('--'))throw Error('Invalid arguments');opts[k]=v;}
 if(!['prepare','evaluate'].includes(mode)||!opts['--snapshot']||!opts['--report']||!opts['--output']||(mode==='evaluate')!==!!opts['--input'])throw Error('Use prepare/evaluate --snapshot <JSON> --report <replay JSON> [--input <filled JSON>] --output <new external JSON>');
 const output=path.resolve(opts['--output']),dir=fs.realpathSync(path.dirname(output)),root=fs.realpathSync(fileURLToPath(new URL('../..',import.meta.url))),relative=path.relative(root,dir);
 if(!relative||(!relative.startsWith('..'+path.sep)&&relative!=='..'&&!path.isAbsolute(relative))||path.extname(output).toLowerCase()!=='.json'||fs.existsSync(output))throw Error('Output must be a new external JSON');
 const raw=read(opts['--snapshot']),report=read(opts['--report']);const result=mode==='prepare'?prepareComparison(raw,report):evaluateComparison(raw,report,read(opts['--input']));writeReport(output,result);console.log(JSON.stringify(mode==='prepare'?{scenarios:result.scenarios.length,externalResponsesPending:result.scenarios.length*2}:result.summary,null,2));
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){try{main()}catch(e){console.error('Comparison stopped: '+e.message);process.exitCode=1}}
