/** Step 6: single-slot replacement. All other exact products and approved constraints stay locked.
 * Only canonical server input; no network, score disclosure, or automatic extra changes. */
import {BUILD_SLOTS,DB_CATEGORY_BY_SLOT,type BuildSlot} from './component-categories'
import {checkPlanCandidate} from './recommendation-plan-constraints'
import {assessBenchmarkPlanBuild,checkCoreBenchmark,type CoreBenchmarkResult} from './recommendation-benchmark-eligibility'
import {compareCorePrimary,type BenchmarkCatalog} from './benchmark-evidence-catalog'
import {calculateBudgetUsage,SLOT_GROUP} from './recommendation-budget'
import {calculateSystemPower} from './system-power'
import {assessSupportSelection} from './recommendation-support-policy'
import {makeVerifiedBuildCandidate,type BuildCandidate} from './recommendation-build-search'
import {parseRecommendationPlan,type RecommendationPlan} from './recommendation-plan'
import {validDocumentId} from './recommendation-v2-catalog'
import {resolveEffectiveSpecs} from './component-specs-schema'
import {createSupportQualityChecker} from './recommendation-support-quality'
import {isLocalResearchDataset} from './recommendation-benchmark-policy'
import type {SurveyCandidate,SurveyBuild} from './step5-survey-constraints'
export const REPLACEMENT_MAX_RESULTS=5,REPLACEMENT_MAX_CHECKS=12000
export function searchSingleReplacement(current:BuildCandidate,slot:BuildSlot,rows:readonly SurveyCandidate[],input:RecommendationPlan,benchmarks:BenchmarkCatalog,options:{allowFixture?:boolean;supportQuality?:boolean}={}){
 if(options.supportQuality&&!isLocalResearchDataset(benchmarks.datasetVersion))throw Error('D6 is local research only')
 const quality=options.supportQuality?createSupportQualityChecker():null
 if(benchmarks.kind==='fixture'&&!options.allowFixture)throw Error('fixture denied')
 const parsed=parseRecommendationPlan(input);if(!parsed.ok)throw Error('invalid plan');const plan=parsed.value
 const required=BUILD_SLOTS.filter(s=>current.branch==='discrete'||s!=='vga')
 if(!required.includes(slot)||Object.keys(current.parts).length!==required.length||required.some(s=>!current.parts[s]||current.parts[s]!.id!==current.ids[s]))throw Error('invalid replacement slot/build')
 if(!Array.isArray(rows)||rows.length>REPLACEMENT_MAX_CHECKS)throw Error('invalid catalog size')
 const ids=new Set<string>();for(const p of rows){if(!p||!validDocumentId(p.id)||p.category!==DB_CATEGORY_BY_SLOT[slot]||ids.has(p.id))throw Error('invalid replacement catalog');ids.add(p.id)}
 const locked:SurveyBuild={...current.parts};delete locked[slot]
 const usage=calculateBudgetUsage(locked,plan.maxBudget,plan.allocation),g=SLOT_GROUP[slot]
 const cap=Math.max(0,Math.min(usage.remaining,plan.allocation.mode==='custom'?plan.allocation.limits[g]-usage.used[g]:usage.remaining))
 const rejected={budget:0,requirements:0,benchmark:0,fullBuild:0},eligible:{part:SurveyCandidate;evidence:Extract<CoreBenchmarkResult,{ok:true}>|null}[]=[]
 for(const part of rows){
  if(part.id===current.ids[slot])continue
  if(!Number.isSafeInteger(part.price)||part.price<=0||part.price>cap){rejected.budget++;continue}
  if(checkPlanCandidate(slot,part,plan).length||(slot==='cpu'&&current.branch==='integrated'&&resolveEffectiveSpecs(part).hasIntegratedGpu!==true)){rejected.requirements++;continue}
  let evidence:Extract<CoreBenchmarkResult,{ok:true}>|null=null
  if(slot==='cpu'||slot==='vga'){const e=checkCoreBenchmark(slot,part,plan,benchmarks);if(!e.ok){rejected.benchmark++;continue}evidence=e}
  eligible.push({part,evidence})
 }
 eligible.sort((a,b)=>{if(a.evidence&&b.evidence){const v=compareCorePrimary(a.evidence.primary,b.evidence.primary);if(v===null)throw Error('incomparable evidence');if(v)return -v}return a.part.price-b.part.price||(a.part.id<b.part.id?-1:a.part.id>b.part.id?1:0)})
 const candidates:BuildCandidate[]=[];let checked=0
 for(const {part} of eligible){
  checked++;const parts={...locked,[slot]:part},assessment=assessBenchmarkPlanBuild(parts,plan,benchmarks)
  if(assessment.status==='fail'||!assessment.budget?.withinBudget){rejected.fullBuild++;continue}
  const power=calculateSystemPower(parts,{graphicsMode:current.branch}),support=assessSupportSelection(parts,current.branch,power)
  if(!support.canSelect){rejected.fullBuild++;continue}
  const extra=quality?quality(parts,current.branch,true):[];if(extra.some(c=>c.status==='reject')){rejected.fullBuild++;continue}
  const candidate=makeVerifiedBuildCandidate(parts,current.branch,assessment,power,support,plan);candidate.unknownCheckIds.push(...extra.filter(c=>c.status==='unverified').map(c=>c.id));candidates.push(candidate);if(candidates.length===REPLACEMENT_MAX_RESULTS)break
 }
 return {slot,cap,scanned:rows.length,checked,eligible:eligible.length,exhaustive:checked===eligible.length,rejected,candidates}
}
