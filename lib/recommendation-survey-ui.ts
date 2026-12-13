/** Step 5-H UI contract. Integer won throughout; slider edits are explicit user actions. */
import {BUDGET_GROUPS,isWon,sumWon,type GroupBudget,type BudgetGroup} from './recommendation-budget'
import {parseBudgetManwonInput,GRAPHICS_OPTIONS,describeSurveyRequirements,type SurveyRequirements} from './recommendation-requirements'
import {parseRecommendationPlan,encodeRecommendationPlan,decodeRecommendationPlan,baseRequirementsFor,planPolicy,type RecommendationPlan,type CoolingPreference,type GamingTargetFps} from './recommendation-plan'
import {listWorkloads,getWorkloadPolicy,type Purpose,type Workload} from './workload-policy'
export const GROUP_LABELS:Record<BudgetGroup,string>={cpu:'CPU',gpu:'그래픽카드',ram:'메모리',ssd:'SSD',others:'기타 부품 (메인보드·파워·케이스·쿨러)'}
export const COOLING_LABELS:Record<CoolingPreference,string>={any:'상관없음',air:'공랭',liquid:'수랭'}
export type GraphicsChoice=keyof typeof GRAPHICS_OPTIONS|'discrete'
export type SurveyDraft={purpose:Purpose;workload:Workload;budgetText:string;balanced:boolean;limits:GroupBudget;allocationTotal:number;minRamGB:number;minSsdGB:number;caseSize:SurveyRequirements['caseSize'];cpuBrand:SurveyRequirements['cpuBrand'];graphics:GraphicsChoice;coolingPreference:CoolingPreference;gamingTargetFps?:GamingTargetFps}
export const ALLOCATION_STEP:Record<BudgetGroup,number>={cpu:100000,gpu:100000,ram:50000,ssd:50000,others:50000}
export function emptyAllocation():GroupBudget{return {cpu:0,gpu:0,ram:0,ssd:0,others:0}}
export function allocationRemaining(d:SurveyDraft):number{return d.allocationTotal-sumWon(Object.values(d.limits))}
export function allocationCap(d:SurveyDraft,g:BudgetGroup):number{return Math.max(0,d.allocationTotal-sumWon(BUDGET_GROUPS.filter(k=>k!==g).map(k=>d.limits[k])))}
/** Keep the full scale stable while dragging. The final tick can be a partial step. */
export function allocationSlider(d:SurveyDraft,g:BudgetGroup){
 const unit=ALLOCATION_STEP[g],scale=Math.max(d.allocationTotal,d.limits[g]),ticks=Math.ceil(scale/unit)
 return {unit,ticks,value:Math.min(ticks,Math.ceil(d.limits[g]/unit)),cap:allocationCap(d,g),scale}
}
export function editDraftSlider(d:SurveyDraft,g:BudgetGroup,tick:number):SurveyDraft{
 const s=allocationSlider(d,g)
 if(!Number.isInteger(tick)||tick<0||tick>s.ticks)return d
 const raw=tick===s.ticks?s.scale:tick*s.unit
 return editDraftAllocation(d,g,Math.min(raw,Math.max(s.cap,d.limits[g])))
}
/** Native range position is exact won (including restored non-grid amounts).
 * Dragging snaps to the group's grid; the last available won is a separate endpoint.
 * The full scale is independent of all other group amounts. */
export function editDraftSliderPosition(d:SurveyDraft,g:BudgetGroup,position:number):SurveyDraft{
 const s=allocationSlider(d,g),cap=Math.max(s.cap,d.limits[g])
 if(!isWon(position)||position>s.scale)return d
 if(position===d.limits[g])return d
 const lower=Math.floor(position/s.unit)*s.unit
 const upper=Math.min(s.scale,lower+s.unit)
 const snapped=position-lower<upper-position?lower:upper
 return editDraftAllocation(d,g,Math.min(snapped,cap))
}
export function moveDraftSlider(d:SurveyDraft,g:BudgetGroup,key:string):SurveyDraft{
 const s=allocationSlider(d,g),v=d.limits[g],cap=Math.max(s.cap,v)
 const up=Math.min(cap,(Math.floor(v/s.unit)+1)*s.unit)
 const down=Math.max(0,(Math.ceil(v/s.unit)-1)*s.unit)
 if(key==='Home')return editDraftAllocation(d,g,0)
 if(key==='End')return editDraftAllocation(d,g,cap)
 if(['ArrowRight','ArrowUp','PageUp'].includes(key))return editDraftAllocation(d,g,up)
 if(['ArrowLeft','ArrowDown','PageDown'].includes(key))return editDraftAllocation(d,g,down)
 return d
}
export const manwon=(n:number)=>`${Math.floor(n/10000)}${n%10000?'.'+String(n%10000).padStart(4,'0').replace(/0+$/,''):''}`
export function initialSurveyDraft(plan?:RecommendationPlan):SurveyDraft{
 const p=plan?parseRecommendationPlan(plan):null
 if(p?.ok===false)throw Error('invalid initial plan')
 const v=p?.ok===true?p.value:null,total=v?.maxBudget??1500000
 const graphics:GraphicsChoice=v?.gpuBrand==='nvidia'?'nvidia':v?.gpuBrand==='amd'?'amd':v?.graphicsMode==='discrete'?'discrete':v?.graphicsMode==='prefer-integrated'?'integrated':'any'
 return {purpose:v?.purpose??'office',workload:v?.workload??'basic-office',budgetText:manwon(total),balanced:v?.allocation.mode!=='custom',limits:v?.allocation.mode==='custom'?{...v.allocation.limits}:emptyAllocation(),allocationTotal:total,minRamGB:v?.minRamGB??16,minSsdGB:v?.minSsdGB??1000,caseSize:v?.caseSize??'no-preference',cpuBrand:v?.cpuBrand??'any',graphics,coolingPreference:v?.coolingPreference??'any',gamingTargetFps:v?.gamingTargetFps}
}
export function changeDraftPurpose(d:SurveyDraft,purpose:Purpose):SurveyDraft{return {...d,purpose,workload:getWorkloadPolicy(purpose,d.workload)?d.workload:listWorkloads(purpose)[0].id}}
export function changeDraftBudget(d:SurveyDraft,budgetText:string):SurveyDraft{
 const total=parseBudgetManwonInput(budgetText)
 return total===null?{...d,budgetText}:{...d,budgetText,allocationTotal:total}
}
export function editDraftAllocation(d:SurveyDraft,group:BudgetGroup,won:number):SurveyDraft{
 if(d.balanced||parseBudgetManwonInput(d.budgetText)!==d.allocationTotal)return d
 if(!BUDGET_GROUPS.includes(group)||!isWon(won)||won>Math.max(d.limits[group],allocationCap(d,group)))return d
 return {...d,limits:{...d.limits,[group]:won}}
}
export function parseDraft(d:SurveyDraft){
 const maxBudget=parseBudgetManwonInput(d.budgetText)
 if(maxBudget===null)return {ok:false as const,errors:['최대 예산을 만원 단위로 입력하세요. (최대 소수점 4자리)']}
 if(!d.balanced){const remaining=allocationRemaining(d);if(remaining!==0)return {ok:false as const,errors:[remaining>0?'남은 예산을 모두 배분하세요.':'전체 예산을 초과했습니다. 배분 금액을 줄이세요.']}}
 const g=d.graphics==='discrete'?{gpuBrand:'any',graphicsMode:'discrete'}:GRAPHICS_OPTIONS[d.graphics]
 if(!g)return {ok:false as const,errors:['그래픽 구성 선택 오류']}
 return parseRecommendationPlan({schemaVersion:2,purpose:d.purpose,workload:d.workload,maxBudget,minRamGB:d.minRamGB,minSsdGB:d.minSsdGB,caseSize:d.caseSize,cpuBrand:d.cpuBrand,gpuBrand:g.gpuBrand,graphicsMode:g.graphicsMode,coolingPreference:d.coolingPreference,...(d.purpose==='gaming'&&d.gamingTargetFps!==undefined?{gamingTargetFps:d.gamingTargetFps}:{}),allocation:d.balanced?{mode:'balanced'}:{mode:'custom',limits:d.limits}})
}
export function planHref(path:'/recommend-survey'|'/recommend-result',plan:RecommendationPlan){return `${path}?${new URLSearchParams({plan:encodeRecommendationPlan(plan)}).toString()}`}
export function readPlanQuery(query:unknown){return decodeRecommendationPlan(query)}
export function summarizePlan(plan:RecommendationPlan){return {labels:describeSurveyRequirements(baseRequirementsFor(plan)),policy:planPolicy(plan),cooling:COOLING_LABELS[plan.coolingPreference],mode:plan.allocation.mode,limits:plan.allocation.mode==='custom'?{...plan.allocation.limits}:null}}
