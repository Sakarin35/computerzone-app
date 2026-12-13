/** Step 5-E-5: deterministic bounded full-build search on a canonical snapshot.
 * No Firestore, external scores, LLM or UI. Never treat search limits as infeasibility.
 * 5-G support policies run before a candidate is retained. */
import {BUILD_SLOTS,type BuildSlot} from './component-categories'
import {createCandidateSearch,type GraphicsBranch} from './recommendation-candidate-search'
import {assessBenchmarkPlanBuild,assessBenchmarkBudgetAlternative,type CoreBenchmarkResult} from './recommendation-benchmark-eligibility'
import {compareCorePrimary,type BenchmarkCatalog} from './benchmark-evidence-catalog'
import {BUDGET_GROUPS,SLOT_GROUP,calculateCorePool,type GroupBudget} from './recommendation-budget'
import {baseRequirementsFor,parseRecommendationPlan,planPolicy,type RecommendationPlan} from './recommendation-plan'
import {engineeringOptionsFor} from './recommendation-requirements'
import {checkEngineeringCompatibility} from './engineering-compatibility'
import {calculateSystemPower,readCpuPower,readGpuPower,readPsuRating,POWER_POLICY} from './system-power'
import {numericEvidence} from './recommendation-spec-evidence'
import {assessSupportSelection,assessCoolingSelection,readPsuEfficiencyGrade} from './recommendation-support-policy'
import {createSupportQualityChecker} from './recommendation-support-quality'
import {isLocalResearchDataset} from './recommendation-benchmark-policy'
import type {SurveyCandidate,SurveyBuild} from './step5-survey-constraints'
export const BUILD_SEARCH_VERSION='step5e-build-search-v1' as const
export const INDEXED_BUILD_SEARCH_VERSION='step7b4ab-indexed-v4' as const
export const BUILD_SEARCH_DEFAULTS={maxNodes:30000,maxNodesPerModelPair:3000,maxResults:5} as const
export type BuildSearchOptions={allowFixture?:boolean;maxNodes?:number;maxNodesPerModelPair?:number;maxResults?:number;strategy?:'legacy'|'indexed';maxIndexChecks?:number;supportQuality?:boolean;minimumCoreWindow?:3|5|7|12}
type CoreEvidence=Extract<CoreBenchmarkResult,{ok:true}>
type Entry={part:SurveyCandidate;evidence:CoreEvidence|null}
type CoreGroup={key:string;items:Entry[];evidence:CoreEvidence}
type Pools=Record<BuildSlot,Entry[]>
const INDEXED_SUPPORT=['mb','power','case','cooler','memory','ssd'] as const satisfies readonly BuildSlot[]
// Explicit pair dependencies of the existing engineering checker. Unknowns survive;
// the full checker still runs on surviving partial and complete builds.
const DEPENDENCIES:Partial<Record<BuildSlot,readonly BuildSlot[]>>={power:['vga','case'],mb:['cpu','case','memory','ssd'],case:['mb','vga','power','cooler'],cooler:['cpu','case'],memory:['mb'],ssd:['mb']}
const SUPPORT=['mb','case','memory','ssd','cooler','power'] as const satisfies readonly BuildSlot[]
const zero=():GroupBudget=>({cpu:0,gpu:0,ram:0,ssd:0,others:0})
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0
const copy=<T>(v:T):T=>structuredClone(v)
const sum=(a:number,b:number)=>{const n=a+b;if(!Number.isSafeInteger(n))throw Error('unsafe build cost');return n}
const validLimit=(n:number,max:number)=>Number.isSafeInteger(n)&&n>=1&&n<=max
function groups(entries:Entry[]):CoreGroup[]{
 const out=new Map<string,CoreGroup>()
 for(const e of entries){if(!e.evidence)throw Error('core benchmark invariant');const key=e.evidence.identity.key;let g=out.get(key);if(!g){g={key,items:[],evidence:e.evidence};out.set(key,g)}g.items.push(e)}
 return [...out.values()]
}
function compareCore(a:CoreEvidence,b:CoreEvidence){const n=compareCorePrimary(a.primary,b.primary);if(n===null)throw Error('incomparable build evidence');return n}
function idKey(parts:SurveyBuild){return JSON.stringify(BUILD_SLOTS.map(s=>parts[s]?.id??null))}
type Assessment=ReturnType<typeof assessBenchmarkPlanBuild>
type Power=ReturnType<typeof calculateSystemPower>
export type BuildCandidate={
 branch:GraphicsBranch;modelKeys:{cpu:string;vga:string|null};parts:SurveyBuild;ids:Partial<Record<BuildSlot,string>>;
 cost:{total:number;support:number;cpuPlatform:number;bySlot:Partial<Record<BuildSlot,number>>;budget:NonNullable<Assessment['budget']>;corePool:ReturnType<typeof calculateCorePool>};
 assessment:Assessment;power:Power;unknownCheckIds:string[];pairMinimumCostProven:boolean;
 supportPolicy:ReturnType<typeof assessSupportSelection>;
 // No system benchmark, FPS, measured cooling or independent certification claim.
 productionReady:false;pendingPolicies:readonly ['canonical-server-reverification'];
}
export function makeVerifiedBuildCandidate(parts:SurveyBuild,branch:GraphicsBranch,assessment:Assessment,power:Power,supportPolicy:ReturnType<typeof assessSupportSelection>,plan:RecommendationPlan,cpuPoolSeedPercent=planPolicy(plan).preset.cpuPoolSeedPercent):BuildCandidate{
  if(!assessment.budget||!assessment.coreEvidence.cpu||(branch==='discrete'&&!assessment.coreEvidence.vga))throw Error('full build invariant')
  const bySlot=Object.fromEntries(BUILD_SLOTS.flatMap(slot=>parts[slot]?[[slot,parts[slot]!.price]]:[])) as Partial<Record<BuildSlot,number>>
  const ids=Object.fromEntries(BUILD_SLOTS.flatMap(slot=>parts[slot]?[[slot,parts[slot]!.id]]:[])) as Partial<Record<BuildSlot,string>>
  const total=assessment.budget.spent,support=total-(bySlot.cpu??0)-(bySlot.vga??0)
  const cpuPlatform=(bySlot.cpu??0)+(bySlot.mb??0)+(bySlot.memory??0)+(bySlot.cooler??0)
  return {branch,modelKeys:{cpu:assessment.coreEvidence.cpu.identity.key,vga:assessment.coreEvidence.vga?.identity.key??null},parts:copy(parts),ids,cost:{total,support,cpuPlatform,bySlot,budget:assessment.budget,corePool:calculateCorePool(plan.maxBudget,support,cpuPoolSeedPercent,branch==='integrated')},assessment,power,supportPolicy,unknownCheckIds:[...assessment.base.compatibility.checks.filter(c=>c.status==='unverified').map(c=>c.id),...(assessment.base.extraUnverified.length?['integrated-display-and-workload']:[]),...supportPolicy.unknownCheckIds],pairMinimumCostProven:false,productionReady:false,pendingPolicies:['canonical-server-reverification']}
 }
type PairResult={candidate:BuildCandidate|null;limited:boolean;nodes:number}
type BranchReport={branch:GraphicsBranch;missingSlots:BuildSlot[];psuBeforeGradeFilter:number;psuAfterGradeFilter:number;modelCounts:{cpu:number;vga:number};affordableModelCounts:{cpu:number;vga:number};rounds:{window:number|'all';newPairs:number;foundPairs:number}[];attemptedPairs:number;limitedPairs:number;possiblePairs:number;exhaustive:boolean;nodes:number;initialCostLowerBound:number|null;lowerBoundByGroup:GroupBudget|null}
function compareBuild(a:BuildCandidate,b:BuildCandidate,first:'cpu'|'vga',branchOrder:GraphicsBranch[]){
 if(a.branch!==b.branch)return branchOrder.indexOf(a.branch)-branchOrder.indexOf(b.branch)
 const slots=first==='cpu'?['cpu','vga'] as const:['vga','cpu'] as const
 for(const s of slots){const x=a.assessment.coreEvidence[s],y=b.assessment.coreEvidence[s];if(x&&y){const v=compareCore(x,y);if(v)return -v}}
 return a.cost.total-b.cost.total||a.unknownCheckIds.length-b.unknownCheckIds.length||cmp(idKey(a.parts),idKey(b.parts))
}
/** Pareto only within same graphics branch, on independent comparable component scores,
 * total cost and unknown-check count. No cross-metric addition; no iGPU score invention. */
function dominates(a:BuildCandidate,b:BuildCandidate){
 if(a.branch!==b.branch||a.cost.total>b.cost.total||a.unknownCheckIds.length>b.unknownCheckIds.length)return false
 // Preserve different sets of unresolved checks and estimated power confidence, not just counts.
 if(a.unknownCheckIds.some(id=>!b.unknownCheckIds.includes(id)))return false
 if(a.power.selectionStatus!==b.power.selectionStatus||a.supportPolicy.cooling.status!==b.supportPolicy.cooling.status)return false
 let strict=a.cost.total<b.cost.total||a.unknownCheckIds.length<b.unknownCheckIds.length
 for(const s of ['cpu','vga'] as const){const x=a.assessment.coreEvidence[s],y=b.assessment.coreEvidence[s];if(!x&&!y)continue;if(!x||!y)return false;const c=compareCore(x,y);if(c<0)return false;if(c>0)strict=true}
 return strict
}
type Catalog=Partial<Record<BuildSlot,readonly SurveyCandidate[]>>
export function searchRecommendationBuilds(catalog:Catalog,input:unknown,benchmarks:BenchmarkCatalog,options:BuildSearchOptions={}){
 return searchInternal(catalog,input,benchmarks,options)
}
function searchInternal(catalog:Catalog,input:unknown,benchmarks:BenchmarkCatalog,options:BuildSearchOptions,budgetCeiling?:number){
 if(options.supportQuality&&!isLocalResearchDataset(benchmarks.datasetVersion))throw Error('D6 is local research only')
 const quality=options.supportQuality?createSupportQualityChecker():null
 const maxNodes=options.maxNodes??BUILD_SEARCH_DEFAULTS.maxNodes,maxPerPair=options.maxNodesPerModelPair??BUILD_SEARCH_DEFAULTS.maxNodesPerModelPair,maxResults=options.maxResults??BUILD_SEARCH_DEFAULTS.maxResults
 if(!validLimit(maxNodes,200000)||!validLimit(maxPerPair,200000)||!validLimit(maxResults,20))throw Error('invalid build search limit')
 if(options.minimumCoreWindow!==undefined&&![3,5,7,12].includes(options.minimumCoreWindow))throw Error('invalid minimum core window')
 const strategy=options.strategy??'legacy',maxIndexChecks=options.maxIndexChecks??200000
 if(!['legacy','indexed'].includes(strategy)||!validLimit(maxIndexChecks,1000000))throw Error('invalid index search option')
 const s=createCandidateSearch(catalog,input,benchmarks,{allowFixture:options.allowFixture});if(s.ok===false)return s
 const plan=s.plan,policy=s.policy,branches=s.branches,requirements=baseRequirementsFor(plan),totalCeiling=budgetCeiling??plan.maxBudget
 const first=policy.preset.searchOrder.indexOf('gpu')<policy.preset.searchOrder.indexOf('cpu')?'vga':'cpu'
 let nodes=0;const rejected={budgetBound:0,costBound:0,confirmedConflict:0,finalRequirements:0,powerBelowPolicy:0,psuEfficiencyEvidenceMissing:0,psuPowerEvidenceMissing:0,coolingBelowPolicy:0,coolingEvidenceMissing:0}
 const found:BuildCandidate[]=[],reports:BranchReport[]=[]
 const conflictByCheck:Record<string,number>={},indexPrunedByCheck:Record<string,number>={}
 const indexStats={checks:0,cacheHits:0,listsBuilt:0,prunedListings:0,intersectionScans:0,intersectionCacheHits:0,intersectionFastPaths:0,intersectionCacheEntries:0,intersectionCacheReferences:0,platformCacheHits:0,platformChecks:0,platformRejected:0,powerBoundScans:0,powerBoundPruned:0,powerBoundCacheHits:0,maxPowerBoundScans:1000000,limited:false,maxChecks:maxIndexChecks,maxIntersectionScans:1000000}
 const count=(target:Record<string,number>,id:string)=>{target[id]=(target[id]??0)+1}
 const failedChecks=(parts:SurveyBuild,branch:GraphicsBranch)=>[...checkEngineeringCompatibility(parts,{...engineeringOptionsFor(requirements),allowIntegratedGpu:branch==='integrated'}).checks.filter(c=>c.status==='fail'&&!c.id.startsWith('required-')&&c.slots.every(x=>!!parts[x])),...(quality?quality(parts,branch).filter(c=>c.status==='reject'):[])]
 // Index is branch-local and keyed by canonical listing, never by score or model alone.
 // Each list is built once from the full original price-sorted slot pool. Intersections
 // are performed only with already-selected parents. Unknown evidence is not pruned.
 type AllowedDomain={ids:Set<string>;list:Entry[];full:Entry[]}
 let indexCache=new Map<string,AllowedDomain>()
 // Cache only exact intersections of immutable, price-ordered domain arrays.
 // Both the entry and reference budgets are request-wide, independent of DFS limits.
 let intersections=new WeakMap<Entry[],Map<AllowedDomain,Entry[]>>()
 let platformViable=new Map<string,boolean>()
 const maxIntersectionCacheEntries=4096,maxIntersectionCacheReferences=1000000
 function compatibleEntries(slot:BuildSlot,entries:Entry[],result:Entry[],parent:BuildSlot,selected:SurveyCandidate,branch:GraphicsBranch):Entry[]|null{
  const key=JSON.stringify([slot,parent,selected.id]);let allowed=indexCache.get(key)
  if(allowed)indexStats.cacheHits++
  else{
   const ids=new Set<string>(),list:Entry[]=[]
   for(const e of entries){
    if(indexStats.checks>=maxIndexChecks){indexStats.limited=true;return null}indexStats.checks++
    const checks=failedChecks({[parent]:selected,[slot]:e.part},branch)
    if(checks.length){indexStats.prunedListings++;for(const c of checks)count(indexPrunedByCheck,c.id);continue}
    if(slot==='cooler'&&parent==='cpu'){
     const cooling=assessCoolingSelection(selected,e.part)
     if(!cooling.canSelect){indexStats.prunedListings++;count(indexPrunedByCheck,'cooling-'+cooling.status);if(cooling.status==='below-policy')rejected.coolingBelowPolicy++;else rejected.coolingEvidenceMissing++;continue}
    }
    ids.add(e.part.id);list.push(e)
   }
   allowed={ids,list,full:entries};indexCache.set(key,allowed);indexStats.listsBuilt++
  }
  // No scan is needed for identity, empty or full-domain intersections.
  if(result===allowed.full){indexStats.intersectionFastPaths++;return allowed.list.length===entries.length?result:allowed.list}
  if(!result.length||allowed.list.length===entries.length){indexStats.intersectionFastPaths++;return result}
  if(!allowed.list.length){indexStats.intersectionFastPaths++;return allowed.list}
  const cache=intersections.get(result),cached=cache?.get(allowed)
  if(cached!==undefined){indexStats.intersectionCacheHits++;return cached}
  if(indexStats.intersectionScans+result.length>indexStats.maxIntersectionScans){indexStats.limited=true;return null}
  indexStats.intersectionScans+=result.length
  const filtered=result.filter(e=>allowed!.ids.has(e.part.id))
  const value=filtered.length===result.length?result:filtered
  // Count the retained domain keys and result references conservatively; never cache
  // more than the bound. Skipping a cache insert changes performance, not results.
  const refs=result.length+value.length
  if(indexStats.intersectionCacheEntries<maxIntersectionCacheEntries&&indexStats.intersectionCacheReferences+refs<=maxIntersectionCacheReferences){
   const map=cache??new Map<AllowedDomain,Entry[]>();map.set(allowed,value);if(!cache)intersections.set(result,map)
   indexStats.intersectionCacheEntries++;indexStats.intersectionCacheReferences+=refs
  }
  return value
 }
 // Lower bound on the SAME complete-build power policy. The 150W allowance
 // is used only if at least one other slot is guaranteed missing its power
 // evidence. Otherwise a fully measured low-power completion may exist.
 type OtherBound={min:number;forcedMissing:boolean}
 let otherBounds=new WeakMap<Entry[],OtherBound>(),psuBounds=new WeakMap<Entry[],Map<number,Entry[]>>()
 let powerValues=new WeakMap<SurveyCandidate,number|null>(),coreValues=new WeakMap<SurveyCandidate,number|null>()
 const powerValue=(slot:BuildSlot,part:SurveyCandidate)=>{
  if(powerValues.has(part))return powerValues.get(part)!
  const value=slot==='power'?readPsuRating(part).value:numericEvidence(slot,part,'maxElectricalPowerW').value
  powerValues.set(part,value);return value
 }
 const coreValue=(slot:'cpu'|'vga',part:SurveyCandidate)=>{
  if(coreValues.has(part))return coreValues.get(part)!
  const value=(slot==='cpu'?readCpuPower(part):readGpuPower(part)).watts;coreValues.set(part,value);return value
 }
 const powerScan=(n:number)=>{if(indexStats.powerBoundScans+n>indexStats.maxPowerBoundScans){indexStats.limited=true;return false}indexStats.powerBoundScans+=n;return true}
 function narrowPower(parts:SurveyBuild,order:BuildSlot[],domains:Entry[][],depth:number,branch:GraphicsBranch):Entry[]|null{
  const cpu=coreValue('cpu',parts.cpu!),gpu=parts.vga?coreValue('vga',parts.vga):branch==='integrated'?0:null
  const manufacturer=parts.vga?numericEvidence('vga',parts.vga,'gpuRecommendedPsuW').value:null
  let floor=manufacturer??0
  if(cpu!==null&&gpu!==null){
   let knownMin=0,forcedMissing=false
   for(const slot of ['mb','memory','ssd','case','cooler'] as const){
    const selected=parts[slot]
    if(selected){const value=powerValue(slot,selected);knownMin+=value??0;forcedMissing||=value===null;continue}
    const domain=domains[order.indexOf(slot)];let bound=otherBounds.get(domain)
    if(!bound){if(!powerScan(domain.length))return null;let min=Infinity,allMissing=true
     for(const e of domain){const value=powerValue(slot,e.part);min=Math.min(min,value??0);allMissing&&=value===null}
     bound={min:Number.isFinite(min)?min:0,forcedMissing:allMissing};otherBounds.set(domain,bound)
    }
    knownMin+=bound.min;forcedMissing||=bound.forcedMissing
   }
   const other=forcedMissing?Math.max(POWER_POLICY.otherAllowanceW,knownMin):knownMin
   floor=Math.ceil(Math.max((cpu+gpu+other)*(1+POWER_POLICY.margin),floor)/POWER_POLICY.roundW)*POWER_POLICY.roundW
  }
  if(!floor)return domains[depth] // unknown floor handled by complete validation
  const domain=domains[depth],cached=psuBounds.get(domain)?.get(floor)
  if(cached){indexStats.powerBoundCacheHits++;return cached}
  if(!powerScan(domain.length))return null
  // Keep unknown ratings for existing final evidence handling, not as a pass.
  const list=domain.filter(e=>{const watts=powerValue('power',e.part);return watts===null||watts>=floor})
  indexStats.powerBoundPruned+=domain.length-list.length
  // Bound cache retention via the existing reference budget, shared with intersections.
  if(indexStats.intersectionCacheEntries<maxIntersectionCacheEntries&&indexStats.intersectionCacheReferences+domain.length+list.length<=maxIntersectionCacheReferences){
   const m=psuBounds.get(domain)??new Map<number,Entry[]>();m.set(floor,list);psuBounds.set(domain,m);indexStats.intersectionCacheEntries++;indexStats.intersectionCacheReferences+=domain.length+list.length
  }
  return list
 }
 const emptyDomains:Partial<Record<BuildSlot,number>>={}

 // A safe optimistic bound uses per-slot minima from the branch. It never assumes compatibility.
 function boundFits(used:GroupBudget,remaining:GroupBudget){
  let total=0
  for(const g of BUDGET_GROUPS){const v=sum(used[g],remaining[g]);total=sum(total,v);if(plan.allocation.mode==='custom'&&v>plan.allocation.limits[g])return false}
  return total<=totalCeiling
 }
 function searchPair(cpu:CoreGroup,gpu:CoreGroup|null,pools:Pools,branch:GraphicsBranch):PairResult{
  const begin=nodes;let limited=false,best:BuildCandidate|null=null
  const order:BuildSlot[]=['cpu',...(gpu?['vga' as const]:[]),...(strategy==='indexed'?INDEXED_SUPPORT:SUPPORT)]
  const entries=order.map(slot=>slot==='cpu'?[...cpu.items].sort((a,b)=>a.part.price-b.part.price||cmp(a.part.id,b.part.id)):slot==='vga'?[...gpu!.items].sort((a,b)=>a.part.price-b.part.price||cmp(a.part.id,b.part.id)):pools[slot])
  const suffix:GroupBudget[]=Array.from({length:order.length+1},zero)
  const totals:number[]=Array(order.length+1).fill(0)
  for(let i=order.length-1;i>=0;i--){const m=entries[i].reduce((a,e)=>Math.min(a,e.part.price),Infinity);suffix[i]={...suffix[i+1]};const g=SLOT_GROUP[order[i]];suffix[i][g]=sum(suffix[i][g],m);totals[i]=sum(totals[i+1],m)}
  // Within each model/support slot entries are price-ordered. Budget/cost bound failure
  // safely skips the remaining more expensive entries at that depth.
  // Count at least one node per attempted model pair, even if the lower bound rejects it.
  const tick=()=>{if(nodes>=maxNodes||nodes-begin>=maxPerPair){limited=true;return false}nodes++;return true}
  const parts:SurveyBuild={},used=zero()
  function visit(depth:number,spent:number,domains:Entry[][]=entries){
   if(depth===order.length){
    const assessment=assessBenchmarkPlanBuild(parts,plan,benchmarks)
    if(assessment.status==='fail'||!assessment.budget?.withinBudget||assessment.budget.spent>totalCeiling){rejected.finalRequirements++;return}
    const power=calculateSystemPower(parts,{graphicsMode:branch})
    // This is a provisional design-floor rejection, NOT a confirmed physical conflict.
    if(power.selectionStatus==='below-policy'){rejected.powerBelowPolicy++;return}
    const supportPolicy=assessSupportSelection(parts,branch,power)
    if(!supportPolicy.canSelect){
     if(supportPolicy.psu.status==='efficiency-evidence-missing')rejected.psuEfficiencyEvidenceMissing++
     else if(supportPolicy.psu.status==='power-evidence-missing')rejected.psuPowerEvidenceMissing++
     if(supportPolicy.cooling.status==='below-policy')rejected.coolingBelowPolicy++
     else if(supportPolicy.cooling.status==='insufficient-evidence')rejected.coolingEvidenceMissing++
     return
    }
    const extra=quality?quality(parts,branch,true):[]
    const rejectedQuality=extra.filter(c=>c.status==='reject');if(rejectedQuality.length){for(const c of rejectedQuality)count(conflictByCheck,c.id);return}
    const candidate=makeVerifiedBuildCandidate(parts,branch,assessment,power,supportPolicy,plan,policy.preset.cpuPoolSeedPercent)
    candidate.unknownCheckIds.push(...extra.filter(c=>c.status==='unverified').map(c=>c.id))
    if(!best||candidate.cost.total<best.cost.total||candidate.cost.total===best.cost.total&&(candidate.unknownCheckIds.length<best.unknownCheckIds.length||candidate.unknownCheckIds.length===best.unknownCheckIds.length&&cmp(idKey(candidate.parts),idKey(best.parts))<0))best=candidate
    return
   }
   const slot=order[depth],g=SLOT_GROUP[slot]
   const candidates=strategy==='indexed'&&slot==='power'?narrowPower(parts,order,domains,depth,branch):domains[depth]
   if(candidates===null){limited=true;return}
   if(!candidates.length){if(strategy==='indexed'&&slot==='power')emptyDomains.power=(emptyDomains.power??0)+1;return}
   // Minima of already-filtered domains remain optimistic (cross-domain compatibility
   // is not assumed). Use them only as safe lower bounds, never as a feasible quote.
   const remaining=strategy==='indexed'?zero():suffix[depth+1]
   let remainingTotal=totals[depth+1]
   if(strategy==='indexed'){
    remainingTotal=0
    for(let j=depth+1;j<order.length;j++){
     const price=domains[j][0].part.price,group=SLOT_GROUP[order[j]]
     remaining[group]=sum(remaining[group],price);remainingTotal=sum(remainingTotal,price)
    }
   }
   for(const {part} of candidates){
    if(!tick())return
    const next=sum(spent,part.price);used[g]=sum(used[g],part.price)
    try{
     if(!boundFits(used,remaining)){rejected.budgetBound++;break}
     if(best&&sum(next,remainingTotal)>best.cost.total){rejected.costBound++;break}
     parts[slot]=part
     const checks=failedChecks(parts,branch)
     if(checks.length){rejected.confirmedConflict++;for(const c of checks)count(conflictByCheck,c.id);continue}
     if(slot==='cooler'){const cooling=assessCoolingSelection(parts.cpu,part);if(!cooling.canSelect){if(cooling.status==='below-policy')rejected.coolingBelowPolicy++;else rejected.coolingEvidenceMissing++;continue}}
     if(strategy==='indexed'){
      const narrowed=[...domains];let empty=false
      for(let j=depth+1;j<order.length;j++){
       const target=order[j];if(!DEPENDENCIES[target]?.includes(slot))continue
       const list=compatibleEntries(target,entries[j],domains[j],slot,part,branch)
       if(list===null){limited=true;return}
       narrowed[j]=list
       if(!list.length){emptyDomains[target]=(emptyDomains[target]??0)+1;empty=true;break}
      }
      // A CPU with no board that supports any eligible RAM cannot form a build.
      // Check lazily (stop at first witness); never eagerly scan every viable board.
      // Cached by listing and branch, independent of GPU/model pair and price caps.
      if(!empty&&slot==='cpu'){
       const mi=order.indexOf('mb'),ri=order.indexOf('memory')
       let viable=platformViable.get(part.id)
       if(viable!==undefined)indexStats.platformCacheHits++
       else{
        viable=false
        for(const board of narrowed[mi]){
         indexStats.platformChecks++
         const ram=compatibleEntries('memory',entries[ri],entries[ri],'mb',board.part,branch)
         if(ram===null){limited=true;return}
         if(ram.length){viable=true;break}
        }
        platformViable.set(part.id,viable)
       }
       if(!viable){indexStats.platformRejected++;emptyDomains.memory=(emptyDomains.memory??0)+1;empty=true}
      }
      if(!empty)visit(depth+1,next,narrowed)
     }else visit(depth+1,next)
    }finally{delete parts[slot];used[g]-=part.price}
    if(limited)return
   }
  }
  if(tick()){if(boundFits(used,suffix[0]))visit(0,0);else rejected.budgetBound++}
  const candidate=best as BuildCandidate|null
  if(candidate)candidate.pairMinimumCostProven=!limited
  return {candidate,limited,nodes:nodes-begin}
 }
 for(const branch of branches){
  indexCache=new Map();intersections=new WeakMap();platformViable=new Map();otherBounds=new WeakMap();psuBounds=new WeakMap();powerValues=new WeakMap();coreValues=new WeakMap();const pools=s.getBranchPools(branch);const originalPowerCount=pools.power.length
  pools.power=pools.power.filter(e=>readPsuEfficiencyGrade(e.part).value!==null)
  rejected.psuEfficiencyEvidenceMissing+=originalPowerCount-pools.power.length
  let cpu=groups(pools.cpu),gpu=branch==='discrete'?groups(pools.vga):[]
  const required=BUILD_SLOTS.filter(slot=>branch==='discrete'||slot!=='vga')
  const missing=required.filter(slot=>!pools[slot].length),possiblePairs=cpu.length*(branch==='discrete'?gpu.length:1)
  const report:BranchReport={branch,missingSlots:missing,psuBeforeGradeFilter:originalPowerCount,psuAfterGradeFilter:pools.power.length,modelCounts:{cpu:cpu.length,vga:gpu.length},affordableModelCounts:{cpu:cpu.length,vga:gpu.length},rounds:[],attemptedPairs:0,limitedPairs:0,possiblePairs,exhaustive:false,nodes:0,initialCostLowerBound:null,lowerBoundByGroup:null}
  reports.push(report)
  if(missing.length)continue
  const lower=zero();for(const slot of required){const g=SLOT_GROUP[slot];lower[g]=sum(lower[g],pools[slot].reduce((a,e)=>Math.min(a,e.part.price),Infinity))}
  report.lowerBoundByGroup=lower;report.initialCostLowerBound=Object.values(lower).reduce(sum,0)
  if(!boundFits(zero(),lower)){rejected.budgetBound++;report.exhaustive=true;continue}
  // Filter core groups using only necessary price bounds before ranking windows. The
  // cheapest listing for a group is a lower bound; retain every listing within it.
  function affordable(group:CoreGroup,slot:'cpu'|'vga'){
   const g=SLOT_GROUP[slot],remaining={...lower},used=zero()
   remaining[g]=0;used[g]=group.items.reduce((m,e)=>Math.min(m,e.part.price),Infinity)
   return boundFits(used,remaining)
  }
  cpu=cpu.filter(g=>affordable(g,'cpu'));gpu=gpu.filter(g=>affordable(g,'vga'))
  report.affordableModelCounts={cpu:cpu.length,vga:gpu.length}
  report.possiblePairs=cpu.length*(branch==='discrete'?gpu.length:1)
  const start=nodes,seen=new Set<string>()
  const windows:readonly (number|'all')[]=strategy==='indexed'?[3,5,7,12,20,40,80,160,'all']:[3,5,7,'all']
  for(const window of windows){
   const c=window==='all'?cpu:cpu.slice(0,window),g=branch==='integrated'?[null]:window==='all'?gpu:gpu.slice(0,window)
   const round={window,newPairs:0,foundPairs:0};report.rounds.push(round)
   // Workload first dimension is exploration order, not a locked selection.
   const major=first==='vga'&&branch==='discrete'?g:c,minor=first==='vga'&&branch==='discrete'?c:g
   outer:for(const a of major)for(const b of minor){
    const cg=(first==='vga'&&branch==='discrete'?b:a) as CoreGroup,gg=(first==='vga'&&branch==='discrete'?a:b) as CoreGroup|null
    const key=JSON.stringify([cg.key,gg?.key??null]);if(seen.has(key))continue
    if(nodes>=maxNodes||indexStats.limited)break outer
    seen.add(key);round.newPairs++;report.attemptedPairs++
    const r=searchPair(cg,gg,pools,branch);if(r.limited)report.limitedPairs++
    if(r.candidate){found.push(r.candidate);round.foundPairs++}
   }
   if((report.rounds.some(r=>r.foundPairs>0)&&(window==='all'||window>=(options.minimumCoreWindow??3)))||nodes>=maxNodes||indexStats.limited||seen.size===report.possiblePairs)break
  }
  report.nodes=nodes-start;report.exhaustive=seen.size===report.possiblePairs&&report.limitedPairs===0
 }
 const frontier=found.filter(b=>!found.some(a=>a!==b&&dominates(a,b))).sort((a,b)=>
  (budgetCeiling===undefined?0:a.cost.total-b.cost.total)||compareBuild(a,b,first,branches))
 // Return a diverse but bounded list; retain branch preference without comparing discrete with iGPU scores.
 const shortlist=frontier.slice(0,maxResults)
 if(maxResults>=2&&branches.length>1){const fallback=frontier.find(x=>x.branch!==shortlist[0]?.branch);if(fallback&&!shortlist.some(x=>x.branch===fallback.branch)){if(shortlist.length===maxResults)shortlist.pop();shortlist.push(fallback)}}
 const exhaustive=reports.every(r=>r.exhaustive),limited=indexStats.limited||reports.some(r=>r.limitedPairs>0)||nodes>=maxNodes&&!exhaustive
 const missingRequiredPool=reports.some(r=>r.missingSlots.length>0)||rejected.psuPowerEvidenceMissing>0||rejected.coolingEvidenceMissing>0
 const status:'candidates-found'|'search-limit'|'missing-eligible-pool'|'no-feasible-in-eligible-snapshot'=shortlist.length?'candidates-found':limited?'search-limit':missingRequiredPool?'missing-eligible-pool':'no-feasible-in-eligible-snapshot'
 return copy({ok:true as const,version:strategy==='indexed'?INDEXED_BUILD_SEARCH_VERSION:BUILD_SEARCH_VERSION,plan,policy,benchmarkDatasetVersion:s.benchmarkDatasetVersion,benchmarkDatasetKind:s.benchmarkDatasetKind,status,diagnostics:s.diagnostics,branches:reports,search:{nodes,maxNodes,maxNodesPerModelPair:maxPerPair,maxResults,exhaustive,limited,foundModelPairs:found.length,frontierCount:frontier.length,rejected,strategy,conflictByCheck,indexPrunedByCheck,emptyDomains,indexStats,globalOptimumProven:false as const},candidates:shortlist,productionReady:false as const})
}
/** Optional separate budget proposal path. Normal search is never modified or widened.
 * No increased ceiling by default; a server caller must explicitly supply a finite upper
 * ceiling for suggestions, and the returned proposal still requires user approval. */
export function searchRecommendationBudgetAlternative(catalog:Catalog,input:unknown,benchmarks:BenchmarkCatalog,options:BuildSearchOptions&{alternativeMaxBudget?:number}={}){
 const parsed=parseRecommendationPlan(input);if(parsed.ok===false)return parsed
 const original=parsed.value,ceiling=options.alternativeMaxBudget??original.maxBudget
 if(!Number.isSafeInteger(ceiling)||ceiling<original.maxBudget)throw Error('invalid alternative budget ceiling')
 const normal=searchRecommendationBuilds(catalog,original,benchmarks,options);if(normal.ok===false)return normal
 if(normal.candidates.length)return {ok:true as const,kind:'budget-alternative' as const,status:'not-needed' as const,normal,proposal:null}
 if(normal.search.limited)return {ok:true as const,kind:'budget-alternative' as const,status:'normal-search-incomplete' as const,normal,proposal:null}
 // Internal permissive group caps are NOT a proposed allocation. They allow the engine
 // to explore all groups under a separate total ceiling, retaining custom-mode minima.
 // The final allocation is built only from a concrete verified build, then revalidated.
 const attempts:{ceiling:number;status:string;nodes:number;limited:boolean;exhaustive:boolean}[]=[]
 const ceilings=original.allocation.mode==='custom'?[original.maxBudget,...(ceiling>original.maxBudget?[ceiling]:[])]:ceiling>original.maxBudget?[ceiling]:[]
 for(const cap of ceilings){
  let relaxed:RecommendationPlan
  if(original.allocation.mode==='custom'){
   const limits:GroupBudget={cpu:cap,gpu:original.allocation.limits.gpu===0?0:cap,ram:cap,ssd:cap,others:cap}
   const syntheticTotal=Object.values(limits).reduce(sum,0)
   relaxed={...original,maxBudget:syntheticTotal,allocation:{mode:'custom',limits}}
  }else relaxed={...original,maxBudget:cap}
  const r=searchInternal(catalog,relaxed,benchmarks,{...options,maxResults:20},cap)
  if(r.ok===false)throw Error('internal alternative plan invariant')
  attempts.push({ceiling:cap,status:r.status,nodes:r.search.nodes,limited:r.search.limited,exhaustive:r.search.exhaustive})
  // A relaxed run might reveal a build that already fits original constraints. Never
  // market it as a budget alternative; trigger reconsideration of the original search.
  const originalFeasible=r.candidates.find(c=>{const a=assessBenchmarkPlanBuild(c.parts,original,benchmarks);return a.status!=='fail'&&a.budget?.withinBudget&&assessSupportSelection(c.parts,c.branch).canSelect})
  if(originalFeasible)return {ok:true as const,kind:'budget-alternative' as const,status:'normal-reconsideration-required' as const,normal,attempts,proposal:null}
  // Prefer smallest discovered total cost (not a proof of minimum possible increase).
  const candidates=[...r.candidates].sort((a,b)=>a.cost.total-b.cost.total||cmp(idKey(a.parts),idKey(b.parts)))
  for(const c of candidates){
   const maxBudget=Math.max(original.maxBudget,c.cost.total)
   let proposed:RecommendationPlan={...original,maxBudget}
   if(original.allocation.mode==='custom'){
    const limits={...c.cost.budget.used};let left=maxBudget-c.cost.total
    // Preserve original cap headroom as far as possible, with stable group order.
    for(const g of BUDGET_GROUPS){const add=Math.min(left,Math.max(0,original.allocation.limits[g]-limits[g]));limits[g]+=add;left-=add}
    if(left)limits.others+=left
    proposed={...proposed,allocation:{mode:'custom',limits}}
   }
   const assessment=assessBenchmarkBudgetAlternative(c.parts,original,proposed,benchmarks)
   if(!assessment.valid||!assessment.alternativeCheck.budget?.withinBudget||!assessSupportSelection(c.parts,c.branch).canSelect)continue
   const actual=assessment.alternativeCheck
   const candidate:BuildCandidate={...c,assessment:actual,cost:{...c.cost,budget:actual.budget!,corePool:calculateCorePool(maxBudget,c.cost.support,planPolicy(proposed).preset.cpuPoolSeedPercent,c.branch==='integrated')},pairMinimumCostProven:false}
   const groupChanges=original.allocation.mode==='custom'&&proposed.allocation.mode==='custom'?BUDGET_GROUPS.map(group=>({group,from:original.allocation.mode==='custom'?original.allocation.limits[group]:0,to:proposed.allocation.mode==='custom'?proposed.allocation.limits[group]:0})):[]
   return copy({ok:true as const,kind:'budget-alternative' as const,status:'proposal-found' as const,normal,attempts,proposal:{original,proposed,candidate,assessment,groupChanges,additionalBudget:maxBudget-original.maxBudget,requiresUserApproval:true as const,minimumIncreaseProven:false as const,productionReady:false as const}})
  }
  // Don't ask for more money merely because a bounded same-budget search timed out.
  if(r.search.limited)return {ok:true as const,kind:'budget-alternative' as const,status:'alternative-search-incomplete' as const,normal,attempts,proposal:null}
 }
 return {ok:true as const,kind:'budget-alternative' as const,status:'no-proposal' as const,normal,attempts,proposal:null}
}
