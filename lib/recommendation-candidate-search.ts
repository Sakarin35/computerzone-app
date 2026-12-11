/** Step 5-E-4: deterministic, request-local candidate search. No DB/LLM calls.
 * Input must be the complete canonical server snapshot, not client products.
 * Bounds are necessary costs, never a proof of a feasible complete build. */
import {BUILD_SLOTS,isBuildSlot,type BuildSlot} from './component-categories'
import {prepareBenchmarkRecommendation,isBlenderPilot,pilotGpuRequired,type CoreBenchmarkResult} from './recommendation-benchmark-eligibility'
import {compareCorePrimary,type BenchmarkCatalog} from './benchmark-evidence-catalog'
import {calculateBudgetUsage,SLOT_GROUP,BUDGET_GROUPS,type GroupBudget} from './recommendation-budget'
import {baseRequirementsFor} from './recommendation-plan'
import {allowsIntegratedGpu,engineeringOptionsFor} from './recommendation-requirements'
import {resolveEffectiveSpecs} from './component-specs-schema'
import {checkEngineeringCompatibility} from './engineering-compatibility'
import {readRecommendationEvidence} from './recommendation-spec-evidence'
import type {SurveyCandidate,SurveyBuild} from './step5-survey-constraints'
export const CANDIDATE_SEARCH_VERSION='step5e-candidate-v1' as const
export type GraphicsBranch='discrete'|'integrated'
export type CandidateQuery={slot:BuildSlot;branch:GraphicsBranch;selectedIds?:Partial<Record<BuildSlot,string>>;offset?:number;limit?:number}
type CoreEvidence=Extract<CoreBenchmarkResult,{ok:true}>
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0
const copy=<T>(v:T):T=>structuredClone(v)
const groupZero=():GroupBudget=>({cpu:0,gpu:0,ram:0,ssd:0,others:0})
const add=(a:number,b:number)=>{const n=a+b;if(!Number.isSafeInteger(n))throw Error('unsafe candidate cost');return n}
export function createCandidateSearch(catalog:Partial<Record<BuildSlot,readonly SurveyCandidate[]>>,input:unknown,benchmarks:BenchmarkCatalog,options:{allowFixture?:boolean}={}){
 if(benchmarks.kind==='fixture'&&!options.allowFixture)throw Error('fixture candidate search requires explicit test mode')
 // Snapshot is copied; query outputs never expose mutable internal references.
 const snapshot=copy(catalog)
 for(const slot of BUILD_SLOTS){const seen=new Set<string>();for(const p of snapshot[slot]??[]){if(!p||typeof p.id!=='string'||!p.id.trim())continue;if(seen.has(p.id))throw Error(`duplicate catalog ID: ${slot}`);seen.add(p.id)}}
 const pre=prepareBenchmarkRecommendation(snapshot,input,benchmarks)
 if(pre.ok===false)return pre
 const plan=pre.plan,requirements=baseRequirementsFor(plan)
 const maps=Object.fromEntries(BUILD_SLOTS.map(s=>[s,new Map(pre.candidates[s].map(p=>[p.id,p]))])) as Record<BuildSlot,Map<string,SurveyCandidate>>
 const core=(slot:BuildSlot,p:SurveyCandidate):CoreEvidence|null=>slot==='cpu'||slot==='vga'?pre.coreEvidence[slot].get(p.id)??null:null
 const required=(branch:GraphicsBranch)=>BUILD_SLOTS.filter(s=>branch==='discrete'||s!=='vga')
 const pool=(slot:BuildSlot,branch:GraphicsBranch)=>slot==='vga'&&branch==='integrated'?[]:slot==='cpu'&&branch==='integrated'?pre.candidates.cpu.filter(p=>resolveEffectiveSpecs(p).hasIntegratedGpu===true):pre.candidates[slot]
 const branches:GraphicsBranch[]=allowsIntegratedGpu(requirements)&&!pilotGpuRequired(plan,benchmarks)?['discrete','integrated']:['discrete']
 // A zero GPU allocation means explicit absence in the manual plan; don't try to buy one.
 if(plan.allocation.mode==='custom'&&plan.allocation.limits.gpu===0&&!pilotGpuRequired(plan,benchmarks)){const i=branches.indexOf('discrete');if(i>=0)branches.splice(i,1)}
 const branchOrder=(isBlenderPilot(benchmarks)&&plan.workload==='cpu-rendering')||pre.policy.preset.graphicsPreference==='integrated-first'||plan.graphicsMode==='prefer-integrated'?['integrated','discrete']:['discrete','integrated']
 branches.sort((a,b)=>branchOrder.indexOf(a)-branchOrder.indexOf(b))
 function getPart(slot:BuildSlot,id:string){const p=maps[slot]?.get(id);return p?copy(p):null}
 function partialChecks(parts:SurveyBuild,branch:GraphicsBranch){
  const e=checkEngineeringCompatibility(parts,{...engineeringOptionsFor(requirements),allowIntegratedGpu:branch==='integrated'})
  // Missing slots are not conflicts in a partial build. Retain only checks on present parts.
  return e.checks.filter(c=>c.slots.every(s=>!!parts[s])&&!c.id.startsWith('required-'))
 }
 function query(q:CandidateQuery){
  if(!isBuildSlot(q.slot)||!branches.includes(q.branch)||!required(q.branch).includes(q.slot))throw Error('invalid slot or graphics branch')
  const offset=q.offset??0,limit=q.limit??3
  if(!Number.isSafeInteger(offset)||offset<0||!Number.isInteger(limit)||limit<1||limit>50)throw Error('invalid candidate window')
  const partial:SurveyBuild={}
  for(const [slot,id] of Object.entries(q.selectedIds??{})){
   if(!isBuildSlot(slot)||!required(q.branch).includes(slot)||typeof id!=='string')throw Error('invalid selected slot or ID')
   const p=maps[slot].get(id);if(!p||!pool(slot,q.branch).some(x=>x.id===id))throw Error(`selected ID outside eligible pool: ${slot}`)
   if(slot!==q.slot)partial[slot]=p // replacement must not count its previous price
  }
  const missing=required(q.branch).filter(s=>s!==q.slot&&!partial[s]&&!pool(s,q.branch).length)
  const lower=groupZero()
  if(!missing.length)for(const s of required(q.branch)){
   if(s===q.slot||partial[s])continue
   const min=pool(s,q.branch).reduce((a,p)=>Math.min(a,p.price),Infinity)
   lower[SLOT_GROUP[s]]=add(lower[SLOT_GROUP[s]],min)
  }
  const used=calculateBudgetUsage(partial,plan.maxBudget,plan.allocation)
  const reserve=BUDGET_GROUPS.reduce((a,g)=>add(a,lower[g]),0)
  const maxByTotal=used.remaining-reserve
  const g=SLOT_GROUP[q.slot],maxByGroup=plan.allocation.mode==='custom'?plan.allocation.limits[g]-used.used[g]-lower[g]:maxByTotal
  const allocation=plan.allocation
  const otherGroupOver=allocation.mode==='custom'&&BUDGET_GROUPS.some(k=>k!==g&&add(used.used[k],lower[k])>allocation.limits[k])
  const cap=Math.max(0,Math.min(maxByTotal,maxByGroup))
  const baseConflict=partialChecks(partial,q.branch).some(c=>c.status==='fail')
  const rejected={budget:0,confirmedConflict:0},eligible: {part:SurveyCandidate;evidence:CoreEvidence|null;unknownCheckIds:string[]}[]=[]
  if(!missing.length&&!baseConflict)for(const p of pool(q.slot,q.branch)){
   if(otherGroupOver||p.price>cap){rejected.budget++;continue}
   const checks=partialChecks({...partial,[q.slot]:p},q.branch)
   if(checks.some(c=>c.status==='fail')){rejected.confirmedConflict++;continue}
   eligible.push({part:p,evidence:core(q.slot,p),unknownCheckIds:checks.filter(c=>c.status==='unverified').map(c=>c.id)})
  }
  // Only same active series are comparable; no cross-test sum or missing-score fallback.
  eligible.sort((a,b)=>{
   if(a.evidence&&b.evidence){const v=compareCorePrimary(a.evidence.primary,b.evidence.primary);if(v===null)throw Error('incomparable primary evidence');if(v)return -v}
   return a.part.price-b.part.price||cmp(a.part.id,b.part.id)
  })
  const groups=new Map<string,typeof eligible>()
  for(const e of eligible){const k=e.evidence?.identity.key??e.part.id;const list=groups.get(k)??[];list.push(e);groups.set(k,list)}
  const entries=[...groups.entries()]
  const window=entries.slice(offset,offset+limit)
  const status=missing.length?'missing-required-candidates':baseConflict?'selected-conflict':!pool(q.slot,q.branch).length?'no-eligible-candidates':!eligible.length?(rejected.confirmedConflict?'no-compatible-candidates-in-partial-context':'budget-bound-exceeded'):'ok'
  return copy({status,slot:q.slot,branch:q.branch,missingSlots:missing,availablePriceCap:missing.length?null:cap,remainingUnselectedLowerBound:missing.length?null:reserve,lowerBoundByGroup:missing.length?null:lower,selectedCost:used.spent,
   candidateCount:eligible.length,modelCount:entries.length,offset,limit,hasMore:offset+window.length<entries.length,nextOffset:offset+window.length<entries.length?offset+window.length:null,rejected,
   // Program retains EVERY listing variant in these groups; AI receives representatives only.
   groups:window.map(([modelKey,items])=>({modelKey,representativeId:items[0].part.id,productIds:items.map(x=>x.part.id)})),
   shortlist:window.map(([modelKey,items])=>{const x=items[0];return {id:x.part.id,name:x.part.name,price:x.part.price,modelKey:x.evidence?modelKey:null,benchmark:x.evidence?.primary??null,secondary:x.evidence?.secondary??[],specEvidence:readRecommendationEvidence(q.slot,x.part).evidence,unknownCheckIds:x.unknownCheckIds,variantCount:items.length}}),
   completeBuildVerified:false as const,minimumCostProven:false as const})
 }
 // Full eligible branch pools for the deterministic combination engine. No window truncation.
 // These are not budget-feasible builds; callers must enforce aggregate limits and compatibility.
 function getBranchPools(branch:GraphicsBranch){
  if(!branches.includes(branch))throw Error('invalid graphics branch')
  const result=Object.fromEntries(BUILD_SLOTS.map(slot=>{
   const entries=pool(slot,branch).map(part=>({part,evidence:core(slot,part)}))
   entries.sort((a,b)=>{
    if(a.evidence&&b.evidence){const v=compareCorePrimary(a.evidence.primary,b.evidence.primary);if(v===null)throw Error('incomparable primary evidence');if(v)return -v}
    return a.part.price-b.part.price||cmp(a.part.id,b.part.id)
   })
   return [slot,entries]
  })) as Record<BuildSlot,{part:SurveyCandidate;evidence:CoreEvidence|null}[]>
  return copy(result)
 }
 return {ok:true as const,version:CANDIDATE_SEARCH_VERSION,plan:copy(plan),policy:copy(pre.policy),branches:copy(branches),diagnostics:copy(pre.diagnostics),benchmarkDatasetVersion:pre.benchmarkDatasetVersion,benchmarkDatasetKind:pre.benchmarkDatasetKind,query,getPart,getBranchPools}
}
