/** Step 5-C. Versioned shared survey contract. Does not silently interpret legacy URLs. */
import { PURPOSES, getWorkloadPolicy, isPurpose, type Purpose, type Workload } from './workload-policy'
export const REQUIREMENTS_VERSION = 1 as const
export const BUDGET_OPTIONS = [800000, 1000000, 1500000, 2000000, 2500000, 3000000] as const
export const RAM_OPTIONS = [8, 16, 32, 64] as const
// Advertised decimal GB minimums. Existing normalized 1TB=1024GB also meets 1000GB.
export const SSD_OPTIONS = [500, 1000, 2000, 4000] as const
export const CASE_SIZES = {
  'no-preference': '상관없음', 'full-tower': '빅타워', 'mid-tower': '미들타워',
  'mini-tower': '미니타워', 'mini-itx': '소형 ITX 조립 PC',
} as const
export type CaseSize = keyof typeof CASE_SIZES
export type CpuBrand = 'any' | 'intel' | 'amd'
export type GpuBrand = 'any' | 'nvidia' | 'amd'
export type GraphicsMode = 'auto' | 'discrete' | 'prefer-integrated'
export const CPU_BRAND_OPTIONS = {any:'상관없음',intel:'Intel',amd:'AMD'} as const
export const GRAPHICS_OPTIONS = {
  any:{label:'상관없음',gpuBrand:'any',graphicsMode:'auto'},
  nvidia:{label:'NVIDIA',gpuBrand:'nvidia',graphicsMode:'discrete'},
  amd:{label:'AMD Radeon',gpuBrand:'amd',graphicsMode:'discrete'},
  integrated:{label:'내장 그래픽 우선',gpuBrand:'any',graphicsMode:'prefer-integrated'},
} as const
/** UI direct entry in 만원, converted exactly to integer won. No rounding or unbounded sentinel. */
export function parseBudgetManwonInput(input:unknown): number | null {
  if(typeof input!=='string') return null
  const match=input.trim().match(/^(\d+)(?:\.(\d{1,4}))?$/)
  if(!match) return null
  const won=Number(match[1])*10000+Number((match[2]||'').padEnd(4,'0'))
  return Number.isSafeInteger(won)&&won>0?won:null
}
export interface SurveyRequirements {
  schemaVersion: typeof REQUIREMENTS_VERSION
  purpose: Purpose
  workload: Workload
  maxBudget: number
  minRamGB: number
  minSsdGB: number
  caseSize: CaseSize
  cpuBrand: CpuBrand
  gpuBrand: GpuBrand
  graphicsMode: GraphicsMode
}
export type RequirementsResult = { ok: true; value: SurveyRequirements } | { ok: false; errors: string[] }
const keys = ['schemaVersion','purpose','workload','maxBudget','minRamGB','minSsdGB','caseSize','cpuBrand','gpuBrand','graphicsMode'] as const
const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k)
const oneOf = (value: unknown, allowed: readonly unknown[]) => allowed.includes(value)
export function parseSurveyRequirements(input: unknown): RequirementsResult {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {ok:false,errors:['설문 객체가 필요합니다.']}
  const r = input as Record<string, unknown>
  const errors: string[] = []
  if (Object.keys(r).some(k => !oneOf(k, keys)) || keys.some(k => !own(r, k))) errors.push('설문 필드 누락 또는 지원하지 않는 필드')
  if (r.schemaVersion !== REQUIREMENTS_VERSION) errors.push('지원하지 않는 설문 버전')
  if (!isPurpose(r.purpose) || !getWorkloadPolicy(r.purpose,r.workload)) errors.push('사용 목적과 하위 작업 불일치')
  if (typeof r.maxBudget !== 'number' || !Number.isSafeInteger(r.maxBudget) || r.maxBudget <= 0) errors.push('최대 예산은 양의 정수 원 단위여야 합니다.')
  if (!oneOf(r.minRamGB, RAM_OPTIONS)) errors.push('지원하지 않는 최소 RAM 용량')
  if (!oneOf(r.minSsdGB, SSD_OPTIONS)) errors.push('지원하지 않는 최소 SSD 용량')
  if (typeof r.caseSize !== 'string' || !own(CASE_SIZES,r.caseSize)) errors.push('지원하지 않는 조립용 케이스 크기')
  if (!oneOf(r.cpuBrand,['any','intel','amd'])) errors.push('지원하지 않는 CPU 제조사')
  if (!oneOf(r.gpuBrand,['any','nvidia','amd'])) errors.push('지원하지 않는 GPU 제조사')
  if (!oneOf(r.graphicsMode,['auto','discrete','prefer-integrated'])) errors.push('지원하지 않는 그래픽 구성')
  if (r.gpuBrand !== 'any' && r.graphicsMode !== 'discrete') errors.push('외장 GPU 제조사 지정 시 외장 그래픽 구성이 필요합니다.')
  if (errors.length) return {ok:false,errors}
  // Copy only validated fields. Never preserve arbitrary client fields.
  return {ok:true,value:Object.fromEntries(keys.map(k=>[k,r[k]])) as unknown as SurveyRequirements}
}
export function encodeSurveyRequirements(value: SurveyRequirements): string {
  const result = parseSurveyRequirements(value)
  if (result.ok === false) throw new Error(result.errors.join('; '))
  return JSON.stringify(result.value)
}
export function decodeSurveyRequirements(value: unknown): RequirementsResult {
  if (typeof value !== 'string' || value.length > 4096) return {ok:false,errors:['설문 전달 형식 오류']}
  try { return parseSurveyRequirements(JSON.parse(value)) }
  catch { return {ok:false,errors:['설문 JSON 형식 오류']} }
}
/** Explicit NVIDIA/AMD is hard. "Integrated first" is a preference, not a ban on discrete GPUs. */
export function allowsIntegratedGpu(r: SurveyRequirements): boolean {
  return r.gpuBrand === 'any' && r.graphicsMode !== 'discrete'
}
/** Maps to existing engineering verification size values; no legacy label inference. */
export function engineeringOptionsFor(r: SurveyRequirements) {
  return {requestedSize:r.caseSize, allowIntegratedGpu:allowsIntegratedGpu(r)}
}
export function describeSurveyRequirements(r: SurveyRequirements) {
  const gpuLabel = r.gpuBrand === 'nvidia' ? 'NVIDIA' : r.gpuBrand === 'amd' ? 'AMD Radeon' : r.graphicsMode === 'prefer-integrated' ? '내장 그래픽 우선' : r.graphicsMode === 'discrete' ? '외장 그래픽 필수 (제조사 상관없음)' : '상관없음'
  return {purpose:PURPOSES[r.purpose].label, workload:getWorkloadPolicy(r.purpose,r.workload)?.label, budget:`${r.maxBudget.toLocaleString('ko-KR')}원 이하`, ram:`${r.minRamGB}GB 이상`, ssd:r.minSsdGB>=1000?`${r.minSsdGB/1000}TB 이상`:`${r.minSsdGB}GB 이상`, size:CASE_SIZES[r.caseSize], cpu:r.cpuBrand==='intel'?'Intel':r.cpuBrand==='amd'?'AMD':'상관없음', gpu:gpuLabel}
}
