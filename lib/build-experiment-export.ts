/** 4단계 M1 — 추천 8부품 견적을 재현 가능한 연구 표본으로 내보내는 순수 함수. */
import { summarizeBuildVerification, type ReportVerification } from './build-verification-presentation'
export interface ExportPart { name?: string; price?: number }
export interface ExperimentExportOptions {
  verification: ReportVerification & {price?: {total?:number;withinBudget?:boolean|null}}
  parts: Record<string, ExportPart>
  scenario: {purpose: string; budget: string; size?: string; ramMin?: string; ssdMin?: string}
  origin: 'recommend-result' | 'quote'
  capturedAt?: string
}
const slots = ['cpu','mb','memory','vga','ssd','power','case','cooler'] as const
export function makeBuildExperimentRecord(options: ExperimentExportOptions) {
  const {verification, parts, scenario, origin} = options
  const summary = summarizeBuildVerification(verification)
  return {
    recordVersion: 'step4-m1-1',
    evidenceType: '공개규격_기반_견적_사전검사',
    assemblyTestPerformed: false,
    capturedAt: options.capturedAt || new Date().toISOString(),
    verifiedAt: verification.verifiedAt || null,
    origin,
    scenario: {purpose:scenario.purpose, budget:scenario.budget, size:scenario.size || '', ramMin:scenario.ramMin || '', ssdMin:scenario.ssdMin || ''},
    components: slots.filter(slot => parts[slot]).map(slot => ({
      slot, name: String(parts[slot].name || ''),
      price: Number.isFinite(parts[slot].price) ? Number(parts[slot].price) : null,
    })),
    result: {
      status:summary.status, dbStatus: verification.dbStatus || null,
      checks: (verification.compatibility?.checks || []).map(item => ({id:item.id,status:item.status,detail:item.detail})),
      counts:summary.counts,
      requirementsStatus:verification.requirements?.status || null,
      dbCheckCount:verification.dbChecks?.length || 0,
      priceTotal:Number.isFinite(verification.price?.total) ? Number(verification.price?.total) : null,
      withinBudget:verification.price?.withinBudget ?? null,
    },
    caveat:summary.assemblyNotice,
  }
}

/** 브라우저에서 직접 버튼을 눌렀을 때만 실행. 기록은 Firestore에 저장되지 않음. */
export function downloadBuildExperimentRecord(record: ReturnType<typeof makeBuildExperimentRecord>) {
  const blob = new Blob([JSON.stringify(record, null, 2)], {type:'application/json;charset=utf-8'})
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `step4-m1-experiment-${record.origin}-${new Date().toISOString().replace(/[:.]/g,'-')}.json`
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}
