/** Step 5-E-1/2 version 2 input. v1 legacy contract intentionally unchanged. */
import {parseSurveyRequirements,type SurveyRequirements,allowsIntegratedGpu} from './recommendation-requirements'
import {parseAllocation, type Allocation} from './recommendation-budget'
import {getRecommendationPreset} from './recommendation-workload-preset'
export const RECOMMENDATION_PLAN_VERSION=2 as const
export type CoolingPreference='any'|'air'|'liquid'
export const GAMING_FPS_OPTIONS=[60,120,144,165,240] as const
export type GamingTargetFps=typeof GAMING_FPS_OPTIONS[number]
export type RecommendationPlan=Omit<SurveyRequirements,'schemaVersion'>&{schemaVersion:2; allocation:Allocation; coolingPreference:CoolingPreference;gamingTargetFps?:GamingTargetFps}
export type PlanResult={ok:true;value:RecommendationPlan}|{ok:false;errors:string[]}
export function parseRecommendationPlan(input:unknown):PlanResult{
 if(!input||typeof input!=='object'||Array.isArray(input))return {ok:false,errors:['설문 객체가 필요합니다.']}
 const raw=input as Record<string,unknown>
 if(!Object.prototype.hasOwnProperty.call(raw,'schemaVersion')||raw.schemaVersion!==2||!Object.prototype.hasOwnProperty.call(raw,'allocation')||!Object.prototype.hasOwnProperty.call(raw,'coolingPreference'))return {ok:false,errors:['v2 예산 및 냉각 설문 필드 필요']}
 const {schemaVersion,allocation,coolingPreference,gamingTargetFps,...rest}=raw
 const v1=parseSurveyRequirements({...rest,schemaVersion:1})
 if(v1.ok===false)return v1
 const a=parseAllocation(allocation,v1.value.maxBudget)
 if(!a)return {ok:false,errors:['예산 그룹 합계 또는 모드 오류 (필수 부품 예산은 양수)']}
 if(coolingPreference!=='any'&&coolingPreference!=='air'&&coolingPreference!=='liquid')return {ok:false,errors:['지원하지 않는 냉각 방식']}
 if(Object.prototype.hasOwnProperty.call(raw,'gamingTargetFps')&&(v1.value.purpose!=='gaming'||!GAMING_FPS_OPTIONS.some(n=>n===gamingTargetFps)))return {ok:false,errors:['게이밍 목표 FPS 선택 오류']}
 if(a.mode==='custom'&&a.limits.gpu===0&&!allowsIntegratedGpu(v1.value))return {ok:false,errors:['외장 그래픽 필수 조건과 GPU 0원 충돌']}
 return {ok:true,value:{...v1.value,schemaVersion:2,allocation:a,coolingPreference,...(gamingTargetFps===undefined?{}:{gamingTargetFps:gamingTargetFps as GamingTargetFps})}}
}
export function encodeRecommendationPlan(plan:RecommendationPlan):string{
 const p=parseRecommendationPlan(plan);if(p.ok===false)throw Error(p.errors.join('; '));return JSON.stringify(p.value)
}
export function decodeRecommendationPlan(input:unknown):PlanResult{
 if(typeof input!=='string'||input.length>8192)return {ok:false,errors:['설문 전달 형식 오류']}
 try{return parseRecommendationPlan(JSON.parse(input))}catch{return {ok:false,errors:['설문 JSON 오류']}}
}
/** Explicit projection only; never quietly treat v2 as v1 and lose constraints. */
export function baseRequirementsFor(plan:RecommendationPlan):SurveyRequirements{
 const p=parseRecommendationPlan(plan);if(p.ok===false)throw Error(p.errors.join('; '))
 const {allocation,coolingPreference,schemaVersion,gamingTargetFps,...rest}=p.value
 return {...rest,schemaVersion:1}
}
export function planPolicy(plan:RecommendationPlan){
 const r=baseRequirementsFor(plan),preset=getRecommendationPreset(r.purpose,r.workload,r.maxBudget)
 // Balanced minima are provisional design floors (not user constraints, no silent relaxation).
 // Manual mode always respects the user's requested minima without imposing this floor.
 const balanced=plan.allocation.mode==='balanced'
 return {preset,minRamGB:balanced?Math.max(r.minRamGB,preset.baselineRamGB):r.minRamGB,minSsdGB:balanced?Math.max(r.minSsdGB,preset.baselineSsdGB):r.minSsdGB}
}
