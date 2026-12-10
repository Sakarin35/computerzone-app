/** Step 5-D. One electrical estimate policy. Never a physical assembly guarantee. */
import { cpuTdpData,gpuTbpData } from './power-model-data'
import { readRecommendationEvidence,numericEvidence,type EvidencePart,type Evidence } from './recommendation-spec-evidence'
import type { BuildSlot } from './component-categories'
export const POWER_POLICY={version:'step5d-v1',margin:0.25,otherAllowanceW:150,roundW:50} as const
export type PowerBasis={watts:number|null;source:string;meaning:string;field?:string}
export type PowerBuild=Partial<Record<BuildSlot,EvidencePart>>
export type GraphicsMode='discrete'|'integrated'|'unknown'
function cpuKey(text:string){
 const n=text.normalize('NFKC').toLowerCase()
 const r=n.match(/(?:ryzen|라이젠)\s*([3579])(?:\s*-?\s*\d{1,2}\s*세대)?[\s-]+(\d{4}(?:x3d|xt|x|g|f|t)?)(?![a-z0-9])/i)
 if(r)return `ryzen${r[1]}:${r[2]}`
 const u=n.match(/(?:ultra|울트라)\s*([3579])(?:\s*-?\s*\d{1,2}\s*세대)?[\s-]+(\d{3}(?:kf|k|f|t)?)(?![a-z0-9])/i)
 if(u)return `ultra${u[1]}:${u[2]}`
 const i=n.match(/(?:^|[^a-z0-9]|core)i\s*([3579])(?:\s*-?\s*\d{1,2}\s*세대)?[\s-]+(\d{4,5}(?:ks|kf|k|f|t)?)(?![a-z0-9])/i)
 return i?`corei${i[1]}:${i[2]}`:null
}
function gpuKey(text:string){
 const n=text.normalize('NFKC').toLowerCase()
 if(/\b(?:laptop|mobile|notebook)\b|노트북|모바일/.test(n))return null
 const m=n.match(/\b(rtx|gtx|rx)\s*(\d{4})\s*(ti\s*super|ti|super|xtx|xt|gre)?(?![a-z0-9])/i)
 return m?`${m[1]}${m[2]}${(m[3]||'').replace(/\s/g,'')}`:null
}
export function lookupReferencePower(slot:'cpu'|'vga',name:string):PowerBasis|null{
 const key=slot==='cpu'?cpuKey:gpuKey
 const k=key(name||'');if(!k)return null
 const matches=Object.entries(slot==='cpu'?cpuTdpData:gpuTbpData).filter(([n])=>key(n)===k)
 if(matches.length!==1)return null
 return {watts:matches[0][1],source:'legacy-model-table',meaning:slot==='cpu'?'모델 참고값 (TDP/MTP 의미 혼재)':'표준 모델 참고값 (개별 제품 전력 아님)',field:matches[0][0]}
}
const basis=(e:Evidence<unknown>,meaning:string):PowerBasis=>({watts:typeof e.value==='number'?e.value:null,source:e.source,meaning,field:e.field})
const unknown=(meaning:string):PowerBasis=>({watts:null,source:'missing',meaning})
export function readCpuPower(part?:EvidencePart):PowerBasis{
 if(!part)return unknown('CPU 누락')
 const e=readRecommendationEvidence('cpu',part).evidence
 const max=e.cpuMaxPowerW,base=e.cpuBasePowerW,tdp=e.cpuTdpW
 if(max.source==='invalid'||(typeof max.value==='number'&&typeof base.value==='number'&&max.value<base.value))return unknown('CPU 최대 전력 오류 또는 기본 전력과 충돌')
 if(max.value!==null)return basis(max,'최대 터보/패키지 전력 표기')
 // Legacy cpuTdpW is NOT assumed to mean a measured peak (old parser also stored MTP).
 if(tdp.source==='invalid'||base.source==='invalid')return unknown('CPU 전력 규격 오류')
 if(tdp.value!==null)return basis(tdp,'TDP/기존 전력 필드 (최대 전력 미확인)')
 if(base.value!==null)return basis(base,'기본 전력 (최대 전력 미확인)')
 return lookupReferencePower('cpu',part.name||'')??unknown('CPU 전력 미확인')
}
export function readGpuPower(part?:EvidencePart):PowerBasis{
 if(!part)return unknown('외장 GPU 선택 미확인')
 const e=numericEvidence('vga',part,'gpuPowerW')
 if(e.source==='invalid')return unknown('GPU 전력 규격 오류')
 if(e.value!==null)return basis(e,'개별 GPU 사용전력 표기')
 return lookupReferencePower('vga',part.name||'')??unknown('GPU 사용전력 미확인')
}
export function readPsuRating(part?:EvidencePart){return part?numericEvidence('power',part,'psuWatt'): {field:'psuWatt',value:null,source:'missing' as const}}
const otherSlots=['mb','memory','ssd','case','cooler'] as const
export function calculateSystemPower(parts:PowerBuild,options:{graphicsMode:GraphicsMode}){
 const cpu=readCpuPower(parts.cpu)
 const integrated=!parts.vga&&options.graphicsMode==='integrated'&&!!parts.cpu&&readRecommendationEvidence('cpu',parts.cpu).evidence.hasIntegratedGpu.value===true
 const gpu=parts.vga?readGpuPower(parts.vga):integrated?{watts:0,source:'integrated',meaning:'외장 GPU 미장착; CPU 전력에 포함'}:unknown('외장 GPU 미선택 또는 내장 그래픽 미확인')
 const manufacturer=parts.vga?numericEvidence('vga',parts.vga,'gpuRecommendedPsuW'):{field:'gpuRecommendedPsuW',value:null,source:'missing' as const}
 const otherDetails=otherSlots.map(slot=>({slot,...(parts[slot]?numericEvidence(slot,parts[slot]!,'maxElectricalPowerW'):{field:'maxElectricalPowerW',value:null,source:'missing' as const})}))
 const knownOther=otherDetails.reduce((sum,e)=>sum+(e.value??0),0)
 const otherComplete=otherDetails.every(e=>e.value!==null)
 const otherPower=otherComplete?knownOther:Math.max(POWER_POLICY.otherAllowanceW,knownOther)
 const totalPower=cpu.watts===null||gpu.watts===null?null:cpu.watts+gpu.watts+otherPower
 const withMargin=totalPower===null?null:totalPower*(1+POWER_POLICY.margin)
 const recommendedPsu=withMargin===null?null:Math.ceil(Math.max(withMargin,manufacturer.value??0)/POWER_POLICY.roundW)*POWER_POLICY.roundW
 const psu=readPsuRating(parts.power)
 const issues:string[]=[]
 if(totalPower===null)issues.push('CPU/GPU 전력 또는 그래픽 구성 미확인')
 if(cpu.meaning.includes('미확인')||cpu.source==='legacy-model-table')issues.push('CPU 최대 소비전력 미확인')
 if(gpu.source==='legacy-model-table')issues.push('GPU 개별 제품 전력 미확인')
 if(!otherComplete)issues.push('기타 부품 150W 통합 추정 예산 적용(확인된 최대전력 합계가 더 크면 해당 합계 사용; 중복 합산하지 않음; 실제 상한 보장 아님)')
 if(parts.vga&&manufacturer.value===null)issues.push('GPU 제조사 권장 PSU 미확인')
 if(parts.power&&psu.value===null)issues.push('선택 PSU 정격 출력 미확인')
 if(parts.vga&&manufacturer.value!==null&&gpu.watts!==null&&manufacturer.value<gpu.watts)issues.push('GPU 사용전력과 권장 PSU 값 상충 가능성')
 const selectionFloorW=recommendedPsu??manufacturer.value
 const selectionStatus=psu.value===null||selectionFloorW===null?'unverified':psu.value<selectionFloorW?'below-policy':recommendedPsu===null?'manufacturer-only':'meets-estimate'
 const calculation=totalPower===null?`전력 합산 미확인${manufacturer.value!==null?`; GPU 제조사 권장 PSU ${manufacturer.value}W (전체 시스템 권장값 아님)`:''}`:`(CPU ${cpu.watts}W + GPU ${gpu.watts}W + 기타 ${otherPower}W${otherComplete?'':' 추정'}) × 1.25 = ${withMargin!.toFixed(1)}W${manufacturer.value!==null?`, 제조사 권장 ${manufacturer.value}W와 비교`:''} → ${recommendedPsu}W 참고 권장`
 return {policyVersion:POWER_POLICY.version,totalPower,recommendedPsu,calculation,cpu,gpu,otherPower,otherDetails,otherComplete,manufacturerRecommendedPsu:manufacturer,psuRating:psu,withMargin,selectionFloorW,selectionStatus,issues,estimateOnly:true as const}
}
/** Existing complete build adapters may infer integrated mode only from explicit DB evidence. */
export function powerForBuild(parts:PowerBuild){return calculateSystemPower(parts,{graphicsMode:parts.vga?'discrete':parts.cpu&&readRecommendationEvidence('cpu',parts.cpu).evidence.hasIntegratedGpu.value===true?'integrated':'unknown'})}
export function describeCoolingBasis(part?:EvidencePart){
 const c=readCpuPower(part)
 return {type:'냉각 성능 별도 확인',examples:[] as string[],reason:c.watts===null?'CPU 전력 규격 미확인. 쿨러의 냉각 성능과 장착 규격 확인 필요.':`CPU 전력 참고 ${c.watts}W (${c.meaning}, ${c.source}). 쿨러의 방열 정격은 소비전력이나 실제 냉각 성능과 동일하지 않습니다. 5-G에서 제품 선정 정책 보완 예정.`}
}
