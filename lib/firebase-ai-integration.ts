import { db } from "./firebase"
import { collection, getDocs, query, orderBy, limit, where, doc, getDoc } from "firebase/firestore"

export interface ComponentData {
  id: string
  name: string
  price: number
  category: string
  brand?: string
  specs?: string
  description?: string
  image?: string
  popularity_score?: number
  trend_score?: number
  compatibility_tags?: string[]
  performance_rating?: number
  value_rating?: number
  release_date?: string
  stock_status?: "in_stock" | "low_stock" | "out_of_stock"
  reviews_count?: number
  average_rating?: number
}

export interface TrendAnalysis {
  trending_components: ComponentData[]
  price_trends: {
    category: string
    average_price: number
    price_change: number
  }[]
  popular_combinations: {
    components: string[]
    frequency: number
  }[]
  market_insights: string[]
}

/**
 * Firebase에서 모든 부품 데이터 가져오기
 */
export async function getAllComponents(): Promise<Record<string, ComponentData[]>> {
  const categories = ["cpu", "vga", "memory", "mb", "ssd", "power", "case", "cooler"]
  const result: Record<string, ComponentData[]> = {}

  try {
    for (const category of categories) {
      console.log(`🔍 Fetching ${category} components from Firebase...`)

      const componentsRef = collection(db, `components/${category}/items`)
      const q = query(componentsRef, orderBy("popularity_score", "desc"), limit(50))
      const snapshot = await getDocs(q)

      if (!snapshot.empty) {
        result[category] = snapshot.docs.map((doc) => ({
          id: doc.id,
          category,
          ...doc.data(),
          price: Number(doc.data().price || 0),
          popularity_score: Number(doc.data().popularity_score || 0),
          trend_score: Number(doc.data().trend_score || 0),
          performance_rating: Number(doc.data().performance_rating || 0),
          value_rating: Number(doc.data().value_rating || 0),
        })) as ComponentData[]

        console.log(`✅ Loaded ${result[category].length} ${category} components`)
      } else {
        result[category] = []
        console.log(`⚠️ No ${category} components found`)
      }
    }

    return result
  } catch (error) {
    console.error("❌ Error fetching components from Firebase:", error)
    throw new Error("Failed to fetch components from database")
  }
}

/**
 * 특정 카테고리의 트렌딩 부품 가져오기
 */
export async function getTrendingComponents(category: string, limit_count = 10): Promise<ComponentData[]> {
  try {
    const componentsRef = collection(db, `components/${category}/items`)
    const q = query(
      componentsRef,
      where("stock_status", "==", "in_stock"),
      orderBy("trend_score", "desc"),
      orderBy("popularity_score", "desc"),
      limit(limit_count),
    )

    const snapshot = await getDocs(q)

    return snapshot.docs.map((doc) => ({
      id: doc.id,
      category,
      ...doc.data(),
      price: Number(doc.data().price || 0),
      popularity_score: Number(doc.data().popularity_score || 0),
      trend_score: Number(doc.data().trend_score || 0),
    })) as ComponentData[]
  } catch (error) {
    console.error(`❌ Error fetching trending ${category} components:`, error)
    return []
  }
}

/**
 * 가격대별 부품 필터링
 */
export async function getComponentsByPriceRange(
  category: string,
  minPrice: number,
  maxPrice: number,
  limit_count = 20,
): Promise<ComponentData[]> {
  try {
    const componentsRef = collection(db, `components/${category}/items`)
    const q = query(
      componentsRef,
      where("price", ">=", minPrice),
      where("price", "<=", maxPrice),
      where("stock_status", "==", "in_stock"),
      orderBy("price"),
      orderBy("value_rating", "desc"),
      limit(limit_count),
    )

    const snapshot = await getDocs(q)

    return snapshot.docs.map((doc) => ({
      id: doc.id,
      category,
      ...doc.data(),
      price: Number(doc.data().price || 0),
    })) as ComponentData[]
  } catch (error) {
    console.error(`❌ Error fetching ${category} components by price range:`, error)
    return []
  }
}

/**
 * 브랜드별 부품 가져오기
 */
export async function getComponentsByBrand(
  category: string,
  brand: string,
  limit_count = 15,
): Promise<ComponentData[]> {
  try {
    const componentsRef = collection(db, `components/${category}/items`)
    const q = query(
      componentsRef,
      where("brand", "==", brand),
      where("stock_status", "==", "in_stock"),
      orderBy("popularity_score", "desc"),
      limit(limit_count),
    )

    const snapshot = await getDocs(q)

    return snapshot.docs.map((doc) => ({
      id: doc.id,
      category,
      ...doc.data(),
      price: Number(doc.data().price || 0),
    })) as ComponentData[]
  } catch (error) {
    console.error(`❌ Error fetching ${brand} ${category} components:`, error)
    return []
  }
}

/**
 * 호환성 기반 부품 추천
 */
export async function getCompatibleComponents(
  category: string,
  compatibility_tags: string[],
  limit_count = 10,
): Promise<ComponentData[]> {
  try {
    const componentsRef = collection(db, `components/${category}/items`)
    const q = query(
      componentsRef,
      where("stock_status", "==", "in_stock"),
      orderBy("compatibility_score", "desc"),
      limit(limit_count * 2), // 더 많이 가져와서 필터링
    )

    const snapshot = await getDocs(q)

    const components = snapshot.docs.map((doc) => ({
      id: doc.id,
      category,
      ...doc.data(),
      price: Number(doc.data().price || 0),
      compatibility_tags: doc.data().compatibility_tags || [],
    })) as ComponentData[]

    // 호환성 태그 매칭으로 필터링
    const compatibleComponents = components.filter((component) => {
      if (!component.compatibility_tags) return true
      return compatibility_tags.some((tag) => component.compatibility_tags!.includes(tag))
    })

    return compatibleComponents.slice(0, limit_count)
  } catch (error) {
    console.error(`❌ Error fetching compatible ${category} components:`, error)
    return []
  }
}

/**
 * 특정 부품 상세 정보 가져오기
 */
export async function getComponentDetails(category: string, componentId: string): Promise<ComponentData | null> {
  try {
    const componentRef = doc(db, `components/${category}/items/${componentId}`)
    const snapshot = await getDoc(componentRef)

    if (snapshot.exists()) {
      return {
        id: snapshot.id,
        category,
        ...snapshot.data(),
        price: Number(snapshot.data().price || 0),
      } as ComponentData
    }

    return null
  } catch (error) {
    console.error(`❌ Error fetching component details:`, error)
    return null
  }
}

/**
 * 시장 트렌드 분석 데이터 생성
 */
export async function generateMarketTrends(): Promise<TrendAnalysis> {
  try {
    const allComponents = await getAllComponents()
    const categories = Object.keys(allComponents)

    // 트렌딩 부품 수집
    const trending_components: ComponentData[] = []
    for (const category of categories) {
      const trending = await getTrendingComponents(category, 3)
      trending_components.push(...trending)
    }

    // 가격 트렌드 분석
    const price_trends = categories.map((category) => {
      const components = allComponents[category] || []
      const prices = components.map((c) => c.price).filter((p) => p > 0)
      const average_price = prices.length > 0 ? prices.reduce((a, b) => a + b, 0) / prices.length : 0

      return {
        category,
        average_price: Math.round(average_price),
        price_change: Math.random() * 20 - 10, // 실제로는 과거 데이터와 비교
      }
    })

    // 인기 조합 (간단한 예시)
    const popular_combinations = [
      { components: ["Intel i5", "RTX 4060", "DDR4 16GB"], frequency: 85 },
      { components: ["AMD Ryzen 5", "RTX 4070", "DDR4 32GB"], frequency: 72 },
      { components: ["Intel i7", "RTX 4080", "DDR5 32GB"], frequency: 68 },
    ]

    // 시장 인사이트
    const market_insights = [
      "최근 DDR5 메모리 가격이 안정화되면서 채택률이 증가하고 있습니다.",
      "RTX 40시리즈 그래픽카드의 전력 효율성이 크게 개선되었습니다.",
      "AMD 7000시리즈 CPU의 가성비가 주목받고 있습니다.",
      "NVMe SSD 1TB 모델이 가장 인기 있는 저장장치입니다.",
    ]

    return {
      trending_components,
      price_trends,
      popular_combinations,
      market_insights,
    }
  } catch (error) {
    console.error("❌ Error generating market trends:", error)
    throw new Error("Failed to generate market trends")
  }
}
