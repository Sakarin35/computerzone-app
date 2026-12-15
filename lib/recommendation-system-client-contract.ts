/** Browser-only validation/projection for the private E1/E2 result. Never authorizes writes. */
import {BUILD_SLOTS,type BuildSlot} from './component-categories'
import {encodeRecommendationPlan,parseRecommendationPlan,planPolicy,type RecommendationPlan} from './recommendation-plan'
import {validDocumentId} from './recommendation-v2-catalog'
import {systemCalibration} from './recommendation-system-calibration'
import {validateV2Build} from './recommendation-v2-client-contract'
import type {runSystemRecommendation} from './recommendation-system-api'
type ApiBody=Awaited<ReturnType<typeof runSystemRecommendation>>['body']
export type SystemSelected=Extract<ApiBody,{kind:'system-selected'}>
export type SystemResult=SystemSelected['base']
export type SystemClientResponse=ApiBody
const obj=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==='object'&&!Array.isArray(x)
const text=(x:unknown):x is string=>typeof x==='string'&&x.trim().length>0
const strings=(x:unknown):x is string[]=>Array.isArray(x)&&x.every(text)
const nonnegative=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>=0
const int=(x:unknown):x is number=>nonnegative(x)&&Number.isSafeInteger(x)
const positive=(x:unknown):x is number=>nonnegative(x)&&x>0
const posInt=(x:unknown):x is number=>int(x)&&x>0
const nullableNumber=(x:unknown)=>x===null||positive(x)
const nullableInt=(x:unknown)=>x===null||int(x)
const bool=(x:unknown)=>typeof x==='boolean'
const samePlan=(x:unknown,p:RecommendationPlan)=>{const parsed=parseRecommendationPlan(x);return parsed.ok&&encodeRecommendationPlan(parsed.value)===encodeRecommendationPlan(p)}
const sources=new Set(['openbenchmarking.org','www.pugetsystems.com','pugetsystems.com','opendata.blender.org'])
export function safeBenchmarkUrl(x:unknown):x is string{try{if(!text(x))return false;const u=new URL(x);return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&sources.has(u.hostname)}catch{return false}}
function validSelectionMeta(m:Record<string,unknown>){
 if(m.hybridPolicy===undefined)return m.providerCalls===0&&m.selection===undefined
 if(m.hybridPolicy!=='step7-hybrid-portfolio-v1'||m.promptVersion!=='step7-hybrid-selection-v5'||!int(m.candidateCount)||m.candidateCount>12)return false
 if(m.selection===undefined)return m.providerCalls===0&&m.candidateCount===0
 const s=m.selection;if(!obj(s)||!['rule-only','ai-selected','ai-fallback','single-candidate'].includes(String(s.status))||!text(s.selectedBuildId)||!strings(s.reasonCodes)||!strings(s.evidenceIds)||s.providerCalls!==m.providerCalls)return false
 const called=s.status==='ai-selected'||s.status==='ai-fallback';if(m.providerCalls!==(called?1:0))return false
 if(s.status==='ai-selected')return s.failure===null&&s.reasonCodes.length>0&&s.evidenceIds.length>0
 return s.reasonCodes.length===0&&s.evidenceIds.length===0&&(s.status==='ai-fallback'?text(s.failure):s.failure===null)
}
function checkMeta(m:unknown,p:RecommendationPlan){return obj(m)&&m.policyVersion===systemCalibration(p).version&&m.datasetVersion==='cz-local-research-v1-20261212'&&validSelectionMeta(m)&&['searchNodes','profileRuns','catalogCount','heldListings','addedValues','selectedReads'].every(k=>int(m[k]))&&bool(m.searchLimited)}
function checkRank(x:unknown,p:RecommendationPlan):x is SystemResult{
 if(!obj(x)||!validateV2Build(x.build,p)||!obj(x.build)||!Array.isArray(x.build.parts)||!obj(x.ram)||!obj(x.ssd)||!obj(x.utilityDimensions)||!obj(x.coreRatios)||!Array.isArray(x.coreEvidence)||!Array.isArray(x.supportQuality)||typeof x.utility!=='number'||!Number.isFinite(x.utility))return false
 const r=x.ram,s=x.ssd,parts=x.build.parts,mem=parts.find(t=>t.slot==='memory'),policy=planPolicy(p)
 if(!mem||!parts.every(t=>validDocumentId(t.listingId)&&posInt(t.quantity)&&posInt(t.unitPrice)&&t.unitPrice*t.quantity===t.price&&(t.slot==='memory'||t.quantity===1)))return false
 if(![1,2,4].includes(Number(r.quantity))||r.quantity!==mem.quantity||r.unitPrice!==mem.unitPrice||r.totalPrice!==mem.price||!posInt(r.unitCapacityGb)||!posInt(r.unitModules)||r.unitCapacityGb%r.unitModules!==0||r.totalCapacityGb!==r.unitCapacityGb*mem.quantity||r.totalModules!==r.unitModules*mem.quantity||![2,4].includes(Number(r.totalModules))||r.singlePackage!==(r.quantity===1)||!posInt(r.totalCapacityGb)||r.totalCapacityGb<policy.minRamGB)return false
 const speed=r.speed
 if(!obj(speed)||!['advertisedMtS','cpuAdvertisedMtS','boardAdvertisedMtS','declaredCeilingMtS'].every(k=>nullableNumber(speed[k]))||speed.actualMtS!==null||!bool(speed.requiresProfileCheck)||speed.fourModuleDeratingUnverified!==(r.totalModules===4))return false
 const declared=[speed.advertisedMtS,speed.cpuAdvertisedMtS,speed.boardAdvertisedMtS];if(speed.declaredCeilingMtS!==(declared.every(positive)?Math.min(...declared as number[]):null))return false
 if(!['nvme','sata'].includes(String(s.kind))||!positive(s.capacityGb)||s.capacityGb<policy.minSsdGB||!['generation','lanes','advertisedReadMBps','advertisedWriteMBps','deviceLinkMBps','deviceReadUpperMBps','deviceWriteUpperMBps','bestVerifiedSlotLinkMBps','readUpperOnVerifiedSlotMBps','writeUpperOnVerifiedSlotMBps','tbwTB','readIops','writeIops'].every(k=>nullableNumber(s[k]))||!nullableInt(s.boardM2Slots)||!int(s.verifiedCompatibleSlotCount)||!int(s.verifiedSlotLinkCount)||s.verifiedSlotLinkCount>s.verifiedCompatibleSlotCount||!bool(s.boardProtocolDeclared)||!(s.nand===null||text(s.nand))||!(s.dram===null||bool(s.dram))||!(s.heatsink===null||bool(s.heatsink))||s.actualReadMBps!==null||s.actualWriteMBps!==null)return false
 if(s.linkStatus!==(s.kind==='sata'?'not-nvme':s.bestVerifiedSlotLinkMBps===null?'unverified':'verified-compatible-slot-upper-bound'))return false
 if((s.bestVerifiedSlotLinkMBps===null)!==(s.verifiedSlotLinkCount===0))return false
 const ceiling=(a:unknown,b:unknown)=>positive(a)&&positive(b)?Math.min(a,b):null
 if(s.deviceReadUpperMBps!==ceiling(s.advertisedReadMBps,s.deviceLinkMBps)||s.deviceWriteUpperMBps!==ceiling(s.advertisedWriteMBps,s.deviceLinkMBps)||s.readUpperOnVerifiedSlotMBps!==ceiling(s.advertisedReadMBps,s.bestVerifiedSlotLinkMBps)||s.writeUpperOnVerifiedSlotMBps!==ceiling(s.advertisedWriteMBps,s.bestVerifiedSlotLinkMBps))return false
 const seen=new Set<string>()
 for(const e of x.coreEvidence){if(!obj(e)||(e.slot!=='cpu'&&e.slot!=='vga')||seen.has(e.slot)||!parts.some(t=>t.slot===e.slot)||!text(e.modelKey)||!text(e.seriesId)||!text(e.metric)||!text(e.publisher)||!positive(e.score)||!text(e.unit)||!posInt(e.sampleCount)||!safeBenchmarkUrl(e.sourceUrl)||!bool(e.supportProxy))return false;seen.add(e.slot)}
 if(!x.supportQuality.every(c=>obj(c)&&text(c.id)&&text(c.detail)&&(c.status==='meets-policy'||c.status==='unverified')&&Array.isArray(c.slots)&&c.slots.length>0&&c.slots.every(t=>BUILD_SLOTS.includes(t as BuildSlot)&&parts.some(p=>p.slot===t))))return false
 const dims=x.utilityDimensions,ratios=x.coreRatios
 return ['cpu','gpu','ram','ssd','board','psu','cooler','case'].every(k=>nonnegative(dims[k])&&Number(dims[k])<=1.00000001)&&['cpu','gpu'].every(k=>ratios[k]===null||nonnegative(ratios[k]))
}

export function parseSystemClientResponse(
  raw: unknown,
  p: RecommendationPlan
): SystemClientResponse | null {
  if (!obj(raw)) return null

  if (raw.kind === 'error')
    return text(raw.code) && text(raw.message)
      ? raw as SystemClientResponse
      : null

  if (!checkMeta(raw.meta,p)) return null

  if (raw.kind === 'empty')
    return text(raw.status) && text(raw.message)
      ? raw as SystemClientResponse
      : null

  if (
    raw.kind !== 'system-selected' ||
    !samePlan(raw.plan, p) ||
    raw.purchaseReady !== false ||
    !text(raw.verifiedAt) ||
    !Number.isFinite(Date.parse(raw.verifiedAt)) ||
    !strings(raw.limitations)
  ) return null

  if(obj(raw.meta)&&raw.meta.hybridPolicy!==undefined&&p.allocation.mode==='balanced'&&(raw.improved!==null||raw.tickets!==undefined))return null
  if(raw.tickets!==undefined&&(!obj(raw.tickets)||!opaqueTicket(raw.tickets.base)||(raw.improved===null?raw.tickets.improved!==null:!opaqueTicket(raw.tickets.improved))))return null

  const base = raw.base
  const improved = raw.improved

  if (!checkRank(base, p)) return null

  if (improved !== null) {
    if (!checkRank(improved, p)) return null
    if (improved.utility <= base.utility) return null
  }

  const c = raw.calibration
  if (
    !obj(c) ||
    c.version !== systemCalibration(p).version ||
    !obj(c.retention) ||
    !text(c.basis)
  ) return null

  return raw as SystemClientResponse
}

export const SYSTEM_SLOT_ORDER:readonly BuildSlot[]=['cpu','vga','mb','memory','ssd','power','case','cooler']
const fmt=(n:number|null,unit:string)=>n===null?'미확인':`${n.toLocaleString('ko-KR')} ${unit}`
const checkSlots:Record<BuildSlot,string[]>={cpu:['cpu-mb-socket','cpu-mb-ddr'],vga:['gpu-or-igpu','gpu-case-length','gpu-case-thickness'],mb:['cpu-mb-socket','cpu-mb-ddr','ram-slots','ram-capacity','board-case-form'],memory:['mb-ram-ddr','ram-purchase-totals','ram-cpu-capacity','ram-cpu-channels','ram-board-channels','ram-separate-kit-validation','ram-slots'],ssd:['ssd-mb-interface'],power:['psu-case-form','psu-case-depth','igpu-psu-headroom','gpu-psu-connectors'],case:['board-case-form','requested-size','gpu-case-length','gpu-case-thickness','cooler-case-height','psu-case-depth'],cooler:['cpu-cooler-socket','cooler-case-height']}
/** Describe actual selected fields, not invented causal or measured performance claims. */
export function describeSystemParts(result:SystemResult){
 const {build:b,ram:r,ssd:s}=result
 return SYSTEM_SLOT_ORDER.map(slot=>{
  const part=b.parts.find(p=>p.slot===slot),evidence=result.coreEvidence.find(e=>e.slot===slot),facts:string[]=[]
  if(!part)return {slot,part:null,evidence:null,facts:['외장 그래픽 미선택 · 내장 그래픽 구성. 실제 내장 GPU 성능 및 영상 출력 확인 필요.'],checks:[],support:[]}
  if(slot==='cpu'||slot==='vga')facts.push(evidence?'해당 용도의 통합 평가에 모델별 벤치마크 집계값을 사용했습니다.':'보조 부품으로 구성했습니다. 표시 가능한 별도 모델 성능 근거가 없습니다.')
  if(slot==='mb')facts.push(`선정 SSD 관련 M.2 슬롯 표기: ${fmt(s.boardM2Slots,'개')}. 개별 CPU BIOS 및 지속 전력 공급 검토 상태는 아래 근거를 확인하세요.`)
  if(slot==='memory')facts.push(`총 ${r.totalCapacityGb}GB · ${r.totalModules}개 모듈 · ${r.singlePackage?'단일 패키지':'별도 상품 구매'}`,`제품 표기 ${fmt(r.speed.advertisedMtS,'MT/s')} · CPU/보드/제품 표기 기준 상한 ${fmt(r.speed.declaredCeilingMtS,'MT/s')}. 실제 동작 속도 미확인.`,...(r.speed.requiresProfileCheck?['XMP/EXPO 프로필 확인 필요.']:[]),...(r.speed.fourModuleDeratingUnverified?['4개 모듈 장착 시 속도 저하 여부 미확인.']:[]))
  if(slot==='ssd')facts.push(`${fmt(s.capacityGb,'GB')} · ${s.kind==='nvme'?'NVMe':'SATA'}${s.generation!==null?` · PCIe ${s.generation}.0${s.lanes!==null?` x${s.lanes}`:''}`:''}`,`제품 표기 읽기 ${fmt(s.advertisedReadMBps,'MB/s')} / 쓰기 ${fmt(s.advertisedWriteMBps,'MB/s')}`,`확인된 호환 슬롯 연결 상한 ${fmt(s.bestVerifiedSlotLinkMBps,'MB/s')}. 실제 읽기·쓰기 속도 미확인.`,`NAND ${s.nand??'미확인'} · DRAM ${s.dram===null?'미확인':s.dram?'표기 있음':'표기 없음'} · TBW ${fmt(s.tbwTB,'TB')}`)
  if(slot==='power')facts.push(`시스템 전력 추정 ${fmt(b.power.estimated,'W')} · 권장 PSU ${fmt(b.power.recommended,'W')} · 선정 정격 ${fmt(b.power.selected,'W')}`,`80 PLUS 표기: ${b.power.grade??'미확인'} · 실측 안정성 및 인증기관 대조 미확인.`)
  if(slot==='cooler')facts.push(`CPU 전력 참고 ${fmt(b.cooling.cpuReferenceW,'W')} · 쿨러 표기 정격 ${fmt(b.cooling.ratedW,'W')}`,b.cooling.reason)
  if(slot==='case')facts.push('설문 크기와 부품별 장착 조건을 비교했습니다. 기본 팬 정보와 미확인 장착 조건을 확인하세요.')
  return {slot,part,evidence:evidence??null,facts,checks:b.checks.filter(c=>checkSlots[slot].includes(c.id)),support:result.supportQuality.filter(c=>c.slots.includes(slot))}
 })
}
export function compareSystemResults(a:SystemResult,b:SystemResult){
 const priceDelta=b.build.total-a.build.total
 const parts=SYSTEM_SLOT_ORDER.map(slot=>{const from=a.build.parts.find(p=>p.slot===slot),to=b.build.parts.find(p=>p.slot===slot);return {slot,from,to,changed:from?.name!==to?.name||from?.quantity!==to?.quantity||from?.price!==to?.price}})
 const benchmarks=a.coreEvidence.flatMap(from=>{const to=b.coreEvidence.find(e=>e.slot===from.slot&&e.seriesId===from.seriesId&&e.unit===from.unit&&e.supportProxy===from.supportProxy);return to?[{from,to}]:[]})
 return {priceDelta,parts,benchmarks,ramDelta:b.ram.totalCapacityGb-a.ram.totalCapacityGb,ssdDelta:b.ssd.capacityGb!-a.ssd.capacityGb!,utilityDelta:b.utility-a.utility}
}

const opaqueTicket=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)
export type ReplacementResponse={kind:'error';code:string;message:string}|{kind:'replacement-options';slot:BuildSlot;options:{ticket:string;result:SystemResult}[]}|{kind:'replacement-applied';slot:BuildSlot;ticket:string;result:SystemResult;verifiedAt:string}
export function parseReplacementResponse(raw:unknown,plan:RecommendationPlan,current:SystemResult,slot:BuildSlot):ReplacementResponse|null{
 if(!obj(raw))return null
 if(raw.kind==='error')return text(raw.code)&&text(raw.message)?raw as ReplacementResponse:null
 if(raw.slot!==slot)return null
 const locked=(value:unknown):value is SystemResult=>checkRank(value,plan)&&value.build.graphics===current.build.graphics&&BUILD_SLOTS.filter(s=>s!==slot).every(s=>{const a=current.build.parts.find(p=>p.slot===s),b=value.build.parts.find(p=>p.slot===s);return JSON.stringify(a)===JSON.stringify(b)})
 if(raw.kind==='replacement-options'&&Array.isArray(raw.options)&&raw.options.length<=5&&raw.options.every(o=>obj(o)&&opaqueTicket(o.ticket)&&locked(o.result))&&new Set(raw.options.map(o=>o.ticket)).size===raw.options.length)return raw as ReplacementResponse
 if(raw.kind==='replacement-applied'&&opaqueTicket(raw.ticket)&&locked(raw.result)&&text(raw.verifiedAt)&&Number.isFinite(Date.parse(raw.verifiedAt)))return raw as ReplacementResponse
 return null
}
