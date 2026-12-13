/** Category-relative declared technical characteristics, NOT market popularity or PC quality. */
import type {BuildSlot} from './component-categories'
import {resolveEffectiveSpecs,type StructuredSpecs} from './component-specs-schema'
import type {SurveyCandidate} from './step5-survey-constraints'
import {benchmarkScopeExclusion} from './benchmark-model-identity'
export const TREND_POLICY='step7-tech-value-v2' as const
export const TREND_TECH_WEIGHT=.65
export const TREND_PRICE_WEIGHT=.35
type Feature={key:string;label:string;read:(s:Partial<StructuredSpecs>)=>unknown;lower?:boolean}
const field=(key:keyof StructuredSpecs,label:string,lower=false):Feature=>({key,label,read:s=>s[key],lower})
const ordinal=(key:keyof StructuredSpecs,label:string,levels:string[]):Feature=>({key,label,read:s=>{const i=levels.indexOf(String(s[key]));return i<0?null:i+1}})
export const TREND_FEATURES:Record<BuildSlot,Feature[]>={
 cpu:[field('coreCount','코어 수'),field('cpuAdvertisedMemoryMtS','표기 메모리 전송률'),{key:'cpuPcieGenerations',label:'표기 PCIe 최대 세대',read:s=>Array.isArray(s.cpuPcieGenerations)&&s.cpuPcieGenerations.length?Math.max(...s.cpuPcieGenerations):null}],
 vga:[field('vramGb','VRAM 용량'),field('gpuPcieGeneration','PCIe 세대'),field('gpuMemoryBusBits','메모리 버스 폭')],
 mb:[field('mbGpuPcieGeneration','GPU 슬롯 PCIe 세대'),field('m2Slots','M.2 슬롯 수'),field('mbLanGbps','표기 유선랜 속도')],
 memory:[ordinal('ddr','DDR 세대',['DDR3','DDR4','DDR5']),field('speedMtS','표기 전송률'),field('capacityGb','판매 단위 용량')],
 ssd:[field('capacityGb','용량'),field('advertisedReadMBps','표기 순차 읽기'),field('advertisedWriteMBps','표기 순차 쓰기')],
 power:[ordinal('psuEfficiencyGrade','표기 효율 등급',['standard','bronze','silver','gold','platinum','titanium']),ordinal('psuAtxVersion','ATX 3.x 표기',['3.0','3.1']),field('psuWarrantyYears','표기 보증 기간')],
 case:[field('maxGpuLengthMm','표기 GPU 장착 길이'),field('caseIncludedFanCount','기본 팬 수'),field('maxCoolerHeightMm','표기 쿨러 높이')],
 cooler:[field('coolerRatedThermalW','표기 방열 정격'),field('coolerFanAirflowCfm','표기 팬 풍량'),field('coolerFanNoiseDba','표기 팬 소음',true)],
}
export function parseTrendWeights(slot:BuildSlot,raw:unknown):Record<string,number>|null{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return null
 const r=raw as Record<string,unknown>,keys=TREND_FEATURES[slot].map(f=>f.key)
 if(Object.keys(r).sort().join(',')!==[...keys].sort().join(',')||!keys.every(k=>typeof r[k]==='number'&&Number.isInteger(r[k])&&Number(r[k])>=1&&Number(r[k])<=5))return null
 return Object.fromEntries(keys.map(k=>[k,Number(r[k])]))
}
const candidate=(p:SurveyCandidate)=>p.catalogScreening?.status==='candidate'&&p.catalogScreening.autoRecommendationCandidate===true
const valid=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0
export function trendEligible(slot:BuildSlot,p:SurveyCandidate){
 if(!candidate(p)||!Number.isFinite(p.price)||p.price<=0)return false
 if(slot==='cpu'||slot==='vga'){const scope=benchmarkScopeExclusion(slot,p);if(scope&&scope!=='intel-gpu-out-of-scope')return false}
 return true
}
function completeRows(slot:BuildSlot,parts:readonly SurveyCandidate[]){return parts.filter(p=>trendEligible(slot,p)).flatMap(p=>{const s=resolveEffectiveSpecs(p),values=TREND_FEATURES[slot].map(f=>f.read(s));return values.every(valid)?[{part:p,values}]:[]})}
function midranks(xs:readonly number[],lower=false){const sorted=[...xs].sort((a,b)=>a-b),rank=new Map<number,number>();for(let i=0;i<sorted.length;){let j=i+1;while(j<sorted.length&&sorted[j]===sorted[i])j++;const v=sorted.length===1?.5:(i+j-1)/(2*(sorted.length-1));rank.set(sorted[i],lower?1-v:v);i=j}return rank}
export function trendInput(slot:BuildSlot,parts:readonly SurveyCandidate[]){
 const eligible=parts.filter(p=>trendEligible(slot,p)),rows=completeRows(slot,parts),features=TREND_FEATURES[slot].map((f,i)=>{const values=rows.map(p=>p.values[i]).sort((a,b)=>a-b);return {key:f.key,label:f.label,direction:f.lower?'lower':'higher',known:values.length,min:values[0]??null,median:values[Math.floor(values.length/2)]??null,max:values.at(-1)??null}})
 return {category:slot,candidates:eligible.length,evaluated:rows.length,excluded:parts.length-eligible.length,features,meaning:'Consumer desktop declared technical characteristics. System independently includes price percentile. Not actual performance, measured quality, sales, launch recency or empirical value.'}
}
export function evaluateTechnologyTrend(slot:BuildSlot,parts:readonly SurveyCandidate[],weights:Record<string,number>){
 if(!parseTrendWeights(slot,weights))throw Error('invalid trend weights')
 const rows=completeRows(slot,parts),features=TREND_FEATURES[slot],denom=Object.values(weights).reduce((a,b)=>a+b,0)
 const maps=features.map((f,i)=>midranks(rows.map(p=>p.values[i]),f.lower)),prices=midranks(rows.map(p=>p.part.price),true)
 return rows.map(({part,values})=>{const technical=values.reduce((sum,v,i)=>sum+(maps[i].get(v)??0)*weights[features[i].key],0)/denom;const affordability=prices.get(part.price)??0;return {id:part.id,score:Math.round(1000*(TREND_TECH_WEIGHT*technical+TREND_PRICE_WEIGHT*affordability))/10}})
}
