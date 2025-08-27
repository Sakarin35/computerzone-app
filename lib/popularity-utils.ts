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
    personal_user_focus?: {
      latest_products: string[]
      avoid_products: string[]
      best_value: string[]
    }
  }
  raw_data: any
  generated_at: string
  firebase_data_verified?: boolean
  gpt_model?: string
}

// AI 트렌드 분석 데이터 가져오기
export async function fetchTrendAnalysis(category?: string): Promise<AITrendAnalysis | null> {
  try {
    console.log(`🤖 AI 트렌드 분석 요청: ${category || "전체"}`)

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

    if (data.success) {
      console.log(`✅ AI 트렌드 분석 완료: ${category || "전체"}`)
      console.log(`📊 Firebase 데이터 확인됨: ${data.firebase_data_verified}`)
      console.log(`🤖 GPT 모델: ${data.gpt_model}`)
      return data
    } else {
      console.error("❌ AI 트렌드 분석 실패:", data.error)
      return null
    }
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
  if (trendData?.analysis) {
    const analysis = trendData.analysis

    // 최신 제품 보너스
    if (analysis.personal_user_focus?.latest_products) {
      const componentName = component.name?.toLowerCase() || ""
      const isLatestProduct = analysis.personal_user_focus.latest_products.some((product) =>
        componentName.includes(product.toLowerCase().substring(0, 8)),
      )
      if (isLatestProduct) {
        score += 50
        console.log(`🆕 최신 제품 보너스: ${component.name} (+50)`)
      }
    }

    // 가성비 제품 보너스
    if (analysis.personal_user_focus?.best_value) {
      const componentName = component.name?.toLowerCase() || ""
      const isBestValue = analysis.personal_user_focus.best_value.some((product) =>
        componentName.includes(product.toLowerCase().substring(0, 8)),
      )
      if (isBestValue) {
        score += 40
        console.log(`💰 가성비 제품 보너스: ${component.name} (+40)`)
      }
    }

    // 피해야 할 제품 감점
    if (analysis.personal_user_focus?.avoid_products) {
      const componentName = component.name?.toLowerCase() || ""
      const shouldAvoid = analysis.personal_user_focus.avoid_products.some((product) =>
        componentName.includes(product.toLowerCase().substring(0, 8)),
      )
      if (shouldAvoid) {
        score -= 30
        console.log(`⚠️ 피해야 할 제품 감점: ${component.name} (-30)`)
      }
    }

    // 신흥 트렌드 보너스
    if (analysis.emerging_trends) {
      const componentName = component.name?.toLowerCase() || ""
      const hasEmergingTrend = analysis.emerging_trends.some((trend) =>
        componentName.includes(trend.toLowerCase().substring(0, 6)),
      )
      if (hasEmergingTrend) {
        score += 25
        console.log(`📈 신흥 트렌드 보너스: ${component.name} (+25)`)
      }
    }

    // 추천 키워드 매칭
    if (analysis.recommendations?.buyers) {
      const componentName = component.name?.toLowerCase() || ""
      const matchesRecommendation = analysis.recommendations.buyers.some((rec) =>
        rec
          .toLowerCase()
          .split(" ")
          .some((word) => word.length > 3 && componentName.includes(word)),
      )
      if (matchesRecommendation) {
        score += 15
        console.log(`👍 추천 매칭 보너스: ${component.name} (+15)`)
      }
    }
  }

  // 개인 사용자 맞춤 추가 점수
  score += calculatePersonalUserScore(component)

  return Math.max(0, score)
}

// 개인 사용자 맞춤 점수 계산
function calculatePersonalUserScore(component: FirebaseComponentData): number {
  let score = 0
  const name = component.name?.toLowerCase() || ""
  const currentYear = new Date().getFullYear()

  // 최신성 점수 (2024, 2023년 제품 우대)
  if (name.includes("2024")) {
    score += 60
  } else if (name.includes("2023")) {
    score += 40
  } else if (name.includes("2022")) {
    score += 20
  }

  // CPU 세대별 점수
  if (name.includes("14세대") || name.includes("14th gen")) {
    score += 50
  } else if (name.includes("13세대") || name.includes("13th gen")) {
    score += 40
  } else if (name.includes("12세대") || name.includes("12th gen")) {
    score += 30
  }

  // GPU 세대별 점수
  if (name.includes("rtx 40") || name.includes("rtx40")) {
    score += 50
  } else if (name.includes("rtx 30") || name.includes("rtx30")) {
    score += 30
  }

  // AMD 최신 세대
  if (name.includes("ryzen 7000") || name.includes("7000시리즈")) {
    score += 45
  } else if (name.includes("ryzen 5000") || name.includes("5000시리즈")) {
    score += 25
  }

  // 개인 사용자 선호 키워드
  if (name.includes("gaming") || name.includes("게이밍")) {
    score += 30
  }
  if (name.includes("rgb") || name.includes("led")) {
    score += 10
  }

  // 중고/기업용 제품 감점
  if (name.includes("중고") || name.includes("refurb") || name.includes("used")) {
    score -= 50
  }
  if (name.includes("기업용") || name.includes("enterprise") || name.includes("server")) {
    score -= 40
  }
  if (name.includes("oem") || name.includes("bulk")) {
    score -= 30
  }

  // 가격대별 개인 사용자 선호도
  const price = component.price || 0
  if (price >= 100000 && price <= 800000) {
    score += 20 // 개인 사용자 적정 가격대
  } else if (price >= 50000 && price <= 100000) {
    score += 15 // 저가형
  } else if (price >= 800000 && price <= 2000000) {
    score += 10 // 고가형
  }

  return score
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

// 기본 인기도 점수 계산 함수 (parts-db에서 사용)
export function calculatePopularityScore(component: FirebaseComponentData): number {
  return calculateBasicPopularityScore(component)
}

// 트렌드 캐시 관리
const trendCache = new Map<string, { data: AITrendAnalysis; timestamp: number }>()
const CACHE_DURATION = 5 * 60 * 1000 // 5분으로 단축 (더 자주 업데이트)

export async function getCachedTrendAnalysis(category?: string): Promise<AITrendAnalysis | null> {
  const cacheKey = category || "all"
  const cached = trendCache.get(cacheKey)

  if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
    console.log(`💾 캐시된 트렌드 데이터 사용: ${cacheKey}`)
    return cached.data
  }

  console.log(`🔄 새로운 트렌드 데이터 요청: ${cacheKey}`)
  const freshData = await fetchTrendAnalysis(category)
  if (freshData) {
    trendCache.set(cacheKey, { data: freshData, timestamp: Date.now() })
    console.log(`✅ 트렌드 데이터 캐시 저장: ${cacheKey}`)
  }

  return freshData
}

// AI 점수 디버깅 함수
export function debugAIScoring(components: FirebaseComponentData[], trendData?: AITrendAnalysis) {
  console.log("🔍 AI 점수 디버깅:")
  components.slice(0, 5).forEach((component, index) => {
    const aiScore = calculateAIPopularityScore(component, trendData)
    const basicScore = calculateBasicPopularityScore(component)
    const personalScore = calculatePersonalUserScore(component)

    console.log(`${index + 1}. ${component.name}`)
    console.log(`   AI 총점: ${aiScore} (기본: ${basicScore}, 개인맞춤: ${personalScore})`)
    console.log(`   가격: ${component.price?.toLocaleString()}원`)
    console.log(`   트렌드 분석: ${trendData ? "적용됨" : "미적용"}`)
  })
}
