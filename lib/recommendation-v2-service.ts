/** Step 5-I-1/2: request validation, readiness, bounded selection and fresh canonical verification.
 * Production adapter is read-only and gated. No fixtures or reviewed evidence transfer by default. */
import {BUILD_SLOTS,type BuildSlot} from './component-categories'
import {parseRecommendationPlan,baseRequirementsFor,type RecommendationPlan} from './recommendation-plan'
import {allowsIntegratedGpu} from './recommendation-requirements'
import {parseBenchmarkDataset,createBenchmarkCatalog,type BenchmarkCatalog,type BenchmarkDataset} from './benchmark-evidence-catalog'
import {benchmarkPolicyForDataset,isLocalResearchDataset} from './recommendation-benchmark-policy'
import {selectRecommendationBuild,type SelectionTransport} from './recommendation-ai-selection'
import {searchRecommendationBudgetAlternative,type BuildCandidate,type BuildSearchOptions} from './recommendation-build-search'
import {assessBenchmarkPlanBuild,assessBenchmarkBudgetAlternative,isSupportOnly,pilotGpuRequired} from './recommendation-benchmark-eligibility'
import {calculateSystemPower} from './system-power'
import {assessSupportSelection} from './recommendation-support-policy'
import {projectRecommendationResult,projectBudgetAlternative,resultStatusMessage,type ResultView,type AlternativeView,type BuildView} from './recommendation-result-view'
import {checkedSnapshot,canonicalEvidenceKey,catalogFailureDetails,validDocumentId,type CatalogReader,type SelectedIds} from './recommendation-v2-catalog'
import type {SurveyBuild} from './step5-survey-constraints'
export const V2_SERVICE_VERSION='step5i-service-v1' as const
export const MAX_REQUEST_BYTES=8192
export type V2Meta={version:typeof V2_SERVICE_VERSION;datasetVersion:string;providerCalls:number;searchNodes:number;catalogCount:number}
export type CanonicalVerification={matched:number;expected:number;status:'pass'|'unverified';verifiedAt:string;purchaseReady:false}
export type HandoffRecord={ownerUid:string;kind:'selected'|'proposal';original:RecommendationPlan;effective:RecommendationPlan;candidate:BuildCandidate;build:BuildView;dataset:BenchmarkDataset}
export type HandoffResponse={kind:'handoff';stage:'approved'|'quote'|'replaced';ticket:string;originalPlan:RecommendationPlan;effectivePlan:RecommendationPlan;build:BuildView;canonical:CanonicalVerification;fixture:false}
export type ReplacementResponse={kind:'replacements';ticket:string;slot:BuildSlot;cap:number;scanned:number;checked:number;exhaustive:boolean;options:{choice:string;build:BuildView}[];fixture:false}
export type V2Response=
 | {kind:'empty';status:string;message:string;meta:V2Meta}
 | {kind:'selected';view:Extract<ResultView,{kind:'selected'}>;canonical:CanonicalVerification;meta:V2Meta;ticket?:string}
 | {kind:'proposal';view:Extract<AlternativeView,{kind:'proposal'}>;canonical:CanonicalVerification;meta:V2Meta;ticket?:string}
 | HandoffResponse
 | ReplacementResponse
 | {kind:'error';code:string;message:string}
export type V2HttpResult={status:number;body:V2Response}
export type V2Dependencies={loadDataset:()=>unknown;openReader:()=>Promise<CatalogReader>;transport?:SelectionTransport;searchStrategy?:BuildSearchOptions['strategy'];allowReviewedEvidenceTransfer?:boolean;issueTicket?:(record:HandoffRecord)=>Promise<string>;handleAction?:(body:unknown)=>Promise<V2HttpResult>}
/** Only server adapters can raise these sanitized access errors. */
export class V2AccessError extends Error{constructor(public readonly code:'disabled'|'unauthenticated'|'forbidden'|'busy'){super(code)}}
const error=(status:number,code:string,message:string):V2HttpResult=>({status,body:{kind:'error',code,message}})
const accessErrors={disabled:[503,'신규 추천의 운영 조회가 아직 활성화되지 않았습니다.'],unauthenticated:[401,'로그인 후 다시 시도해 주세요.'],forbidden:[403,'신규 추천 시험 권한이 없습니다.'],busy:[429,'다른 추천 요청이 처리 중입니다. 잠시 후 다시 요청해 주세요.']} as const
export function v2AccessFailure(e:unknown):V2HttpResult{
 if(e instanceof V2AccessError){const [status,message]=accessErrors[e.code];return error(status,e.code,message)}
 if(catalogFailureDetails(e).reason==='quota-or-resource-exhausted')return error(503,'catalog-quota','Firestore 조회 할당량이 부족합니다. 반복 추천 대신 사용량 초기화 후 다시 시도해 주세요.')
 return error(503,'catalog-unavailable','상품 원본 조회 또는 검증을 완료하지 못했습니다. 부분 결과를 사용하지 않습니다.')
}
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
export function parseV2Request(body:unknown){
 if(!obj(body)||Object.keys(body).length!==1||!Object.prototype.hasOwnProperty.call(body,'plan'))return {ok:false as const}
 return parseRecommendationPlan(body.plan)
}
/** The fixed dataset is validated before any Firestore/auth/provider work. */
function readiness(dataset:ReturnType<typeof parseBenchmarkDataset>,p:RecommendationPlan){
 const has=(slot:'cpu'|'vga')=>{if(isSupportOnly(p,slot,dataset))return true;const id=dataset.activeSeries[benchmarkPolicyForDataset(p.purpose,p.workload,slot,dataset.datasetVersion).primary];return !!id&&dataset.observations.some(o=>o.seriesId===id)}
 return has('cpu')&&((allowsIntegratedGpu(baseRequirementsFor(p))&&!pilotGpuRequired(p,dataset))||has('vga'))
}
export async function reverifyCanonical(candidate:BuildCandidate,plan:RecommendationPlan,benchmarks:BenchmarkCatalog,reader:CatalogReader,original?:RecommendationPlan):Promise<CanonicalVerification|null>{
 const required=BUILD_SLOTS.filter(s=>candidate.branch==='discrete'||s!=='vga'),ids:SelectedIds={}
 if(Object.keys(candidate.parts).length!==required.length||Object.keys(candidate.ids).length!==required.length)return null
 for(const s of required){const p=candidate.parts[s];if(!p||!validDocumentId(p.id)||candidate.ids[s]!==p.id)return null;ids[s]=p.id}
 const fresh:SurveyBuild=await reader.readSelected({...ids})
 if(!obj(fresh)||Object.keys(fresh).length!==required.length)return null
 for(const s of required){const p=fresh[s];if(!p||canonicalEvidenceKey(p)!==canonicalEvidenceKey(candidate.parts[s]))return null}
 const assessment=assessBenchmarkPlanBuild(fresh,plan,benchmarks)
 const power=calculateSystemPower(fresh,{graphicsMode:candidate.branch}),support=assessSupportSelection(fresh,candidate.branch,power)
 if(assessment.status==='fail'||!assessment.budget?.withinBudget||assessment.budget.spent!==candidate.cost.total||!support.canSelect)return null
 if(original&&!assessBenchmarkBudgetAlternative(fresh,original,plan,benchmarks).valid)return null
 return {matched:required.length,expected:required.length,status:assessment.status==='unverified'||candidate.unknownCheckIds.length>0?'unverified':'pass',verifiedAt:new Date().toISOString(),purchaseReady:false}
}
/** H's preview projector intentionally includes evidence text. Live response removes ALL benchmark-derived text and scores until display rights are approved. */
function safeSelected(result:Extract<ResultView,{kind:'selected'}>,reasonIds:readonly string[],local=false,candidate?:BuildCandidate){
 if(local)return {...result,componentReasons:result.componentReasons.map(r=>r.benchmark?{...r,reason:`${r.reason} ${r.benchmark.publisher} · ${r.benchmark.score?.toLocaleString('ko-KR')} ${r.benchmark.unit}${r.benchmark.unit==='milliseconds'?' (낮을수록 우수)':''}. 표본 ${candidate?.assessment.coreEvidence[r.slot==='cpu'?'cpu':'vga']?.primary?.observation.sampleCount??'미확인'}건. 출처: ${candidate?.assessment.coreEvidence[r.slot==='cpu'?'cpu':'vga']?.primary?.observation.sourceUrl??r.benchmark.publisher}. ${r.benchmark.metric.startsWith('puget-')||r.benchmark.metric.startsWith('ob-')?'공개 시스템의 모델별 집계 대리지표이며 다른 부품/환경의 영향이 포함됩니다.':'Blender 렌더링 대표값; GPU는 표준 사양 기반 조건부 매핑입니다.'}`,benchmark:null}:r),limitations:[...result.limitations,'비공개 연구 시험: 실측 시스템 성능이나 실제 게임 FPS가 아닙니다. 칩셋·BIOS 지원, 실제 전력 공급·냉각 성능과 미확인 호환성을 별도로 확인해야 합니다. 외부 AI 전송은 하지 않습니다.',...(result.componentReasons.some(r=>r.benchmark?.metric.startsWith('puget-premiere-'))?['영상 편집 성능은 Premiere Pro 자료 기준이며 After Effects 및 DaVinci Resolve 실측값은 아직 적용하지 않습니다.']:[])]}
 return {...result,reasons:result.reasons.filter((_,i)=>!['cpu-performance','gpu-performance'].includes(reasonIds[i])),componentReasons:result.componentReasons.map(r=>r.benchmark?{...r,benchmark:null,reason:'용도별 필수 비교 자료를 적용했습니다. 상세 성능 근거는 공개 권한 검토 후 제공됩니다.'}:r),limitations:result.limitations.map(l=>l.startsWith('스냅샷 기반')?'서버에서 선택 상품의 원본을 재대조했습니다. 이후 판매가 및 규격은 달라질 수 있습니다.':l)}
}
export async function runRecommendationV2(body:unknown,deps:V2Dependencies):Promise<V2HttpResult>{
 const parsed=parseV2Request(body);if(parsed.ok===false)return error(400,'invalid-plan','유효한 v2 설문만 제출할 수 있습니다.')
 const plan=parsed.value
 if(plan.gamingTargetFps!==undefined)return error(400,'invalid-plan','목표 FPS 설문은 통합 추천 연구 모드에서만 지원합니다.')
 let dataset:ReturnType<typeof parseBenchmarkDataset>,benchmarks:BenchmarkCatalog
 try{dataset=parseBenchmarkDataset(deps.loadDataset());benchmarks=createBenchmarkCatalog(dataset)}catch{return error(503,'invalid-dataset','성능 자료를 검증하지 못했습니다.')}
 const meta:V2Meta={version:V2_SERVICE_VERSION,datasetVersion:benchmarks.datasetVersion,providerCalls:0,searchNodes:0,catalogCount:0}
 const empty=(status:string,message=resultStatusMessage(status)):V2HttpResult=>({status:200,body:{kind:'empty',status,message,meta}})
 if(!readiness(dataset,plan))return empty('benchmark-not-ready','용도별 필수 성능 자료를 준비 중입니다. 예산 부족이나 조립 불가를 의미하지 않습니다.')
 try{
  const reader=await deps.openReader(),catalog=checkedSnapshot(await reader.readCatalog())
  meta.catalogCount=BUILD_SLOTS.reduce((n,s)=>n+catalog[s].length,0)
  const local=isLocalResearchDataset(dataset.datasetVersion)
  const result=await selectRecommendationBuild(catalog,plan,benchmarks,{transport:local?undefined:deps.transport,strategy:deps.searchStrategy,allowReviewedEvidenceTransfer:deps.allowReviewedEvidenceTransfer===true})
  if(result.ok===false)return error(503,'selection-invalid','추천 입력 또는 내부 결과 검증 실패')
  meta.providerCalls=result.providerCalls;meta.searchNodes=result.search.search.nodes
  if(result.status==='selected'&&result.selection){
   const canonical=await reverifyCanonical(result.selection.candidate,plan,benchmarks,reader)
   if(!canonical)return error(409,'catalog-changed','선정 상품의 현재 원본이 달라졌거나 검증에 실패했습니다. 다시 추천해 주세요.')
   const view=projectRecommendationResult(result,{allowScoreDisplay:local})
   if(view.kind!=='selected'||view.fixture)throw Error('invalid projection')
   const ticket=deps.issueTicket&&reader.ownerUid?await deps.issueTicket({ownerUid:reader.ownerUid,kind:'selected',original:plan,effective:plan,candidate:result.selection.candidate,build:view.build,dataset}):undefined
   return {status:200,body:{kind:'selected',view:safeSelected(view,result.selection.reasonIds,local,result.selection.candidate),canonical,meta,...(ticket?{ticket}:{})}}
  }
  // A missing eligible pool can include price caps. Same-total redistribution is safe to explore
  // only after the normal search is not limited. No automatic total-budget increase is enabled.
  if(result.search.search.limited||!result.search.search.exhaustive)return empty(result.status)
  if(plan.allocation.mode!=='custom')return empty(result.status)
  if(!['no-feasible-in-eligible-snapshot','missing-eligible-pool'].includes(result.status))return empty(result.status)
  const alternative=searchRecommendationBudgetAlternative(catalog,plan,benchmarks,{strategy:deps.searchStrategy})
  if(alternative.ok===false)throw Error('invalid alternative')
  meta.searchNodes+=alternative.normal.search.nodes+('attempts'in alternative?(alternative.attempts??[]).reduce((n,a)=>n+a.nodes,0):0)
  if(alternative.status!=='proposal-found'||!alternative.proposal)return empty(alternative.status)
  const p=alternative.proposal
  if(p.proposed.maxBudget!==plan.maxBudget)throw Error('increase not allowed')
  const canonical=await reverifyCanonical(p.candidate,p.proposed,benchmarks,reader,plan)
  if(!canonical)return error(409,'catalog-changed','대안 상품의 현재 원본이 달라졌거나 검증에 실패했습니다. 다시 추천해 주세요.')
  const view=projectBudgetAlternative(alternative)
  if(view.kind!=='proposal'||view.fixture)throw Error('invalid alternative projection')
  const ticket=deps.issueTicket&&reader.ownerUid?await deps.issueTicket({ownerUid:reader.ownerUid,kind:'proposal',original:plan,effective:p.proposed,candidate:p.candidate,build:view.build,dataset}):undefined
  return {status:200,body:{kind:'proposal',view,canonical,meta,...(ticket?{ticket}:{})}}
 }catch(e){return v2AccessFailure(e)}
}
/** Read a bounded UTF-8 JSON body; Content-Length is not trusted as the sole limit. */
export async function handleV2Request(request:Request,deps:V2Dependencies):Promise<V2HttpResult>{
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return error(415,'unsupported-content-type','JSON 요청이 필요합니다.')
 if(!request.body)return error(400,'invalid-json','요청 본문이 없습니다.')
 const reader=request.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let size=0,text=''
 try{
  while(true){const r=await reader.read();if(r.done)break;size+=r.value.byteLength;if(size>MAX_REQUEST_BYTES){await reader.cancel();return error(413,'body-too-large','요청 크기 제한을 초과했습니다.')}text+=decoder.decode(r.value,{stream:true})}
  text+=decoder.decode()
 }catch{return error(400,'invalid-json','요청 본문을 읽을 수 없습니다.')}finally{reader.releaseLock()}
 let body:unknown;try{body=JSON.parse(text)}catch{return error(400,'invalid-json','올바른 JSON이 필요합니다.')}
 if(obj(body)&&Object.prototype.hasOwnProperty.call(body,'action')&&deps.handleAction)return deps.handleAction(body)
 return runRecommendationV2(body,deps)
}
