import type { FirebaseComponentData } from "./firebase-cache-enhanced"

export interface TrendData {
  category: string
  trending_components: Array<{
    id: string
    name: string
    trend_score: number
    price_trend: "up" | "down" | "stable"
    popularity_change: number
  }>
  market_insights: {
    hot_categories: string[]
    emerging_brands: string[]
    price_trends: Record<string, "up" | "down" | "stable">
  }
}

export interface AITrendAnalysis {
  success: boolean
  analysis: {
    trend_summary: string
    key_insights: string[]
    emerging_trends: string[]
    recommendations: {
      buyers: string[]
      market: string[]
    }
  }
  raw_data: any
  generated_at: string
}

// AI 트렌드 분석 데이터 가져오기
export async function fetchTrendAnalysis(category?: string): Promise<AITrendAnalysis | null> {
  try {
    const response = await fetch("/api/ai-trend-analysis", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        category,
        analysis_type: "trend",
        limit: 50,
      }),
    })

    if (!response.ok) {
      throw new Error(`트렌드 분석 API 오류: ${response.status}`)
    }

    const data = await response.json()
    return data.success ? data : null
  } catch (error) {
    console.error("트렌드 분석 데이터 가져오기 실패:", error)
    return null
  }
}

// AI 트렌드 데이터를 활용한 인기도 점수 계산
export function calculateAIPopularityScore(component: FirebaseComponentData, trendData?: AITrendAnalysis): number {
  let score = 0

  // 기본 인기도 점수 (기존 로직)
  score += calculateBasicPopularityScore(component)

  // AI 트렌드 데이터가 있는 경우 추가 점수
  if (trendData?.raw_data) {
    const rawData = trendData.raw_data

    // 트렌딩 컴포넌트인지 확인
    if (rawData.trending_components) {
      const trendingComponent = rawData.trending_components.find((tc: any) =>
        tc.name.toLowerCase().includes(component.name.toLowerCase().substring(0, 10)),
      )
      if (trendingComponent) {
        score += trendingComponent.trend_score || 50
      }
    }

    // 핫 카테고리 보너스
    if (rawData.market_insights?.hot_categories?.includes(component.category)) {
      score += 30
    }

    // 신흥 브랜드 보너스
    const componentBrand = extractBrand(component.name)
    if (
      rawData.market_insights?.emerging_brands?.some((brand: string) =>
        componentBrand.toLowerCase().includes(brand.toLowerCase()),
      )
    ) {
      score += 25
    }

    // 가격 트렌드 보너스
    const priceTrend = rawData.market_insights?.price_trends?.[component.category]
    if (priceTrend === "down") {
      score += 20 // 가격이 내려가는 제품에 보너스
    } else if (priceTrend === "stable") {
      score += 10
    }

    // AI 인사이트 기반 보너스
    if (trendData.analysis?.emerging_trends) {
      const componentName = component.name.toLowerCase()
      const hasEmergingTrend = trendData.analysis.emerging_trends.some((trend) =>
        componentName.includes(trend.toLowerCase().substring(0, 5)),
      )
      if (hasEmergingTrend) {
        score += 15
      }
    }
  }

  return Math.max(0, score)
}

// 기본 인기도 점수 계산 (기존 로직)
function calculateBasicPopularityScore(component: FirebaseComponentData): number {
  let score = 0

  // 가격 점수
  const price = component.price || 0
  if (price >= 100000 && price <= 500000) {
    score += 50
  } else if (price >= 50000 && price <= 100000) {
    score += 30
  } else if (price >= 500000 && price <= 1000000) {
    score += 20
  }

  // 이름 길이 점수
  const nameLength = component.name?.length || 0
  if (nameLength >= 20 && nameLength <= 50) {
    score += 20
  } else if (nameLength >= 10 && nameLength <= 20) {
    score += 10
  }

  // 설명 존재 점수
  if (component.description || component.specs) {
    score += 30
  }

  // 이미지 존재 점수
  if (component.image && component.image !== "/placeholder.svg") {
    score += 10
  }

  // 브랜드 점수
  const name = component.name?.toLowerCase() || ""
  if (name.includes("amd") || name.includes("intel") || name.includes("nvidia")) {
    score += 20
  } else if (name.includes("asus") || name.includes("msi") || name.includes("gigabyte")) {
    score += 15
  } else if (name.includes("corsair") || name.includes("samsung")) {
    score += 10
  }

  return score
}

// 브랜드 추출 함수
function extractBrand(name: string): string {
  const brands = ["AMD", "Intel", "NVIDIA", "ASUS", "MSI", "Gigabyte", "Corsair", "Samsung", "Kingston", "Crucial"]
  const nameLower = name.toLowerCase()

  for (const brand of brands) {
    if (nameLower.includes(brand.toLowerCase())) {
      return brand
    }
  }

  return name.split(" ")[0] // 첫 번째 단어를 브랜드로 가정
}

// AI 트렌드 기반 컴포넌트 정렬
export async function sortByAITrends(
  components: FirebaseComponentData[],
  category?: string,
): Promise<FirebaseComponentData[]> {
  try {
    // 트렌드 분석 데이터 가져오기
    const trendData = await fetchTrendAnalysis(category)

    // AI 인기도 점수로 정렬
    const sortedComponents = [...components].sort((a, b) => {
      const scoreA = calculateAIPopularityScore(a, trendData || undefined)
      const scoreB = calculateAIPopularityScore(b, trendData || undefined)
      return scoreB - scoreA
    })

    // 트렌드 점수를 컴포넌트에 추가
    return sortedComponents.map((component) => ({
      ...component,
      aiPopularityScore: calculateAIPopularityScore(component, trendData || undefined),
      trendAnalyzed: !!trendData,
    }))
  } catch (error) {
    console.error("AI 트렌드 정렬 실패:", error)
    // 실패 시 기본 정렬 사용
    return [...components].sort((a, b) => calculateBasicPopularityScore(b) - calculateBasicPopularityScore(a))
  }
}

// 트렌드 캐시 관리
const trendCache = new Map<string, { data: AITrendAnalysis; timestamp: number }>()
const CACHE_DURATION = 10 * 60 * 1000 // 10분

export async function getCachedTrendAnalysis(category?: string): Promise<AITrendAnalysis | null> {
  const cacheKey = category || "all"
  const cached = trendCache.get(cacheKey)

  if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
    return cached.data
  }

  const freshData = await fetchTrendAnalysis(category)
  if (freshData) {
    trendCache.set(cacheKey, { data: freshData, timestamp: Date.now() })
  }

  return freshData
}
