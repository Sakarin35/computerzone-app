import { db } from "./firebase"
import { collection, getDocs, doc, updateDoc, query, where, orderBy, limit } from "firebase/firestore"
import type { FirebaseComponentData } from "./fetch-components"

// 캐시 저장소
const componentCache = new Map<string, { data: FirebaseComponentData[]; timestamp: number }>()
const CACHE_DURATION = 5 * 60 * 1000 // 5분

// 캐시 무효화
export function invalidateComponentCache(category?: string) {
  if (category) {
    componentCache.delete(category)
    console.log(`🗑️ ${category} 캐시 무효화`)
  } else {
    componentCache.clear()
    console.log("🗑️ 전체 캐시 무효화")
  }
}

// 캐시된 컴포넌트 가져오기
export async function fetchComponentsWithEnhancedCache(category: string): Promise<FirebaseComponentData[]> {
  const cacheKey = category
  const cached = componentCache.get(cacheKey)

  // 캐시가 유효한 경우
  if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
    console.log(`📦 ${category} 캐시 사용 (${cached.data.length}개)`)
    return cached.data
  }

  try {
    console.log(`🔍 ${category} Firebase에서 데이터 가져오기...`)

    // Firebase에서 데이터 가져오기 (items 컬렉션에서)
    const itemsRef = collection(db, "items")
    const q = query(itemsRef, where("category", "==", category), limit(200))
    const snapshot = await getDocs(q)

    const components: FirebaseComponentData[] = []

    snapshot.forEach((doc) => {
      const data = doc.data()
      components.push({
        id: doc.id,
        name: data.name || "",
        price: typeof data.price === "number" ? data.price : Number.parseFloat(String(data.price)) || 0,
        description: data.description || "",
        image: data.image || "",
        specs: data.specs || "",
        category: data.category || category,
        ai_trend_score: data.ai_trend_score || 0,
        // 기존 데이터 유지
        ...data,
      })
    })

    console.log(`✅ ${category} Firebase에서 ${components.length}개 로드`)

    // 캐시에 저장
    componentCache.set(cacheKey, {
      data: components,
      timestamp: Date.now(),
    })

    return components
  } catch (error) {
    console.error(`❌ ${category} Firebase 로드 실패:`, error)

    // 캐시된 데이터라도 반환
    if (cached) {
      console.log(`📦 ${category} 만료된 캐시 사용`)
      return cached.data
    }

    return []
  }
}

// 카테고리별 컴포넌트 가져오기 (캐시 사용)
export async function fetchComponentsByCategoryWithEnhancedCache(category: string): Promise<FirebaseComponentData[]> {
  return fetchComponentsWithEnhancedCache(category)
}

// AI 트렌드 점수로 정렬된 컴포넌트 가져오기 (저장된 우선순위 사용)
export async function fetchComponentsSortedByAITrend(category: string): Promise<FirebaseComponentData[]> {
  try {
    console.log(`🤖 ${category} AI 트렌드 정렬 (저장된 우선순위 사용)`)

    // Firebase에서 ai_trend_score로 정렬된 데이터 가져오기
    const itemsRef = collection(db, "items")
    const q = query(
      itemsRef,
      where("category", "==", category),
      orderBy("ai_trend_score", "desc"), // 높은 점수부터
      limit(100),
    )

    const snapshot = await getDocs(q)
    const components: FirebaseComponentData[] = []

    snapshot.forEach((doc) => {
      const data = doc.data()
      components.push({
        id: doc.id,
        name: data.name || "",
        price: typeof data.price === "number" ? data.price : Number.parseFloat(String(data.price)) || 0,
        description: data.description || "",
        image: data.image || "",
        specs: data.specs || "",
        category: data.category || category,
        ai_trend_score: data.ai_trend_score || 0,
        ...data,
      })
    })

    console.log(`✅ ${category} AI 트렌드 정렬 완료: ${components.length}개 (저장된 점수 사용)`)
    return components
  } catch (error) {
    console.error(`❌ ${category} AI 트렌드 정렬 실패:`, error)

    // 실패 시 일반 캐시 데이터 반환
    const fallbackData = await fetchComponentsWithEnhancedCache(category)
    console.log(`📦 ${category} 폴백 데이터 사용: ${fallbackData.length}개`)
    return fallbackData
  }
}

// AI 트렌드 점수 일괄 저장 (관리자가 한 번만 실행)
export async function saveAITrendScoresToFirebase(
  category: string,
  onProgress?: (current: number, total: number) => void,
): Promise<{ success: boolean; updated: number; total: number; error?: string }> {
  try {
    console.log(`💾 ${category} AI 트렌드 점수 저장 시작...`)

    // 현재 데이터 가져오기
    const components = await fetchComponentsWithEnhancedCache(category)
    if (components.length === 0) {
      return { success: true, updated: 0, total: 0 }
    }

    console.log(`📊 ${category} ${components.length}개 부품의 AI 점수 계산 중...`)

    let updated = 0
    const total = components.length

    // 각 컴포넌트의 AI 점수 계산 및 저장
    for (let i = 0; i < components.length; i++) {
      const component = components[i]

      try {
        // AI 점수 계산 (키워드 기반)
        const aiScore = calculateAITrendScore(component)

        // Firebase에 저장
        const docRef = doc(db, "items", component.id)
        await updateDoc(docRef, {
          ai_trend_score: aiScore,
          last_ai_analysis: new Date().toISOString(),
          ai_analysis_version: "1.0",
        })

        updated++

        // 진행률 콜백
        if (onProgress) {
          onProgress(i + 1, total)
        }

        console.log(`✅ ${component.name}: AI 점수 ${aiScore} 저장`)

        // API 제한 방지를 위한 딜레이
        if (i % 10 === 0 && i > 0) {
          await new Promise((resolve) => setTimeout(resolve, 100))
        }
      } catch (error) {
        console.error(`❌ ${component.name} 점수 저장 실패:`, error)
      }
    }

    // 캐시 무효화 (새로운 점수로 다시 로드하도록)
    invalidateComponentCache(category)

    console.log(`🎉 ${category} AI 점수 저장 완료: ${updated}/${total}`)

    return {
      success: true,
      updated,
      total,
    }
  } catch (error) {
    console.error(`❌ ${category} AI 점수 저장 실패:`, error)
    return {
      success: false,
      updated: 0,
      total: 0,
      error: error instanceof Error ? error.message : String(error),
    }
  }
}

// AI 트렌드 점수 계산 함수 (키워드 기반)
function calculateAITrendScore(component: FirebaseComponentData): number {
  let score = 100 // 기본 점수

  const name = (component.name || "").toLowerCase()
  const description = (component.description || "").toLowerCase()
  const specs = (component.specs || "").toLowerCase()
  const fullText = `${name} ${description} ${specs}`

  // 최신 제품 키워드 (가산점)
  const latestKeywords = [
    "2024",
    "2023",
    "rtx 40",
    "rtx 30",
    "rx 7000",
    "13세대",
    "12세대",
    "7000시리즈",
    "ddr5",
    "pcie 5.0",
    "nvme",
    "gen4",
  ]

  // 고성능 키워드 (가산점)
  const performanceKeywords = ["gaming", "게이밍", "오버클럭", "rgb", "쿨링", "고성능", "프리미엄", "ti", "xt", "super"]

  // 가성비 키워드 (가산점)
  const valueKeywords = ["가성비", "value", "budget", "mainstream"]

  // 피해야 할 키워드 (감점)
  const avoidKeywords = ["중고", "used", "refurbished", "구형", "단종", "enterprise", "서버"]

  // 키워드 점수 계산
  latestKeywords.forEach((keyword) => {
    if (fullText.includes(keyword)) score += 50
  })

  performanceKeywords.forEach((keyword) => {
    if (fullText.includes(keyword)) score += 30
  })

  valueKeywords.forEach((keyword) => {
    if (fullText.includes(keyword)) score += 20
  })

  avoidKeywords.forEach((keyword) => {
    if (fullText.includes(keyword)) score -= 100
  })

  // 가격 기반 점수 조정
  const price = component.price || 0
  if (price > 0) {
    const category = (component.category || "").toLowerCase()

    if (category.includes("vga")) {
      // 그래픽카드: 30만원~100만원이 적정
      if (price >= 300000 && price <= 1000000) score += 20
      else if (price > 1500000) score -= 30
    } else if (category.includes("cpu")) {
      // CPU: 10만원~50만원이 적정
      if (price >= 100000 && price <= 500000) score += 20
      else if (price > 800000) score -= 30
    }
  }

  // 최종 점수 범위 제한 (0~1000)
  return Math.max(0, Math.min(1000, Math.round(score)))
}

// AI 트렌드 점수 상태 확인
export async function checkAITrendScoreStatus(category: string): Promise<{
  total: number
  scored: number
  percentage: number
  needsUpdate: boolean
  lastUpdate: string | null
}> {
  try {
    const components = await fetchComponentsWithEnhancedCache(category)
    const total = components.length
    const scored = components.filter((c) => c.ai_trend_score && c.ai_trend_score > 0).length
    const percentage = total > 0 ? (scored / total) * 100 : 0

    // 마지막 업데이트 시간 확인
    const lastAnalyzed = components
      .filter((c) => c.last_ai_analysis)
      .map((c) => c.last_ai_analysis)
      .sort()
      .pop()

    // 7일 이상 지났거나 점수가 없으면 업데이트 필요
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
    const needsUpdate = scored === 0 || !lastAnalyzed || lastAnalyzed < sevenDaysAgo

    return {
      total,
      scored,
      percentage,
      needsUpdate,
      lastUpdate: lastAnalyzed || null,
    }
  } catch (error) {
    console.error(`❌ ${category} AI 점수 상태 확인 실패:`, error)
    return {
      total: 0,
      scored: 0,
      percentage: 0,
      needsUpdate: true,
      lastUpdate: null,
    }
  }
}
