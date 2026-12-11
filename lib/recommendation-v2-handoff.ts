/** Temporary, process-local, owner-bound handoff. Never persists or writes Firestore.
 * Tokens contain no part IDs, prices, evidence or plans. A process restart expires all tickets. */
import {parseBenchmarkDataset,createBenchmarkCatalog,type BenchmarkDataset} from './benchmark-evidence-catalog'
import {canonicalEvidenceKey,type CatalogReader} from './recommendation-v2-catalog'
import {reverifyCanonical,v2AccessFailure,type HandoffRecord,type V2HttpResult} from './recommendation-v2-service'
import {encodeRecommendationPlan} from './recommendation-plan'
import {isBuildSlot,type BuildSlot} from './component-categories'
import {searchSingleReplacement} from './recommendation-replacement'
import {buildView} from './recommendation-result-view'
import type {BuildCandidate} from './recommendation-build-search'
export const HANDOFF_TTL_MS=15*60*1000
const TOKEN=/^[a-f0-9]{64}$/
export function validHandoffTicket(v:unknown):v is string{return typeof v==='string'&&TOKEN.test(v)}
const fail=(status:number,code:string,message:string):V2HttpResult=>({status,body:{kind:'error',code,message}})
const expired=()=>fail(409,'handoff-expired','견적 확인 시간이 만료되었거나 현재 세션에서 사용할 수 없습니다. 다시 추천해 주세요.')
const changed=()=>fail(409,'catalog-changed','상품 원본 또는 성능 자료가 변경되었습니다. 다시 추천해 주세요.')
async function datasetDigest(d:BenchmarkDataset){const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonicalEvidenceKey(d)));return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')}
type Entry=Omit<HandoffRecord,'dataset'>&{digest:string;expires:number;choices?:Map<string,{slot:BuildSlot;candidate:BuildCandidate}>}
const randomToken=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('')
export function createHandoffStore(now=()=>Date.now()){
 const entries=new Map<string,Entry>(),busy=new Set<string>()
 function purge(){for(const [k,v] of entries)if(v.expires<=now()&&!busy.has(k))entries.delete(k)}
 function insert(entry:Entry){purge();if(entries.size>=64)throw Error('handoff capacity');let ticket:string;do{ticket=randomToken()}while(entries.has(ticket));entries.set(ticket,entry);return ticket}
 async function issue(record:HandoffRecord){
  if(!record.ownerUid||record.dataset.kind!=='reviewed'||!record.dataset.observations.length||record.build.purchaseReady!==false||record.effective.maxBudget!==record.original.maxBudget)throw Error('invalid handoff')
  const {dataset,...rest}=record
  if(JSON.stringify(rest).length>262144)throw Error('handoff size')
  const entry={...structuredClone(rest),digest:await datasetDigest(dataset),expires:now()+HANDOFF_TTL_MS}
  return insert(entry)
 }
 async function act(body:unknown,deps:{loadDataset:()=>unknown;openReader:()=>Promise<CatalogReader>}):Promise<V2HttpResult>{
  if(!body||typeof body!=='object'||Array.isArray(body))return fail(400,'invalid-handoff','올바른 견적 확인 요청이 필요합니다.')
  const {action,ticket,slot,choice}=body as Record<string,unknown>
  const keys=Object.keys(body).sort().join(',')
  const valid=action==='quote'||action==='approve-alternative'?keys==='action,ticket':action==='list-replacements'?keys==='action,slot,ticket'&&typeof slot==='string'&&isBuildSlot(slot):action==='apply-replacement'?keys==='action,choice,ticket'&&validHandoffTicket(choice):false
  if(!valid||!validHandoffTicket(ticket))return fail(400,'invalid-handoff','올바른 견적 확인 요청이 필요합니다.')
  purge();const entry=entries.get(ticket);if(!entry)return expired()
  if(busy.has(ticket))return fail(429,'busy','견적 확인 요청이 처리 중입니다.')
  busy.add(ticket)
  try{
   let dataset:BenchmarkDataset
   try{dataset=parseBenchmarkDataset(deps.loadDataset());if(!dataset.observations.length||await datasetDigest(dataset)!==entry.digest){entries.delete(ticket);return changed()}}catch{return fail(503,'invalid-dataset','성능 자료를 검증하지 못했습니다.')}
   if((action==='list-replacements'||action==='apply-replacement')&&entry.kind!=='selected')return fail(409,'approval-required','예산 변경 대안은 명시적으로 승인해야 합니다.')
   if(action==='list-replacements'&&(!entry.candidate.parts[slot as BuildSlot]))return fail(400,'invalid-slot','현재 견적에 포함된 부품만 변경할 수 있습니다.')
   if(action==='apply-replacement'&&!entry.choices?.has(choice as string))return fail(409,'replacement-expired','대체 후보를 다시 조회해 주세요.')
   const reader=await deps.openReader()
   if(reader.ownerUid!==entry.ownerUid)return expired()
   if(entry.expires<=now())return expired()
   if((action==='approve-alternative')!==(entry.kind==='proposal'))return fail(409,'approval-required','예산 변경 대안은 명시적으로 승인해야 합니다.')
   // Original cap violation is necessary for the proposal, not for subsequent user-approved edits.
   const original=entry.kind==='proposal'&&encodeRecommendationPlan(entry.original)!==encodeRecommendationPlan(entry.effective)?entry.original:undefined
   const benchmarks=createBenchmarkCatalog(dataset)
   const canonical=await reverifyCanonical(entry.candidate,entry.effective,benchmarks,reader,original)
   if(!canonical){entries.delete(ticket);return changed()}
   if(entry.expires<=now())return expired()
   if(action==='list-replacements'){
    entry.choices=undefined
    if(!reader.readSlot)return fail(503,'replacement-unavailable','부품별 조회를 사용할 수 없습니다.')
    const s=slot as BuildSlot,rows=await reader.readSlot(s)
    const found=searchSingleReplacement(entry.candidate,s,rows,entry.effective,benchmarks)
    if(entry.expires<=now())return expired()
    const choices=new Map<string,{slot:BuildSlot;candidate:BuildCandidate}>(),options: {choice:string;build:ReturnType<typeof buildView>}[]=[]
    let bytes=0
    for(const candidate of found.candidates){
     bytes+=JSON.stringify(candidate).length;if(bytes>262144)return fail(503,'replacement-unavailable','후보 자료 크기 제한을 초과했습니다.')
     let id:string;do{id=randomToken()}while(choices.has(id));choices.set(id,{slot:s,candidate});options.push({choice:id,build:buildView(candidate,entry.effective)})
    }
    // Do not expose benchmark-derived rank before display rights review.
    options.sort((a,b)=>a.build.total-b.build.total||(a.build.parts.find(p=>p.slot===s)!.name<b.build.parts.find(p=>p.slot===s)!.name?-1:a.build.parts.find(p=>p.slot===s)!.name>b.build.parts.find(p=>p.slot===s)!.name?1:0))
    entry.choices=choices
    return {status:200,body:{kind:'replacements',ticket,slot:s,cap:found.cap,scanned:found.scanned,checked:found.checked,exhaustive:found.exhaustive,options,fixture:false}}
   }
   if(action==='apply-replacement'){
    const candidate=entry.choices!.get(choice as string)!.candidate
    const verified=await reverifyCanonical(candidate,entry.effective,benchmarks,reader)
    if(!verified){entry.choices=undefined;return changed()}
    if(entry.expires<=now())return expired()
    const build=buildView(candidate,entry.effective)
    if(JSON.stringify(candidate).length>262144)return fail(503,'replacement-unavailable','후보 자료 크기 제한을 초과했습니다.')
    entries.delete(ticket);const next=insert({...entry,candidate,build,choices:undefined})
    return {status:200,body:{kind:'handoff',stage:'replaced',ticket:next,originalPlan:structuredClone(entry.original),effectivePlan:structuredClone(entry.effective),build,canonical:verified,fixture:false}}
   }
   let next=ticket
   if(action==='approve-alternative'){
    // Consume the proposal only after exact revalidation; the original plan is retained.
    entries.delete(ticket);next=insert({...entry,kind:'selected'})
   }
   return {status:200,body:{kind:'handoff',stage:action==='approve-alternative'?'approved':'quote',ticket:next,originalPlan:structuredClone(entry.original),effectivePlan:structuredClone(entry.effective),build:structuredClone(entry.build),canonical,fixture:false}}
  }catch(e){return v2AccessFailure(e)}finally{busy.delete(ticket)}
 }
 return {issue,act}
}
