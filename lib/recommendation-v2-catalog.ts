/** Step 5-I: server-owned read-only catalog port. No SDK or network in this module. */
import {BUILD_SLOTS,DB_CATEGORY_BY_SLOT,type BuildSlot} from './component-categories'
import {collectOrderedPages} from './step4-complete-pagination'
import type {SurveyCandidate,SurveyBuild} from './step5-survey-constraints'
export type CatalogDocument={id:string;data:Record<string,unknown>}
export type CatalogSnapshot=Record<BuildSlot,SurveyCandidate[]>
export type CatalogPageReader=(category:string,afterId:string|null,limit:number)=>Promise<readonly CatalogDocument[]>
export type SelectedIds=Partial<Record<BuildSlot,string>>
export type CatalogReader={ownerUid?:string;invalidateCatalog?:()=>Promise<void>;readDisplayCatalog?:()=>Promise<{catalog:import('./shared-product-catalog').SharedProductCatalog;capturedAt:number;expiresAt:number;source:string}>;readCatalog:()=>Promise<CatalogSnapshot>;readSlot?:(slot:BuildSlot)=>Promise<SurveyCandidate[]>;readSelected:(ids:SelectedIds)=>Promise<SurveyBuild>}
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null)
export const validDocumentId=(id:unknown):id is string=>typeof id==='string'&&!!id.trim()&&id!=='.'&&id!=='..'&&!/[/\\]/.test(id)&&new TextEncoder().encode(id).length<=1500
/** Strictly compare JSON-compatible evidence, ignoring property ordering, not values. */
export function canonicalEvidenceKey(value:unknown):string{
 function normalize(v:unknown):unknown{
  if(v===null||typeof v==='string'||typeof v==='boolean')return v
  if(typeof v==='number'&&Number.isFinite(v))return v
  if(Array.isArray(v))return v.map(normalize)
  if(record(v))return Object.fromEntries(Object.keys(v).sort().map(k=>[k,normalize(v[k])]))
  throw Error('non-JSON catalog evidence')
 }
 return JSON.stringify(normalize(value))
}
export function catalogPart(slot:BuildSlot,doc:CatalogDocument):SurveyCandidate{
 if(!doc||!validDocumentId(doc.id)||!record(doc.data))throw Error('invalid catalog document')
 const d=doc.data
 const part:SurveyCandidate={id:doc.id,category:DB_CATEGORY_BY_SLOT[slot],name:typeof d.name==='string'?d.name:'',price:typeof d.price==='number'&&Number.isFinite(d.price)?d.price:0}
 for(const k of ['specs','description'] as const){if(d[k]!==undefined){if(typeof d[k]!=='string')throw Error('invalid text evidence: '+k);part[k]=d[k] as string}}
 for(const k of ['specsData','specsOverrides','specsMeta','catalogScreening'] as const){
  if(d[k]!==undefined){if(!record(d[k]))throw Error('invalid structured evidence: '+k);try{Object.assign(part,{[k]:JSON.parse(canonicalEvidenceKey(d[k]))})}catch{throw Error('non-JSON catalog evidence: '+k)}}
 }
 return part
}
export async function readCompleteSlot(slot:BuildSlot,page:CatalogPageReader):Promise<SurveyCandidate[]>{
 const rows=await collectOrderedPages<CatalogDocument>((previous,size)=>page(DB_CATEGORY_BY_SLOT[slot],previous?.id??null,size),{pageSize:200,maxDocuments:12000})
 return rows.map((d,index)=>{try{return catalogPart(slot,d)}catch(cause){
  const detail=catalogFailureDetails(cause);throw Error(`catalog projection ${DB_CATEGORY_BY_SLOT[slot]} row ${index+1}: ${detail.reason}`)
 }})
}
export async function readCompleteCatalog(page:CatalogPageReader):Promise<CatalogSnapshot>{
 const result={} as CatalogSnapshot
 for(const slot of BUILD_SLOTS){
  result[slot]=await readCompleteSlot(slot,page)
 }
 return result
}
/** Validate all eight slots including products that would later be filtered out. */
export function checkedSnapshot(input:CatalogSnapshot):CatalogSnapshot{
 if(!record(input)||Object.keys(input).length!==BUILD_SLOTS.length)throw Error('incomplete catalog')
 const result={} as CatalogSnapshot
 for(const slot of BUILD_SLOTS){
  const rows=input[slot];if(!Array.isArray(rows)||rows.length>12000)throw Error('invalid catalog slot')
  const seen=new Set<string>()
  result[slot]=rows.map(p=>{
   if(!p||!validDocumentId(p.id)||p.category!==DB_CATEGORY_BY_SLOT[slot]||seen.has(p.id))throw Error('invalid or duplicate catalog ID')
   seen.add(p.id);return catalogPart(slot,{id:p.id,data:{...p}})
  })
 }
 return result
}

/** Safe local diagnostic summary: never print arbitrary SDK messages, IDs, raw specs or credentials. */
export function catalogFailureDetails(error:unknown):{code:string;reason:string}{
 const e=error&&typeof error==='object'?error as {code?:unknown;message?:unknown}:{}
 const names=['OK','CANCELLED','UNKNOWN','INVALID_ARGUMENT','DEADLINE_EXCEEDED','NOT_FOUND','ALREADY_EXISTS','PERMISSION_DENIED','RESOURCE_EXHAUSTED','FAILED_PRECONDITION','ABORTED','OUT_OF_RANGE','UNIMPLEMENTED','INTERNAL','UNAVAILABLE','DATA_LOSS','UNAUTHENTICATED']
 const c=e.code,code=typeof c==='number'&&Number.isInteger(c)&&c>=0&&c<names.length?`${c}:${names[c]}`:typeof c==='string'&&names.includes(c.toUpperCase())?c.toUpperCase():'unknown'
 const m=typeof e.message==='string'?e.message:''
 const shape=/^(?:catalog projection (?:Cpu|M\.B|Memory|Vga|SSD|Power|Case|Cooler) row [1-9]\d*: )?(?:invalid catalog document|invalid text evidence: (?:specs|description)|invalid structured evidence: (?:specsData|specsOverrides|specsMeta|catalogScreening)|non-JSON catalog evidence(?:: (?:specsData|specsOverrides|specsMeta|catalogScreening))?)$/
 let reason='unclassified'
 if(shape.test(m))reason=m
 else if(/default credentials|application default|invalid_grant|refresh token|could not load.*credentials/i.test(m))reason='adc-credentials'
 else if(/transaction.*(?:expired|too old|timed out)|(?:expired|too old).*transaction/i.test(m))reason='transaction-expired'
 else if(code==='8:RESOURCE_EXHAUSTED'||code==='RESOURCE_EXHAUSTED'||/quota|resource.exhausted/i.test(m))reason='quota-or-resource-exhausted'
 else if(/permission.denied|insufficient permission|not authorized/i.test(m))reason='permission-denied'
 else if(/deadline.exceeded|timed?\s*out/i.test(m))reason='deadline-or-timeout'
 else if(/index.*(?:required|needed)|requires an index/i.test(m))reason='index-required'
 else if(/unavailable|ECONNRESET|ENOTFOUND|ETIMEDOUT|DNS resolution|connection refused/i.test(m))reason='network-or-service-unavailable'
 else if(/중복 문서 ID/.test(m))reason='duplicate-document-id'
 else if(/안전 상한|최대 페이지/.test(m))reason='pagination-limit'
 else if(/페이지 조회 결과 형식|문서 ID가 누락/.test(m))reason='invalid-page'
 return {code,reason}
}
