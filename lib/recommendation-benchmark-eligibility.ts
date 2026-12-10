/** New v2 path only. Legacy/direct quote and Firestore screening are not changed. */
import {BUILD_SLOTS,type BuildSlot} from './component-categories'
import {checkPlanCandidate,preparePlanRecommendation,assessPlanBuild,assessBudgetAlternative} from './recommendation-plan-constraints'
import {parseRecommendationPlan,type RecommendationPlan} from './recommendation-plan'
import {benchmarkScopeExclusion,identifyBenchmarkModel,type BenchmarkSlot,type ModelIdentity} from './benchmark-model-identity'
import {benchmarkPolicy,BENCHMARK_POLICY_VERSION,type MetricPolicy} from './recommendation-benchmark-policy'
import type {BenchmarkCatalog,BenchmarkEvidence} from './benchmark-evidence-catalog'
import type {SurveyCandidate,SurveyBuild,ConstraintCheck} from './step5-survey-constraints'
export type CoreBenchmarkResult={ok:true;identity:ModelIdentity;policy:MetricPolicy;primary:BenchmarkEvidence;secondary:BenchmarkEvidence[]}|{ok:false;code:string;detail:string}
export function checkCoreBenchmark(slot:BenchmarkSlot,part:SurveyCandidate,plan:RecommendationPlan,catalog:BenchmarkCatalog):CoreBenchmarkResult{
 const excluded=benchmarkScopeExclusion(slot,part)
 if(excluded)return {ok:false,code:`benchmark-scope-${excluded}`,detail:'일반 데스크톱 자동 추천 연구 범위 외 제품'}
 const p=benchmarkPolicy(plan.purpose,plan.workload,slot),identity=identifyBenchmarkModel(slot,part)
 if(identity.ok===false)return {ok:false,code:`benchmark-${identity.reason}`,detail:'정확한 CPU/GPU 모델 또는 변형을 확인할 수 없음'}
 if(!catalog.activeSeries[p.primary])return {ok:false,code:'benchmark-series-unavailable',detail:`목적별 필수 지표 ${p.primary}의 승인된 비교 데이터 없음`}
 const primary=catalog.lookup(identity.identity,p.primary)
 if(!primary)return {ok:false,code:'benchmark-primary-missing',detail:`${p.primary}: 해당 모델의 비교 가능한 측정 자료 없음`}
 return {ok:true,identity:identity.identity,policy:p,primary,secondary:p.secondary.flatMap(metric=>{const e=catalog.lookup(identity.identity,metric);return e?[e]:[]})}
}
/** First apply existing hard filters; then add performance evidence only to CPU/GPU. */
export function prepareBenchmarkRecommendation(catalog:Partial<Record<BuildSlot,readonly SurveyCandidate[]>>,input:unknown,benchmarks:BenchmarkCatalog){
 const pre=preparePlanRecommendation(catalog,input);if(pre.ok===false)return pre
 const accepted={} as Record<BuildSlot,SurveyCandidate[]>
 const coreEvidence={cpu:new Map<string,Extract<CoreBenchmarkResult,{ok:true}>>(),vga:new Map<string,Extract<CoreBenchmarkResult,{ok:true}>>()}
 const diagnostics=pre.diagnostics
 for(const slot of BUILD_SLOTS){
  accepted[slot]=[];const ids=new Set<string>()
  for(const part of pre.candidates[slot]){
   if(ids.has(part.id))throw Error(`duplicate candidate ID: ${slot}`);ids.add(part.id)
   if(slot==='cpu'||slot==='vga'){
    const r=checkCoreBenchmark(slot,part,pre.plan,benchmarks)
    if(r.ok===false){const d=diagnostics[slot];d.acceptedCount--;d.rejectedCount++;d.reasons[r.code]=(d.reasons[r.code]??0)+1;continue}
    coreEvidence[slot].set(part.id,r)
   }
   accepted[slot].push(part)
  }
 }
 return {...pre,candidates:accepted,diagnostics,coreEvidence,benchmarkPolicyVersion:BENCHMARK_POLICY_VERSION,benchmarkDatasetVersion:benchmarks.datasetVersion,benchmarkDatasetKind:benchmarks.kind}
}
/** Recheck selected canonical products, including budget alternatives; direct quote never calls this. */
export function assessBenchmarkPlanBuild(parts:SurveyBuild,plan:RecommendationPlan,benchmarks:BenchmarkCatalog){
 const parsed=parseRecommendationPlan(plan);if(parsed.ok===false)throw Error(parsed.errors.join('; '))
 const base=assessPlanBuild(parts,parsed.value),benchmarkIssues:ConstraintCheck[]=[]
 const coreEvidence:Partial<Record<BenchmarkSlot,Extract<CoreBenchmarkResult,{ok:true}>>>={}
 for(const slot of ['cpu','vga'] as const){const part=parts[slot];if(!part)continue
  if(checkPlanCandidate(slot,part,parsed.value).length)continue
  const r=checkCoreBenchmark(slot,part,parsed.value,benchmarks)
  if(r.ok===false)benchmarkIssues.push({slot,code:r.code,detail:r.detail});else coreEvidence[slot]=r
 }
 const status=benchmarkIssues.length?'fail':base.status
 return {...base,status,issues:[...base.issues,...benchmarkIssues],benchmarkIssues,coreEvidence,benchmarkPolicyVersion:BENCHMARK_POLICY_VERSION,benchmarkDatasetVersion:benchmarks.datasetVersion,benchmarkDatasetKind:benchmarks.kind,hardRequirementsSatisfied:status!=='fail',canConsiderForRecommendation:status!=='fail'}
}
export function assessBenchmarkBudgetAlternative(parts:SurveyBuild,original:RecommendationPlan,proposed:RecommendationPlan,benchmarks:BenchmarkCatalog){
 const base=assessBudgetAlternative(parts,original,proposed),alternativeCheck=assessBenchmarkPlanBuild(parts,proposed,benchmarks)
 return {...base,alternativeCheck,valid:base.valid&&alternativeCheck.status!=='fail'}
}
