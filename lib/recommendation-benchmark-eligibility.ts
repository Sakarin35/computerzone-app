/** New v2 path only. Legacy/direct quote and Firestore screening are not changed. */
import {readRecommendationEvidence} from './recommendation-spec-evidence'
import {resolveEffectiveSpecs} from './component-specs-schema'
import {BUILD_SLOTS,type BuildSlot} from './component-categories'
import {checkPlanCandidate,preparePlanRecommendation,assessPlanBuild,assessBudgetAlternative} from './recommendation-plan-constraints'
import {parseRecommendationPlan,type RecommendationPlan} from './recommendation-plan'
import {benchmarkScopeExclusion,identifyBenchmarkModel,type BenchmarkSlot,type ModelIdentity} from './benchmark-model-identity'
import {benchmarkPolicyForDataset,nonUlProfile,isLocalResearchDataset,NON_UL_POLICY_VERSION,BENCHMARK_POLICY_VERSION,type MetricPolicy} from './recommendation-benchmark-policy'
import type {BenchmarkCatalog,BenchmarkEvidence} from './benchmark-evidence-catalog'
import type {SurveyCandidate,SurveyBuild,ConstraintCheck} from './step5-survey-constraints'
export type CoreBenchmarkResult={ok:true;identity:ModelIdentity;policy:MetricPolicy;primary:BenchmarkEvidence|null;secondary:BenchmarkEvidence[]}|{ok:false;code:string;detail:string}
// Explicit offline-only profile; a reviewed/production dataset cannot opt into it.
export const BLENDER_PILOT_DATASET='blender-450-rendering-pilot-v1' as const
export const BLENDER_QUALITY_PILOT_DATASET='blender-450-rendering-quality-pilot-v1' as const
export function isBlenderPilot(catalog:Pick<BenchmarkCatalog,'kind'|'datasetVersion'>){return catalog.kind==='fixture'&&[BLENDER_PILOT_DATASET,BLENDER_QUALITY_PILOT_DATASET].some(v=>v===catalog.datasetVersion)}
export function isSupportOnly(plan:RecommendationPlan,slot:BenchmarkSlot,catalog:Pick<BenchmarkCatalog,'kind'|'datasetVersion'>){return (isLocalResearchDataset(catalog.datasetVersion)&&plan.purpose==='office'&&slot==='vga')||(isBlenderPilot(catalog)||!!nonUlProfile(catalog.datasetVersion))&&plan.purpose==='rendering'&&((plan.workload==='cpu-rendering'&&slot==='vga')||(plan.workload==='gpu-rendering'&&slot==='cpu'))}
export function pilotGpuRequired(plan:RecommendationPlan,catalog:Pick<BenchmarkCatalog,'kind'|'datasetVersion'>){return (isLocalResearchDataset(catalog.datasetVersion)&&(plan.purpose==='gaming'||plan.workload==='modeling'))||plan.purpose==='rendering'&&((isBlenderPilot(catalog)||!!nonUlProfile(catalog.datasetVersion))&&plan.workload==='gpu-rendering'||!!nonUlProfile(catalog.datasetVersion)&&plan.workload==='complex-scene')}
function policyVersion(catalog:BenchmarkCatalog){return isBlenderPilot(catalog)||isLocalResearchDataset(catalog.datasetVersion)?catalog.datasetVersion:nonUlProfile(catalog.datasetVersion)?NON_UL_POLICY_VERSION:BENCHMARK_POLICY_VERSION}
export function checkCoreBenchmark(slot:BenchmarkSlot,part:SurveyCandidate,plan:RecommendationPlan,catalog:BenchmarkCatalog):CoreBenchmarkResult{
 const excluded=benchmarkScopeExclusion(slot,part)
 if(excluded)return {ok:false,code:`benchmark-scope-${excluded}`,detail:'일반 데스크톱 자동 추천 연구 범위 외 제품'}
 const pilot=isBlenderPilot(catalog),identity=identifyBenchmarkModel(slot,part)
 if(identity.ok===false)return {ok:false,code:`benchmark-${identity.reason}`,detail:'정확한 CPU/GPU 모델 또는 변형을 확인할 수 없음'}
 if(pilot&&(plan.purpose!=='rendering'||!['cpu-rendering','gpu-rendering'].includes(plan.workload)))return {ok:false,code:'pilot-workload-unavailable',detail:'Blender 렌더링 전용 오프라인 검증'}
 const p:MetricPolicy=pilot?{primary:slot==='cpu'?'blender-cpu':'blender-gpu',secondary:[],basis:'task-specific'}:benchmarkPolicyForDataset(plan.purpose,plan.workload,slot,catalog.datasetVersion)
 if(isSupportOnly(plan,slot,catalog)){
  if(isLocalResearchDataset(catalog.datasetVersion)&&plan.purpose==='office')return {ok:true,identity:identity.identity,policy:p,primary:null,secondary:[]}
  const specs=resolveEffectiveSpecs(part)
  // Provisional pilot floors, not proof of application/driver/viewport support.
  const n=slot==='cpu'?specs.coreCount:specs.vramGb
  const quality=catalog.datasetVersion===BLENDER_QUALITY_PILOT_DATASET||!!nonUlProfile(catalog.datasetVersion)&&!isLocalResearchDataset(catalog.datasetVersion)
  const min=quality?8:slot==='cpu'?4:2
  if(typeof n!=='number'||!Number.isFinite(n)||n<min)return {ok:false,code:'pilot-support-minimum',detail:`렌더링 보조 부품 연구 기준 ${min}${slot==='cpu'?'코어':'GB VRAM'} 미충족 또는 미확인 (응용 프로그램 지원 보장 아님)`}
  return {ok:true,identity:identity.identity,policy:p,primary:null,secondary:[]}
 }
 if(!catalog.activeSeries[p.primary])return {ok:false,code:'benchmark-series-unavailable',detail:`목적별 필수 지표 ${p.primary}의 승인된 비교 데이터 없음`}
 const primary=catalog.lookup(identity.identity,p.primary)
 if(!primary)return {ok:false,code:'benchmark-primary-missing',detail:`${p.primary}: 해당 모델의 비교 가능한 측정 자료 없음`}
 const threads=slot==='cpu'&&isLocalResearchDataset(catalog.datasetVersion)?readRecommendationEvidence('cpu',part).evidence.threadCount.value:null
 if(slot==='cpu'&&isLocalResearchDataset(catalog.datasetVersion)&&threads!==primary.observation.expectedThreads)return {ok:false,code:'benchmark-cpu-threads-mismatch',detail:'카탈로그 CPU 스레드 수가 수집 시점 모델 근거와 다르거나 미확인'}
 return {ok:true,identity:identity.identity,policy:p,primary,secondary:p.secondary.flatMap(metric=>{const e=catalog.lookup(identity.identity,metric);return e&&(!(slot==='cpu'&&isLocalResearchDataset(catalog.datasetVersion))||e.observation.expectedThreads===threads)?[e]:[]})}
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
 return {...pre,candidates:accepted,diagnostics,coreEvidence,benchmarkPolicyVersion:policyVersion(benchmarks),benchmarkDatasetVersion:benchmarks.datasetVersion,benchmarkDatasetKind:benchmarks.kind}
}
/** Recheck selected canonical products, including budget alternatives; direct quote never calls this. */
export function assessBenchmarkPlanBuild(parts:SurveyBuild,plan:RecommendationPlan,benchmarks:BenchmarkCatalog){
 const parsed=parseRecommendationPlan(plan);if(parsed.ok===false)throw Error(parsed.errors.join('; '))
 const base=assessPlanBuild(parts,parsed.value),benchmarkIssues:ConstraintCheck[]=[]
 const coreEvidence:Partial<Record<BenchmarkSlot,Extract<CoreBenchmarkResult,{ok:true}>>>={}
 if(pilotGpuRequired(parsed.value,benchmarks)&&!parts.vga)benchmarkIssues.push({slot:'vga',code:'pilot-discrete-required',detail:'해당 작업 정책에는 외장 GPU가 필요합니다.'})
 for(const slot of ['cpu','vga'] as const){const part=parts[slot];if(!part)continue
  if(checkPlanCandidate(slot,part,parsed.value).length)continue
  const r=checkCoreBenchmark(slot,part,parsed.value,benchmarks)
  if(r.ok===false)benchmarkIssues.push({slot,code:r.code,detail:r.detail});else coreEvidence[slot]=r
 }
 const status=benchmarkIssues.length?'fail':base.status
 return {...base,status,issues:[...base.issues,...benchmarkIssues],benchmarkIssues,coreEvidence,benchmarkPolicyVersion:policyVersion(benchmarks),benchmarkDatasetVersion:benchmarks.datasetVersion,benchmarkDatasetKind:benchmarks.kind,hardRequirementsSatisfied:status!=='fail',canConsiderForRecommendation:status!=='fail'}
}
export function assessBenchmarkBudgetAlternative(parts:SurveyBuild,original:RecommendationPlan,proposed:RecommendationPlan,benchmarks:BenchmarkCatalog){
 const base=assessBudgetAlternative(parts,original,proposed),alternativeCheck=assessBenchmarkPlanBuild(parts,proposed,benchmarks)
 return {...base,alternativeCheck,valid:base.valid&&alternativeCheck.status!=='fail'}
}
