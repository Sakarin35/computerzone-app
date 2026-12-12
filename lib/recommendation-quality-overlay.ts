/** E2: read-only additive enrichment, same field-level extraction as D3. */
import {extractQualitySpecs,qualityFieldKeys} from './component-quality-specs'
import {extractCrawlEnrichment} from './crawler-spec-enrichment'
import {normalizeComponent} from './component-normalization'
import {readRecommendationEvidence} from './recommendation-spec-evidence'
import {readPsuEfficiencyGrade,readCoolerThermalRating} from './recommendation-support-policy'
import {canonicalEvidenceKey,type CatalogSnapshot} from './recommendation-v2-catalog'
import {BUILD_SLOTS,type BuildSlot} from './component-categories'
import type {SurveyCandidate} from './step5-survey-constraints'
const own=(o:unknown,k:string)=>o!=null&&Object.prototype.hasOwnProperty.call(o,k);
const valid=(v:unknown)=>v!==null&&v!==undefined&&(typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)||typeof v==='string'&&v.trim()!==''||Array.isArray(v)&&v.length>0);
const core:Record<BuildSlot,string[]>={cpu:['socket','coreCount','threadCount','ddr','hasIntegratedGpu','cpuTdpW','cpuBasePowerW','cpuMaxPowerW'],vga:['gpuModel','vramGb','gpuPowerW','gpuRecommendedPsuW','gpuAuxConnectors','gpuLengthMm','gpuThicknessSlots'],mb:['socket','ddr','formFactor','memorySlots','maxMemoryGb','m2Slots','m2SlotCapabilities'],memory:['capacityGb','moduleCount','speedMtS','ddr'],ssd:['capacityGb','interfaceType','pcieGeneration','ssdM2Protocol','ssdM2LengthMm','advertisedReadMBps','advertisedWriteMBps'],cooler:['coolerType','sockets','coolerRatedThermalW','coolerHeightMm','radiatorClassMm','radiatorLengthMm','radiatorThicknessMm'],power:['psuWatt','psuEfficiencyGrade','psuFormFactor','psuLengthMm','psuGpuConnectors'],case:['caseSize','supportedMotherboards','maxGpuLengthMm','maxGpuThicknessSlots','maxCoolerHeightMm','maxPsuLengthMm','supportedRadiatorClassesMm']};
export function inspectQualityProduct(slot:BuildSlot,p:SurveyCandidate,extractLegacy:typeof extractCrawlEnrichment=extractCrawlEnrichment){
 const keys=[...new Set([...core[slot],...qualityFieldKeys(slot)])];
   const raw=typeof p.specs==='string'?p.specs:'';
   const old:Record<string,unknown>=raw.trim()?{...normalizeComponent(slot,{name:'',specs:raw}).specs,...extractLegacy(slot,raw).fields}:{};
   // Read-only legacy evidence path includes power and thermal fields not persisted by the old crawler.
   const legacy=readRecommendationEvidence(slot,{specs:raw,name:''}).evidence;
   for(const [k,e] of Object.entries(legacy))if(e.source==='specs'&&e.value!==null)old[k]=e.value;
   if(slot==='power'){const e=readPsuEfficiencyGrade({specs:raw});if(e.source==='specs')old.psuEfficiencyGrade=e.value;}
   if(slot==='cooler'){const e=readCoolerThermalRating({specs:raw});if(e.source==='specs')old.coolerRatedThermalW=e.value;}
   const q=extractQualitySpecs(slot,raw),additions:Record<string,unknown>={},issues:{field:string;rawConflict:boolean;storedConflict:boolean;overrideDifference:boolean}[]=[],observations:Record<string,{hasStored:boolean;hasOverride:boolean;hasRaw:boolean;fresh:boolean;storedConflict:boolean;rawConflict:boolean;overrideDifference:boolean;add:boolean}>={};
   for(const k of keys){const fresh=own(q.fields,k),oldValue=old[k],newValue=(q.fields as Record<string,unknown>)[k],rawConflict=q.conflicts.includes(k)||(fresh&&valid(oldValue)&&canonicalEvidenceKey(oldValue)!==canonicalEvidenceKey(newValue)),v=rawConflict?undefined:fresh?newValue:oldValue,stored=(p.specsData as Record<string,unknown>|undefined)?.[k],override=(p.specsOverrides as Record<string,unknown>|undefined)?.[k];
    const hasStored=valid(stored),hasOverride=valid(override),hasRaw=valid(v),storedConflict=hasRaw&&hasStored&&canonicalEvidenceKey(v)!==canonicalEvidenceKey(stored),overrideDifference=hasRaw&&hasOverride&&canonicalEvidenceKey(v)!==canonicalEvidenceKey(override);
    const add=fresh&&hasRaw&&!own(p.specsData,k)&&!own(p.specsOverrides,k);if(add)additions[k]=v;
    observations[k]={hasStored,hasOverride,hasRaw,fresh,storedConflict,rawConflict,overrideDifference,add};
    if(rawConflict||storedConflict||overrideDifference)issues.push({field:k,rawConflict,storedConflict,overrideDifference});
   }
 return {rawMissing:!raw.trim(),additions,issues,observations};
}
export function qualityOverlay(slot:BuildSlot,p:SurveyCandidate){
 const {additions,issues,rawMissing}=inspectQualityProduct(slot,p)
 if(rawMissing)issues.push({field:"raw-missing",rawConflict:false,storedConflict:false,overrideDifference:false})
 const effectiveW=p.specsOverrides?.psuWatt??p.specsData?.psuWatt
 if(slot==='power'&&typeof additions.psu12vRatedW==='number'&&typeof effectiveW==='number'&&additions.psu12vRatedW>effectiveW){delete additions.psu12vRatedW;issues.push({field:'psu12vRatedW',rawConflict:false,storedConflict:true,overrideDifference:false})}
 // D10 conservative policy: hold entire listing if any source/override conflict remains.
 return {part:issues.length?null:Object.keys(additions).length?{...p,specsData:{...p.specsData,...additions}}:p,issues,added:Object.keys(additions).length}
}
export function overlayCatalog(raw:CatalogSnapshot){
 const catalog={} as CatalogSnapshot;let excluded=0,added=0
 for(const slot of BUILD_SLOTS){catalog[slot]=[];for(const p of raw[slot]){const result=qualityOverlay(slot,p);if(result.part){catalog[slot].push(result.part);added+=result.added}else excluded++}}
 return {catalog,excluded,added}
}
