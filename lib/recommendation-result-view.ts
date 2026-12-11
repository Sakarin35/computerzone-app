/** Step 5-H presentation projection, only for server-generated engine results.
 * Never authorizes a purchase or accepts browser-provided build data. No raw catalog or reviewer notes. */
import {BUILD_SLOTS,type BuildSlot} from './component-categories'
import {BUDGET_GROUPS,calculateBudgetUsage} from './recommendation-budget'
import {summarizePlan,GROUP_LABELS} from './recommendation-survey-ui'
import type {RecommendationPlan} from './recommendation-plan'
import type {BuildCandidate,searchRecommendationBudgetAlternative} from './recommendation-build-search'
import type {selectRecommendationBuild} from './recommendation-ai-selection'
import type {BenchmarkEvidence} from './benchmark-evidence-catalog'
export const SLOT_LABELS:Record<BuildSlot,string>={cpu:'CPU',mb:'메인보드',memory:'메모리',vga:'그래픽카드',ssd:'SSD',power:'파워',case:'케이스',cooler:'CPU 쿨러'}
const statusText:Record<string,string>={
 'missing-eligible-pool':'필수 성능 자료 또는 적격 상품이 부족합니다. 예산 부족으로 단정할 수 없습니다.',
 'search-limit':'탐색 한도에 도달했습니다. 현재 조건의 구성 불가능을 의미하지 않습니다.',
 'no-feasible-in-eligible-snapshot':'현재 적격 상품 및 적용된 검사 범위에서 조건에 맞는 구성을 찾지 못했습니다.',
 'normal-search-incomplete':'원래 조건의 탐색이 완료되지 않아 예산 변경을 제안하지 않습니다.',
 'alternative-search-incomplete':'대안 탐색이 완료되지 않았습니다. 더 많은 예산이 필요하다고 단정하지 않습니다.',
 'normal-reconsideration-required':'원래 조건으로 재검토가 필요합니다. 예산 변경을 제안하지 않습니다.',
 'no-proposal':'현재 탐색 범위에서 검증된 예산 변경 대안이 없습니다.',
 'not-needed':'정상 견적이 발견되어 예산 대안이 필요하지 않습니다.'}
export function resultStatusMessage(status:string){return statusText[status]??'추천 결과를 확인할 수 없습니다.'}
function scoreView(e:BenchmarkEvidence|null|undefined,showScores:boolean){return e?{metric:e.series.metric,version:e.series.testVersion,statistic:e.series.statistic,datasetVersion:e.datasetVersion,score:showScores?e.observation.score:null,unit:e.series.unit,publisher:showScores?e.series.publisher:null,collectedAt:showScores?e.series.collectedAt:null}:null}
export function buildView(c:BuildCandidate,plan:RecommendationPlan){
 const usage=calculateBudgetUsage(c.parts,plan.maxBudget,plan.allocation)
 if(c.assessment.status==='fail'||!c.supportPolicy.canSelect||!usage.withinBudget||usage.spent!==c.cost.total||BUILD_SLOTS.some(s=>!c.parts[s]&&!(s==='vga'&&c.branch==='integrated'))||(c.branch==='integrated'&&c.parts.vga))throw Error('invalid display candidate')
 const physical=c.assessment.base.compatibility
 return {plan:summarizePlan(plan),graphics:c.branch,total:usage.spent,remaining:usage.remaining,maxBudget:plan.maxBudget,platformCost:c.cost.cpuPlatform,
  groups:BUDGET_GROUPS.map(g=>({key:g,label:GROUP_LABELS[g],used:usage.used[g],limit:plan.allocation.mode==='custom'?plan.allocation.limits[g]:null})),
  parts:BUILD_SLOTS.flatMap(slot=>c.parts[slot]?[{slot,label:SLOT_LABELS[slot],name:c.parts[slot]!.name,price:c.parts[slot]!.price}]:[]),
  physicalStatus:physical.status,checks:physical.checks.map(x=>({id:x.id,status:x.status,detail:x.detail})),extraUnverified:[...c.assessment.base.extraUnverified],unknownCheckIds:[...c.unknownCheckIds],
  power:{estimated:c.power.totalPower,recommended:c.power.recommendedPsu,selected:c.supportPolicy.psu.ratingW,grade:c.supportPolicy.psu.efficiency.value,issues:[...c.power.issues]},
  cooling:{status:c.supportPolicy.cooling.status,reason:c.supportPolicy.cooling.reason,ratedW:c.supportPolicy.cooling.rating.value,cpuReferenceW:c.supportPolicy.cooling.basis.watts},purchaseReady:false as const}
}
export type BuildView=ReturnType<typeof buildView>
type SelectionResult=Awaited<ReturnType<typeof selectRecommendationBuild>>
export function projectRecommendationResult(result:SelectionResult,options:{allowFixturePreview?:boolean;allowScoreDisplay?:boolean}={}){
 if(result.ok===false)return {kind:'invalid' as const,message:'설문 또는 추천 입력을 검증하지 못했습니다.'}
 const fixture=result.search.benchmarkDatasetKind==='fixture'
 if(fixture&&options.allowFixturePreview!==true)throw Error('fixture preview requires explicit opt-in')
 if(result.status!=='selected'||!result.selection)return {kind:'empty' as const,fixture,status:result.status,message:resultStatusMessage(result.status)}
 const s=result.selection,show=fixture||options.allowScoreDisplay===true
 const labels={cpu:'CPU',vga:'그래픽카드',memory:'메모리',ssd:'SSD'} as const
 const reasons=(Object.keys(labels) as (keyof typeof labels)[]).flatMap(slot=>{const r=s.componentReasons[slot];return r?[{slot,label:labels[slot],name:r.name,reason:r.reason,benchmark:scoreView(r.benchmark,show)}]:[]})
 return {kind:'selected' as const,fixture,method:s.method,fallbackReason:s.fallbackReason,build:buildView(s.candidate,result.search.plan),reasons:s.reasons.map(r=>r.text),componentReasons:reasons,limitations:[...s.limitations],datasetVersion:result.search.benchmarkDatasetVersion,searchLimited:result.search.search.limited,exhaustive:result.search.search.exhaustive}
}
export type ResultView=ReturnType<typeof projectRecommendationResult>
export function projectBudgetAlternative(result:ReturnType<typeof searchRecommendationBudgetAlternative>,options:{allowFixturePreview?:boolean}={}){
 if(result.ok===false)return {kind:'invalid' as const,message:'대안 입력 검증 실패'}
 const fixture=result.normal.benchmarkDatasetKind==='fixture'
 if(fixture&&options.allowFixturePreview!==true)throw Error('fixture preview requires explicit opt-in')
 if(result.status!=='proposal-found'||!result.proposal)return {kind:'empty' as const,fixture,status:result.status,message:resultStatusMessage(result.status)}
 const p=result.proposal
 return {kind:'proposal' as const,fixture,originalBudget:p.original.maxBudget,proposedBudget:p.proposed.maxBudget,additionalBudget:p.additionalBudget,groupChanges:p.groupChanges.map(g=>({...g,label:GROUP_LABELS[g.group]})),build:buildView(p.candidate,p.proposed),requiresUserApproval:true as const,minimumIncreaseProven:false as const,proposedPlan:p.proposed}
}
export type AlternativeView=ReturnType<typeof projectBudgetAlternative>
