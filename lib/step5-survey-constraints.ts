/** Step 5-C deterministic hard requirements on canonical candidate records. No IO; not a DB verifier. */
import { BUILD_SLOTS, normalizeBuildSlot, type BuildSlot } from './component-categories'
import { resolveEffectiveSpecs, type FirestoreSpecsFields } from './component-specs-schema'
import { isAutoRecommendationCandidate } from './step4-auto-recommendation-policy'
import { normalizeComponent } from './component-normalization'
import { checkEngineeringCompatibility, type EngineeringPart } from './engineering-compatibility'
import { getWorkloadPolicy, WORKLOAD_POLICY_VERSION } from './workload-policy'
import { allowsIntegratedGpu, engineeringOptionsFor, parseSurveyRequirements, type SurveyRequirements, type CaseSize } from './recommendation-requirements'

export type SurveyCandidate = FirestoreSpecsFields & Pick<EngineeringPart,"catalogScreening"|"ramPurchase"> & {id:string; name:string; price:number; category?:string; description?:string}
export type SurveyBuild = Partial<Record<BuildSlot,SurveyCandidate>>
export type ConstraintCheck = {slot:BuildSlot | 'build'; code:string; detail:string}
const compact = (v: unknown) => typeof v === 'string' ? v.normalize('NFKC').toLowerCase().replace(/[\s_-]/g,'') : ''
const positive = (v:unknown):v is number => typeof v==='number' && Number.isFinite(v) && v>0
/** Only actual case classes; Mini-PC/NUC/AIO/barebone are not a case class. */
export function normalizeSurveyCaseSize(value:unknown): Exclude<CaseSize,'no-preference'> | null {
  const v=typeof value==='string'?value.trim().toLowerCase():''
  if (/^(빅타워|full\s*-?\s*tower)$/.test(v)) return 'full-tower'
  if (/^(미들타워|미드타워|mid\s*-?\s*tower)$/.test(v)) return 'mid-tower'
  if (/^(미니타워|mini\s*-?\s*tower)$/.test(v)) return 'mini-tower'
  if (/^(미니\s*-?\s*itx|mini\s*-?\s*itx)(\([^()]+\))?$/.test(v)) return 'mini-itx'
  return null
}
const systemType = /(?:미니\s*PC|mini[\s-]*pc|완제품|베어본|barebone|올인원\s*(?:PC|컴퓨터)|all[\s-]*in[\s-]*one\s*(?:pc|computer))/i
const caseOnly = /(?:케이스|\bcase\b|chassis)/i
/** Explicit complete/barebone system labels. A Mini-PC case explicitly described as a chassis is not rejected merely by its name. */
export function isNonAssemblySystem(part: Pick<SurveyCandidate,'name'|'specs'|'description'>): boolean {
  const labels = [...String(part.specs || part.description || '').matchAll(/(?:제품\s*(?:상세\s*)?(?:분류|종류)|케이스\s*크기)\s*[:：]?\s*([^\n]{1,90})/gi)].map(m=>m[1].trim())
  if (labels.some(label=>systemType.test(label) && !caseOnly.test(label))) return true
  return systemType.test(part.name) && !caseOnly.test(part.name)
}
export function checkSurveyCandidate(slot: BuildSlot, part: SurveyCandidate, r: SurveyRequirements): ConstraintCheck[] {
  const issues: ConstraintCheck[]=[]
  const issue=(code:string,detail:string)=>issues.push({slot,code,detail})
  if (!part || typeof part.id!=='string' || !part.id.trim() || /[/\\]/.test(part.id) || typeof part.name!=='string' || !part.name.trim()) {
    issue('invalid-product','상품 ID 또는 이름 오류');return issues
  }
  if (part.category!==undefined && (typeof part.category!=='string' || normalizeBuildSlot(part.category)!==slot)) issue('wrong-category','DB 카테고리 불일치')
  if (!isAutoRecommendationCandidate(part)) issue('not-candidate','자동 추천 candidate 전용 정책 미충족')
  if (isNonAssemblySystem(part)) issue('non-assembly-system','완제품 미니 PC·베어본 등 비조립 제품 제외')
  if (!Number.isSafeInteger(part.price) || part.price<=0 || (slot==='cpu' && part.price<10000)) issue('invalid-price','유효한 부품 가격 정보 부족')
  else if (part.price>r.maxBudget) issue('over-budget','개별 부품 가격이 전체 예산 초과')
  const type=normalizeComponent(slot,part).eligibility
  if (!type.eligible) issue('ineligible-product',type.reason)
  const s=resolveEffectiveSpecs(part)
  if (slot==='cpu' && r.cpuBrand!=='any' && compact(s.cpuBrand)!==r.cpuBrand) issue('cpu-brand','지정 CPU 제조사와 불일치 또는 미확인')
  if (slot==='vga' && r.gpuBrand!=='any' && compact(s.chipsetBrand)!==r.gpuBrand) issue('gpu-brand','지정 GPU 칩셋 제조사와 불일치 또는 미확인')
  if (slot==='memory' || slot==='ssd') {
    const min=slot==='memory'?r.minRamGB:r.minSsdGB
    if (!positive(s.capacityGb) || s.capacityGb<min) issue('minimum-capacity',`최소 ${min}GB 미충족 또는 정규화 용량 미확인`)
  }
  if (slot==='case' && /^(?:미니pc|minipc|완제품|베어본|barebone|올인원|allinone)$/.test(compact(s.caseSize))) issue('non-assembly-size','완제품형 크기는 조립용 케이스 규격이 아님')
  if (slot==='case' && r.caseSize!=='no-preference' && normalizeSurveyCaseSize(s.caseSize)!==r.caseSize) issue('case-size','지정 케이스 크기 미충족 또는 미확인')
  if (slot==='mb' && r.caseSize==='mini-itx' && !['itx','mitx','miniitx'].includes(compact(s.formFactor))) issue('itx-board','Mini-ITX 보드 규격 미충족 또는 미확인')
  return issues
}
/** Preserve every eligible candidate in input order. No arbitrary ranking, fixed model or quota. */
export function filterSurveyCandidates(slot:BuildSlot, parts:readonly SurveyCandidate[], r:SurveyRequirements) {
  const parsed=parseSurveyRequirements(r)
  if (parsed.ok===false) throw new Error(parsed.errors.join('; '))
  const candidates:SurveyCandidate[]=[]
  const rejected:{id:string;issues:ConstraintCheck[]}[]=[]
  for (const part of parts) {
    const issues=checkSurveyCandidate(slot,part,parsed.value)
    if (issues.length) rejected.push({id:part?.id||'',issues})
    else candidates.push(part)
  }
  return {candidates,rejected}
}
/** Preflight on a server-controlled canonical snapshot, 1 product/kit per slot. Existing DB verifier remains required.
 * Unlike physical unknowns, unconfirmed hard survey requirements must not be treated as satisfied. */
export function assessSurveyBuild(parts:SurveyBuild, r:SurveyRequirements) {
  const parsed=parseSurveyRequirements(r)
  if(parsed.ok===false) throw new Error(parsed.errors.join('; '))
  r=parsed.value
  const issues:ConstraintCheck[]=[]
  let total=0, totalKnown=true
  for(const key of Object.keys(parts)) if(!BUILD_SLOTS.includes(key as BuildSlot)) issues.push({slot:'build',code:'unknown-slot',detail:`알 수 없는 슬롯: ${key}`})
  for(const slot of BUILD_SLOTS){
    const part=parts[slot]
    if(!part){
      if(slot==='vga' && allowsIntegratedGpu(r)) {
        if(resolveEffectiveSpecs(parts.cpu||{}).hasIntegratedGpu!==true) issues.push({slot:'cpu',code:'igpu-unconfirmed',detail:'외장 GPU 생략 시 내장 그래픽 탑재 확인 필요'})
      } else issues.push({slot,code:'missing-part',detail:'필수 부품 누락'})
      continue
    }
    issues.push(...checkSurveyCandidate(slot,part,r))
    if(Number.isSafeInteger(part.price)&&part.price>0) total+=part.price
    else totalKnown=false
  }
  if(!Number.isSafeInteger(total)) totalKnown=false
  if(!totalKnown) issues.push({slot:'build',code:'invalid-total',detail:'총액을 확정할 수 없음'})
  else if(total>r.maxBudget) issues.push({slot:'build',code:'budget-exceeded',detail:`예산 초과: ${total} / ${r.maxBudget}`})
  // 4단계 검증기를 수정하지 않고 그대로 사용한다.
  const compatibility=checkEngineeringCompatibility(parts,engineeringOptionsFor(r))
  // Motherboard display output availability is not a confirmed structured field yet.
  const extraUnverified = !parts.vga && allowsIntegratedGpu(r) ? ['메인보드 영상 출력 및 작업별 내장 GPU 성능 확인 필요'] : []
  const status = issues.length || compatibility.status==='fail' ? 'fail' : compatibility.status==='unverified' || extraUnverified.length ? 'unverified' : 'pass'
  return {status,hardRequirementsSatisfied:issues.length===0 && compatibility.status!=='fail',total:totalKnown?total:null,issues,compatibility,extraUnverified,canConsiderForRecommendation:status!=='fail'}
}

/** Common entry point for future Tool Calling request context. The catalog is a trusted server-side
 * snapshot, not user-supplied products. No candidate ranking or performance estimate is invented.
 * Counts/rejections and policy version can be persisted in experiment records later. */
export function prepareSurveyRecommendation(catalog: Partial<Record<BuildSlot,readonly SurveyCandidate[]>>, input:unknown) {
  const parsed=parseSurveyRequirements(input)
  if(parsed.ok===false) return parsed
  const requirements=parsed.value
  const policy=getWorkloadPolicy(requirements.purpose,requirements.workload)!
  const candidates:Record<string,SurveyCandidate[]>={}
  const diagnostics:Record<string,{inputCount:number;acceptedCount:number;rejectedCount:number;reasons:Record<string,number>}>={}
  const missingSlots:BuildSlot[]=[]
  for(const slot of BUILD_SLOTS){
    const inputParts=catalog[slot]||[]
    const result=filterSurveyCandidates(slot,inputParts,requirements)
    candidates[slot]=result.candidates
    const reasons:Record<string,number>={}
    for(const rejected of result.rejected) for(const reason of new Set(rejected.issues.map(i=>i.code))) reasons[reason]=(reasons[reason]||0)+1
    diagnostics[slot]={inputCount:inputParts.length,acceptedCount:result.candidates.length,rejectedCount:result.rejected.length,reasons}
    if(!result.candidates.length && (slot!=='vga'||!allowsIntegratedGpu(requirements))) missingSlots.push(slot)
  }
  if(!candidates.vga.length && allowsIntegratedGpu(requirements) && !candidates.cpu.some(p=>resolveEffectiveSpecs(p).hasIntegratedGpu===true)) missingSlots.push('vga')
  return {ok:true as const,requirements,policy,policyVersion:WORKLOAD_POLICY_VERSION,candidates,diagnostics,missingSlots}
}
