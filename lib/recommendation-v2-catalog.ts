/** Step 5-I: server-owned read-only catalog port. No SDK or network in this module. */
import {BUILD_SLOTS,DB_CATEGORY_BY_SLOT,type BuildSlot} from './component-categories'
import {collectOrderedPages} from './step4-complete-pagination'
import type {SurveyCandidate,SurveyBuild} from './step5-survey-constraints'
export type CatalogDocument={id:string;data:Record<string,unknown>}
export type CatalogSnapshot=Record<BuildSlot,SurveyCandidate[]>
export type CatalogPageReader=(category:string,afterId:string|null,limit:number)=>Promise<readonly CatalogDocument[]>
export type SelectedIds=Partial<Record<BuildSlot,string>>
export type CatalogReader={ownerUid?:string;readCatalog:()=>Promise<CatalogSnapshot>;readSlot?:(slot:BuildSlot)=>Promise<SurveyCandidate[]>;readSelected:(ids:SelectedIds)=>Promise<SurveyBuild>}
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
 for(const k of ['specs','description'] as const){if(d[k]!==undefined){if(typeof d[k]!=='string')throw Error('invalid text evidence');part[k]=d[k] as string}}
 for(const k of ['specsData','specsOverrides','specsMeta','catalogScreening'] as const){
  if(d[k]!==undefined){if(!record(d[k]))throw Error('invalid structured evidence');Object.assign(part,{[k]:JSON.parse(canonicalEvidenceKey(d[k]))})}
 }
 return part
}
export async function readCompleteSlot(slot:BuildSlot,page:CatalogPageReader):Promise<SurveyCandidate[]>{
 const rows=await collectOrderedPages<CatalogDocument>((previous,size)=>page(DB_CATEGORY_BY_SLOT[slot],previous?.id??null,size),{pageSize:200,maxDocuments:12000})
 return rows.map(d=>catalogPart(slot,d))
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
