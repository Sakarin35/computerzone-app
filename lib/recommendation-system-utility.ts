/** D7/D8 local research utility: policy preferences, never predicted system performance. */
import type {BuildCandidate} from './recommendation-build-search'
import type {RecommendationPlan} from './recommendation-plan'
import {highRefreshTarget} from './recommendation-system-calibration'
import {planPolicy} from './recommendation-plan'
import {resolveEffectiveSpecs} from './component-specs-schema'
import {compareBenchmarkEvidence,type BenchmarkCatalog,type BenchmarkEvidence} from './benchmark-evidence-catalog'
import {readRecommendationEvidence} from './recommendation-spec-evidence'
import {ssdPerformanceReference,pcieBandwidthMBps} from './recommendation-ssd-performance'
import {ramSpeedReference} from './recommendation-ram-configuration'
import {readPsuEfficiencyGrade,PSU_GRADES,readCoolerThermalRating} from './recommendation-support-policy'
import {readCpuPower} from './system-power'
import {createSupportQualityChecker} from './recommendation-support-quality'
export const SYSTEM_UTILITY_VERSION='step7d7-d8-system-utility-v1' as const
const pos=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n)&&n>0
const cap=(n:unknown,t:number)=>pos(n)?Math.min(1,n/t):0
const cmp=(a:string,b:string)=>a<b?-1:a>b?1:0
export function systemPolicy(plan:RecommendationPlan){
 const w=plan.workload,office=plan.purpose==='office',heavy=['4k-editing','complex-scene'].includes(w),editing=['fhd-editing','4k-editing'].includes(w),preset=planPolicy(plan)
 const high=highRefreshTarget(plan),importance=preset.preset.importance
 return {version:SYSTEM_UTILITY_VERSION,importance:high?{...importance,cpu:importance.cpu*1.5,gpu:importance.gpu*1.5}:importance,ramTargetGB:Math.max(preset.minRamGB,heavy?64:w==='multitasking'||w==='advanced-office'||!office?32:16),ssdTargetGB:Math.max(preset.minSsdGB,heavy||editing?2000:1000),ssdReadTarget:editing||heavy?7000:3500,ssdWriteTarget:editing||heavy?5000:2000,cpuSaturation:high?1:office?.85:w==='gpu-rendering'?.70:.95,gpuSaturation:office?1:w==='cpu-rendering'?.70:1,costPenalty:high?.025:office?.25:.075,boardWeight:1.1,psuWeight:1.0,coolerWeight:1.2,caseWeight:.6,nearBestTolerance:high?.005:.025,meaningfulGain:.0125}
}
/** Local support-only CPU proxy: same series, exact identity and matching thread count.
 * Absent proxy gives no positive credit, NOT an invented performance score. */
export function utilityCore(c:BuildCandidate,slot:'cpu'|'vga',catalog:BenchmarkCatalog,plan:RecommendationPlan):BenchmarkEvidence|null{
 const e=c.assessment.coreEvidence[slot];if(!e)return null;if(e.primary)return e.primary
 if(slot==='cpu'&&plan.workload==='gpu-rendering'&&c.parts.cpu){const proxy=catalog.lookup(e.identity,'ob-x264-fhd-cpu');const threads=readRecommendationEvidence('cpu',c.parts.cpu).evidence.threadCount.value;return proxy&&threads===proxy.observation.expectedThreads?proxy:null}
 return null
}
export function relativeEvidence(e:BenchmarkEvidence|null,ref:BenchmarkEvidence|null):number|null{
 if(!e||!ref||compareBenchmarkEvidence(e,ref)===null)return null
 return e.series.unit==='milliseconds'?ref.observation.score/e.observation.score:e.observation.score/ref.observation.score
}
export type SystemReferences={cpu:BenchmarkEvidence|null;vga:BenchmarkEvidence|null}
export function rankSystemCandidates(candidates:readonly BuildCandidate[],plan:RecommendationPlan,catalog:BenchmarkCatalog,fixedRefs?:SystemReferences,hybrid=false){
 const policy=systemPolicy(plan),first=candidates[0]?.branch;if(!first)return []
 // Never compare unmeasured integrated graphics against discrete scores. Branch preference is retained from baseline.
 const group=candidates.filter(c=>c.branch===first),refs:{cpu:BenchmarkEvidence|null;vga:BenchmarkEvidence|null}={cpu:null,vga:null}
 for(const c of group)for(const s of ['cpu','vga'] as const){const e=utilityCore(c,s,catalog,plan),r=refs[s];if(e&&(!r||compareBenchmarkEvidence(e,r)===1))refs[s]=e}
 if(fixedRefs){refs.cpu=fixedRefs.cpu;refs.vga=fixedRefs.vga}
 const quality=createSupportQualityChecker()
 return group.map(c=>{
  const p=c.parts,cpu=resolveEffectiveSpecs(p.cpu!),mb=resolveEffectiveSpecs(p.mb!),ram=resolveEffectiveSpecs(p.memory!),ssd=ssdPerformanceReference(p.ssd!,p.mb!,p.cpu),psu=resolveEffectiveSpecs(p.power!),box=resolveEffectiveSpecs(p.case!),gpu=p.vga?resolveEffectiveSpecs(p.vga):null
  const cpuRatio=relativeEvidence(utilityCore(c,'cpu',catalog,plan),refs.cpu),gpuRatio=relativeEvidence(utilityCore(c,'vga',catalog,plan),refs.vga)
  const speed=ramSpeedReference(p.memory!,p.cpu!,p.mb!),ramSpeedTarget=ram.ddr==='DDR5'?5600:ram.ddr==='DDR4'?3200:1600
  const ramValue=.8*cap(ram.capacityGb,policy.ramTargetGB)+.15*cap(speed.declaredCeilingMtS,ramSpeedTarget)+.05*(p.memory?.ramPurchase?.singlePackage?1:0)
  // Unverified link: only partial credit for product declarations; never claim installed speed.
  const read=ssd.readUpperOnVerifiedSlotMBps??ssd.deviceReadUpperMBps,write=ssd.writeUpperOnVerifiedSlotMBps??ssd.deviceWriteUpperMBps,linkFactor=ssd.bestVerifiedSlotLinkMBps!==null?1:.65
  const ssdValue=.45*cap(ssd.capacityGb,policy.ssdTargetGB)+.15*(ssd.kind==='nvme'?1:0)+linkFactor*(.2*cap(read,policy.ssdReadTarget)+.15*cap(write,policy.ssdWriteTarget))+.05*(ssd.nand==='TLC'||ssd.nand==='MLC'?1:0)
  const cpuGens=cpu.cpuPcieGenerations,gen=gpu&&Array.isArray(cpuGens)&&cpuGens.length&&pos(gpu.gpuPcieGeneration)&&pos(mb.mbGpuPcieGeneration)?Math.min(Math.max(...cpuGens),gpu.gpuPcieGeneration,mb.mbGpuPcieGeneration):null
  const gpuLink=gpu&&pos(gpu.gpuPcieLanes)&&pos(mb.mbGpuPcieLanes)?pcieBandwidthMBps(gen,Math.min(gpu.gpuPcieLanes,mb.mbGpuPcieLanes)):null
  const gpuDevice=gpu?pcieBandwidthMBps(gpu.gpuPcieGeneration,gpu.gpuPcieLanes):null
  const checks=quality(p,c.branch,true),reviewedBoard=(checks.find(x=>x.id==='d6-board-power')?.status==='meets-policy'?1:0),reviewedCpu=(checks.find(x=>x.id==='d6-cpu-chipset')?.status==='meets-policy'?1:0)
  const boardValue=.22*cap(mb.memorySlots,4)+.23*cap(mb.m2Slots,2)+.12*cap(mb.mbUsbAPortsDeclared,6)+.08*cap(mb.mbSystemFanHeaders,3)+.20*reviewedBoard+.05*reviewedCpu+.10*(gpu?gpuLink!==null&&gpuDevice!==null?cap(gpuLink,gpuDevice):0:cap(mb.mbSataPorts,4))
  const grade=readPsuEfficiencyGrade(p.power).value,psuValue=.50*(grade?cap(PSU_GRADES.indexOf(grade)+1,4):0)+.25*cap(psu.psuWarrantyYears,7)+.25*cap(psu.psuDeclaredProtections?.length,6)
  const watts=readCpuPower(p.cpu).watts,rating=readCoolerThermalRating(p.cooler).value,coolingValue=c.supportPolicy.cooling.reviewedRecommendation?1:pos(watts)&&pos(rating)?cap(rating/watts,hybrid?2:1.25)*(c.supportPolicy.cooling.maximumKnown?1:.65):0
  const caseValue=hybrid&&gpu? .7*cap(box.caseIncludedFanCount,3)+.3*(pos(box.maxGpuLengthMm)&&pos(gpu.gpuLengthMm)?cap(box.maxGpuLengthMm-gpu.gpuLengthMm,30):0):cap(box.caseIncludedFanCount,3)
  const qualityPsu=hybrid?.8*psuValue+.2*(pos(psu.psu12vRatedW)||psu.psu12vRailMode==='single'&&pos(psu.psu12vAmps)?1:0):psuValue
  const values={cpu:cap(cpuRatio,policy.cpuSaturation),gpu:gpuRatio!==null?cap(gpuRatio,policy.gpuSaturation):plan.workload==='cpu-rendering'?cap(gpu?.vramGb,4):0,ram:ramValue,ssd:ssdValue,board:boardValue,psu:qualityPsu,cooler:coolingValue,case:caseValue}
  const weights={...policy.importance,gpu:c.branch==='integrated'?0:policy.importance.gpu,board:policy.boardWeight,psu:policy.psuWeight,cooler:policy.coolerWeight,case:policy.caseWeight}
  const keys=Object.keys(values) as (keyof typeof values)[],benefit=keys.reduce((s,k)=>s+values[k]*weights[k],0)/keys.reduce((s,k)=>s+weights[k],0)
  const utility=benefit-policy.costPenalty*c.cost.total/plan.maxBudget
  return {candidate:c,utility,benefit,values,weights,ratios:{cpu:cpuRatio,gpu:gpuRatio},reference:{cpu:refs.cpu?{seriesId:refs.cpu.series.id,score:refs.cpu.observation.score}:null,gpu:refs.vga?{seriesId:refs.vga.series.id,score:refs.vga.observation.score}:null},ssd,ramSpeed:speed,ramGB:ram.capacityGb??null,gpuLinkMBps:gpuLink,policy}
 }).sort((a,b)=>b.utility-a.utility||a.candidate.cost.total-b.candidate.cost.total||cmp(JSON.stringify(a.candidate.ids),JSON.stringify(b.candidate.ids)))
}
type Ranked=ReturnType<typeof rankSystemCandidates>[number]
/** A = value within a narrow policy tolerance. B = materially better utility without a large core regression.
 * Relative-score changes are within the same cohort, not predicted application improvement. */
export function chooseSystemResults(ranked:readonly Ranked[]){
 const top=ranked[0];if(!top)return {base:null,improved:null}
 const safe=(a:Ranked,b:Ranked)=>['cpu','gpu'].every(k=>{const x=a.ratios[k as 'cpu'|'gpu'],y=b.ratios[k as 'cpu'|'gpu'];return x===null?true:y!==null&&y>=x*.95})
 const near=ranked.filter(r=>top.utility-r.utility<=top.policy.nearBestTolerance&&safe(top,r)).sort((a,b)=>a.candidate.cost.total-b.candidate.cost.total||b.utility-a.utility)
 const base=near[0]??top
 const meaningful=(a:Ranked,b:Ranked)=>['cpu','gpu'].some(k=>{const x=a.ratios[k as 'cpu'|'gpu'],y=b.ratios[k as 'cpu'|'gpu'];return x!==null&&y!==null&&y>=x*1.05})||pos(a.ramGB)&&pos(b.ramGB)&&b.ramGB>=a.ramGB*1.5||pos(a.ssd.capacityGb)&&pos(b.ssd.capacityGb)&&b.ssd.capacityGb>=a.ssd.capacityGb*1.5||(['ram','ssd','board','psu','cooler','case'] as const).some(k=>b.values[k]-a.values[k]>=.15)
 const improved=ranked.find(r=>r!==base&&r.utility-base.utility>=top.policy.meaningfulGain&&safe(base,r)&&meaningful(base,r))??null
 return {base:improved?base:top,improved}
}
