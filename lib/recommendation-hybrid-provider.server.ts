/** Authenticated local research only; strict provider schema plus independent selection validation. */
import {HYBRID_SYSTEM_PROMPT,HYBRID_REASON_CODES,type HybridProvider,type HybridInput} from './recommendation-hybrid'
import {createHash} from 'node:crypto'
export type HybridProviderRecord={model:string;candidateOrder:string[];requestSha256:string;elapsedMs:number;httpStatus:number|null;usage:{input:number|null;output:number|null}|null;output:unknown;rawOutput?:unknown}
const object=(properties:Record<string,unknown>)=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false})
const strings=(values:readonly string[])=>({type:'string',enum:[...values]})
export function hybridResponseSchema(candidates:HybridInput['candidates']){
 const properties=Object.fromEntries(candidates.map(c=>{const facts=c.facts.filter(f=>f.value!==null).map(f=>f.id);return [c.id,object({rank:{type:'integer',enum:candidates.map((_,i)=>i+1)},reasonCode:strings(HYBRID_REASON_CODES),strengthEvidenceId:strings(facts),tradeoffEvidenceId:strings(facts)})]}))
 return object({reviews:object(properties)})
}
/** One source of truth: rank + candidate-scoped facts. Preserve raw review order in the experiment log. */
export function normalizeHybridReviews(raw:unknown,candidates:HybridInput['candidates']){
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('invalid-schema')
 const x=raw as Record<string,unknown>,reviews=x.reviews
 if(Object.keys(x).join(',')!=='reviews'||!reviews||typeof reviews!=='object'||Array.isArray(reviews))throw Error('invalid-schema')
 const r=reviews as Record<string,unknown>,ids=candidates.map(c=>c.id)
 if(Object.keys(r).sort().join(',')!==[...ids].sort().join(','))throw Error('invalid-comparisons')
 const ordered=candidates.map(c=>{const v=r[c.id] as Record<string,unknown>;if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).sort().join(',')!=='rank,reasonCode,strengthEvidenceId,tradeoffEvidenceId'||typeof v.rank!=='number'||!Number.isInteger(v.rank)||v.rank<1||v.rank>ids.length||!HYBRID_REASON_CODES.some(code=>code===v.reasonCode)||v.strengthEvidenceId===v.tradeoffEvidenceId||![v.strengthEvidenceId,v.tradeoffEvidenceId].every(id=>c.facts.some(f=>f.id===id&&f.value!==null)))throw Error('invalid-comparisons');return {rank:v.rank,candidateId:c.id,strengthEvidenceId:v.strengthEvidenceId,tradeoffEvidenceId:v.tradeoffEvidenceId,reasonCode:v.reasonCode,blocked:!!c.selectionConstraint}}).sort((a,b)=>a.rank-b.rank)
 if(ordered.some((v,i)=>v.rank!==i+1))throw Error('invalid-comparisons')
 const winner=ordered.find(v=>!v.blocked);if(!winner)throw Error('office-selection-guard')
 const comparisons=[winner,...ordered.filter(v=>v!==winner)].map(({candidateId,strengthEvidenceId,tradeoffEvidenceId})=>({candidateId,strengthEvidenceId,tradeoffEvidenceId}))
 return {selectedBuildId:winner.candidateId,reasonCodes:[winner.reasonCode],evidenceIds:[winner.strengthEvidenceId,winner.tradeoffEvidenceId],comparisons}
}
export function approvedHybridProvider(env:NodeJS.ProcessEnv=process.env,observe?:(record:HybridProviderRecord)=>void,reverse=false):HybridProvider|undefined{
 if(env.COMPUTERZONE_HYBRID_AI_APPROVED!=='true'||env.COMPUTERZONE_HYBRID_AI_DATA_APPROVED!=='true')return undefined
 const key=env.OPENAI_API_KEY,model=env.COMPUTERZONE_HYBRID_AI_MODEL
 if(!key||!model||!/^[-a-zA-Z0-9_.:]+$/.test(model))return undefined
 return async input=>{
  const digest=(c:typeof input.candidates[number])=>createHash('sha256').update(JSON.stringify(c.facts.map(f=>f.value))).digest('hex')
  const candidates=[...input.candidates].sort((a,b)=>digest(a).localeCompare(digest(b)));if(reverse)candidates.reverse()
  // Schema property order follows the same presented order, not internal utility order.
  const body=JSON.stringify({model,messages:[{role:'system',content:HYBRID_SYSTEM_PROMPT},{role:'user',content:JSON.stringify({...input,comparisonTable:candidates.map(c=>({id:c.id,selectionConstraint:c.selectionConstraint,...c.comparison})),candidates})}],response_format:{type:'json_schema',json_schema:{name:'pc_candidate_reviews',strict:true,schema:hybridResponseSchema(candidates)}},max_completion_tokens:2200,store:false})
  if(Buffer.byteLength(body)>256*1024)throw Error('payload-too-large')
  const started=Date.now();let status:number|null=null,usage:HybridProviderRecord['usage']=null,output:unknown=null,rawOutput:unknown=null
  try{const r=await fetch('https://api.openai.com/v1/chat/completions',{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body,signal:AbortSignal.timeout(25000),cache:'no-store',redirect:'error'})
  status=r.status;if(!r.ok)throw Error('provider-error');const raw=await r.text();if(raw.length>65536)throw Error('provider-response-too-large')
  const result=JSON.parse(raw),content=result?.choices?.[0]?.message?.content
  if(typeof content!=='string'||content.length>16384||result?.choices?.[0]?.finish_reason!=='stop')throw Error('provider-response-invalid')
  const validCount=(v:unknown)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0?v:null
  usage={input:validCount(result?.usage?.prompt_tokens),output:validCount(result?.usage?.completion_tokens)};rawOutput=JSON.parse(content);output=rawOutput;output=normalizeHybridReviews(rawOutput,candidates);return output
  }finally{observe?.({model,candidateOrder:candidates.map(c=>c.id),requestSha256:createHash('sha256').update(body).digest('hex'),elapsedMs:Date.now()-started,httpStatus:status,usage,output,rawOutput})}
 }
}
