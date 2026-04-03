// lib/fetch-components.ts
import { db } from "./firebase"
import { collection, getDocs, doc, getDoc, query, limit, orderBy } from "firebase/firestore"

// Define the interface for component data from Firebase
export interface FirebaseComponentData {
  id: string
  name: string
  price: number
  image?: string
  description?: string
  specs?: string
  category?: string
  url?: string
  createdAt?: any
  // AI 관련 속성
  ai_trend_score?: number
  last_ai_analysis?: string
  ai_analysis_version?: string
  // 우선순위 관련 속성 추가
  priority?: number
  priority_score?: number
  priority_updated_at?: string
  priority_version?: string
}

// ——— 여기에 실제 DB에 있는 카테고리 ID들을 넣어두세요 ———
// (첫 글자만 대문자, 나머지 소문자 형태로)
const FALLBACK_CATEGORY_IDS = ["SSD", "Cpu", "Memory", "Case", "Cooler", "Power", "Vga", "M.B"]

/** Fetch all components from all categories */
export async function fetchComponents(): Promise<Record<string, FirebaseComponentData[]>> {
  console.log("Fetching all components from Firebase...")

  let categoryIds: string[]
  try {
    const categoriesSnapshot = await getDocs(collection(db, "crawled_components"))
    console.log(`컬렉션 'crawled_components' 확인: ${categoriesSnapshot.size}개 문서 발견`)

    // 빈 배열이거나 에러 없이도 문서가 없으면 Fallback
    if (categoriesSnapshot.empty) {
      console.warn("루트 스캔 결과 카테고리가 없습니다. Static fallback 사용")
      categoryIds = FALLBACK_CATEGORY_IDS
    } else {
      // 정상적으로 읽어왔다면, 실제 ID 그대로 사용
      categoryIds = categoriesSnapshot.docs.map((d) => d.id)
    }
  } catch (e) {
    console.error("루트 컬렉션 조회 실패, Static fallback 사용:", e)
    categoryIds = FALLBACK_CATEGORY_IDS
  }

  const result: Record<string, FirebaseComponentData[]> = {}

  for (const categoryId of categoryIds) {
    const key = categoryId
    console.log(`[v0] Fetching components for category: ${categoryId}`)

    try {
      // 먼저 카테고리 문서 자체가 존재하는지 확인
      const categoryDocRef = doc(db, "crawled_components", categoryId)
      const categoryDoc = await getDoc(categoryDocRef)
      console.log(`[v0] 카테고리 '${categoryId}' 문서 존재: ${categoryDoc.exists()}`)
      
      const itemsCollectionRef = collection(db, "crawled_components", categoryId, "items")
      const itemsQuery = query(itemsCollectionRef, limit(1000))
      const componentsSnapshot = await getDocs(itemsQuery)

      console.log(`[v0] 카테고리 '${categoryId}'의 items 서브컬렉션: ${componentsSnapshot.size}개 문서 발견`)

      if (!componentsSnapshot.empty) {
        const components = componentsSnapshot.docs.map((doc) => {
          const data = doc.data()
          return {
            id: doc.id,
            name: data.name || "Unknown",
            price: typeof data.price === "number" ? data.price : 0,
            image: data.image || "/placeholder.svg",
            description: data.description || "",
            specs: data.specs || "",
            category: categoryId,
            url: data.url || "",
            createdAt: data.createdAt,
            // AI 관련 데이터
            ai_trend_score: data.ai_trend_score || 0,
            last_ai_analysis: data.last_ai_analysis,
            ai_analysis_version: data.ai_analysis_version,
            // 우선순위 관련 데이터 추가
            priority: data.priority || 999999,
            priority_score: data.priority_score || 0,
            priority_updated_at: data.priority_updated_at,
            priority_version: data.priority_version,
          } as FirebaseComponentData
        })

        result[key] = components
      } else {
        result[key] = []
      }
    } catch (error) {
      console.error(`Error fetching components for category ${categoryId}:`, error)
      result[key] = []
    }
  }

  return result
}

/** Fetch components for a specific category with sorting options */
export async function fetchComponentsByCategory(
  category: string,
  sortBy: "priority" | "price" | "name" | "ai_trend" | "default" = "default",
): Promise<FirebaseComponentData[]> {
  console.log(`Fetching components for category ${category} with sort: ${sortBy}...`)

  try {
    const itemsCollectionRef = collection(db, "crawled_components", category, "items")

    let componentsQuery = query(itemsCollectionRef, limit(1000))

    // Firebase에서 정렬 (인덱스가 있는 경우에만)
    if (sortBy === "priority") {
      try {
        componentsQuery = query(itemsCollectionRef, orderBy("priority", "asc"), limit(1000))
      } catch (error) {
        console.warn(`Priority 정렬 실패, 클라이언트에서 정렬: ${error}`)
      }
    } else if (sortBy === "price") {
      try {
        componentsQuery = query(itemsCollectionRef, orderBy("price", "asc"), limit(1000))
      } catch (error) {
        console.warn(`Price 정렬 실패, 클라이언트에서 정렬: ${error}`)
      }
    }

    const componentsSnapshot = await getDocs(componentsQuery)

    console.log(`카테고리 '${category}'의 items 컬렉션 확인: ${componentsSnapshot.size}개 문서 발견`)

    if (componentsSnapshot.empty) {
      console.log(`No components found for category ${category}`)
      return []
    }

    const components = componentsSnapshot.docs.map((doc) => {
      const data = doc.data()
      return {
        id: doc.id,
        name: data.name || "Unknown",
        price: typeof data.price === "number" ? data.price : 0,
        image: data.image || "/placeholder.svg",
        description: data.description || "",
        specs: data.specs || "",
        category: category,
        url: data.url || "",
        createdAt: data.createdAt,
        // AI 관련 데이터
        ai_trend_score: data.ai_trend_score || 0,
        last_ai_analysis: data.last_ai_analysis,
        ai_analysis_version: data.ai_analysis_version,
        // 우선순위 관련 데이터
        priority: data.priority || 999999,
        priority_score: data.priority_score || 0,
        priority_updated_at: data.priority_updated_at,
        priority_version: data.priority_version,
      }
    })

    // 클라이언트 사이드 정렬 (Firebase 정렬이 실패한 경우)
    switch (sortBy) {
      case "priority":
        components.sort((a, b) => (a.priority || 999999) - (b.priority || 999999))
        break
      case "price":
        components.sort((a, b) => (a.price || 0) - (b.price || 0))
        break
      case "name":
        components.sort((a, b) => (a.name || "").localeCompare(b.name || ""))
        break
      case "ai_trend":
        components.sort((a, b) => (b.ai_trend_score || 0) - (a.ai_trend_score || 0))
        break
      default:
        // 기본 정렬: 우선순위 -> 가격 순
        components.sort((a, b) => {
          const priorityDiff = (a.priority || 999999) - (b.priority || 999999)
          if (priorityDiff !== 0) return priorityDiff
          return (a.price || 0) - (b.price || 0)
        })
    }

    return components
  } catch (error) {
    console.error(`Error fetching components for category ${category}:`, error)
    return []
  }
}

/** Fetch a specific component by ID */
export async function fetchComponentById(category: string, id: string): Promise<FirebaseComponentData | null> {
  console.log(`Fetching component ${id} from category ${category}...`)

  try {
    const componentDoc = await getDoc(doc(db, "crawled_components", category, "items", id))

    if (!componentDoc.exists()) {
      console.log(`Component ${id} not found in category ${category}`)
      return null
    }

    const data = componentDoc.data()
    return {
      id: componentDoc.id,
      name: data.name || "Unknown",
      price: typeof data.price === "number" ? data.price : 0,
      image: data.image || "/placeholder.svg",
      description: data.description || "",
      specs: data.specs || "",
      category: category,
      url: data.url || "",
      createdAt: data.createdAt,
      // AI 관련 데이터
      ai_trend_score: data.ai_trend_score || 0,
      last_ai_analysis: data.last_ai_analysis,
      ai_analysis_version: data.ai_analysis_version,
      // 우선순위 관련 데이터
      priority: data.priority || 999999,
      priority_score: data.priority_score || 0,
      priority_updated_at: data.priority_updated_at,
      priority_version: data.priority_version,
    }
  } catch (error) {
    console.error(`Error fetching component ${id} from category ${category}:`, error)
    return null
  }
}
