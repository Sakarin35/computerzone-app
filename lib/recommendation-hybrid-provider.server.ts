/** Authenticated local research only; strict provider schema plus independent selection validation. */
import {HYBRID_SYSTEM_PROMPT,HYBRID_REASON_CODES,HYBRID_FIT_LEVELS,HYBRID_TRADEOFF_LEVELS,type HybridProvider,type HybridInput} from './recommendation-hybrid'
import {createHash} from 'node:crypto'
export type HybridProviderRecord={model:string;resolvedModel?:string|null;finishReason?:string|null;candidateOrder:string[];requestSha256:string;elapsedMs:number;httpStatus:number|null;usage:{input:number|null;output:number|null}|null;output:unknown;rawOutput?:unknown;rawTopIds?:string[];rawSelectedBuildId?:string|null}
const object=(properties:Record<string,unknown>)=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false})
const strings=(values:readonly string[])=>({type:'string',enum:[...values]})
export function hybridResponseSchema(candidates:HybridInput['candidates']){
 const properties=Object.fromEntries(candidates.map(c=>{const facts=c.facts.filter(f=>f.value!==null).map(f=>f.id);return [c.id,object({fit:strings(HYBRID_FIT_LEVELS),tradeoff:strings(HYBRID_TRADEOFF_LEVELS),reasonCode:strings(HYBRID_REASON_CODES),strengthEvidenceId:strings(facts),tradeoffEvidenceId:strings(facts)})]}))
 return object({reviews:object(properties)})
}
/** Independent grades permit ties. Internal V1 order is only a deterministic tie break,
 * never the shuffled presentation order. Keep pre-guard top group for the study. */
export function reviewHybridGrades(raw:unknown,candidates:HybridInput['candidates'],tieOrder:readonly string[]){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('invalid-schema')
 const x=raw as Record<string,unknown>,reviews=x.reviews
 if(Object.keys(x).join(',')!=='reviews'||!reviews||typeof reviews!=='object'||Array.isArray(reviews))throw Error('invalid-schema')
 const r=reviews as Record<string,unknown>,ids=candidates.map(c=>c.id)
 if(Object.keys(r).sort().join(',')!==[...ids].sort().join(',')||tieOrder.length!==ids.length||[...tieOrder].sort().join(',')!==[...ids].sort().join(','))throw Error('invalid-comparisons')
 const ordered=candidates.map(c=>{
  const v=r[c.id] as Record<string,unknown>
  if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).sort().join(',')!=='fit,reasonCode,strengthEvidenceId,tradeoff,tradeoffEvidenceId'||!HYBRID_FIT_LEVELS.some(a=>a===v.fit)||!HYBRID_TRADEOFF_LEVELS.some(a=>a===v.tradeoff)||!HYBRID_REASON_CODES.some(code=>code===v.reasonCode)||v.strengthEvidenceId===v.tradeoffEvidenceId||![v.strengthEvidenceId,v.tradeoffEvidenceId].every(id=>c.facts.some(f=>f.id===id&&f.value!==null)))throw Error('invalid-comparisons')
  return {fit:HYBRID_FIT_LEVELS.findIndex(a=>a===v.fit),tradeoff:HYBRID_TRADEOFF_LEVELS.findIndex(a=>a===v.tradeoff),candidateId:c.id,strengthEvidenceId:v.strengthEvidenceId,tradeoffEvidenceId:v.tradeoffEvidenceId,reasonCode:v.reasonCode,blocked:!!c.selectionConstraint}
 }).sort((a,b)=>a.fit-b.fit||a.tradeoff-b.tradeoff||tieOrder.indexOf(a.candidateId)-tieOrder.indexOf(b.candidateId))
 const rawTopIds=ordered.filter(v=>v.fit===ordered[0].fit&&v.tradeoff===ordered[0].tradeoff).map(v=>v.candidateId)
 const winner=ordered.find(v=>!v.blocked);if(!winner)throw Error('selection-guard')
 const comparisons=[winner,...ordered.filter(v=>v!==winner)].map(({candidateId,strengthEvidenceId,tradeoffEvidenceId})=>({candidateId,strengthEvidenceId,tradeoffEvidenceId}))
 return {rawTopIds,rawSelectedBuildId:ordered[0].candidateId,output:{selectedBuildId:winner.candidateId,reasonCodes:[winner.reasonCode],evidenceIds:[winner.strengthEvidenceId,winner.tradeoffEvidenceId],comparisons}}
}
export function normalizeHybridReviews(raw:unknown,candidates:HybridInput['candidates'],tieOrder:readonly string[]=candidates.map(c=>c.id).sort()){return reviewHybridGrades(raw,candidates,tieOrder).output}
/** Explicit opt-in reasoning profile. Legacy requests remain unchanged. */
export function researchModelSettings(env:NodeJS.ProcessEnv=process.env){
 const model=env.COMPUTERZONE_HYBRID_AI_MODEL??''
 const reasoning=/^gpt-(?:6(?:\.|-)|5(?:\.|-))/.test(model)
 const effort=env.COMPUTERZONE_HYBRID_REASONING_EFFORT??'medium'
 if(reasoning&&!['low','medium','high'].includes(effort))throw Error('Invalid reasoning effort (low/medium/high)')
 const parse=(name:string,fallback:number,min:number,max:number)=>{const value=env[name];if(value===undefined)return fallback;const n=Number(value);if(!Number.isSafeInteger(n)||n<min||n>max)throw Error('Invalid '+name);return n}
 return {model,timeoutMs:parse('COMPUTERZONE_HYBRID_TIMEOUT_MS',reasoning?180000:25000,1000,300000),request:{max_completion_tokens:parse('COMPUTERZONE_HYBRID_MAX_COMPLETION_TOKENS',reasoning?25000:2200,512,50000),...(reasoning?{reasoning_effort:effort}:{})}}
}
export function approvedHybridProvider(env:NodeJS.ProcessEnv=process.env,observe?:(record:HybridProviderRecord)=>void,reverse=false):HybridProvider|undefined{
 if(env.COMPUTERZONE_HYBRID_AI_APPROVED!=='true'||env.COMPUTERZONE_HYBRID_AI_DATA_APPROVED!=='true')return undefined
 const key=env.OPENAI_API_KEY,model=env.COMPUTERZONE_HYBRID_AI_MODEL
 if(!key||!model||!/^[-a-zA-Z0-9_.:]+$/.test(model))return undefined
 const settings=researchModelSettings(env)
 return async input=>{
  const digest=(c:typeof input.candidates[number])=>createHash('sha256').update(JSON.stringify(c.facts.map(f=>f.value))).digest('hex')
  const candidates=[...input.candidates].sort((a,b)=>digest(a).localeCompare(digest(b)));if(reverse)candidates.reverse()
  // Schema property order follows the same presented order, not internal utility order.
  const body=JSON.stringify({model,messages:[{role:'system',content:HYBRID_SYSTEM_PROMPT},{role:'user',content:JSON.stringify({...input,comparisonTable:candidates.map(c=>({id:c.id,selectionConstraint:c.selectionConstraint,...c.comparison})),candidates:candidates.map(({comparison,...c})=>({...c,facts:c.facts.map(f=>f.kind==='checks'&&f.value&&typeof f.value==='object'&&Array.isArray((f.value as {physical?:unknown}).physical)?{...f,value:{...(f.value as object),physical:(f.value as {physical:{status:string}[]}).physical.filter(x=>x.status!=='pass')}}:f)}))})}],response_format:{type:'json_schema',json_schema:{name:'pc_candidate_reviews',strict:true,schema:hybridResponseSchema(candidates)}},...settings.request,store:false})
  if(Buffer.byteLength(body)>256*1024)throw Error('payload-too-large')
  const started=Date.now();let status:number|null=null,usage:HybridProviderRecord['usage']=null,output:unknown=null,rawOutput:unknown=null,rawTopIds:string[]|undefined,rawSelectedBuildId:string|null=null,resolvedModel:string|null=null,finishReason:string|null=null
  try{const r=await fetch('https://api.openai.com/v1/chat/completions',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body,signal:AbortSignal.timeout(settings.timeoutMs),cache:'no-store',redirect:'error'})
  status=r.status;if(!r.ok)throw Error('provider-error');const raw=await r.text();if(raw.length>65536)throw Error('provider-response-too-large')
  const result=JSON.parse(raw),content=result?.choices?.[0]?.message?.content
  resolvedModel=typeof result?.model==='string'?result.model:null;finishReason=result?.choices?.[0]?.finish_reason??null
  const validCount=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:null
  usage={input:validCount(result?.usage?.prompt_tokens),output:validCount(result?.usage?.completion_tokens)};if(typeof content!=='string'||content.length>16384||finishReason!=='stop')throw Error('provider-response-invalid');rawOutput=JSON.parse(content);output=rawOutput;const reviewed=reviewHybridGrades(rawOutput,candidates,input.candidates.map(c=>c.id));rawTopIds=reviewed.rawTopIds;rawSelectedBuildId=reviewed.rawSelectedBuildId;output=reviewed.output;return output
  }finally{observe?.({model,resolvedModel,finishReason,candidateOrder:candidates.map(c=>c.id),requestSha256:createHash('sha256').update(body).digest('hex'),elapsedMs:Date.now()-started,httpStatus:status,usage,output,rawOutput,rawTopIds,rawSelectedBuildId})}
 }
}
