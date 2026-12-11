/** Step 5-H UI contract. Integer won throughout; slider edits are explicit user actions. */
import {BUDGET_GROUPS,redistributeBudget,validateGroupBudget,type GroupBudget,type BudgetGroup} from './recommendation-budget'
import {parseBudgetManwonInput,GRAPHICS_OPTIONS,describeSurveyRequirements,type SurveyRequirements} from './recommendation-requirements'
import {parseRecommendationPlan,encodeRecommendationPlan,decodeRecommendationPlan,baseRequirementsFor,planPolicy,type RecommendationPlan,type CoolingPreference} from './recommendation-plan'
import {listWorkloads,getWorkloadPolicy,type Purpose,type Workload} from './workload-policy'
export const GROUP_LABELS:Record<BudgetGroup,string>={cpu:'CPU',gpu:'그래픽카드',ram:'메모리',ssd:'SSD',others:'기타 부품 (메인보드·파워·케이스·쿨러)'}
export const COOLING_LABELS:Record<CoolingPreference,string>={any:'상관없음',air:'공랭',liquid:'수랭'}
export type GraphicsChoice=keyof typeof GRAPHICS_OPTIONS|'discrete'
export type SurveyDraft={purpose:Purpose;workload:Workload;budgetText:string;balanced:boolean;limits:GroupBudget;allocationTotal:number;minRamGB:number;minSsdGB:number;caseSize:SurveyRequirements['caseSize'];cpuBrand:SurveyRequirements['cpuBrand'];graphics:GraphicsChoice;coolingPreference:CoolingPreference}
/** Exact largest remainder. Equal allocation is only an editable initial state, not a recommendation. */
export function resizeAllocation(limits:GroupBudget,oldTotal:number,newTotal:number):GroupBudget{
 if(!validateGroupBudget(limits,oldTotal)||!Number.isSafeInteger(newTotal)||newTotal<=0)throw Error('invalid budget resize')
 const rows=BUDGET_GROUPS.map((key,i)=>{const n=BigInt(limits[key])*BigInt(newTotal);return {key,i,value:Number(n/BigInt(oldTotal)),remainder:n%BigInt(oldTotal)}})
 const left=newTotal-rows.reduce((s,r)=>s+r.value,0)
 const order=[...rows].sort((a,b)=>a.remainder===b.remainder?a.i-b.i:a.remainder>b.remainder?-1:1)
 for(let i=0;i<left;i++)order[i].value++
 return Object.fromEntries(rows.map(r=>[r.key,r.value])) as GroupBudget
}
export function equalAllocation(total:number):GroupBudget{return resizeAllocation({cpu:1,gpu:1,ram:1,ssd:1,others:1},5,total)}
const manwon=(n:number)=>`${Math.floor(n/10000)}${n%10000?'.'+String(n%10000).padStart(4,'0').replace(/0+$/,''):''}`
export function initialSurveyDraft(plan?:RecommendationPlan):SurveyDraft{
 const p=plan?parseRecommendationPlan(plan):null
 if(p?.ok===false)throw Error('invalid initial plan')
 const v=p?.ok===true?p.value:null,total=v?.maxBudget??1500000
 const graphics:GraphicsChoice=v?.gpuBrand==='nvidia'?'nvidia':v?.gpuBrand==='amd'?'amd':v?.graphicsMode==='discrete'?'discrete':v?.graphicsMode==='prefer-integrated'?'integrated':'any'
 return {purpose:v?.purpose??'office',workload:v?.workload??'basic-office',budgetText:manwon(total),balanced:v?.allocation.mode!=='custom',limits:v?.allocation.mode==='custom'?{...v.allocation.limits}:equalAllocation(total),allocationTotal:total,minRamGB:v?.minRamGB??16,minSsdGB:v?.minSsdGB??1000,caseSize:v?.caseSize??'no-preference',cpuBrand:v?.cpuBrand??'any',graphics,coolingPreference:v?.coolingPreference??'any'}
}
export function changeDraftPurpose(d:SurveyDraft,purpose:Purpose):SurveyDraft{return {...d,purpose,workload:getWorkloadPolicy(purpose,d.workload)?d.workload:listWorkloads(purpose)[0].id}}
export function changeDraftBudget(d:SurveyDraft,budgetText:string):SurveyDraft{
 const total=parseBudgetManwonInput(budgetText)
 return total===null?{...d,budgetText}:{...d,budgetText,allocationTotal:total,limits:resizeAllocation(d.limits,d.allocationTotal,total)}
}
export function editDraftAllocation(d:SurveyDraft,group:BudgetGroup,won:number):SurveyDraft{
 if(d.balanced||parseBudgetManwonInput(d.budgetText)!==d.allocationTotal)return d
 return {...d,limits:redistributeBudget(d.limits,d.allocationTotal,group,won)}
}
export function parseDraft(d:SurveyDraft){
 const maxBudget=parseBudgetManwonInput(d.budgetText)
 if(maxBudget===null)return {ok:false as const,errors:['최대 예산을 만원 단위로 입력하세요. (최대 소수점 4자리)']}
 const g=d.graphics==='discrete'?{gpuBrand:'any',graphicsMode:'discrete'}:GRAPHICS_OPTIONS[d.graphics]
 if(!g)return {ok:false as const,errors:['그래픽 구성 선택 오류']}
 return parseRecommendationPlan({schemaVersion:2,purpose:d.purpose,workload:d.workload,maxBudget,minRamGB:d.minRamGB,minSsdGB:d.minSsdGB,caseSize:d.caseSize,cpuBrand:d.cpuBrand,gpuBrand:g.gpuBrand,graphicsMode:g.graphicsMode,coolingPreference:d.coolingPreference,allocation:d.balanced?{mode:'balanced'}:{mode:'custom',limits:d.limits}})
}
export function planHref(path:'/recommend-survey/v2'|'/recommend-result/v2',plan:RecommendationPlan){return `${path}?${new URLSearchParams({plan:encodeRecommendationPlan(plan)}).toString()}`}
export function readPlanQuery(query:unknown){return decodeRecommendationPlan(query)}
export function summarizePlan(plan:RecommendationPlan){return {labels:describeSurveyRequirements(baseRequirementsFor(plan)),policy:planPolicy(plan),cooling:COOLING_LABELS[plan.coolingPreference],mode:plan.allocation.mode,limits:plan.allocation.mode==='custom'?{...plan.allocation.limits}:null}}
