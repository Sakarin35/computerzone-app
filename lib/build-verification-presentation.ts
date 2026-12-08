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
  '본 결과는 제조사·판매처 공개 규격에 기초한 사전 검사입니다. 실제 조립에서는 케이블 간섭, 팬·HDD 케이지 배치, 제품 세부 모델 및 장착 방식에 따라 결과가 달라질 수 있습니다. 검사 통과는 실제 조립 성공을 보증하지 않습니다. GPU 권장 파워 충족은 시스템 전체 최대 소비전력 검증을 의미하지 않습니다.'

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

/** 제목과 내용이 같거나 설명이 없으면 제목만 표시한다. 다른 설명은 보존한다. */
export function distinctIssueDescription(title: string, description?: string): string | null {
  const body = description?.trim()
  return body && body !== title.trim() ? description! : null
}

/** 동일 서버 검증 스냅샷의 검사 ID와 원문을 전문가 분석에서도 사용한다. */
export function getVerificationIssueView(data: ReportVerification) {
  type Issue = {id:string;level:'critical'|'warning'|'info';category:string;title:string;description:string;affected:string[]}
  const issues:Issue[] = [], info:Issue[] = [], warnings:Issue[] = []
  const seenIds = new Set<string>(), seenErrors = new Set<string>(), seenUnknown = new Set<string>()
  const add = (id:string, level:'critical'|'info', message:string, affected:string[] = []) => {
    if (seenIds.has(id)) return
    seenIds.add(id)
    const target = level === 'critical' ? issues : info
    const seen = level === 'critical' ? seenErrors : seenUnknown
    seen.add(message)
    target.push({id,level,category:level === 'critical' ? '규격·데이터 검증' : '추가 규격 확인',title:message,description:message,affected})
  }
  for (const check of data.compatibility?.checks || []) {
    if (check.status === 'fail' || check.status === 'unverified')
      add(`check:${check.id}`, check.status === 'fail' ? 'critical' : 'info', check.detail, check.slots || [])
  }
  for (const [i,message] of (data.errors || []).entries())
    if (!seenErrors.has(message)) add(`error:${i}`,'critical',message)
  for (const [i,message] of (data.unverified || []).entries())
    if (!seenUnknown.has(message)) add(`unknown:${i}`,'info',message)
  for (const [i,check] of (data.dbChecks || []).entries()) {
    if (!check.match) {
      const message = `${check.category || '부품'}: ${check.reason || 'DB 불일치'}`
      if (!seenErrors.has(message)) add(`db:${i}`,'critical',message)
    }
  }
  return {isCompatible:summarizeBuildVerification(data).status === 'pass',issues,warnings,info}
}
