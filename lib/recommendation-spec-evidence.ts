/** Step 5-D: read-only evidence. No Firestore writes, name-based fabricated specs or changes to step 4. */
import type { BuildSlot } from './component-categories'
import type { FirestoreSpecsFields, StructuredSpecs } from './component-specs-schema'
import { normalizeComponent } from './component-normalization'
export type EvidenceSource = 'specsOverrides'|'specsData'|'specs'|'missing'|'invalid'
export type Evidence<T> = {value:T|null;source:EvidenceSource;field:string;note?:string}
export type EvidencePart = FirestoreSpecsFields & {name?:string;description?:string;id?:string;price?:number}
const own=(o:object|undefined,k:string)=>!!o&&Object.prototype.hasOwnProperty.call(o,k)
const finite=(v:unknown,lo:number,hi:number):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=lo&&v<=hi
/** Multiple different numbers, ranges and conditional values are not a confirmed scalar. */
function scalar(raw:string,re:RegExp,lo:number,hi:number):number|undefined {
  const values:number[]=[]
  for(const m of raw.matchAll(re)) {
    const value=Number(m[1].replace(/,/g,''))
    const tail=raw.slice(m.index!+m[0].length,m.index!+m[0].length+50)
    if(!finite(value,lo,hi)||/^\s*(?:[-–~～]\s*\d|\/\s*\d|\([^)]*(?:조건|오버클럭|모드|기준)[^)]*\))/.test(tail)) return undefined
    values.push(value)
  }
  return values.length&&new Set(values).size===1?values[0]:undefined
}
function rawFields(slot:BuildSlot,part:EvidencePart):Partial<StructuredSpecs>{
  // Only original specs, never AI reasoning or a product name pretending to be specs.
  const raw=typeof part.specs==='string'?part.specs.normalize('NFKC'):''
  const s=normalizeComponent(slot,{name:'',specs:raw}).specs as Partial<StructuredSpecs>
  if(slot==='cpu'){
    const pairs=[...raw.matchAll(/\bPBP\s*[-–]\s*MTP\s*[:：]?\s*(\d+)\s*(?:W\s*)?[-–]\s*(\d+)\s*W\b/gi)]
    const pairBase=pairs.map(m=>Number(m[1])),pairMax=pairs.map(m=>Number(m[2]))
    const base=scalar(raw,/(?:\bPBP\b|Processor Base Power|기본\s*전력)\s*[:：]?\s*(\d+(?:\.\d+)?)\s*W\b/gi,1,1500)
    const max=scalar(raw,/(?:\bMTP\b|Maximum Turbo Power|최대\s*(?:터보\s*)?전력|\bPPT\b)\s*[:：]?\s*(\d+(?:\.\d+)?)\s*W\b/gi,1,1500)
    const combined=(list:number[],other:number|undefined)=>{const all=[...list,...(other===undefined?[]:[other])];return all.length&&all.every(v=>finite(v,1,1500))&&new Set(all).size===1?all[0]:undefined}
    s.cpuBasePowerW=combined(pairBase,base)
    // MTP in PBP-MTP 65-121W does not match standalone MTP (no W after 65).
    s.cpuMaxPowerW=combined(pairMax,max)
    if(s.cpuBasePowerW!==undefined&&s.cpuMaxPowerW!==undefined&&s.cpuMaxPowerW<s.cpuBasePowerW){delete s.cpuMaxPowerW;delete s.cpuBasePowerW}
    // The old parser put MTP into cpuTdpW. Explicit raw TDP only here.
    s.cpuTdpW=scalar(raw,/\bTDP\s*[:：]?\s*(\d+(?:\.\d+)?)\s*W\b/gi,1,1500)
    s.cpuBaseClockGHz=scalar(raw,/기본\s*클럭\s*[:：]?\s*(\d+(?:\.\d+)?)\s*GHz\b/gi,0.1,10)
    s.cpuBoostClockGHz=scalar(raw,/최대\s*클럭\s*[:：]?\s*(\d+(?:\.\d+)?)\s*GHz\b/gi,0.1,10)
    s.cpuL2CacheMB=scalar(raw,/\bL2\s*캐시\s*[:：]?\s*(\d+(?:\.\d+)?)\s*MB\b/gi,0.1,4096)
    s.cpuL3CacheMB=scalar(raw,/\bL3\s*캐시\s*[:：]?\s*(\d+(?:\.\d+)?)\s*MB\b/gi,0.1,4096)
  }
  if(slot==='vga'){
    s.gpuPowerW=scalar(raw,/(?:사용\s*전력|\bTBP\b|\bTGP\b)\s*[:：]?\s*(\d+(?:\.\d+)?)\s*W\b/gi,1,2000)
    s.gpuRecommendedPsuW=scalar(raw,/권장\s*(?:파워|PSU)\s*(?:용량\s*)?(?:정격\s*파워\s*)?[:：]?\s*(\d+)\s*W\b/gi,100,4000)
  }
  if(slot==='power') s.psuWatt=scalar(raw,/정격\s*출력\s*[:：]?\s*(\d+)\s*W\b/gi,100,4000)
  if(slot==='memory') s.memoryCasLatency=scalar(raw,/램\s*타이밍\s*[:：]?\s*CL\s*(\d+)(?:-\d+){0,3}(?=\s|$)/gi,1,200)
  // Only explicitly labelled whole-product maximum electrical consumption. No inference from V, A, fan count or thermal TDP.
  if(['mb','memory','ssd','case','cooler'].includes(slot)) s.maxElectricalPowerW=scalar(raw,/최대\s*(?:소비\s*전력|전기\s*소비\s*전력)\s*[:：]?\s*(\d+(?:\.\d+)?)\s*W\b/gi,0.01,1000)
  return s
}
const numericRanges:Partial<Record<keyof StructuredSpecs,[number,number]>>={cpuBasePowerW:[1,1500],cpuMaxPowerW:[1,1500],cpuTdpW:[1,1500],cpuBaseClockGHz:[.1,10],cpuBoostClockGHz:[.1,10],cpuL2CacheMB:[.1,4096],cpuL3CacheMB:[.1,4096],gpuPowerW:[1,2000],gpuRecommendedPsuW:[100,4000],psuWatt:[100,4000],maxElectricalPowerW:[.01,1000],coreCount:[1,256],threadCount:[1,512],capacityGb:[1,131072],moduleCount:[1,32],speedMtS:[100,25000],memoryCasLatency:[1,200],vramGb:[1,256],advertisedReadMBps:[1,50000],advertisedWriteMBps:[1,50000]}
const fields:Record<BuildSlot,(keyof StructuredSpecs)[]>={
 cpu:['cpuBrand','socket','ddr','hasIntegratedGpu','coreCount','threadCount','cpuBaseClockGHz','cpuBoostClockGHz','cpuL2CacheMB','cpuL3CacheMB','cpuBasePowerW','cpuMaxPowerW','cpuTdpW'],
 vga:['chipsetBrand','gpuModel','vramGb','gpuPowerW','gpuRecommendedPsuW','gpuLengthMm','gpuThicknessSlots','gpuAuxConnectors'],
 memory:['ddr','capacityGb','moduleCount','speedMtS','memoryCasLatency','maxElectricalPowerW'],ssd:['capacityGb','interfaceType','pcieGeneration','ssdM2Protocol','ssdM2LengthMm','advertisedReadMBps','advertisedWriteMBps','maxElectricalPowerW'],
 mb:['socket','ddr','formFactor','memorySlots','maxMemoryGb','m2SlotCapabilities','maxElectricalPowerW'],power:['psuWatt','psuFormFactor','psuLengthMm','psuGpuConnectors'],
 case:['caseSize','supportedMotherboards','supportedPsuFormFactors','maxGpuLengthMm','maxGpuThicknessSlots','maxCoolerHeightMm','maxPsuLengthMm','supportedRadiatorClassesMm','maxElectricalPowerW'],cooler:['coolerType','sockets','coolerHeightMm','radiatorClassMm','radiatorLengthMm','radiatorThicknessMm','maxElectricalPowerW']}
export function readRecommendationEvidence(slot:BuildSlot,part:EvidencePart){
 const raw=rawFields(slot,part)
 const evidence:Record<string,Evidence<unknown>>={}
 for(const key of fields[slot]){
   const from=own(part.specsOverrides,key)?'specsOverrides':own(part.specsData,key)?'specsData':raw[key]!==undefined?'specs':'missing'
   const v=from==='specsOverrides'?part.specsOverrides![key]:from==='specsData'?part.specsData![key]:from==='specs'?raw[key]:undefined
   const range=numericRanges[key]
   const valid=range?finite(v,...range):typeof v==='boolean'||(typeof v==='string'&&!!v.trim())||(typeof v==='number'&&Number.isFinite(v)&&v>=0)||(Array.isArray(v)&&v.length>0)
   evidence[key]={field:key,value:valid?v!:null,source:valid?from:from==='missing'?'missing':'invalid'}
   // Existing schema v1 used cpuTdpW for MTP when raw had a PBP-MTP pair.
   if(key==='cpuTdpW'&&from==='specsData'&&raw.cpuTdpW===undefined&&raw.cpuMaxPowerW!==undefined&&v===raw.cpuMaxPowerW){
     evidence[key]={field:key,value:null,source:'missing',note:'기존 cpuTdpW에 저장된 MTP 중복값. cpuMaxPowerW에서만 사용'}
   } else if(key==='cpuTdpW'&&valid&&from!=='specs') evidence[key].note='기존 TDP/전력 필드: 최대 전력 의미를 보장하지 않음' 
 }
 return {id:part.id,name:part.name,price:part.price,slot,evidence}
}
export function numericEvidence(slot:BuildSlot,part:EvidencePart,key:keyof StructuredSpecs):Evidence<number>{
 const e=readRecommendationEvidence(slot,part).evidence[key]
 return e&&typeof e.value==='number'?{...e,value:e.value}:{field:key,value:null,source:e?.source??'missing'}
}
