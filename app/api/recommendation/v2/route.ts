import {readFileSync,realpathSync} from 'node:fs'
import {createHash} from 'node:crypto'
import path from 'node:path'
import {productionBenchmarkDataset} from '@/lib/benchmark-production-rights'
import dataset from '@/data/benchmarks/benchmark-dataset.empty.json'
import {handleV2Request,V2AccessError} from '@/lib/recommendation-v2-service'
import {openV2AdminReader} from '@/lib/recommendation-v2-admin-reader'
import {configuredV2Selection} from '@/lib/recommendation-ai-selection'
import {createHandoffStore} from '@/lib/recommendation-v2-handoff'
const handoffs=createHandoffStore()
// Fixed, locally retained research artifact. Never bundled in the repository or client.
const RESEARCH_SHA='0b9dcf01825256b51b54b2c985cf785a3187f29208f1df40860f89058bce6834'
function loadConfiguredDataset(){
 const profile=process.env.COMPUTERZONE_V2_BENCHMARK_PROFILE
 if(!profile)return productionBenchmarkDataset(dataset)
 if(profile!=='local-research-v1'||process.env.NODE_ENV!=='development')throw Error('Research profile only allowed in local development')
 const file=process.env.COMPUTERZONE_V2_BENCHMARK_FILE
 if(!file||!path.isAbsolute(file))throw Error('Explicit external research file required')
 const resolved=realpathSync(file),root=realpathSync(process.cwd()),rel=path.relative(root,resolved)
 if(!rel||(!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel)))throw Error('Research dataset must stay outside repository')
 const bytes=readFileSync(resolved)
 if(createHash('sha256').update(bytes).digest('hex')!==RESEARCH_SHA)throw Error('Research dataset hash mismatch')
 return productionBenchmarkDataset(JSON.parse(bytes.toString('utf8')),{allowLocalResearch:true})
}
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
  const deps={...selection,searchStrategy:process.env.COMPUTERZONE_V2_BENCHMARK_PROFILE==='local-research-v1'||process.env.COMPUTERZONE_V2_SEARCH_STRATEGY==='indexed'?'indexed' as const:'legacy' as const,loadDataset:loadConfiguredDataset,openReader:async()=>{
   if(active)throw new V2AccessError('busy')
   active=true;acquired=true
   return openV2AdminReader(request)
  }}
  const result=await handleV2Request(request,{...deps,issueTicket:handoffs.issue,handleAction:body=>handoffs.act(body,deps)})
  // Selection transport is opt-in; no score display or budget increase.
  return Response.json(result.body,{status:result.status,headers:{'Cache-Control':'no-store'}})
 }finally{if(acquired)active=false}
}
