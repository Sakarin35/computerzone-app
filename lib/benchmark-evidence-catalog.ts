/** Step 5-E-3. Server-controlled, reviewed component benchmark dataset.
 * Validation checks structure/provenance declarations; it does NOT independently verify source truth or licensing.
 * Fixture records are opt-in for offline tests and never accepted by default. */
import {BENCHMARK_METRICS,isMetricId,isLocalResearchDataset,type MetricId} from './recommendation-benchmark-policy'
import {validBenchmarkModelKey,type ModelIdentity} from './benchmark-model-identity'
export type Series={id:string;metric:MetricId;publisher:string;sourceUrl:string;testVersion:string;configuration:string;cohort:string;statistic:'median'|'mean'|'controlled-single';unit:'points'|'samples/min'|'fps'|'milliseconds'|'mips';scope:'component'|'system-by-component';method:'public-component-aggregate'|'controlled-component-test'|'public-system-group-aggregate';collectedAt:string;reuseBasis:string;reviewedBy:string}
export type Observation={seriesId:string;modelKey:string;score:number;sampleCount:number;sourceUrl:string;expectedThreads?:number}
export type BenchmarkDataset={schemaVersion:1;datasetVersion:string;kind:'reviewed'|'fixture';series:Series[];activeSeries:Partial<Record<MetricId,string>>;observations:Observation[]}
export type BenchmarkEvidence={datasetVersion:string;series:Readonly<Series>;observation:Readonly<Observation>;modelKey:string;representativeModelScore:true}
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)
const str=(v:unknown,max=2048):v is string=>typeof v==='string'&&!!v.trim()&&v===v.trim()&&v.length<=max
const id=(v:unknown):v is string=>str(v,128)&&/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(v)
const exact=(o:Record<string,unknown>,keys:string[])=>Object.keys(o).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(o,k))
const url=(v:unknown):v is string=>{if(!str(v))return false;try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&!!u.hostname&&!['localhost','127.0.0.1','[::1]'].includes(u.hostname)}catch{return false}}
const iso=(v:unknown):v is string=>str(v,32)&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v
function invalid(msg:string):never{throw Error(`Invalid benchmark dataset: ${msg}`)}
export function parseBenchmarkDataset(input:unknown,options:{allowFixture?:boolean}={}):BenchmarkDataset{
 if(!obj(input)||!exact(input,['schemaVersion','datasetVersion','kind','series','activeSeries','observations'])||input.schemaVersion!==1||!id(input.datasetVersion)||(input.kind!=='reviewed'&&input.kind!=='fixture')||(input.kind==='fixture'&&!options.allowFixture)||!Array.isArray(input.series)||!obj(input.activeSeries)||!Array.isArray(input.observations))invalid('header or fixture not allowed')
 const local=isLocalResearchDataset(input.datasetVersion as string)
 const series:Series[]=[],seriesById=new Map<string,Series>()
 for(const s of input.series){
  if(!obj(s)||!exact(s,['id','metric','publisher','sourceUrl','testVersion','configuration','cohort','statistic','unit','scope','method','collectedAt','reuseBasis','reviewedBy'])||!id(s.id)||!isMetricId(s.metric)||!str(s.publisher,256)||!url(s.sourceUrl)||!str(s.testVersion,128)||!str(s.configuration)||!str(s.cohort)||!['median','mean','controlled-single'].includes(String(s.statistic))||s.unit!==BENCHMARK_METRICS[s.metric].unit||!['component','system-by-component'].includes(String(s.scope))||!['public-component-aggregate','controlled-component-test','public-system-group-aggregate'].includes(String(s.method))||!iso(s.collectedAt)||!str(s.reuseBasis)||!str(s.reviewedBy,256))invalid('series metadata')
  const proxy=/^(ob-|puget-)/.test(s.metric)
  if(proxy!== (s.scope==='system-by-component')||proxy!==(s.method==='public-system-group-aggregate')||proxy&&(!local||s.statistic!=='mean'))invalid('public system group scope')
  if(s.statistic==='controlled-single'&&s.method!=='controlled-component-test')invalid('single measurement must be controlled')
  if(s.metric.endsWith('-controlled')&&s.method!=='controlled-component-test')invalid('application/system score is not a controlled component comparison')
  if(seriesById.has(s.id))invalid('duplicate series')
  const row={...s} as unknown as Series;series.push(row);seriesById.set(row.id,row)
 }
 const activeSeries:Partial<Record<MetricId,string>>={}
 for(const [metric,sid] of Object.entries(input.activeSeries)){
  if(!isMetricId(metric)||typeof sid!=='string'||seriesById.get(sid)?.metric!==metric)invalid('active series mismatch')
  activeSeries[metric]=sid
 }
 const observations:Observation[]=[],seen=new Set<string>()
 for(const o of input.observations){
  if(!obj(o)||!exact(o,['seriesId','modelKey','score','sampleCount','sourceUrl',...(local&&typeof o.modelKey==='string'&&o.modelKey.startsWith('cpu:')?['expectedThreads']:[])])||typeof o.seriesId!=='string'||!url(o.sourceUrl)||typeof o.score!=='number'||!Number.isFinite(o.score)||o.score<=0||typeof o.sampleCount!=='number'||!Number.isSafeInteger(o.sampleCount)||o.sampleCount<=0)invalid('observation')
  const s=seriesById.get(o.seriesId);if(!s||!validBenchmarkModelKey(o.modelKey,BENCHMARK_METRICS[s.metric].slot))invalid('model or series mismatch')
  if(local&&BENCHMARK_METRICS[s.metric].slot==='cpu'&&(typeof o.expectedThreads!=='number'||!Number.isSafeInteger(o.expectedThreads)||o.expectedThreads<1))invalid('expected CPU threads')
  if(local&&o.sampleCount<5)invalid('local research minimum sample count')
  if(s.statistic==='controlled-single'&&o.sampleCount!==1)invalid('single measurement sample count')
  if(s.method==='public-component-aggregate'&&o.sampleCount<2)invalid('aggregate sample count')
  const key=`${o.seriesId}|${o.modelKey}`;if(seen.has(key))invalid('duplicate observation');seen.add(key)
  observations.push({...o} as unknown as Observation)
 }
 return {schemaVersion:1,datasetVersion:input.datasetVersion,kind:input.kind,series,activeSeries,observations}
}
export function createBenchmarkCatalog(input:unknown,options:{allowFixture?:boolean}={}){
 const d=parseBenchmarkDataset(input,options)
 const series=new Map(d.series.map(s=>[s.id,Object.freeze({...s})]))
 const scores=new Map(d.observations.map(o=>[`${o.seriesId}|${o.modelKey}`,Object.freeze({...o})]))
 const active=Object.freeze({...d.activeSeries})
 return Object.freeze({datasetVersion:d.datasetVersion,kind:d.kind,activeSeries:active,seriesCount:series.size,observationCount:scores.size,
  lookup(model:ModelIdentity,metric:MetricId):BenchmarkEvidence|null{
   if(!isMetricId(metric)||BENCHMARK_METRICS[metric].slot!==model.slot||!validBenchmarkModelKey(model.key,model.slot))return null
   const sid=active[metric];if(!sid)return null
   const s=series.get(sid),o=scores.get(`${sid}|${model.key}`)
   return s&&o?Object.freeze({datasetVersion:d.datasetVersion,series:s,observation:o,modelKey:model.key,representativeModelScore:true as const}):null
  }
 })
}
export type BenchmarkCatalog=ReturnType<typeof createBenchmarkCatalog>
/** Positive = a has a higher score. Null = not comparable. No cross-test fallback or sum. */
export function compareBenchmarkEvidence(a:BenchmarkEvidence,b:BenchmarkEvidence):number|null{
 const x=a.series,y=b.series
 if(a.datasetVersion!==b.datasetVersion||x.id!==y.id||x.metric!==y.metric||x.testVersion!==y.testVersion||x.configuration!==y.configuration||x.cohort!==y.cohort||x.statistic!==y.statistic||x.unit!==y.unit||x.method!==y.method||x.scope!==y.scope||x.publisher!==y.publisher||x.sourceUrl!==y.sourceUrl||x.collectedAt!==y.collectedAt||a.observation.seriesId!==x.id||b.observation.seriesId!==y.id||a.observation.modelKey!==a.modelKey||b.observation.modelKey!==b.modelKey||!Number.isFinite(a.observation.score)||!Number.isFinite(b.observation.score)||a.observation.score<=0||b.observation.score<=0)return null
 return Math.sign(a.observation.score-b.observation.score)*(x.unit==='milliseconds'?-1:1)
}

/** Support-only core slots carry no score; two support slots are equal in performance ordering. */
export function compareCorePrimary(a:BenchmarkEvidence|null,b:BenchmarkEvidence|null):number|null{
 if(!a&&!b)return 0
 return a&&b?compareBenchmarkEvidence(a,b):null
}
