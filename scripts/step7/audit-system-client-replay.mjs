/** Read-only validation of a retained E1/E2 HTTP-handler replay. No Firebase, network, or data output. */
import fs from 'node:fs';import {createRequire} from 'node:module';import {createHash} from 'node:crypto';
const {load}=createRequire(import.meta.url)('../step5/load-benchmark.cjs'),{parseSystemClientResponse,describeSystemParts,compareSystemResults}=load('recommendation-system-client-contract'),{parseRecommendationPlan}=load('recommendation-plan');
export function auditSystemClientReplay(report){
 if(report?.format!=='computerzone-step7e12-system-api-replay-v1'||!Array.isArray(report.rows))throw Error('Unsupported replay format');
 const summary={scenarios:report.rows.length,selected:0,improved:0,empty:0,errors:0,displayBuilds:0,slotExplanations:0,invalid:0};
 for(const row of report.rows){const p=parseRecommendationPlan(row?.plan),value=p.ok&&parseSystemClientResponse(row.result,p.value);if(!value||typeof row.httpStatus!=='number'||(row.httpStatus>=200&&row.httpStatus<300)===(value.kind==='error')){summary.invalid++;continue}if(value.kind==='empty'){summary.empty++;continue}if(value.kind==='error'){summary.errors++;continue}if(value.kind!=='system-selected'){summary.invalid++;continue}summary.selected++;if(value.improved){summary.improved++;compareSystemResults(value.base,value.improved)}for(const b of [value.base,value.improved].filter(Boolean)){summary.displayBuilds++;const rows=describeSystemParts(b);if(rows.length!==8||rows.some(r=>r.facts.length===0))summary.invalid++;summary.slotExplanations+=rows.length}}
 return summary;
}
import {fileURLToPath} from 'node:url';import path from 'node:path';
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))try{if(process.argv.length!==3)throw Error('Usage: node scripts/step7/audit-system-client-replay.mjs <report.json>');const bytes=fs.readFileSync(process.argv[2]),r=auditSystemClientReplay(JSON.parse(bytes));console.log(JSON.stringify({reportSha256:createHash('sha256').update(bytes).digest('hex'),...r,actualFirestoreReads:0,actualFirestoreWrites:0,providerCalls:0},null,2));if(r.invalid||r.errors)process.exitCode=1}catch(e){console.error(e.message);process.exitCode=1}
