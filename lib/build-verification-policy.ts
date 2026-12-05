/**
 * STEP 4-B — 사용자 요구사항 판정과 최종 상태 결합.
 * 공학적 부품 호환성(checkEngineeringCompatibility)과 예산·용량 요구사항은
 * 독립적으로 판정한다. Firestore 접근/AI 호출 없음.
 */
import { budgetLimit } from "./recommendation-build-validator"
import type { FirebaseComponentData } from "./fetch-components"

export type VerificationStatus = "pass" | "fail" | "unverified"

export interface RequirementAssessment {
  status: VerificationStatus
  errors: string[]
  unverified: string[]
  confirmed: string[]
  budgetLimit: number | null
  withinBudget: boolean | null
}

function structuredCapacity(part?: FirebaseComponentData): number | null {
  if (!part) return null
  // 수동 정정값이 자동 추출값보다 우선한다. 모델명으로 용량을 추정하지 않는다.
  const fields = { ...(part.specsData || {}), ...(part.specsOverrides || {}) }
  const capacity = fields.capacityGb
  return typeof capacity === "number" && Number.isFinite(capacity) && capacity > 0
    ? capacity : null
}

const unlimitedBudgets = new Set(["high", "premium", "budget-6"])

export function assessBuildRequirements(args: {
  components: Record<string, FirebaseComponentData>
  total: number
  budget?: string
  ramMin?: number
  ssdMin?: number
}): RequirementAssessment {
  const { components, total, budget = "", ramMin = 0, ssdMin = 0 } = args
  const errors: string[] = []
  const unverified: string[] = []
  const confirmed: string[] = []

  // '예산 미입력'과 '제한 없음'은 호환성 미확인이 아니다.
  const budgetKey = budget.trim()
  const rawLimit = budgetLimit(budgetKey)
  const upperBound = budgetKey !== "" && Number.isFinite(rawLimit) ? rawLimit : null
  const withinBudget = upperBound === null ? null : total <= upperBound
  if (upperBound !== null) {
    if (withinBudget) confirmed.push(`예산 상한 ${upperBound.toLocaleString()}원 충족`)
    else errors.push(`예산 초과: ${total.toLocaleString()}원 / 상한 ${upperBound.toLocaleString()}원`)
  } else if (budgetKey && !unlimitedBudgets.has(budgetKey)) {
    unverified.push(`알 수 없는 예산 구간: ${budgetKey} (예산 충족 여부 확인 필요)`)
  }

  const requirements = [
    { slot: "memory", minimum: ramMin, label: "RAM" },
    { slot: "ssd", minimum: ssdMin, label: "SSD" },
  ] as const
  for (const { slot, minimum, label } of requirements) {
    if (!Number.isFinite(minimum) || minimum < 0) {
      errors.push(`${label} 최소 용량 요청이 유효하지 않음`)
      continue
    }
    if (minimum <= 0) continue
    const amount = structuredCapacity(components[slot])
    if (amount === null) unverified.push(`${label} ${minimum}GB 충족 여부: 구조화된 총용량 정보 없음`)
    else if (amount < minimum) errors.push(`최소 ${label} ${minimum}GB 미충족: ${amount}GB`)
    else confirmed.push(`${label} 최소 ${minimum}GB 충족: ${amount}GB`)
  }

  return {
    status: errors.length ? "fail" : unverified.length ? "unverified" : "pass",
    errors, unverified, confirmed,
    budgetLimit: upperBound,
    withinBudget,
  }
}

export function combineVerificationStatus(...statuses: VerificationStatus[]): VerificationStatus {
  return statuses.includes("fail") ? "fail"
    : statuses.includes("unverified") ? "unverified" : "pass"
}
