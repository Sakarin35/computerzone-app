import { db } from "./firebase"
import { doc, writeBatch } from "firebase/firestore"
import { fetchComponents, type FirebaseComponentData } from "./fetch-components"

/**
 * Firebase 우선순위 매니저 - 제품별 우선순위를 관리합니다
 */
export class FirebasePriorityManager {
  private static instance: FirebasePriorityManager
  private isUpdating = false

  private constructor() {}

  public static getInstance(): FirebasePriorityManager {
    if (!FirebasePriorityManager.instance) {
      FirebasePriorityManager.instance = new FirebasePriorityManager()
    }
    return FirebasePriorityManager.instance
  }

  /**
   * 모든 제품에 우선순위 필드 추가 및 계산
   */
  async addPriorityToAllProducts(): Promise<{
    success: boolean
    updatedCount: number
    totalCount: number
    errors: string[]
  }> {
    if (this.isUpdating) {
      return {
        success: false,
        updatedCount: 0,
        totalCount: 0,
        errors: ["이미 업데이트 중입니다."],
      }
    }

    this.isUpdating = true
    let updatedCount = 0
    let totalCount = 0
    const errors: string[] = []

    try {
      console.log("🎯 모든 제품에 우선순위 필드 추가 시작...")

      const allComponents = await fetchComponents()

      for (const [category, components] of Object.entries(allComponents)) {
        console.log(`📂 ${category} 카테고리 처리 중... (${components.length}개)`)

        // 카테고리별로 우선순위 계산
        const sortedComponents = this.calculateCategoryPriority(components, category)

        // 배치로 업데이트 (Firestore 배치 한계: 500개)
        const batches = this.createBatches(sortedComponents, 400)

        for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
          const batch = writeBatch(db)
          const batchComponents = batches[batchIndex]

          console.log(
            `📦 ${category} - 배치 ${batchIndex + 1}/${batches.length} 처리 중... (${batchComponents.length}개)`,
          )

          for (const component of batchComponents) {
            try {
              const docRef = doc(db, "crawled_components", category, "items", component.id)

              batch.update(docRef, {
                priority: component.priority,
                priority_score: component.priorityScore,
                priority_updated_at: new Date().toISOString(),
                priority_version: "v1.0",
              })

              updatedCount++
              totalCount++
            } catch (componentError) {
              console.error(`❌ ${component.id} 우선순위 업데이트 실패:`, componentError)
              errors.push(`${component.id}: ${componentError}`)
              totalCount++
            }
          }

          try {
            await batch.commit()
            console.log(`✅ ${category} - 배치 ${batchIndex + 1} 완료`)
          } catch (batchError) {
            console.error(`❌ ${category} - 배치 ${batchIndex + 1} 실패:`, batchError)
            errors.push(`${category} 배치 ${batchIndex + 1} 실패: ${batchError}`)
            // commit 실패 시 이 배치에서 카운트한 updatedCount 롤백
            updatedCount = Math.max(0, updatedCount - batchComponents.length)
          }
        }
      }

      const success = updatedCount > 0
      console.log(`✅ 우선순위 업데이트 완료: ${updatedCount}/${totalCount}개 업데이트, ${errors.length}개 오류`)

      return {
        success,
        updatedCount,
        totalCount,
        errors,
      }
    } catch (error) {
      console.error("❌ 우선순위 업데이트 전체 실패:", error)
      errors.push(`전체 오류: ${error}`)

      return {
        success: false,
        updatedCount,
        totalCount,
        errors,
      }
    } finally {
      this.isUpdating = false
    }
  }

  /**
   * 카테고리별 우선순위 계산
   */
  private calculateCategoryPriority(
    components: FirebaseComponentData[],
    category: string,
  ): Array<FirebaseComponentData & { priority: number; priorityScore: number }> {
    console.log(`🧮 ${category} 카테고리 우선순위 계산 중...`)

    const componentsWithScore = components.map((component) => {
      const priorityScore = this.calculatePriorityScore(component, category)
      return {
        ...component,
        priorityScore,
        priority: 0, // 임시값, 아래에서 순위로 변경
      }
    })

    // 점수 기준으로 정렬 (높은 점수 = 높은 우선순위)
    componentsWithScore.sort((a, b) => b.priorityScore - a.priorityScore)

    // 순위 할당 (1부터 시작)
    componentsWithScore.forEach((component, index) => {
      component.priority = index + 1
    })

    console.log(`✅ ${category} 우선순위 계산 완료: 1위 ${componentsWithScore[0]?.name}`)

    return componentsWithScore
  }

  /**
   * 제품별 우선순위 점수 계산
   */
  private calculatePriorityScore(component: FirebaseComponentData, category: string): number {
    let score = 0

    // 1. 가격 점수 (30점) - 카테고리별 적정 가격대
    const price = component.price || 0
    const priceScore = this.calculatePriceScore(price, category)
    score += priceScore

    // 2. 브랜드 점수 (25점)
    const brandScore = this.calculateBrandScore(component.name || "", category)
    score += brandScore

    // 3. 최신성 점수 (20점)
    const recencyScore = this.calculateRecencyScore(component.name || "")
    score += recencyScore

    // 4. 인기도/게이밍 적합성 점수 (15점)
    const popularityScore = this.calculatePopularityScore(component.name || "")
    score += popularityScore

    // 5. 특별 보너스/페널티 (10점)
    const bonusScore = this.calculateBonusScore(component.name || "")
    score += bonusScore

    return Math.max(0, Math.min(100, score))
  }

  /**
   * 카테고리별 가격 점수 계산
   */
  private calculatePriceScore(price: number, category: string): number {
    const categoryPriceRanges: Record<string, { optimal: [number, number]; good: [number, number] }> = {
      Cpu: { optimal: [200000, 600000], good: [100000, 800000] },
      Vga: { optimal: [400000, 1200000], good: [200000, 1800000] },
      Memory: { optimal: [80000, 200000], good: [50000, 300000] },
      SSD: { optimal: [100000, 300000], good: [50000, 500000] },
      "M.B": { optimal: [150000, 400000], good: [100000, 600000] },
      Power: { optimal: [100000, 250000], good: [80000, 400000] },
      Case: { optimal: [80000, 200000], good: [50000, 300000] },
      Cooler: { optimal: [50000, 150000], good: [30000, 250000] },
    }

    const ranges = categoryPriceRanges[category] || { optimal: [50000, 300000], good: [30000, 500000] }

    if (price >= ranges.optimal[0] && price <= ranges.optimal[1]) {
      return 30 // 최적 가격대
    } else if (price >= ranges.good[0] && price <= ranges.good[1]) {
      return 20 // 양호한 가격대
    } else if (price > 0) {
      return 10 // 기타 가격대
    }
    return 0
  }

  /**
   * 브랜드 점수 계산
   */
  private calculateBrandScore(name: string, category: string): number {
    const nameLower = name.toLowerCase()

    // 카테고리별 프리미엄 브랜드
    const premiumBrands: Record<string, string[]> = {
      Cpu: ["intel", "amd"],
      Vga: ["nvidia", "amd", "asus", "msi", "gigabyte"],
      Memory: ["samsung", "g.skill", "corsair", "crucial", "kingston"],
      SSD: ["samsung", "western digital", "crucial", "kingston"],
      "M.B": ["asus", "msi", "gigabyte", "asrock"],
      Power: ["seasonic", "corsair", "evga", "cooler master"],
      Case: ["fractal design", "lian li", "corsair", "cooler master"],
      Cooler: ["noctua", "be quiet", "corsair", "cooler master", "arctic"],
    }

    const categoryBrands = premiumBrands[category] || []
    const allPremiumBrands = [
      "intel",
      "amd",
      "nvidia",
      "samsung",
      "asus",
      "msi",
      "corsair",
      "g.skill",
      "noctua",
      "seasonic",
    ]

    // 카테고리 특화 브랜드
    if (categoryBrands.some((brand) => nameLower.includes(brand))) {
      return 25
    }
    // 일반 프리미엄 브랜드
    else if (allPremiumBrands.some((brand) => nameLower.includes(brand))) {
      return 20
    }
    // 게이밍 브랜드
    else if (nameLower.includes("rog") || nameLower.includes("gaming") || nameLower.includes("tuf")) {
      return 22
    }
    return 15
  }

  /**
   * 최신성 점수 계산
   */
  private calculateRecencyScore(name: string): number {
    const nameLower = name.toLowerCase()

    // 최신 세대 키워드
    const latest2024 = ["14th", "14세대", "rtx 40", "rx 7000", "ddr5", "pcie 5", "gen5"]
    const latest2023 = ["13th", "13세대", "rtx 30", "rx 6000", "ddr4", "pcie 4", "gen4"]

    if (latest2024.some((keyword) => nameLower.includes(keyword))) {
      return 20
    } else if (latest2023.some((keyword) => nameLower.includes(keyword))) {
      return 16
    } else if (nameLower.includes("2024") || nameLower.includes("2023")) {
      return 14
    }
    return 10
  }

  /**
   * 인기도 점수 계산
   */
  private calculatePopularityScore(name: string): number {
    const nameLower = name.toLowerCase()

    if (nameLower.includes("gaming") || nameLower.includes("게이밍")) {
      return 15
    } else if (nameLower.includes("pro") || nameLower.includes("creator")) {
      return 12
    } else if (nameLower.includes("rgb") || nameLower.includes("led")) {
      return 13
    } else if (nameLower.includes("server") || nameLower.includes("enterprise")) {
      return 5 // 개인용으로는 부적합
    }
    return 10
  }

  /**
   * 보너스 점수 계산
   */
  private calculateBonusScore(name: string): number {
    const nameLower = name.toLowerCase()
    let bonus = 0

    // 긍정적 요소
    if (nameLower.includes("super") || nameLower.includes("ti") || nameLower.includes("xt")) {
      bonus += 3
    }
    if (nameLower.includes("overclocking") || nameLower.includes("oc")) {
      bonus += 2
    }
    if (nameLower.includes("cooler") && nameLower.includes("rgb")) {
      bonus += 2
    }

    // 부정적 요소
    if (nameLower.includes("refurbished") || nameLower.includes("중고") || nameLower.includes("리퍼")) {
      bonus -= 8
    }
    if (nameLower.includes("oem") || nameLower.includes("bulk")) {
      bonus -= 5
    }
    if (nameLower.includes("low profile") || nameLower.includes("mini")) {
      bonus -= 3
    }

    return Math.max(-5, Math.min(10, bonus))
  }

  /**
   * 배열을 배치 크기로 나누기
   */
  private createBatches<T>(array: T[], batchSize: number): T[][] {
    const batches: T[][] = []
    for (let i = 0; i < array.length; i += batchSize) {
      batches.push(array.slice(i, i + batchSize))
    }
    return batches
  }

  /**
   * 특정 카테고리의 우선순위만 업데이트
   */
  async updateCategoryPriority(category: string): Promise<{
    success: boolean
    updatedCount: number
    errors: string[]
  }> {
    const updatedCount = 0
    const errors: string[] = []

    try {
      console.log(`🎯 ${category} 카테고리 우선순위 업데이트 시작...`)

      const allComponents = await fetchComponents()
      const categoryComponents = allComponents[category]

      if (!categoryComponents || categoryComponents.length === 0) {
        return {
          success: false,
          updatedCount: 0,
          errors: [`${category} 카테고리에 부품이 없습니다.`],
        }
      }

      const sortedComponents = this.calculateCategoryPriority(categoryComponents, category)

      const batch = writeBatch(db)
      let batchCount = 0

      for (const component of sortedComponents) {
        try {
          const docRef = doc(db, "crawled_components", category, "items", component.id)

          batch.update(docRef, {
            priority: component.priority,
            priority_score: component.priorityScore,
            priority_updated_at: new Date().toISOString(),
            priority_version: "v1.0",
          })

          batchCount++

          // Firestore 배치 제한 (500개)
          if (batchCount >= 400) {
            await batch.commit()
            console.log(`✅ ${category} - 중간 배치 커밋 (${batchCount}개)`)
            break
          }
        } catch (componentError) {
          console.error(`❌ ${component.id} 우선순위 업데이트 실패:`, componentError)
          errors.push(`${component.id}: ${componentError}`)
        }
      }

      if (batchCount > 0) {
        await batch.commit()
        console.log(`✅ ${category} 우선순위 업데이트 완료: ${batchCount}개`)
      }

      return {
        success: errors.length === 0,
        updatedCount: batchCount,
        errors,
      }
    } catch (error) {
      console.error(`❌ ${category} 우선순위 업데이트 실패:`, error)
      return {
        success: false,
        updatedCount,
        errors: [...errors, `전체 오류: ${error}`],
      }
    }
  }
}

// 싱글톤 인스턴스 export
export const firebasePriorityManager = FirebasePriorityManager.getInstance()

// 편의 함수들 export
export const addPriorityToAllProducts = () => firebasePriorityManager.addPriorityToAllProducts()
export const updateCategoryPriority = (category: string) => firebasePriorityManager.updateCategoryPriority(category)
