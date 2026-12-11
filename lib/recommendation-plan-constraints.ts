/** Step 5-E-1/2 composition of the existing v1 preflight and NEW v2 requirements.
 * No ranking, benchmark or cooling adequacy assertions yet. Canonical server snapshot only. */
import {resolveEffectiveSpecs} from './component-specs-schema'
import {BUILD_SLOTS,type BuildSlot} from './component-categories'
import {checkSurveyCandidate,assessSurveyBuild,type SurveyCandidate,type SurveyBuild,type ConstraintCheck} from './step5-survey-constraints'
import {calculateBudgetUsage,SLOT_GROUP} from './recommendation-budget'
import {baseRequirementsFor,planPolicy,parseRecommendationPlan,type RecommendationPlan} from './recommendation-plan'
/** Explicit listing labels only; identity and direct quote visibility are unaffected. */
export function isExplicitNonNewProduct(name:unknown):boolean{
 return typeof name==='string'&&/(?:중고|(?:^|[\s(\[])리퍼(?:비시)?(?:품|제품)?(?=$|[\s)\]])|재생품|전시품|탈거\s*(?:상품|제품)|\b(?:used|pre[- ]?owned|refurbished|refurb|open[- ]?box)\b)/i.test(name.normalize('NFKC').replace(/_/g,' '))
}
export function checkPlanCandidate(slot:BuildSlot,part:SurveyCandidate,plan:RecommendationPlan):ConstraintCheck[]{
 const parsed=parseRecommendationPlan(plan);if(parsed.ok===false)throw Error(parsed.errors.join('; '));plan=parsed.value
 const r=baseRequirementsFor(plan),p=planPolicy(plan)
 const issues=checkSurveyCandidate(slot,part,r)
 if(!part||typeof part!=='object')return issues
 const issue=(code:string,detail:string)=>issues.push({slot,code,detail})
 if(isExplicitNonNewProduct(part.name))issue('non-new-product','중고·리퍼·전시·탈거 등 신품이 아닌 상품 제외')
 if(plan.allocation.mode==='custom'&&part.price>plan.allocation.limits[SLOT_GROUP[slot]])issue('group-budget','부품 또는 그룹 예산 상한 초과')
 const s=resolveEffectiveSpecs(part)
 if(slot==='cooler'&&plan.coolingPreference!=='any'&&s.coolerType!==plan.coolingPreference)issue('cooling-preference','지정 냉각 방식 불일치 또는 미확인')
 if(plan.allocation.mode==='balanced'){
  if(slot==='memory'&&(!(typeof s.capacityGb==='number')||!Number.isFinite(s.capacityGb)||s.capacityGb<p.minRamGB))issue('balanced-minimum-ram','균형 정책 RAM 최소 구성 미충족')
  if(slot==='ssd'&&(!(typeof s.capacityGb==='number')||!Number.isFinite(s.capacityGb)||s.capacityGb<p.minSsdGB))issue('balanced-minimum-ssd','균형 정책 SSD 최소 구성 미충족')
 }
 return issues
}
export function assessPlanBuild(parts:SurveyBuild,plan:RecommendationPlan){
 const parsed=parseRecommendationPlan(plan);if(parsed.ok===false)throw Error(parsed.errors.join('; '));plan=parsed.value
 const base=assessSurveyBuild(parts,baseRequirementsFor(plan))
 const issues:ConstraintCheck[]=[]
 for(const slot of BUILD_SLOTS){const part=parts[slot];if(part)issues.push(...checkPlanCandidate(slot,part,plan))}
 let budget:ReturnType<typeof calculateBudgetUsage>|null=null
 try{budget=calculateBudgetUsage(parts,plan.maxBudget,plan.allocation);for(const g of budget.groups)if(g.overBy>0)issues.push({slot:'build',code:'group-total-exceeded',detail:`${g.group}: ${g.used} / ${g.limit}원`})}catch{issues.push({slot:'build',code:'invalid-budget-usage',detail:'사용 예산 합계 계산 불가'})}
 const status=base.status==='fail'||issues.length||!budget?.withinBudget?'fail':base.status
 return {status,base,budget,issues,hardRequirementsSatisfied:status!=='fail',canConsiderForRecommendation:status!=='fail'}
}
/** Budget-alternative output is explicitly separate. Only the two budget fields may change.
 * No auto-application, no claim that a bounded search proves nonexistence. */
export function assessBudgetAlternative(parts:SurveyBuild,original:RecommendationPlan,proposed:RecommendationPlan){
 const a=parseRecommendationPlan(original),b=parseRecommendationPlan(proposed)
 if(a.ok===false||b.ok===false)throw Error('invalid original/alternative plan')
 const invariant=(p:RecommendationPlan)=>{const {maxBudget,allocation,...rest}=p;return JSON.stringify(rest)}
 if(invariant(a.value)!==invariant(b.value)||a.value.allocation.mode!==b.value.allocation.mode)throw Error('non-budget constraint changed')
 if(b.value.maxBudget<a.value.maxBudget)throw Error('alternative must retain or increase total budget')
 const originalCheck=assessPlanBuild(parts,a.value),alternativeCheck=assessPlanBuild(parts,b.value)
 // A budget-only alternative must violate at least one original cap but satisfy the proposed caps.
 const budgetOnly=originalCheck.budget!==null&&!originalCheck.budget.withinBudget
 const valid=budgetOnly&&alternativeCheck.status!=='fail'
 return {kind:'budget-alternative' as const,valid,originalCheck,alternativeCheck,extraTotalBudget:Math.max(0,b.value.maxBudget-a.value.maxBudget),additionalActualCostAboveOriginal:originalCheck.budget?.overBy??null,requiresUserApproval:true as const}
}
/** Preflight candidate pool, not a proof of a feasible build. Keeps every passing product. */
export function preparePlanRecommendation(catalog:Partial<Record<BuildSlot,readonly SurveyCandidate[]>>,input:unknown){
 const parsed=parseRecommendationPlan(input);if(parsed.ok===false)return parsed
 const plan=parsed.value,policy=planPolicy(plan)
 const candidates={} as Record<BuildSlot,SurveyCandidate[]>
 const diagnostics={} as Record<BuildSlot,{inputCount:number;acceptedCount:number;rejectedCount:number;reasons:Record<string,number>}>
 for(const slot of BUILD_SLOTS){const products=catalog[slot]??[],accepted:SurveyCandidate[]=[],reasons:Record<string,number>={}
  for(const part of products){const issues=checkPlanCandidate(slot,part,plan);if(!issues.length)accepted.push(part);else for(const code of new Set(issues.map(i=>i.code)))reasons[code]=(reasons[code]??0)+1}
  candidates[slot]=accepted;diagnostics[slot]={inputCount:products.length,acceptedCount:accepted.length,rejectedCount:products.length-accepted.length,reasons}
 }
 return {ok:true as const,plan,policy,candidates,diagnostics}
}
