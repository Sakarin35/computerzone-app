/** E1/E2 private read-only API. No external selection transport, writes, or legacy handoff. */
import {BUILD_SLOTS,type BuildSlot} from './component-categories'
import {checkedSnapshot,canonicalEvidenceKey,validDocumentId,type CatalogReader,type CatalogSnapshot,type SelectedIds} from './recommendation-v2-catalog'
import {parseV2Request,v2AccessFailure,MAX_REQUEST_BYTES} from './recommendation-v2-service'
import {productionBenchmarkDataset} from './benchmark-production-rights'
import {isLocalResearchDataset} from './recommendation-benchmark-policy'
import {searchSystemPortfolio,systemReady} from './recommendation-system-search'
import {overlayCatalog,qualityOverlay} from './recommendation-quality-overlay'
import {projectRamPurchase,ramSpeedReference} from './recommendation-ram-configuration'
import {assessBenchmarkPlanBuild} from './recommendation-benchmark-eligibility'
import {calculateSystemPower} from './system-power'
import {assessSupportSelection} from './recommendation-support-policy'
import {createSupportQualityChecker} from './recommendation-support-quality'
import {buildView,resultStatusMessage} from './recommendation-result-view'
import {utilityCore,rankSystemCandidates} from './recommendation-system-utility'
import {systemCalibration,retentionReasons} from './recommendation-system-calibration'
import type {BuildCandidate,BuildSearchOptions} from './recommendation-build-search'
import type {BenchmarkCatalog} from './benchmark-evidence-catalog'
import type {RecommendationPlan} from './recommendation-plan'
import {validSystemTicket,retainSources,originalReferences,searchSystemReplacements,unchangedOtherSlots,type SystemTicketStore} from './recommendation-system-replacement'
import {createBenchmarkCatalog} from './benchmark-evidence-catalog'
import type {SurveyBuild} from './step5-survey-constraints'
type Ranked=ReturnType<typeof rankSystemCandidates>[number]
export type SystemApiDependencies={loadDataset:()=>unknown;openReader:()=>Promise<CatalogReader>;searchOptions?:BuildSearchOptions;tickets?:SystemTicketStore;joinRecommendation?:(body:unknown,run:()=>ReturnType<typeof runSystemRecommendation>)=>ReturnType<typeof runSystemRecommendation>}
const fail=(status:number,code:string,message:string)=>({status,body:{kind:'error' as const,code,message}})
const same=(a:unknown,b:unknown)=>canonicalEvidenceKey(a)===canonicalEvidenceKey(b)
/** Compare actual source documents before reconstructing synthetic memory configuration. */
export async function verifySystemSelection(c:BuildCandidate,plan:RecommendationPlan,benchmarks:BenchmarkCatalog,raw:CatalogSnapshot,reader:CatalogReader){
 const required=BUILD_SLOTS.filter(s=>c.branch==='discrete'||s!=='vga'),ids:SelectedIds={}
 if(Object.keys(c.parts).length!==required.length||Object.keys(c.ids).length!==required.length)return false
 for(const s of required){const p=c.parts[s];if(!p||c.ids[s]!==p.id)return false;const id=s==='memory'?p.ramPurchase?.sourceId:p.id;if(!validDocumentId(id))return false;ids[s]=id}
 const fresh=await reader.readSelected(ids),rebuilt:SurveyBuild={}
 if(Object.keys(fresh).length!==required.length)return false
 for(const s of required){const p=fresh[s],source=raw[s].find(p=>p.id===ids[s]);if(!p||!source||!same(p,source))return false
  const enriched=qualityOverlay(s,p).part;if(!enriched)return false
  const next=s==='memory'?projectRamPurchase(enriched,c.parts.memory!.ramPurchase!.quantity,c.parts.memory!.id):enriched
  if(!next||!same(next,c.parts[s]))return false;rebuilt[s]=next
 }
 const assessment=assessBenchmarkPlanBuild(rebuilt,plan,benchmarks),power=calculateSystemPower(rebuilt,{graphicsMode:c.branch}),support=assessSupportSelection(rebuilt,c.branch,power)
 return assessment.status!=='fail'&&assessment.budget?.withinBudget===true&&assessment.budget.spent===c.cost.total&&support.canSelect&&!createSupportQualityChecker()(rebuilt,c.branch,true).some(x=>x.status==='reject')
}
function project(rank:Ranked,plan:RecommendationPlan,benchmarks:BenchmarkCatalog){
 const c=rank.candidate,ram=c.parts.memory!.ramPurchase!,{sourceId,...purchase}=ram
 const view=buildView(c,plan)
 const parts=view.parts.map(p=>({...p,quantity:p.slot==='memory'?ram.quantity:1,unitPrice:p.slot==='memory'?ram.unitPrice:p.price}))
 const evidence=(['cpu','vga'] as const).flatMap(slot=>{const e=utilityCore(c,slot,benchmarks,plan);return e?[{slot,modelKey:e.modelKey,seriesId:e.series.id,metric:e.series.metric,publisher:e.series.publisher,score:e.observation.score,unit:e.series.unit,sampleCount:e.observation.sampleCount,sourceUrl:e.observation.sourceUrl,supportProxy:!c.assessment.coreEvidence[slot]?.primary}]:[]})
 return {build:{...view,parts,purchaseReady:false as const},ram:{...purchase,speed:ramSpeedReference(c.parts.memory!,c.parts.cpu!,c.parts.mb!)},ssd:rank.ssd,coreEvidence:evidence,utility:rank.utility,utilityDimensions:rank.values,coreRatios:rank.ratios,supportQuality:createSupportQualityChecker()(c.parts,c.branch,true)}
}
export async function runSystemRecommendation(body:unknown,deps:SystemApiDependencies){
 const parsed=parseV2Request(body);if(!parsed.ok)return fail(400,'invalid-plan','유효한 v2 설문만 제출할 수 있습니다.')
 const plan=parsed.value
 let dataset:ReturnType<typeof productionBenchmarkDataset>
 try{dataset=productionBenchmarkDataset(deps.loadDataset(),{allowLocalResearch:true});if(!isLocalResearchDataset(dataset.datasetVersion)||dataset.kind!=='reviewed')throw Error('research only')}catch{return fail(503,'invalid-dataset','비공개 연구 성능 자료를 검증하지 못했습니다.')}
 const meta={policyVersion:systemCalibration(plan).version,datasetVersion:dataset.datasetVersion,providerCalls:0,searchNodes:0,profileRuns:0,searchLimited:false,catalogCount:0,heldListings:0,addedValues:0,selectedReads:0}
 const empty=(status:string,message=resultStatusMessage(status))=>({status:200,body:{kind:'empty' as const,status,message,meta}})
 if(!systemReady(dataset,plan))return empty('benchmark-not-ready','용도별 필수 성능 자료를 준비 중입니다. 예산 부족이나 조립 불가를 의미하지 않습니다.')
 try{
  const reader=await deps.openReader(),raw=checkedSnapshot(await reader.readCatalog()),overlay=overlayCatalog(raw)
  meta.catalogCount=BUILD_SLOTS.reduce((n,s)=>n+raw[s].length,0);meta.heldListings=overlay.excluded;meta.addedValues=overlay.added
  const r=searchSystemPortfolio(overlay.catalog,dataset,plan,{calibrated:true,searchOptions:deps.searchOptions})
  meta.searchNodes=r.attempts.reduce((n,a)=>n+a.nodes,0);meta.profileRuns=r.attempts.filter(a=>a.status!=='empty-profile').length;meta.searchLimited=r.attempts.some(a=>a.limited)
  if(!r.choice.base)return empty(r.status)
  const baseline=r.baselineRank,base=r.choice.base,improved=r.choice.improved
  if(!baseline||retentionReasons(base,baseline,plan).length||improved&&retentionReasons(improved,baseline,plan).length)throw Error('calibration invariant')
  // Recheck baseline and both returned builds; deduplicate identical configurations.
  const checked=new Set<string>()
  for(const rank of [baseline,base,improved]){if(!rank)continue;const key=JSON.stringify(rank.candidate.ids);if(checked.has(key))continue;checked.add(key);meta.selectedReads++;if(!await verifySystemSelection(rank.candidate,plan,r.benchmarks,raw,reader))return fail(409,'catalog-changed','선정 상품의 가격 또는 원본 규격이 변경됐습니다. 다시 추천해 주세요.')}
  const refs=originalReferences(r.ranked,plan,r.benchmarks),issue=(current:Ranked)=>deps.tickets&&reader.ownerUid?deps.tickets.issue({uid:reader.ownerUid,datasetVersion:dataset.datasetVersion,policyVersion:systemCalibration(plan).version,plan,baseline,current,raw:retainSources(raw,baseline.candidate,current.candidate),refs}):null
  const tickets=deps.tickets&&reader.ownerUid?{base:issue(base)!,improved:improved?issue(improved):null}:undefined
  return {status:200,body:{kind:'system-selected' as const,plan,...(tickets?{tickets}:{}),base:project(base,plan,r.benchmarks),improved:improved?project(improved,plan,r.benchmarks):null,meta,calibration:systemCalibration(plan),verifiedAt:new Date().toISOString(),purchaseReady:false as const,limitations:[...(plan.gamingTargetFps===undefined?[]:[`목표 ${plan.gamingTargetFps} FPS는 선호 조건입니다. 실제 게임별 해상도·설정별 평균 FPS 및 1% low 자료가 없어 달성 여부는 미확인입니다. 남은 예산은 무조건 소진하지 않으며, 검증 가능한 후보 내에서 평가합니다.`]),'비공개 연구용 · 외부 AI 전송 없음 · 견적 저장/구매 인계 미연결','선택된 상품만 원본 재대조했습니다. 전체 시장의 최신성, 재고, 실제 조립 및 성능은 보장하지 않습니다.','통합 점수는 연구 정책 점수이며 실제 FPS 또는 작업 성능이 아닙니다. CPU/GPU 자료는 동일 벤치마크 시리즈의 집계 대리지표입니다.','메인보드 전력·BIOS·SSD 연결·쿨러 실측 등 미확인 항목은 별도 확인이 필요합니다.']}}
 }catch(e){return v2AccessFailure(e)}
}
export async function handleSystemRequest(request:Request,deps:SystemApiDependencies){
 if(request.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return fail(415,'unsupported-content-type','JSON 요청이 필요합니다.')
 if(!request.body)return fail(400,'invalid-json','요청 본문이 없습니다.')
 const reader=request.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let size=0,text=''
 try{while(true){const r=await reader.read();if(r.done)break;size+=r.value.byteLength;if(size>MAX_REQUEST_BYTES){await reader.cancel();return fail(413,'body-too-large','요청 크기 제한을 초과했습니다.')}text+=decoder.decode(r.value,{stream:true})}text+=decoder.decode()}catch{return fail(400,'invalid-json','요청 본문을 읽을 수 없습니다.')}finally{reader.releaseLock()}
 let body:unknown;try{body=JSON.parse(text)}catch{return fail(400,'invalid-json','올바른 JSON이 필요합니다.')}
 if(body&&typeof body==='object'&&'action' in body&&(body.action==='replace-list'||body.action==='replace-apply'))return runSystemReplacement(body,deps)
 const run=()=>runSystemRecommendation(body,deps)
 return deps.joinRecommendation?deps.joinRecommendation(body,run):run()
}

/** Both proposal and explicit application recheck baseline and current, then the entire option. */
export async function runSystemReplacement(input:unknown,deps:SystemApiDependencies){
 const b=input as Record<string,unknown>,list=b?.action==='replace-list',apply=b?.action==='replace-apply'
 if(!b||typeof b!=='object'||Array.isArray(b)||(!list&&!apply)||Object.keys(b).length!==3||!validSystemTicket(b.ticket)||list&&!BUILD_SLOTS.includes(b.slot as BuildSlot)||apply&&!validSystemTicket(b.option))return fail(400,'invalid-replacement','유효한 교체 요청이 필요합니다.')
 if(!deps.tickets)return fail(503,'disabled','교체 기능이 활성화되지 않았습니다.')
 const changed=()=>fail(409,'catalog-changed','상품 또는 견적 확인 상태가 변경됐습니다. 다시 추천해 주세요.')
 try{
  const dataset=productionBenchmarkDataset(deps.loadDataset(),{allowLocalResearch:true});if(!isLocalResearchDataset(dataset.datasetVersion)||dataset.kind!=='reviewed')return fail(503,'invalid-dataset','연구 자료를 검증하지 못했습니다.')
  const benchmarks=createBenchmarkCatalog(dataset),reader=await deps.openReader(),uid=reader.ownerUid
  if(!uid)return fail(403,'forbidden','인증된 연구 사용자만 교체할 수 있습니다.')
  const state=deps.tickets.get(b.ticket,uid)
  if(!state||state.parent||state.datasetVersion!==dataset.datasetVersion||state.policyVersion!==systemCalibration(state.plan).version)return fail(409,'expired-ticket','견적 확인 시간이 만료됐습니다. 다시 추천해 주세요.')
  // Fresh checks are required even on a cache hit. Invalidate the shared catalog on any changed selection,
  // including approval requests that have not opened a search snapshot in this reader.
  const changedAndInvalidate=async()=>{await reader.invalidateCatalog?.();return changed()}
  const verify=async(rank:Ranked,raw:CatalogSnapshot)=>verifySystemSelection(rank.candidate,state.plan,benchmarks,raw,reader)
  if(!await verify(state.baseline,state.raw)||!await verify(state.current,state.raw))return changedAndInvalidate()
  if(apply){
   const option=deps.tickets.get(b.option as string,uid)
   if(!option||option.parent!==b.ticket||!option.slot||!unchangedOtherSlots(state.current.candidate,option.current.candidate,option.slot)||retentionReasons(option.current,state.baseline,state.plan).length)return fail(409,'invalid-option','교체 후보가 만료되었거나 현재 견적과 일치하지 않습니다.')
   if(!await verify(option.current,option.raw))return changedAndInvalidate()
   const ticket=deps.tickets.issue({...option,parent:undefined,slot:undefined})
   return {status:200,body:{kind:'replacement-applied' as const,ticket,slot:option.slot,result:project(option.current,state.plan,benchmarks),verifiedAt:new Date().toISOString()}}
  }
  const slot=b.slot as BuildSlot;if(!state.current.candidate.parts[slot])return fail(400,'invalid-slot','현재 견적에 포함된 부품만 교체할 수 있습니다.')
  const rows=reader.readSlot?await reader.readSlot(slot):(await reader.readCatalog())[slot]
  const pool=checkedSnapshot({...Object.fromEntries(BUILD_SLOTS.map(s=>[s,[]])),[slot]:rows} as CatalogSnapshot),overlay=overlayCatalog(pool)
  // Validate target slot and merge only canonical records; never replace locked evidence silently.
  const raw={...state.raw,[slot]:pool[slot]}
  for(const p of state.raw[slot]){const fresh=pool[slot].find(x=>x.id===p.id);if(!fresh||!same(p,fresh))return changedAndInvalidate()}
  const options=[]
  for(const rank of searchSystemReplacements(state,slot,overlay.catalog[slot],benchmarks)){
   if(!await verify(rank,raw))return changedAndInvalidate()
   const ticket=deps.tickets.issue({...state,current:rank,raw:retainSources(raw,state.baseline.candidate,rank.candidate),parent:b.ticket,slot})
   options.push({ticket,result:project(rank,state.plan,benchmarks)})
  }
  return {status:200,body:{kind:'replacement-options' as const,slot,options}}
 }catch(e){return v2AccessFailure(e)}
}
