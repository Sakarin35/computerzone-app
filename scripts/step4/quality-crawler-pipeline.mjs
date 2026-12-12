/** D10 opt-in ingestion contract. No SDK, network, or writes. Reuses D3 extraction. */
import {loadCrawlerPipeline} from './load-crawler-normalizer.mjs';
import {inspectQualityProduct} from '../step7/audit-quality-specs.mjs';
import {createRequire} from 'node:module';
const {load}=createRequire(import.meta.url)('../step5/load-benchmark.cjs');
const {extractQualitySpecs,QUALITY_PARSER_VERSION}=load('component-quality-specs');
const {canonicalEvidenceKey:canonical}=load('recommendation-v2-catalog');
export const QUALITY_INGESTION_VERSION='step7d10-ingest-v1:'+QUALITY_PARSER_VERSION;
const own=(o,k)=>o!=null&&Object.hasOwn(o,k);
const equal=(a,b)=>a===undefined||b===undefined?a===b:canonical(a)===canonical(b);
const review=reason=>({action:'review',reason});
export function createQualityCrawlerPipeline(legacy=loadCrawlerPipeline()){
 function inspect(category,source,overrides={}){
  const base=legacy.normalizeCrawledPart(category,source,overrides);
  const q=extractQualitySpecs(category,source.specs);
  const {additions,issues}=inspectQualityProduct(category,{...source,specsData:base.specsData,specsOverrides:overrides},legacy.extractCrawlEnrichment);
  if(category==='power'&&typeof additions.psu12vRatedW==='number'&&typeof (overrides.psuWatt??base.specsData.psuWatt)==='number'&&additions.psu12vRatedW>(overrides.psuWatt??base.specsData.psuWatt)){
   delete additions.psu12vRatedW;issues.push({field:'psu12vRatedW',storedConflict:true});
  }
  // Never silently accept a disagreement between parsers or a contradictory raw claim.
  // Overrides are preserved and do not themselves create an automatic conflict.
  const conflicts=issues.filter(x=>x.rawConflict||x.storedConflict).map(x=>x.field);
  const fields={...base,specsData:{...base.specsData,...additions},specsEvidence:{...base.specsEvidence}};
  for(const k of Object.keys(additions))fields.specsEvidence[k]=q.evidence[k];
  return {fields,conflicts:[...new Set(conflicts)].sort()};
 }
 function normalizeCrawledPart(category,source,overrides={}){
  const result=inspect(category,source,overrides);
  if(result.conflicts.length)throw Error('규격 충돌 검토 필요: '+result.conflicts.join(', '));
  return result.fields;
 }
 function prepareCrawledPartUpdate(category,next,existing,extractedAt){
  if(!Number.isFinite(Date.parse(extractedAt)))return review('검증할 수 없는 수집 시각');
  try{
   const overrides=existing?.specsOverrides??{};
   const computed=normalizeCrawledPart(category,next,overrides);
   if(existing){
    if(existing.specsMeta&&Object.keys(existing.specsMeta).some(k=>!['schemaVersion','parserVersion','source','extractedAt'].includes(k)))return review('기존 정규화 메타데이터 보존 필요');
    if(existing.catalogScreening&&Object.keys(existing.catalogScreening).some(k=>!['status','autoRecommendationCandidate','reasons'].includes(k)))return review('기존 후보 선별 사용자 정의 필드 보존 필요');
    if(existing.catalogScreening?.status&&existing.catalogScreening.status!==computed.catalogScreening.status)return review('추천 후보 상태 변경: 수동 검토 필요');
    if(typeof existing.catalogScreening?.autoRecommendationCandidate==='boolean'&&existing.catalogScreening.autoRecommendationCandidate!==computed.catalogScreening.autoRecommendationCandidate)return review('자동 추천 허용 플래그 변경: 수동 검토 필요');
    if(Object.keys(existing.specsData??{}).length||Object.keys(existing.specsEvidence??{}).length){
     const oldBase=legacy.normalizeCrawledPart(category,existing,overrides);
     const previous=inspect(category,existing,overrides);
     if(previous.conflicts.length)return review('기존 원문 규격 충돌: '+previous.conflicts.join(', '));
     for(const [k,v] of Object.entries(existing.specsData??{})){
      if(!equal(v,oldBase.specsData[k])&&!equal(v,previous.fields.specsData[k]))return review('기존 specsData.'+k+' 재현 불가: 수동 검토 필요');
     }
     for(const [k,v] of Object.entries(existing.specsEvidence??{})){
      if(!equal(v,oldBase.specsEvidence[k])&&!equal(v,previous.fields.specsEvidence[k]))return review('기존 specsEvidence.'+k+' 재현 불가: 수동 검토 필요');
     }
    }
    if(existing.name===next.name&&existing.price===next.price&&existing.specs===next.specs&&(existing.description??'')===(next.description??'')&&existing.specsMeta?.parserVersion===QUALITY_INGESTION_VERSION&&equal(existing.specsData,computed.specsData)&&equal(existing.specsEvidence,computed.specsEvidence)&&equal(existing.catalogScreening,computed.catalogScreening))return {action:'unchanged',reason:'원문 및 확장 정규화 동일'};
   }
   return {action:'update',fields:{...computed,specsMeta:{schemaVersion:1,parserVersion:QUALITY_INGESTION_VERSION,source:'original-specs',extractedAt}},reason:'확장 규격 원문 재생성'};
  }catch(e){return review(e.message)}
 }
 return {...legacy,normalizeCrawledPart,prepareCrawledPartUpdate,qualityIngestion:true};
}
