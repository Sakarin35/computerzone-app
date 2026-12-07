/**
 * 4단계 M1 — 공개 사양 기반 검사 결과를 사용자에게 설명하기 위한 순수 함수.
 * 엄격한 판정 엔진을 바꾸거나 미확인 규격을 pass로 승격하지 않는다.
 * '조건부'는 근거가 별도로 확인된 경우에만 판정할 수 있으므로 여기서 추정하지 않는다.
 */
export type ReportStatus = 'pass' | 'unverified' | 'fail'
export interface ReportCheck {id: string; status: ReportStatus; detail: string; slots?: string[]}
export interface ReportVerification {
  status: ReportStatus
  dbStatus?: 'pass' | 'fail'
  dbChecks?: {match: boolean; category?: string; reason?: string}[]
  compatibility?: {status: ReportStatus; checks?: ReportCheck[]}
  requirements?: {status: ReportStatus; errors?: string[]; unverified?: string[]}
  errors?: string[]
  unverified?: string[]
  verifiedAt?: string
}
export const BUILD_ASSEMBLY_NOTICE =
  '본 결과는 제조사·판매처 공개 규격에 기초한 사전 검사입니다. 실제 조립에서는 케이블 간섭, 팬·HDD 케이지 배치, 제품 세부 모델 및 장착 방식에 따라 결과가 달라질 수 있습니다. 검사 통과는 실제 조립 성공을 보증하지 않습니다.'

export function summarizeBuildVerification(data: ReportVerification) {
  const checks = data.compatibility?.checks || []
  const confirmed = checks.filter(item => item.status === 'pass')
  const unknown = checks.filter(item => item.status === 'unverified')
  const failed = checks.filter(item => item.status === 'fail')
  const dbMismatch = (data.dbChecks || []).filter(item => !item.match)
  const hardFail = data.status === 'fail' || data.dbStatus === 'fail' || dbMismatch.length > 0 || failed.length > 0 || data.requirements?.status === 'fail'
  const status: ReportStatus = hardFail ? 'fail' : data.status === 'pass' && unknown.length === 0 && data.requirements?.status !== 'unverified' ? 'pass' : 'unverified'
  return {
    status,
    label: status === 'fail' ? '확인된 문제 발견' : status === 'pass' ? '검사한 규격에서 충돌 미발견' : '확인되지 않은 규격 있음',
    explanation: status === 'fail'
      ? '확인된 불일치나 DB 검증 문제가 있습니다. 해당 문제를 해결하기 전에는 이 견적을 확정하지 마세요.'
      : status === 'unverified'
        ? '확인된 불일치는 없지만 일부 공개 규격이 부족합니다. 견적을 검토할 수 있으나 실제 장착 가능성을 확정한 것은 아닙니다.'
        : '검사 대상 규격에 대해 충돌이 발견되지 않았습니다. 실제 조립 전 모델별 장착 조건은 확인해야 합니다.',
    counts: {passed: confirmed.length, unverified: unknown.length, failed: failed.length, dbMismatch: dbMismatch.length},
    failedChecks: failed,
    unverifiedChecks: unknown,
    assemblyNotice: BUILD_ASSEMBLY_NOTICE,
    // 화면 표시 가능성과 조립 적합성 확정은 구별한다.
    canShowBuild: status !== 'fail',
    assemblyGuaranteed: false as const,
  }
}
