/** Separate local-development endpoint; old v2 handoff stays unchanged. */
import {readFileSync,realpathSync,statSync} from 'node:fs'
import {createHash,randomBytes} from 'node:crypto'
import path from 'node:path'
import {createRequestFlight} from '@/lib/recommendation-request-flight'
import type {runSystemRecommendation} from '@/lib/recommendation-system-api'
import {handleSystemRequest} from '@/lib/recommendation-system-api'
import {openV2AdminReader} from '@/lib/recommendation-v2-admin-reader'
import {approvedHybridProvider} from '@/lib/recommendation-hybrid-provider.server'
import {createSystemTicketStore} from '@/lib/recommendation-system-replacement'
import {V2AccessError} from '@/lib/recommendation-v2-service'
export const runtime='nodejs'
export const dynamic='force-dynamic'
const RESEARCH_SHA='0b9dcf01825256b51b54b2c985cf785a3187f29208f1df40860f89058bce6834'
let active=false
const flights=createRequestFlight<Awaited<ReturnType<typeof runSystemRecommendation>>>()
const tickets=createSystemTicketStore(()=>randomBytes(32).toString('hex'))
function loadDataset(){
 const file=process.env.COMPUTERZONE_V2_BENCHMARK_FILE
 if(!file||!path.isAbsolute(file))throw Error('Explicit external file required')
 const resolved=realpathSync(file),root=realpathSync(process.cwd()),rel=path.relative(root,resolved),st=statSync(resolved)
 if(!rel||(!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel))||!st.isFile()||st.size>16*1024*1024)throw Error('Invalid external dataset')
 const bytes=readFileSync(resolved);if(createHash('sha256').update(bytes).digest('hex')!==RESEARCH_SHA)throw Error('Research dataset hash mismatch')
 return JSON.parse(bytes.toString('utf8'))
}
export async function POST(request:Request){
 const reply=(body:unknown,status:number)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}})
 if(process.env.NODE_ENV!=='development'||process.env.COMPUTERZONE_V2_SYSTEM_RESEARCH!=='true'||process.env.COMPUTERZONE_V2_BENCHMARK_PROFILE!=='local-research-v1'||process.env.COMPUTERZONE_V2_LIVE_READS!=='true'||process.env.COMPUTERZONE_V2_PROJECT_ID!=='computerzone-176e4')return reply({kind:'error',code:'disabled',message:'비공개 통합 추천 시험이 활성화되지 않았습니다.'},503)
 if(!(process.env.COMPUTERZONE_V2_ALLOWED_UIDS??'').split(',').some(uid=>uid.trim()))return reply({kind:'error',code:'disabled',message:'연구용 추천 허용 UID 목록이 비어 있습니다. 서버의 COMPUTERZONE_V2_ALLOWED_UIDS 설정을 확인해 주세요.'},503)
 if(process.env.COMPUTERZONE_V2_PROJECT_ID!==process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID)return reply({kind:'error',code:'disabled',message:'서버와 Firebase 클라이언트의 프로젝트 ID 설정이 일치하지 않습니다.'},503)
 const k=Number(process.env.COMPUTERZONE_HYBRID_K??8)
 if(![4,6,8,12].includes(k))return reply({kind:'error',code:'disabled',message:'연구용 대표 후보 수 설정 오류입니다.'},503)
 let acquired=false
 const started=Date.now()
 // Only identical recommendation bodies with the same bearer token may share an ongoing response.
 // The original request still passes the full authentication/allowlist gate; no completed result is reused.
 const authorization=request.headers.get('authorization')
 try{
  const result=await handleSystemRequest(request,{loadDataset,tickets,hybrid:true,hybridProvider:approvedHybridProvider(),hybridCandidateCount:k,joinRecommendation:(body,run)=>{
   if(!authorization||authorization.length>8200)return run()
   const key=createHash('sha256').update(JSON.stringify([authorization,body])).digest('hex')
   return flights.run(key,run)
  },openReader:async()=>{
   if(active)throw new V2AccessError('busy')
   active=true;acquired=true;console.info('[system] reader/auth start')
   const reader=await openV2AdminReader(request)
   return {...reader,readCatalog:async()=>{
    console.info('[system] catalog read start');const snapshot=await reader.readCatalog();console.info('[system] catalog read complete; search start');return snapshot
   },readSelected:async(ids)=>{
    console.info('[system] selected verification');return reader.readSelected(ids)
   }}
  }})
  return reply(result.body,result.status)
 }finally{if(acquired){active=false;console.info('[system] request finished',Date.now()-started,'ms')}}
}
