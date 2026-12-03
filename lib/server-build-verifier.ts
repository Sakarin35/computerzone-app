
/**
 * lib/server-build-verifier.ts
 *
 * Firestore 원본 문서 재조회 및 최종 검증.
 * 구조화 규격 필드는 읽어서 반환하되,
 * 실제 검증 적용은 4단계에서 진행한다.
 */

import { doc, getDoc } from "firebase/firestore"
import { db } from "./firebase"

import {
  validateRecommendedBuild,
  budgetLimit,
} from "./recommendation-build-validator"

import {
  checkPhysicalCompatibility,
} from "./physical-compatibility"

import type {
  FirebaseComponentData,
} from "./fetch-components"

import {
  getRamCapacityGb,
  getSsdCapacityGb,
} from "./requirement-capacity"

import {
  DB_CATEGORY_BY_SLOT,
} from "./component-categories"

export const BUILD_CATEGORIES: Record<string, string> = {
  ...DB_CATEGORY_BY_SLOT,
}

export interface DbPartCheck {
  category: string
  id: string
  match: boolean
  nameMatch: boolean
  priceMatch: boolean
  specsMatch: boolean | null
  reason: string
}

export interface BuildDbVerification {
  status: "pass" | "fail" | "unverified"
  canonicalComponents: Record<string, FirebaseComponentData>
  dbChecks: DbPartCheck[]
  price: {
    total: number
    budgetLimit: number | null
    withinBudget: boolean | null
  }
  errors: string[]
  unverified: string[]
  confirmed: string[]
  verifiedAt: string
}

const equal = (a: string, b: string): boolean =>
  a.trim().replace(/\s+/g, " ").toLowerCase() ===
  b.trim().replace(/\s+/g, " ").toLowerCase()

function asPlainRecord(
  value: unknown,
): Record<string, any> | undefined {
  if (
    value === null ||
    typeof value !== "object" ||
    Array.isArray(value)
  ) {
    return undefined
  }

  return value as Record<string, any>
}

/**
 * 신뢰할 수 없는 사용자 제출값을
 * Firestore 원본 데이터와 다시 비교한다.
 */
export async function verifyBuildAgainstDb(args: {
  components: Record<string, FirebaseComponentData>
  budget?: string
  size?: string
  ramMin?: number
  ssdMin?: number
  allowIntegratedGpu?: boolean
}): Promise<BuildDbVerification> {
  const {
    components,
    budget = "",
    size = "",
    ramMin = 0,
    ssdMin = 0,
    allowIntegratedGpu = false,
  } = args

  const canonical:
    Record<string, FirebaseComponentData> = {}

  const dbChecks: DbPartCheck[] = []

  const suppliedKeys =
    Object.keys(components || {})

  const invalidCategories =
    suppliedKeys.filter(
      (key) => !(key in BUILD_CATEGORIES),
    )

  if (invalidCategories.length) {
    throw new Error(
      `지원하지 않는 부품 카테고리: ` +
      invalidCategories.join(", "),
    )
  }

  await Promise.all(
    Object.entries(BUILD_CATEGORIES).map(
      async ([key, dbCategory]) => {
        const part = components[key]

        // 내장 GPU를 사용하는 사무용 견적은
        // 별도 VGA 없이 구성될 수 있다.
        if (
          key === "vga" &&
          !part &&
          allowIntegratedGpu
        ) {
          return
        }

        if (
          !part?.id ||
          /[/\\]/.test(part.id)
        ) {
          dbChecks.push({
            category: key,
            id: "",
            match: false,
            nameMatch: false,
            priceMatch: false,
            specsMatch: null,
            reason: "부품 누락 또는 ID 형식 오류",
          })

          return
        }

        const snap = await getDoc(
          doc(
            db,
            "crawled_components",
            dbCategory,
            "items",
            part.id,
          ),
        )

        if (!snap.exists()) {
          dbChecks.push({
            category: key,
            id: part.id,
            match: false,
            nameMatch: false,
            priceMatch: false,
            specsMatch: null,
            reason: "DB에 해당 문서 ID 없음",
          })

          return
        }

        const data = snap.data()

        const actual: FirebaseComponentData = {
          id: snap.id,
          category: dbCategory,
          name: String(data.name || ""),
          price: Number(data.price),
          specs: String(data.specs || ""),
          description: String(data.description || ""),
          image: data.image || "/placeholder.svg",
          url: data.url || "",

          specsData: asPlainRecord(
            data.specsData,
          ),

          specsOverrides: asPlainRecord(
            data.specsOverrides,
          ),

          specsMeta: asPlainRecord(
            data.specsMeta,
          ) as FirebaseComponentData["specsMeta"],
        }

        canonical[key] = actual

        const nameMatch = equal(
          String(part.name || ""),
          actual.name,
        )

        const priceMatch =
          Number(part.price) === actual.price

        const submittedSpecs =
          String(part.specs || "").trim()

        const specsMatch = !submittedSpecs
          ? null
          : equal(
              submittedSpecs,
              actual.specs || "",
            )

        const match =
          nameMatch &&
          priceMatch &&
          specsMatch !== false &&
          Number.isFinite(actual.price) &&
          actual.price > 0

        dbChecks.push({
          category: key,
          id: part.id,
          match,
          nameMatch,
          priceMatch,
          specsMatch,
          reason: !match
            ? "모델명·가격·사양 불일치 또는 잘못된 DB 가격"
            : specsMatch === null
              ? "모델명·가격 일치, 입력 사양 미제공"
              : "모델명·가격·사양 일치",
        })
      },
    ),
  )

  const strict = validateRecommendedBuild(
    canonical,
    budget || "high",
    allowIntegratedGpu,
    size,
  )

  const physical = checkPhysicalCompatibility(
    canonical,
    size,
  )

  const issues: string[] = [
    ...strict.reasons,
  ]

  const unverified: string[] = [
    ...strict.unverified,
  ]

  const ramCapacity = getRamCapacityGb(
    canonical.memory,
  )

  if (ramMin > 0) {
    if (ramCapacity === null) {
      unverified.push(
        `RAM 용량 ${ramMin}GB 충족 여부 확인 필요`,
      )
    } else if (ramCapacity < ramMin) {
      issues.push(
        `최소 RAM ${ramMin}GB 미충족: ${ramCapacity}GB`,
      )
    }
  }

  const ssdCapacity = getSsdCapacityGb(
    canonical.ssd,
  )

  if (ssdMin > 0) {
    if (ssdCapacity === null) {
      unverified.push(
        `SSD 용량 ${ssdMin}GB 충족 여부 확인 필요`,
      )
    } else if (ssdCapacity < ssdMin) {
      issues.push(
        `최소 SSD ${ssdMin}GB 미충족: ${ssdCapacity}GB`,
      )
    }
  }

  if (
    dbChecks.some(
      (check) =>
        check.specsMatch === null &&
        check.match,
    )
  ) {
    unverified.push(
      "일부 부품의 사양 문자열은 입력값과 대조하지 못함(원본 DB 사양 사용)",
    )
  }

  const limit = budget
    ? budgetLimit(budget)
    : Infinity

  const budgetKnown = budget
    ? Number.isFinite(limit)
    : false

  if (budget && !budgetKnown) {
    unverified.push(
      "예산 상한 미정: 초과 여부 평가 불가",
    )
  }

  const status: BuildDbVerification["status"] =
    issues.length ||
    dbChecks.some((check) => !check.match)
      ? "fail"
      : unverified.length
        ? "unverified"
        : "pass"

  return {
    status,
    canonicalComponents: canonical,

    dbChecks: dbChecks.sort(
      (a, b) =>
        a.category.localeCompare(b.category),
    ),

    price: {
      total: strict.total,
      budgetLimit: budgetKnown ? limit : null,
      withinBudget: budgetKnown
        ? strict.total <= limit
        : null,
    },

    errors: [
      ...new Set(issues),
    ],

    unverified: [
      ...new Set(unverified),
    ],

    confirmed: physical.confirmed,
    verifiedAt: new Date().toISOString(),
  }
}
