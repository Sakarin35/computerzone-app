import { powerForBuild } from "./system-power"

/**
 * lib/recommendation-build-validator.ts
 *
 * 추천 견적의 필수 구성, 가격,
 * 부품 유형 및 물리 규격 검사.
 */

import type {
  FirebaseComponentData,
} from "./fetch-components"

import {
  rankComponentsForRecommendation,
} from "./recommendation-ranking"

import {
  normalizeComponent,
  type BuildCategory,
} from "./component-normalization"

import {
  checkPhysicalCompatibility,
} from "./physical-compatibility"

import {
  DB_CATEGORY_BY_SLOT,
} from "./component-categories"

export const REQUIRED_BUILD_PARTS = [
  "cpu",
  "mb",
  "memory",
  "ssd",
  "power",
  "case",
  "cooler",
] as const

const BUDGETS: Record<string, number> = {
  "mid-low": 1000000,
  "mid-a": 1500000,
  "mid-b": 2000000,
  "mid-c": 2500000,
  "mid-d": 3000000,

  "budget-1": 1000000,
  "budget-2": 1500000,
  "budget-3": 2000000,
  "budget-4": 2500000,
  "budget-5": 3000000,

  low: 1000000,
  mid: 2000000,
  "mid-high": 3000000,
}

export function budgetLimit(
  key: string,
): number {
  if (
    !key ||
    key === "high" ||
    key === "premium" ||
    key === "budget-6"
  ) {
    return Infinity
  }

  if (/^\d{6,9}$/.test(key)) {
    return Number(key)
  }

  return BUDGETS[key] ?? Infinity
}

// 1단계: 중복 카테고리 매핑 제거
const categoryMap: Record<string, string> = {
  ...DB_CATEGORY_BY_SLOT,
}

function integratedGpuAvailable(
  name: string,
): boolean {
  const normalizedName = name
    .toLowerCase()
    .replace(/\s+/g, "")

  if (
    /인텔|intel|core|코어/.test(
      normalizedName,
    )
  ) {
    const match = normalizedName.match(
      /(?:i[3579]-?|core(?:i[3579])?-?)(\d{4,5})([a-z]*)/,
    )

    return Boolean(
      match &&
      !/(?:kf|f)$/.test(match[2]),
    )
  }

  const match = normalizedName.match(
    /(?:ryzen|라이젠)[3579].*?(\d{4})([a-z0-9]*)/,
  )

  if (!match) {
    return false
  }

  const modelNumber = Number(match[1])

  return (
    match[2].includes("g") ||
    (
      modelNumber >= 7000 &&
      modelNumber < 10000 &&
      !match[2].includes("f")
    )
  )
}

export interface BuildValidation {
  ok: boolean
  total: number
  reasons: string[]
  unverified: string[]
  confirmed: string[]
}

export function validateRecommendedBuild(
  parts: Record<string, FirebaseComponentData>,
  budget: string,
  allowIntegratedGpu = false,
  requestedSize = "",
): BuildValidation {
  const reasons: string[] = []
  const unverified: string[] = []

  if (
    !parts ||
    typeof parts !== "object"
  ) {
    return {
      ok: false,
      total: 0,
      reasons: ["견적 데이터가 없음"],
      unverified,
      confirmed: [],
    }
  }

  for (
    const category of REQUIRED_BUILD_PARTS
  ) {
    if (!parts[category]) {
      reasons.push(
        `${category} 필수 부품 누락`,
      )
    }
  }

  if (
    !parts.vga &&
    !(
      allowIntegratedGpu &&
      parts.cpu &&
      integratedGpuAvailable(
        parts.cpu.name,
      )
    )
  ) {
    reasons.push(
      "그래픽카드 누락 또는 내장 GPU 확인 불가",
    )
  }

  let total = 0

  for (
    const [category, part]
    of Object.entries(parts)
  ) {
    if (!categoryMap[category]) {
      reasons.push(
        `지원하지 않는 부품 카테고리: ${category}`,
      )
      continue
    }

    if (
      !part ||
      typeof part.id !== "string" ||
      !part.id ||
      !part.name ||
      !Number.isFinite(part.price) ||
      part.price <= 0
    ) {
      reasons.push(
        `${category} 모델 ID 또는 가격이 유효하지 않음`,
      )
      continue
    }

    total += part.price

    const classified =
      rankComponentsForRecommendation(
        [part],
        categoryMap[category],
      )[0]

    if (
      classified?.tier === "excluded"
    ) {
      reasons.push(
        `부품 오분류: ${category} - ${part.name}`,
      )
    }

    const classification =
      normalizeComponent(
        category as BuildCategory,
        part,
      ).eligibility

    if (
      !classification.eligible
    ) {
      reasons.push(
        `부품 유형 부적합: ${category} - ` +
        `${part.name} (${classification.reason})`,
      )
    }
  }

  const limit = budgetLimit(
    budget,
  )

  if (total > limit) {
    reasons.push(
      `예산 초과: ${total.toLocaleString()}원 / ` +
      `${limit.toLocaleString()}원`,
    )
  } else if (
    !Number.isFinite(limit)
  ) {
    unverified.push(
      "상한이 없는 예산 범위: 예산 준수 여부 미검증",
    )
  }

  const physical =
    checkPhysicalCompatibility(
      parts,
      requestedSize,
    )

  reasons.push(
    ...physical.errors,
  )

  unverified.push(
    ...physical.unverified,
  )

  // Same estimate as selection and analysis; not a new engineering PASS.
  if (parts.power) {
    const estimate = powerForBuild(parts)
    if (estimate.selectionStatus === 'below-policy') {
      reasons.push(`파워 선정 기준 미달: ${estimate.psuRating.value}W / ${estimate.selectionFloorW}W (추정 정책 및 제조사 권장 기준)`)
    }
    unverified.push(`시스템 전력: ${estimate.calculation}; 실제 최대 소비전력 별도 확인 필요`)
    unverified.push(...estimate.issues)
  }

  return {
    ok: reasons.length === 0,
    total,
    reasons: [
      ...new Set(reasons),
    ],
    unverified: [
      ...new Set(unverified),
    ],
    confirmed:
      physical.confirmed,
  }
}
