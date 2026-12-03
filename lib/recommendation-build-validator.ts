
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

  // 기존 전력 추정 정책 유지
  if (parts.power) {
    const psuText =
      `${parts.power.name} ` +
      `${parts.power.specs || ""}`

    const wattValue =
      normalizeComponent(
        "power",
        parts.power,
      ).specs.psuWatt

    const watt = wattValue
      ? [
          String(wattValue),
          String(wattValue),
        ]
      : psuText.match(
          /(?:^|[^\d])(\d{3,4})\s*w(?:\b|$)/i,
        )

    if (!watt) {
      unverified.push(
        "파워 정격 출력 정보 없음",
      )
    } else {
      const cpu = (
        parts.cpu?.name || ""
      ).toLowerCase()

      const gpu = (
        parts.vga?.name || ""
      ).toLowerCase()

      const cpuEstimate =
        /14900|13900|9950|9900/.test(cpu)
          ? 250
          : /i9|9800|7950|7900/.test(cpu)
            ? 170
            : /i7|라이젠7|ryzen\s*7|7800|7700/.test(cpu)
              ? 125
              : /i5|라이젠5|ryzen\s*5/.test(cpu)
                ? 95
                : 65

      const gpuEstimate =
        /5090|4090/.test(gpu)
          ? 450
          : /5080|4080/.test(gpu)
            ? 330
            : /5070|4070/.test(gpu)
              ? 230
              : /5060|4060/.test(gpu)
                ? 180
                : parts.vga
                  ? 200
                  : 0

      const required =
        Math.ceil(
          (
            cpuEstimate +
            gpuEstimate +
            150
          ) * 1.25 / 50,
        ) * 50

      if (
        Number(watt[1]) < required
      ) {
        reasons.push(
          `파워 용량 부족 가능성: ` +
          `${watt[1]}W, 보수적 권장량 ${required}W`,
        )
      } else {
        unverified.push(
          `파워 용량은 추정 소비전력 기준으로만 확인됨: ` +
          `${watt[1]}W / 추정 ${required}W ` +
          `(제조사 확인 필요)`,
        )
      }
    }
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
