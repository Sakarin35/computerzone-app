/** Explicit per-category analysis. No persistent score writes and no call on ordinary sort/navigation. */
import {openV2AdminReader} from '@/lib/recommendation-v2-admin-reader'
import {sharedCatalogEnabled} from '@/lib/shared-product-cache.server'
import {normalizeBuildSlot} from '@/lib/component-categories'
import {TREND_POLICY,TREND_FEATURES,trendInput,parseTrendWeights,evaluateTechnologyTrend} from '@/lib/technology-trend'
export const runtime='nodejs'
export const dynamic='force-dynamic'
type Result={policy:string;category:string;model:string;capturedAt:number;expiresAt:number;weights:Record<string,number>;features:{key:string;label:string}[];scores:{id:string;score:number}[];total:number;eligible:number;excluded:number}
const registry=globalThis as typeof globalThis & {__czTechTrendV1?:Map<string,Promise<Result>>}
const cache=registry.__czTechTrendV1??(registry.__czTechTrendV1=new Map())
export async function POST(request:Request){
 const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}})
 if(!sharedCatalogEnabled()||process.env.COMPUTERZONE_HYBRID_AI_APPROVED!=='true'||process.env.COMPUTERZONE_HYBRID_AI_DATA_APPROVED!=='true'||!process.env.OPENAI_API_KEY)return reply({error:'AI 기술 특성 평가가 활성화되지 않았습니다.'},503)
 try{
  const body=await request.json(),slot=typeof body?.category==='string'?normalizeBuildSlot(body.category):null
  if(!slot)return reply({error:'유효한 부품 카테고리가 필요합니다.'},400)
  const reader=await openV2AdminReader(request);if(!reader.readDisplayCatalog)throw Error('catalog unavailable')
  const snapshot=await reader.readDisplayCatalog(),model=process.env.COMPUTERZONE_HYBRID_AI_MODEL||'gpt-4o-mini',key=JSON.stringify([process.env.COMPUTERZONE_V2_PROJECT_ID,process.env.COMPUTERZONE_CATALOG_GENERATION,snapshot.capturedAt,slot,model,TREND_POLICY])
  let task=cache.get(key)
  if(!task){
   if(cache.size>=32)cache.delete(cache.keys().next().value!)
   task=(async()=>{
    const parts=snapshot.catalog[slot],input=trendInput(slot,parts),features=TREND_FEATURES[slot].map(({key,label})=>({key,label})),keys=features.map(f=>f.key)
    const schema={type:'object',properties:Object.fromEntries(keys.map(k=>[k,{type:'integer',enum:[1,2,3,4,5]}])),required:keys,additionalProperties:false}
    const r=await fetch('https://api.openai.com/v1/chat/completions',{method:'POST',headers:{Authorization:`Bearer ${process.env.OPENAI_API_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({model,store:false,max_completion_tokens:200,response_format:{type:'json_schema',json_schema:{name:'technical_feature_importance',strict:true,schema}},messages:[{role:'system',content:'Choose relative importance 1–5 for consumer desktop declared technical characteristics. The system separately combines these with affordability; do not reward professional/workstation specifications. Use all provided keys, not price, brand, sales, market claims, or product recommendations. These are preferences for a technical characteristics rubric, not empirical performance. Do not invent data.'},{role:'user',content:JSON.stringify(input)}]}),signal:AbortSignal.timeout(25000),cache:'no-store',redirect:'error'})
    if(!r.ok)throw Error('provider failure');const data=await r.json(),content=data?.choices?.[0]?.message?.content
    if(typeof content!=='string'||data?.choices?.[0]?.finish_reason!=='stop')throw Error('invalid response')
    const weights=parseTrendWeights(slot,JSON.parse(content));if(!weights)throw Error('invalid weights')
    return {policy:TREND_POLICY,category:slot,model,capturedAt:snapshot.capturedAt,expiresAt:snapshot.expiresAt,weights,features,scores:evaluateTechnologyTrend(slot,parts,weights),total:parts.length,eligible:input.candidates,excluded:input.excluded}
   })();cache.set(key,task);task.catch(()=>{if(cache.get(key)===task)cache.delete(key)})
  }
  return reply(await task)
 }catch{return reply({error:'AI 기술 특성 평가를 완료하지 못했습니다. 기존 점수와 구분하여 다시 요청해 주세요.'},503)}
}
