
/**
 * lib/fetch-components.ts
 *
 * Firestore 부품 데이터 조회.
 * 1단계: 카테고리 매핑 통합 및
 *        구조화 규격 필드 읽기 지원.
 */

import { db } from "./firebase"

import {
  collection,
  getDocs,
  doc,
  getDoc,
  query,
  limit,
  orderBy,
} from "firebase/firestore"

import {
  DB_CATEGORY_IDS,
  getDbCategoryId,
} from "./component-categories"

import type {
  FirestoreSpecsFields,
} from "./component-specs-schema"

export interface FirebaseComponentData
  extends FirestoreSpecsFields {
  id: string
  name: string
  price: number

  image?: string
  description?: string
  category?: string
  url?: string
  createdAt?: any
  catalogScreening?: { status?: 'candidate' | 'unverified' | 'excluded'; autoRecommendationCandidate?: boolean; reasons?: string[] }

  ai_trend_score?: number
  last_ai_analysis?: string
  ai_analysis_version?: string

  priority?: number
  priority_score?: number
  priority_updated_at?: string
  priority_version?: string
}

// 기존 1,000개 제한은 유지한다.
// 전체 데이터 누락 여부는 읽기 전용 점검 스크립트로 확인한다.
const FETCH_LIMIT = 1000

const FALLBACK_CATEGORY_IDS = [
  ...DB_CATEGORY_IDS,
]

function resolveCategory(
  category: string,
): string {
  return getDbCategoryId(category) ?? category
}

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
 * Firestore 문서 데이터를 기존 클라이언트 인터페이스로 변환.
 *
 * 중요:
 * specs 문자열을 유지하면서
 * specsData/specsOverrides를 선택적으로 추가한다.
 */
function mapComponent(
  id: string,
  data: Record<string, any>,
  category: string,
): FirebaseComponentData {
  return {
    id,

    name: data.name || "Unknown",

    price:
      typeof data.price === "number"
        ? data.price
        : 0,

    image: data.image || "/placeholder.svg",
    description: data.description || "",
    specs: data.specs || "",
    category,
    url: data.url || "",
    createdAt: data.createdAt,

    specsData: asPlainRecord(
      data.specsData,
    ),

    specsOverrides: asPlainRecord(
      data.specsOverrides,
    ),

    specsMeta: asPlainRecord(
      data.specsMeta,
    ) as FirebaseComponentData["specsMeta"],

    catalogScreening: asPlainRecord(data.catalogScreening) as FirebaseComponentData['catalogScreening'],

    ai_trend_score: data.ai_trend_score || 0,
    last_ai_analysis: data.last_ai_analysis,
    ai_analysis_version: data.ai_analysis_version,

    priority: data.priority || 999999,
    priority_score: data.priority_score || 0,
    priority_updated_at: data.priority_updated_at,
    priority_version: data.priority_version,
  }
}

/**
 * 8개 주요 카테고리를 포함하여 전체 부품을 조회한다.
 *
 * Firestore의 하위 items 컬렉션은
 * 상위 카테고리 문서가 없어도 존재할 수 있다.
 * 따라서 주요 8개 경로는 항상 조회한다.
 */
export async function fetchComponents():
  Promise<Record<string, FirebaseComponentData[]>> {
  console.log(
    "Fetching all components from Firebase...",
  )

  let categoryIds = [
    ...FALLBACK_CATEGORY_IDS,
  ]

  try {
    const categoriesSnapshot = await getDocs(
      collection(db, "crawled_components"),
    )

    console.log(
      `카테고리 루트 문서 ${categoriesSnapshot.size}개 확인`,
    )

    categoryIds = [
      ...new Set([
        ...FALLBACK_CATEGORY_IDS,
        ...categoriesSnapshot.docs.map(
          (document) => document.id,
        ),
      ]),
    ]
  } catch (error) {
    console.error(
      "루트 카테고리 조회 실패. 기본 8개 경로 사용:",
      error,
    )
  }

  const result:
    Record<string, FirebaseComponentData[]> = {}

  for (const categoryId of categoryIds) {
    console.log(
      `Fetching components for category: ${categoryId}`,
    )

    try {
      const itemsCollectionRef = collection(
        db,
        "crawled_components",
        categoryId,
        "items",
      )

      const itemsQuery = query(
        itemsCollectionRef,
        limit(FETCH_LIMIT),
      )

      const componentsSnapshot = await getDocs(
        itemsQuery,
      )

      console.log(
        `${categoryId}: ${componentsSnapshot.size}개 조회`,
      )

      result[categoryId] =
        componentsSnapshot.docs.map(
          (document) =>
            mapComponent(
              document.id,
              document.data(),
              categoryId,
            ),
        )
    } catch (error) {
      console.error(
        `Error fetching ${categoryId}:`,
        error,
      )

      result[categoryId] = []
    }
  }

  return result
}

/**
 * 특정 카테고리 부품 조회.
 *
 * 기존 정렬 옵션과 함수 시그니처를 유지한다.
 * cpu, CPU, Cpu 모두 실제 "Cpu" 경로로 조회한다.
 */
export async function fetchComponentsByCategory(
  category: string,
  sortBy:
    | "priority"
    | "price"
    | "name"
    | "ai_trend"
    | "default" = "default",
): Promise<FirebaseComponentData[]> {
  const dbCategory = resolveCategory(category)

  console.log(
    `Fetching ${dbCategory}, sort: ${sortBy}`,
  )

  try {
    const itemsCollectionRef = collection(
      db,
      "crawled_components",
      dbCategory,
      "items",
    )

    let componentsQuery = query(
      itemsCollectionRef,
      limit(FETCH_LIMIT),
    )

    if (sortBy === "priority") {
      componentsQuery = query(
        itemsCollectionRef,
        orderBy("priority", "asc"),
        limit(FETCH_LIMIT),
      )
    } else if (sortBy === "price") {
      componentsQuery = query(
        itemsCollectionRef,
        orderBy("price", "asc"),
        limit(FETCH_LIMIT),
      )
    }

    let componentsSnapshot

    try {
      componentsSnapshot = await getDocs(
        componentsQuery,
      )
    } catch (error) {
      if (
        sortBy !== "priority" &&
        sortBy !== "price"
      ) {
        throw error
      }

      console.warn(
        "Firestore 정렬 조회 실패. 기본 조회로 재시도:",
        error,
      )

      componentsSnapshot = await getDocs(
        query(
          itemsCollectionRef,
          limit(FETCH_LIMIT),
        ),
      )
    }

    console.log(
      `${dbCategory}: ${componentsSnapshot.size}개 조회`,
    )

    if (componentsSnapshot.empty) {
      return []
    }

    const components =
      componentsSnapshot.docs.map(
        (document) =>
          mapComponent(
            document.id,
            document.data(),
            dbCategory,
          ),
      )

    switch (sortBy) {
      case "priority":
        components.sort(
          (a, b) =>
            (a.priority || 999999) -
            (b.priority || 999999),
        )
        break

      case "price":
        components.sort(
          (a, b) =>
            (a.price || 0) -
            (b.price || 0),
        )
        break

      case "name":
        components.sort(
          (a, b) =>
            (a.name || "").localeCompare(
              b.name || "",
              "ko",
            ),
        )
        break

      case "ai_trend":
        components.sort(
          (a, b) =>
            (b.ai_trend_score || 0) -
            (a.ai_trend_score || 0),
        )
        break

      default:
        components.sort((a, b) => {
          const priorityDiff =
            (a.priority || 999999) -
            (b.priority || 999999)

          if (priorityDiff !== 0) {
            return priorityDiff
          }

          return (
            (a.price || 0) -
            (b.price || 0)
          )
        })
    }

    return components
  } catch (error) {
    console.error(
      `Error fetching category ${dbCategory}:`,
      error,
    )

    return []
  }
}

/**
 * 카테고리와 정확한 Firestore 문서 ID로 조회한다.
 */
export async function fetchComponentById(
  category: string,
  id: string,
): Promise<FirebaseComponentData | null> {
  const dbCategory = resolveCategory(category)

  console.log(
    `Fetching ${id} from ${dbCategory}`,
  )

  try {
    const componentDoc = await getDoc(
      doc(
        db,
        "crawled_components",
        dbCategory,
        "items",
        id,
      ),
    )

    if (!componentDoc.exists()) {
      console.log(
        `Component ${id} not found in ${dbCategory}`,
      )

      return null
    }

    return mapComponent(
      componentDoc.id,
      componentDoc.data(),
      dbCategory,
    )
  } catch (error) {
    console.error(
      `Error fetching component ${id}:`,
      error,
    )

    return null
  }
}
