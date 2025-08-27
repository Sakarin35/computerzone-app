import { db } from "./firebase-admin"
import type { FirebaseComponentData } from "./firebase-cache-enhanced"
import { doc, writeBatch, collection, getDocs } from "firebase/firestore"

// 우선순위 계산 결과 타입
export interface PriorityResult {
  priority: number
  priority_score: number
  priority_updated_at: string
  priority_version: string
}

// 우선순위 업데이트 결과 타입
export interface PriorityUpdateResult {
  success: boolean
  updatedCount: number
  totalCount?: number
  message?: string
  errors?: string[]
}

// 우선순위 계산 함수 - 개인 사용자 맞춤형
export function calculatePriorityScore(component: FirebaseComponentData): number {
  let score = 0
  const name = component.name?.toLowerCase() || ""
  const price = component.price || 0

  // 1. 가격 적정성 (개인 사용자 중심) - 40점
  if (price >= 100000 && price <= 800000) {
    score += 40 // 개인 사용자 최적 가격대
  } else if (price >= 50000 && price <= 100000) {
    score += 35 // 저가형 개인용
  } else if (price >= 800000 && price <= 1500000) {
    score += 25 // 고성능 개인용
  } else if (price >= 30000 && price <= 50000) {
    score += 20 // 초저가형
  } else if (price > 1500000) {
    score += 10 // 전문가용/서버용
  }

  // 2. 최신성 (개인 사용자는 최신 제품 선호) - 30점
  const currentYear = new Date().getFullYear()
  if (name.includes("2024") || name.includes(`${currentYear}`)) {
    score += 30
  } else if (name.includes("2023") || name.includes(`${currentYear - 1}`)) {
    score += 25
  } else if (name.includes("2022") || name.includes(`${currentYear - 2}`)) {
    score += 15
  } else if (name.includes("2021") || name.includes(`${currentYear - 3}`)) {
    score += 8
  } else {
    score += 3 // 구형 제품
  }

  // 3. 브랜드 신뢰도 (개인 사용자 선호 브랜드) - 20점
  const topPersonalBrands = ["amd", "intel", "nvidia", "asus", "msi", "samsung", "corsair"]
  const goodPersonalBrands = ["gigabyte", "asrock", "evga", "zotac", "crucial", "kingston"]
  const budgetBrands = ["palit", "galax", "powercolor", "teamgroup"]

  const brand = extractBrand(name)
  if (topPersonalBrands.includes(brand)) {
    score += 20
  } else if (goodPersonalBrands.includes(brand)) {
    score += 15
  } else if (budgetBrands.includes(brand)) {
    score += 10
  } else {
    score += 5
  }

  // 4. 개인 사용자 특화 기능 - 15점
  if (name.includes("gaming") || name.includes("게이밍") || name.includes("gamer")) {
    score += 15 // 게이밍 특화
  } else if (name.includes("creator") || name.includes("pro") || name.includes("studio")) {
    score += 12 // 크리에이터용
  } else if (name.includes("office") || name.includes("business")) {
    score += 8 // 사무용
  } else {
    score += 10 // 일반용
  }

  // 5. 세대별 점수 (최신 세대 우대) - 10점
  // CPU 세대
  if (name.includes("14세대") || name.includes("14th gen") || name.includes("raptor lake")) {
    score += 10
  } else if (name.includes("13세대") || name.includes("13th gen")) {
    score += 8
  } else if (name.includes("12세대") || name.includes("12th gen")) {
    score += 6
  }

  // GPU 세대
  if (
    name.includes("rtx 40") ||
    name.includes("rtx40") ||
    name.includes("4060") ||
    name.includes("4070") ||
    name.includes("4080") ||
    name.includes("4090")
  ) {
    score += 10
  } else if (name.includes("rtx 30") || name.includes("rtx30")) {
    score += 7
  }

  // AMD GPU
  if (name.includes("rx 7") || name.includes("rx7")) {
    score += 9
  } else if (name.includes("rx 6") || name.includes("rx6")) {
    score += 6
  }

  // AMD CPU
  if (name.includes("ryzen 7000") || name.includes("7000시리즈")) {
    score += 9
  } else if (name.includes("ryzen 5000") || name.includes("5000시리즈")) {
    score += 6
  }

  // 6. 개인 사용자 선호 특성 보너스 - 10점
  if (name.includes("rgb") || name.includes("led")) score += 3
  if (name.includes("wireless") || name.includes("wifi")) score += 2
  if (name.includes("quiet") || name.includes("silent")) score += 2
  if (name.includes("compact") || name.includes("mini")) score += 2
  if (name.includes("overclocking") || name.includes("oc")) score += 1

  // 7. 개인 사용자 비선호 특성 감점
  if (name.includes("server") || name.includes("enterprise")) score -= 20
  if (name.includes("workstation") || name.includes("quadro")) score -= 15
  if (name.includes("oem") || name.includes("bulk")) score -= 10
  if (name.includes("refurbished") || name.includes("중고")) score -= 25

  // 8. 데이터 품질 보너스 - 5점
  if (component.description || component.specs) score += 3
  if (component.image && component.image !== "/placeholder.svg") score += 2

  return Math.max(0, Math.min(200, score)) // 0-200 범위로 제한
}

// 브랜드 추출 함수
function extractBrand(name: string): string {
  const brands = [
    "amd",
    "intel",
    "nvidia",
    "asus",
    "msi",
    "gigabyte",
    "samsung",
    "corsair",
    "asrock",
    "evga",
    "zotac",
    "palit",
    "galax",
    "powercolor",
    "crucial",
    "kingston",
    "teamgroup",
    "western digital",
    "seagate",
    "cooler master",
  ]
  const nameLower = name.toLowerCase()

  for (const brand of brands) {
    if (nameLower.includes(brand)) {
      return brand
    }
  }

  // 첫 번째 단어를 브랜드로 추정
  const firstWord = name.split(" ")[0]?.toLowerCase() || "unknown"
  return firstWord
}

// 카테고리별 우선순위 업데이트
export async function updateCategoryPriority(category: string): Promise<PriorityUpdateResult> {
  try {
    console.log(`🎯 ${category} 카테고리 우선순위 업데이트 시작...`)

    // Firebase v9+ 방식으로 컬렉션 참조
    const itemsRef = collection(db, "crawled_components", category, "items")
    const snapshot = await getDocs(itemsRef)

    if (snapshot.empty) {
      return {
        success: false,
        updatedCount: 0,
        totalCount: 0,
        message: `${category} 카테고리에 데이터가 없습니다.`,
        errors: [],
      }
    }

    const components: (FirebaseComponentData & { docId: string })[] = []
    snapshot.forEach((docSnap) => {
      const data = docSnap.data() as FirebaseComponentData
      components.push({
        ...data,
        docId: docSnap.id,
      })
    })

    console.log(`📊 ${category}: ${components.length}개 컴포넌트 발견`)

    // 각 컴포넌트의 우선순위 점수 계산
    const scoredComponents = components.map((component) => ({
      ...component,
      calculatedScore: calculatePriorityScore(component),
    }))

    // 점수 기준으로 정렬 (높은 점수 = 높은 우선순위 = 낮은 priority 번호)
    scoredComponents.sort((a, b) => b.calculatedScore - a.calculatedScore)

    // Firebase v9+ 방식으로 배치 생성
    const batch = writeBatch(db)
    const updateTime = new Date().toISOString()
    const version = `v${Date.now()}`

    scoredComponents.forEach((component, index) => {
      const docRef = doc(itemsRef, component.docId)
      const priority = index + 1 // 1부터 시작하는 우선순위

      batch.update(docRef, {
        priority: priority,
        priority_score: component.calculatedScore,
        priority_updated_at: updateTime,
        priority_version: version,
      })
    })

    // 배치 업데이트 실행
    await batch.commit()

    console.log(`✅ ${category} 우선순위 업데이트 완료: ${components.length}개`)

    return {
      success: true,
      updatedCount: components.length,
      totalCount: components.length,
      message: `${category} 카테고리 우선순위 업데이트 완료`,
      errors: [],
    }
  } catch (error) {
    console.error(`❌ ${category} 우선순위 업데이트 실패:`, error)
    return {
      success: false,
      updatedCount: 0,
      totalCount: 0,
      message: `우선순위 업데이트 중 오류 발생: ${error instanceof Error ? error.message : String(error)}`,
      errors: [error instanceof Error ? error.message : String(error)],
    }
  }
}

// 전체 카테고리 우선순위 업데이트
export async function updateAllPriorities(): Promise<PriorityUpdateResult> {
  try {
    console.log("🎯 전체 카테고리 우선순위 업데이트 시작...")

    // Firebase v9+ 방식으로 컬렉션 참조
    const categoriesRef = collection(db, "crawled_components")
    const snapshot = await getDocs(categoriesRef)

    if (snapshot.empty) {
      return {
        success: false,
        updatedCount: 0,
        totalCount: 0,
        message: "카테고리 데이터가 없습니다.",
        errors: [],
      }
    }

    let totalUpdated = 0
    let totalCount = 0
    const results: string[] = []
    const errors: string[] = []

    // 각 카테고리별로 순차 처리
    for (const categoryDoc of snapshot.docs) {
      const category = categoryDoc.id
      console.log(`🔄 ${category} 처리 중...`)

      try {
        const result = await updateCategoryPriority(category)
        totalCount += result.totalCount || 0

        if (result.success) {
          totalUpdated += result.updatedCount
          results.push(`${category}: ${result.updatedCount}개`)
        } else {
          results.push(`${category}: 실패 - ${result.message}`)
          if (result.errors) {
            errors.push(...result.errors)
          }
        }
      } catch (error) {
        const errorMsg = `${category}: ${error instanceof Error ? error.message : String(error)}`
        results.push(`${category}: 오류 발생`)
        errors.push(errorMsg)
        console.error(`❌ ${category} 처리 중 오류:`, error)
      }

      // 과부하 방지를 위한 딜레이
      await new Promise((resolve) => setTimeout(resolve, 1000))
    }

    console.log(`✅ 전체 우선순위 업데이트 완료: ${totalUpdated}/${totalCount}개`)

    return {
      success: errors.length === 0,
      updatedCount: totalUpdated,
      totalCount: totalCount,
      message: `전체 ${totalUpdated}/${totalCount}개 부품 우선순위 업데이트 완료\n${results.join(", ")}`,
      errors: errors.length > 0 ? errors : undefined,
    }
  } catch (error) {
    console.error("❌ 전체 우선순위 업데이트 실패:", error)
    return {
      success: false,
      updatedCount: 0,
      totalCount: 0,
      message: `전체 우선순위 업데이트 중 오류 발생: ${error instanceof Error ? error.message : String(error)}`,
      errors: [error instanceof Error ? error.message : String(error)],
    }
  }
}

// API 라우트에서 사용하는 별칭 함수
export async function addPriorityToAllProducts(): Promise<PriorityUpdateResult> {
  console.log("🎯 모든 제품에 우선순위 추가 시작...")
  return await updateAllPriorities()
}

// 우선순위 기반 정렬 함수 (priority 필드 기준)
export function sortByPriority(components: FirebaseComponentData[]): FirebaseComponentData[] {
  return components.sort((a, b) => {
    const priorityA = a.priority || 999999
    const priorityB = b.priority || 999999
    return priorityA - priorityB // 낮은 숫자가 높은 우선순위
  })
}

// 우선순위 점수 기반 정렬 함수 (priority_score 필드 기준)
export function sortByPriorityScore(components: FirebaseComponentData[]): FirebaseComponentData[] {
  return components.sort((a, b) => {
    // priority_score가 있으면 사용, 없으면 실시간 계산
    const scoreA = a.priority_score !== undefined ? a.priority_score : calculatePriorityScore(a)
    const scoreB = b.priority_score !== undefined ? b.priority_score : calculatePriorityScore(b)
    return scoreB - scoreA // 높은 점수가 먼저
  })
}

// 우선순위 상태 확인
export async function checkPriorityStatus(category?: string): Promise<{
  hasAIScores: boolean
  totalComponents: number
  scoredComponents: number
  needsUpdate: boolean
  lastUpdated?: string
}> {
  try {
    if (category) {
      // 특정 카테고리 확인
      const itemsRef = collection(db, "crawled_components", category, "items")
      const snapshot = await getDocs(itemsRef)

      let scoredCount = 0
      let lastUpdated: string | undefined

      snapshot.forEach((docSnap) => {
        const data = docSnap.data()
        if (data.priority !== undefined && data.priority_score !== undefined) {
          scoredCount++
          if (!lastUpdated || (data.priority_updated_at && data.priority_updated_at > lastUpdated)) {
            lastUpdated = data.priority_updated_at
          }
        }
      })

      return {
        hasAIScores: scoredCount > 0,
        totalComponents: snapshot.size,
        scoredComponents: scoredCount,
        needsUpdate: scoredCount < snapshot.size,
        lastUpdated,
      }
    } else {
      // 전체 확인
      const categoriesRef = collection(db, "crawled_components")
      const snapshot = await getDocs(categoriesRef)

      let totalComponents = 0
      let scoredComponents = 0
      let lastUpdated: string | undefined

      for (const categoryDoc of snapshot.docs) {
        const itemsRef = collection(db, "crawled_components", categoryDoc.id, "items")
        const itemsSnapshot = await getDocs(itemsRef)

        totalComponents += itemsSnapshot.size

        itemsSnapshot.forEach((docSnap) => {
          const data = docSnap.data()
          if (data.priority !== undefined && data.priority_score !== undefined) {
            scoredComponents++
            if (!lastUpdated || (data.priority_updated_at && data.priority_updated_at > lastUpdated)) {
              lastUpdated = data.priority_updated_at
            }
          }
        })
      }

      return {
        hasAIScores: scoredComponents > 0,
        totalComponents,
        scoredComponents,
        needsUpdate: scoredComponents < totalComponents,
        lastUpdated,
      }
    }
  } catch (error) {
    console.error("우선순위 상태 확인 실패:", error)
    return {
      hasAIScores: false,
      totalComponents: 0,
      scoredComponents: 0,
      needsUpdate: true,
    }
  }
}

// 개인 사용자 맞춤 우선순위 추천 (상위 N개)
export function getTopPriorityComponents(components: FirebaseComponentData[], limit = 10): FirebaseComponentData[] {
  const sorted = sortByPriorityScore(components)
  return sorted.slice(0, limit)
}

// 우선순위 점수 범위별 분류
export function categorizeByPriorityScore(components: FirebaseComponentData[]): {
  premium: FirebaseComponentData[] // 150+ 점
  recommended: FirebaseComponentData[] // 100-149 점
  budget: FirebaseComponentData[] // 50-99 점
  basic: FirebaseComponentData[] // 0-49 점
} {
  const premium: FirebaseComponentData[] = []
  const recommended: FirebaseComponentData[] = []
  const budget: FirebaseComponentData[] = []
  const basic: FirebaseComponentData[] = []

  components.forEach((component) => {
    const score = component.priority_score !== undefined ? component.priority_score : calculatePriorityScore(component)

    if (score >= 150) {
      premium.push(component)
    } else if (score >= 100) {
      recommended.push(component)
    } else if (score >= 50) {
      budget.push(component)
    } else {
      basic.push(component)
    }
  })

  return { premium, recommended, budget, basic }
}
