/** D9: provisional research guardrails. A relative benchmark retention rule is not a measured workload minimum. */
import type {RecommendationPlan} from './recommendation-plan'
import type {rankSystemCandidates} from './recommendation-system-utility'
export const SYSTEM_CALIBRATION_VERSION='step7d9-system-calibration-v1' as const
export const GAMING_CALIBRATION_VERSION='step7d9-gaming-target-v1' as const
export function highRefreshTarget(plan:RecommendationPlan){return plan.purpose==='gaming'&&(plan.gamingTargetFps??0)>=120}
export type CoreRetention={cpu:number|null;gpu:number|null}
const floors:Record<RecommendationPlan['workload'],CoreRetention>={
 'basic-office':{cpu:.85,gpu:null},multitasking:{cpu:.65,gpu:null},'advanced-office':{cpu:.75,gpu:null},
 fhd:{cpu:.80,gpu:.90},competitive:{cpu:.90,gpu:.90},qhd:{cpu:.80,gpu:.90},'4k':{cpu:.75,gpu:.95},
 'photo-design':{cpu:.90,gpu:.80},'fhd-editing':{cpu:.85,gpu:.85},'4k-editing':{cpu:.85,gpu:.90},
 modeling:{cpu:.90,gpu:.90},'gpu-rendering':{cpu:null,gpu:.95},'cpu-rendering':{cpu:.90,gpu:null},'complex-scene':{cpu:.85,gpu:.90}
}
export function systemCalibration(plan:RecommendationPlan){return {version:plan.gamingTargetFps===undefined?SYSTEM_CALIBRATION_VERSION:GAMING_CALIBRATION_VERSION,retention:{...floors[plan.workload]},basis:'same-cohort feasible D6 baseline; not absolute workload adequacy' as const}}
type Ranked=ReturnType<typeof rankSystemCandidates>[number]
export function retentionReasons(candidate:Ranked,baseline:Ranked,plan:RecommendationPlan):string[]{
 const result:string[]=[],f=systemCalibration(plan).retention
 if(candidate.candidate.branch!==baseline.candidate.branch)return ['graphics-branch-mismatch']
 for(const k of ['cpu','gpu'] as const){
  const floor=f[k],before=baseline.ratios[k],after=candidate.ratios[k]
  if(floor===null||before===null)continue // no invented baseline or required score for support-only slot
  const a=candidate.reference[k],b=baseline.reference[k]
  if(!a||!b||a.seriesId!==b.seriesId||a.score!==b.score||after===null||!Number.isFinite(after)||!Number.isFinite(before)||before<=0||after+1e-12<before*floor)result.push(`${k}-baseline-retention`)
 }
 return result
}
export function calibratedPortfolio(ranked:readonly Ranked[],baseline:Ranked,plan:RecommendationPlan){
 const excluded:Record<string,number>={},eligible=ranked.filter(r=>{const reasons=retentionReasons(r,baseline,plan);for(const k of reasons)excluded[k]=(excluded[k]??0)+1;return !reasons.length})
 return {eligible,excluded}
}
