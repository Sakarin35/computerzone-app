import {productionBenchmarkDataset} from '@/lib/benchmark-production-rights'
import dataset from '@/data/benchmarks/benchmark-dataset.empty.json'
import {handleV2Request,V2AccessError} from '@/lib/recommendation-v2-service'
import {openV2AdminReader} from '@/lib/recommendation-v2-admin-reader'
import {configuredV2Selection} from '@/lib/recommendation-ai-selection'
import {createHandoffStore} from '@/lib/recommendation-v2-handoff'
const handoffs=createHandoffStore()
export const runtime='nodejs'
export const dynamic='force-dynamic'
// Per-process concurrency cap only; distributed quotas are required before production launch.
let active=false
export async function POST(request:Request){
 let acquired=false
 try{
  const selection=configuredV2Selection(process.env,async(payload,signal,key)=>{
   const {default:OpenAI}=await import('openai')
   const client=new OpenAI({apiKey:key,maxRetries:0})
   return client.chat.completions.create(payload,{signal,maxRetries:0})
  })
  const deps={...selection,searchStrategy:process.env.COMPUTERZONE_V2_SEARCH_STRATEGY==='indexed'?'indexed' as const:'legacy' as const,loadDataset:()=>productionBenchmarkDataset(dataset),openReader:async()=>{
   if(active)throw new V2AccessError('busy')
   active=true;acquired=true
   return openV2AdminReader(request)
  }}
  const result=await handleV2Request(request,{...deps,issueTicket:handoffs.issue,handleAction:body=>handoffs.act(body,deps)})
  // Selection transport is opt-in; no score display or budget increase.
  return Response.json(result.body,{status:result.status,headers:{'Cache-Control':'no-store'}})
 }finally{if(acquired)active=false}
}
