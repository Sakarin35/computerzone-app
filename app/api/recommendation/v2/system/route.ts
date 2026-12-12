/** Separate local-development endpoint; old v2 handoff stays unchanged. */
import {readFileSync,realpathSync,statSync} from 'node:fs'
import {createHash} from 'node:crypto'
import path from 'node:path'
import {handleSystemRequest} from '@/lib/recommendation-system-api'
import {openV2AdminReader} from '@/lib/recommendation-v2-admin-reader'
import {V2AccessError} from '@/lib/recommendation-v2-service'
export const runtime='nodejs'
export const dynamic='force-dynamic'
const RESEARCH_SHA='0b9dcf01825256b51b54b2c985cf785a3187f29208f1df40860f89058bce6834'
let active=false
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
 let acquired=false
 try{const result=await handleSystemRequest(request,{loadDataset,openReader:async()=>{if(active)throw new V2AccessError('busy');active=true;acquired=true;return openV2AdminReader(request)}});return reply(result.body,result.status)}finally{if(acquired)active=false}
}
