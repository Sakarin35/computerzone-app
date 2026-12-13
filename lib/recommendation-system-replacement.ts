/** E6: single-slot research replacement. No DB SDK, external provider or persistence. */
import {BUILD_SLOTS,type BuildSlot} from './component-categories'
import {canonicalEvidenceKey,type CatalogSnapshot} from './recommendation-v2-catalog'
import {createRamPurchasePool} from './recommendation-ram-configuration'
import {classifySsd} from './recommendation-ssd-performance'
import {checkPlanCandidate} from './recommendation-plan-constraints'
import {assessBenchmarkPlanBuild} from './recommendation-benchmark-eligibility'
import {calculateSystemPower} from './system-power'
import {assessSupportSelection} from './recommendation-support-policy'
import {createSupportQualityChecker} from './recommendation-support-quality'
import {makeVerifiedBuildCandidate,type BuildCandidate} from './recommendation-build-search'
import {rankSystemCandidates,utilityCore,type SystemReferences} from './recommendation-system-utility'
import {retentionReasons} from './recommendation-system-calibration'
import type {RecommendationPlan} from './recommendation-plan'
import type {BenchmarkCatalog} from './benchmark-evidence-catalog'
import type {SurveyCandidate} from './step5-survey-constraints'
export type SystemRank=ReturnType<typeof rankSystemCandidates>[number]
export type SystemTicket={uid:string;datasetVersion:string;policyVersion:string;plan:RecommendationPlan;baseline:SystemRank;current:SystemRank;raw:CatalogSnapshot;refs:SystemReferences;hybrid?:boolean;parent?:string;slot?:BuildSlot}
export const validSystemTicket=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)
/** Process-local bounded opaque tickets; no client-provided plan, ID or price is trusted. */
export function createSystemTicketStore(random:()=>string,now=()=>Date.now()){
 const entries=new Map<string,{value:SystemTicket;expires:number}>()
 return {issue(value:SystemTicket){const token=random();if(!validSystemTicket(token)||entries.has(token))throw Error('invalid ticket entropy');for(const [k,v] of entries)if(v.expires<=now())entries.delete(k);while(entries.size>=128)entries.delete(entries.keys().next().value!);entries.set(token,{value:structuredClone(value),expires:now()+30*60*1000});return token},get(token:string,uid:string){const entry=entries.get(token);if(!entry||entry.expires<=now()||entry.value.uid!==uid)return null;return structuredClone(entry.value)}}
}
export type SystemTicketStore=ReturnType<typeof createSystemTicketStore>
export function selectedSourceId(c:BuildCandidate,s:BuildSlot){return s==='memory'?c.parts.memory?.ramPurchase?.sourceId:c.parts[s]?.id}
export function retainSources(raw:CatalogSnapshot,...candidates:BuildCandidate[]):CatalogSnapshot{
 return Object.fromEntries(BUILD_SLOTS.map(s=>[s,raw[s].filter(p=>candidates.some(c=>selectedSourceId(c,s)===p.id))])) as CatalogSnapshot
}
export function originalReferences(ranked:readonly SystemRank[],plan:RecommendationPlan,benchmarks:BenchmarkCatalog):SystemReferences{
 const rank=ranked[0];const find=(s:'cpu'|'vga')=>{const ref=rank?.reference[s==='cpu'?'cpu':'gpu'];return ranked.map(r=>utilityCore(r.candidate,s,benchmarks,plan)).find(e=>e&&e.series.id===ref?.seriesId&&e.observation.score===ref?.score)??null}
 return {cpu:find('cpu'),vga:find('vga')}
}
export function searchSystemReplacements(state:SystemTicket,slot:BuildSlot,rows:readonly SurveyCandidate[],benchmarks:BenchmarkCatalog){
 const current=state.current.candidate,plan=state.plan,old=current.parts[slot];if(!old)return []
 const options=slot==='memory'?createRamPurchasePool(rows,current.parts.memory!.ramPurchase!.totalModules===4).parts:slot==='ssd'?rows.filter(p=>classifySsd(p)==='nvme'||classifySsd(old)==='sata'&&classifySsd(p)==='sata'):rows
 const candidates:BuildCandidate[]=[],quality=createSupportQualityChecker()
 for(const part of options){
  if(slot==='memory'?part.ramPurchase!.sourceId===old.ramPurchase!.sourceId&&part.ramPurchase!.quantity===old.ramPurchase!.quantity:part.id===old.id)continue
  if(checkPlanCandidate(slot,part,plan).length)continue
  const parts={...current.parts,[slot]:part},assessment=assessBenchmarkPlanBuild(parts,plan,benchmarks)
  if(assessment.status==='fail'||!assessment.budget?.withinBudget)continue
  const power=calculateSystemPower(parts,{graphicsMode:current.branch}),support=assessSupportSelection(parts,current.branch,power),checks=quality(parts,current.branch,true)
  if(!support.canSelect||checks.some(c=>c.status==='reject'))continue
  const candidate=makeVerifiedBuildCandidate(parts,current.branch,assessment,power,support,plan);candidate.unknownCheckIds.push(...checks.filter(c=>c.status==='unverified').map(c=>c.id));candidates.push(candidate)
 }
 const ranked=rankSystemCandidates([state.baseline.candidate,...candidates],plan,benchmarks,state.refs,state.hybrid===true)
 return ranked.filter(r=>r.candidate!==state.baseline.candidate&&!retentionReasons(r,state.baseline,plan).length).slice(0,5)
}
export function unchangedOtherSlots(before:BuildCandidate,after:BuildCandidate,slot:BuildSlot){return before.branch===after.branch&&BUILD_SLOTS.filter(s=>s!==slot).every(s=>canonicalEvidenceKey(before.parts[s]??null)===canonicalEvidenceKey(after.parts[s]??null))}
