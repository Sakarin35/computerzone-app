/** Common serializable catalog, excludes user/quote data and arbitrary document fields. */
import {BUILD_SLOTS,DB_CATEGORY_BY_SLOT} from './component-categories'
import {catalogPart,checkedSnapshot,canonicalEvidenceKey,type CatalogSnapshot,type CatalogDocument} from './recommendation-v2-catalog'
import type {BuildSlot} from './component-categories'
import type {SurveyCandidate} from './step5-survey-constraints'
export type DisplayProduct=SurveyCandidate & {image:string;url:string;priority:number;priority_score:number;ai_trend_score:number;last_ai_analysis?:string;ai_analysis_version?:string;priority_updated_at?:string;priority_version?:string}
export type SharedProductCatalog=Record<BuildSlot,DisplayProduct[]>
export function displayProduct(slot:BuildSlot,doc:CatalogDocument):DisplayProduct{
 const d=doc.data,p=catalogPart(slot,doc)
 const text=(v:unknown,fallback='')=>typeof v==='string'?v:fallback
 const num=(v:unknown,fallback:number)=>typeof v==='number'&&Number.isFinite(v)?v:fallback
 const result:DisplayProduct={...p,image:text(d.image,'/placeholder.svg'),url:text(d.url),priority:num(d.priority,999999),priority_score:num(d.priority_score,0),ai_trend_score:num(d.ai_trend_score,0)}
 for(const k of ['last_ai_analysis','ai_analysis_version','priority_updated_at','priority_version'] as const)if(typeof d[k]==='string')result[k]=d[k] as string
 return result
}
export function checkedSharedCatalog(input:unknown):SharedProductCatalog{
 const core=checkedSnapshot(input as CatalogSnapshot),result={} as SharedProductCatalog
 for(const slot of BUILD_SLOTS){
  if(!core[slot].length)throw Error('empty catalog category')
  const rows=(input as SharedProductCatalog)[slot]
  result[slot]=rows.map((p,i)=>{if(canonicalEvidenceKey(core[slot][i])!==canonicalEvidenceKey(catalogPart(slot,{id:p.id,data:{...p}})))throw Error('invalid projection');return displayProduct(slot,{id:p.id,data:{...p}})})
 }
 return result
}
export function displayByCategory(snapshot:SharedProductCatalog){return Object.fromEntries(BUILD_SLOTS.map(s=>[DB_CATEGORY_BY_SLOT[s],snapshot[s]]))}
