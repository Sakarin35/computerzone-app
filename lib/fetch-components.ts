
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
  documentId,
  startAfter,
  type QueryDocumentSnapshot,
  type DocumentData,
} from "firebase/firestore"

import {
  DB_CATEGORY_IDS,
  getDbCategoryId,
} from "./component-categories"

import type {
  FirestoreSpecsFields,
} from "./component-specs-schema"
import { collectOrderedPages } from "./step4-complete-pagination"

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
  catalogScreening?: { status?: string; autoRecommendationCandidate?: boolean; reasons?: string[] }

  ai_trend_score?: number
  last_ai_analysis?: string
  ai_analysis_version?: string

  priority?: number
  priority_score?: number
  priority_updated_at?: string
  priority_version?: string
}

// 전체 수집은 ID 순서의 안정적인 Firestore 페이지 조회로 수행.
// 200개씩 요청하며 실제 DB 증가를 고려해 카테고리당 안전 상한을 둔다.
const PAGE_SIZE = 200
const FALLBACK_CATEGORY_IDS = [...DB_CATEGORY_IDS]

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
 * Category items are retrieved in ascending document-ID order.
 * An interrupted page fails the whole fetch (never silently returns partial data).
 * Firestore itself is read-only from this module.
 */
async function fetchCategoryComplete(dbCategory: string): Promise<FirebaseComponentData[]> {
  const ref = collection(db, 'crawled_components', dbCategory, 'items')
  const docs = await collectOrderedPages<QueryDocumentSnapshot<DocumentData>>(async (previous, pageSize) => {
    const constraints = previous
      ? [orderBy(documentId()), startAfter(previous), limit(pageSize)]
      : [orderBy(documentId()), limit(pageSize)]
    const snapshot = await getDocs(query(ref, ...constraints))
    return snapshot.docs
  }, { pageSize: PAGE_SIZE, maxDocuments: 12000 })
  console.log(`[4단계 전체 조회] ${dbCategory}: ${docs.length}개`)
  return docs.map(document => mapComponent(document.id, document.data(), dbCategory))
}

/**
 * Root category documents can be absent although 8 item subcollections exist.
 * Query only the canonical 8 categories; do not treat missing roots as missing items.
 */
export function sharedBrowserCatalogEnabled(){return typeof window!=="undefined"&&process.env.NODE_ENV==="development"&&process.env.NEXT_PUBLIC_COMPUTERZONE_SHARED_CATALOG==="true"}

export async function fetchComponents(): Promise<Record<string, FirebaseComponentData[]>> {
  if(sharedBrowserCatalogEnabled())return (await import("./shared-product-browser")).readSharedProducts()
  const result: Record<string, FirebaseComponentData[]> = {}
  for (const categoryId of FALLBACK_CATEGORY_IDS) {
    result[categoryId] = await fetchCategoryComplete(categoryId)
  }
  return result
}

/** Caller-facing sorting is local, applied AFTER retrieving the entire category.
 * This also keeps documents without a priority field in the result. */
export async function fetchComponentsByCategory(
  category: string,
  sortBy: 'priority' | 'price' | 'name' | 'ai_trend' | 'default' = 'default',
): Promise<FirebaseComponentData[]> {
  const dbCategory = resolveCategory(category)
  const components = sharedBrowserCatalogEnabled()?(await fetchComponents())[dbCategory]||[]:await fetchCategoryComplete(dbCategory)
  const priority = (v: FirebaseComponentData) => v.priority || 999999
  const price = (v: FirebaseComponentData) => v.price || 0
  switch (sortBy) {
    case 'priority':
      components.sort((a, b) => priority(a) - priority(b) || a.id.localeCompare(b.id))
      break
    case 'price':
      components.sort((a, b) => price(a) - price(b) || a.id.localeCompare(b.id))
      break
    case 'name':
      components.sort((a, b) => a.name.localeCompare(b.name, 'ko') || a.id.localeCompare(b.id))
      break
    case 'ai_trend':
      components.sort((a, b) => (b.ai_trend_score || 0) - (a.ai_trend_score || 0) || a.id.localeCompare(b.id))
      break
    default:
      components.sort((a, b) => priority(a) - priority(b) || price(a) - price(b) || a.id.localeCompare(b.id))
  }
  return components
}

/**
 * 카테고리와 정확한 Firestore 문서 ID로 조회한다.
 */
export async function fetchComponentById(
  category: string,
  id: string,
): Promise<FirebaseComponentData | null> {
  const dbCategory = resolveCategory(category)

  if(sharedBrowserCatalogEnabled())return (await fetchComponents())[dbCategory]?.find(p=>p.id===id)??null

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
