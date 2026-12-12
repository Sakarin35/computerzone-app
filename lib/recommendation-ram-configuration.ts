/** D4: explicit, local-only purchase configurations. Original listing records remain immutable.
 * The projected price/capacity/module count are totals for the existing single-slot search.
 * Never persist projections or use their synthetic IDs in a live catalog reader. */
import {resolveEffectiveSpecs} from './component-specs-schema'
import {numericEvidence} from './recommendation-spec-evidence'
import type {SurveyCandidate} from './step5-survey-constraints'
export const RAM_CONFIGURATION_VERSION='step7d4-ram-purchase-v1' as const
export type RamPurchase={sourceId:string;quantity:1|2|4;unitPrice:number;unitCapacityGb:number;unitModules:number;totalPrice:number;totalCapacityGb:number;totalModules:2|4;singlePackage:boolean}
const positiveInt=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>0
export function projectRamPurchase(part:SurveyCandidate,quantity:1|2|4,id:string):SurveyCandidate|null{
 const s=resolveEffectiveSpecs(part)
 if(!['UDIMM'].includes(s.ramModuleForm??'')||!positiveInt(s.capacityGb)||!positiveInt(s.moduleCount)||!positiveInt(part.price)||!positiveInt(s.speedMtS)||!['DDR3','DDR4','DDR5'].includes(s.ddr??'')||![1,2,4].includes(quantity))return null
 if(s.capacityGb%s.moduleCount!==0)return null
 const totalModules=s.moduleCount*quantity,totalCapacityGb=s.capacityGb*quantity,totalPrice=part.price*quantity
 if((totalModules!==2&&totalModules!==4)||!positiveInt(totalCapacityGb)||!positiveInt(totalPrice))return null
 const purchase:RamPurchase={sourceId:part.id,quantity,unitPrice:part.price,unitCapacityGb:s.capacityGb,unitModules:s.moduleCount,totalPrice,totalCapacityGb,totalModules,singlePackage:quantity===1}
 const p=structuredClone(part),data={...p.specsData},overrides={...p.specsOverrides}
 // The projection has different semantics from the source document. Preserve the source
 // separately; replace effective per-sale values only on this temporary clone.
 data.capacityGb=totalCapacityGb;data.moduleCount=totalModules;delete overrides.capacityGb;delete overrides.moduleCount
 const watts=numericEvidence('memory',part,'maxElectricalPowerW').value
 if(watts!==null){data.maxElectricalPowerW=watts*quantity;delete overrides.maxElectricalPowerW}
 return {...p,id,price:totalPrice,specsData:data,specsOverrides:overrides,ramPurchase:purchase}
}
export function createRamPurchasePool(rows:readonly SurveyCandidate[],includeFour=false){
 const sorted=[...rows].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0),sources=new Map<string,SurveyCandidate>(),parts:SurveyCandidate[]=[]
 for(const [i,p] of sorted.entries()){
  if(sources.has(p.id))throw Error('Duplicate RAM listing');sources.set(p.id,p)
  for(const q of [1,2,4] as const){const option=projectRamPurchase(p,q,`ram-research-${i}-${q}`);if(option&&(includeFour||option.ramPurchase!.totalModules===2))parts.push(option)}
 }
 return {parts,sources}
}
/** A declared ceiling, not a measured or guaranteed JEDEC speed; four DIMMs may downclock. */
export function ramSpeedReference(memory:SurveyCandidate,cpu:SurveyCandidate,mb:SurveyCandidate){
 const m=resolveEffectiveSpecs(memory),c=resolveEffectiveSpecs(cpu),b=resolveEffectiveSpecs(mb)
 const values=[m.speedMtS,c.cpuAdvertisedMemoryMtS,b.mbAdvertisedMemoryMtS]
 return {advertisedMtS:m.speedMtS??null,cpuAdvertisedMtS:c.cpuAdvertisedMemoryMtS??null,boardAdvertisedMtS:b.mbAdvertisedMemoryMtS??null,declaredCeilingMtS:values.every(positiveInt)?Math.min(...values as number[]):null,actualMtS:null,requiresProfileCheck:m.ramXmp===true||m.ramExpo===true,fourModuleDeratingUnverified:memory.ramPurchase?.totalModules===4}
}
