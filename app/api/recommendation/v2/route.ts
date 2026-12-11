import {productionBenchmarkDataset} from '@/lib/benchmark-production-rights'
import dataset from '@/data/benchmarks/benchmark-dataset.empty.json'
import {handleV2Request,V2AccessError} from '@/lib/recommendation-v2-service'
import {openV2AdminReader} from '@/lib/recommendation-v2-admin-reader'
import {createHandoffStore} from '@/lib/recommendation-v2-handoff'
const handoffs=createHandoffStore()
export const runtime='nodejs'
export const dynamic='force-dynamic'
// Per-process concurrency cap only; distributed quotas are required before production launch.
let active=false
export async function POST(request:Request){
 let acquired=false
 try{
  const deps={loadDataset:()=>productionBenchmarkDataset(dataset),openReader:async()=>{
   if(active)throw new V2AccessError('busy')
   active=true;acquired=true
   return openV2AdminReader(request)
  }}
  const result=await handleV2Request(request,{...deps,issueTicket:handoffs.issue,handleAction:body=>handoffs.act(body,deps)})
  // Deliberately no SDK transport, external transfer, score display or budget increase.
  return Response.json(result.body,{status:result.status,headers:{'Cache-Control':'no-store'}})
 }finally{if(acquired)active=false}
}
