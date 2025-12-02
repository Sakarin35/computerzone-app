import { db } from "./firebase"
import { doc, writeBatch } from "firebase/firestore"
import { fetchComponents, type FirebaseComponentData } from "./fetch-components"

/**
 * AI 트렌드 매니저 - Firebase의 AI 관련 점수를 관리합니다
 */
export class AITrendManager {
  private static instance: AITrendManager
  private isUpdating = false

  private constructor() {}

  public static getInstance(): AITrendManager {
    if (!AITrendManager.instance) {
      AITrendManager.instance = new AITrendManager()
    }
    return AITrendManager.instance
  }

  /**
   * AI 점수 업데이트 상태 확인
   */
  async checkAIScoreStatus(): Promise<{
    hasAIScores: boolean
    totalComponents: number
    scoredComponents: number // 이름 변경: componentsWithScores -> scoredComponents
    categories: string[]
    lastUpdated?: string // 이름 변경: lastUpdate -> lastUpdated
    needsUpdate: boolean // 추가된 속성
  }> {
    try {
      console.log("🔍 AI 점수 상태 확인 중...")

      const allComponents = await fetchComponents()
      let totalComponents = 0
      let scoredComponents = 0
      const categories: string[] = []

      const uniqueCategories = new Set<string>()

      for (const [category, components] of Object.entries(allComponents)) {
        // Ssd를 SSD로 정규화
        const normalizedCategory = category === "Ssd" ? "SSD" : category
        uniqueCategories.add(normalizedCategory)

        totalComponents += components.length

        components.forEach((component) => {
          if (component.ai_trend_score && component.ai_trend_score > 0) {
            scoredComponents++
          }
        })
      }

      // Set을 배열로 변환하고 정렬
      categories.push(...Array.from(uniqueCategories).sort())

      const hasAIScores = scoredComponents > 0
      const needsUpdate = scoredComponents < totalComponents
      console.log(`📊 AI 점수 상태: ${scoredComponents}/${totalComponents}개 부품이 AI 점수를 가지고 있습니다.`)

      return {
        hasAIScores,
        totalComponents,
        scoredComponents,
        categories,
        lastUpdated: hasAIScores ? new Date().toISOString() : undefined,
        needsUpdate,
      }
    } catch (error) {
      console.error("❌ AI 점수 상태 확인 실패:", error)
      return {
        hasAIScores: false,
        totalComponents: 0,
        scoredComponents: 0,
        categories: [],
        needsUpdate: true,
      }
    }
  }

  /**
   * 모든 부품에 AI 점수 업데이트
   */
  async updateAllAIScores(): Promise<{
    success: boolean
    updatedCount: number
    totalCount: number
    errors: string[]
    message?: string // 추가된 속성
  }> {
    if (this.isUpdating) {
      return {
        success: false,
        updatedCount: 0,
        totalCount: 0,
        errors: ["이미 업데이트 중입니다."],
        message: "이미 업데이트 중입니다.",
      }
    }

    this.isUpdating = true
    let updatedCount = 0
    let totalCount = 0
    const errors: string[] = []

    try {
      console.log("🤖 모든 부품에 AI 점수 업데이트 시작...")

      const allComponents = await fetchComponents()

      for (const [category, components] of Object.entries(allComponents)) {
        console.log(`📂 ${category} 카테고리 처리 중... (${components.length}개)`)

        // 배치로 업데이트 (Firestore 배치 한계: 500개)
        const batches = this.createBatches(components, 400)

        for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
          const batch = writeBatch(db)
          const batchComponents = batches[batchIndex]

          console.log(
            `📦 ${category} - 배치 ${batchIndex + 1}/${batches.length} 처리 중... (${batchComponents.length}개)`,
          )

          for (const component of batchComponents) {
            try {
              const aiScore = this.calculateAITrendScore(component)
              const docRef = doc(db, "crawled_components", category, "items", component.id)

              batch.update(docRef, {
                ai_trend_score: aiScore,
                last_ai_analysis: new Date().toISOString(),
                ai_analysis_version: "v1.0",
              })

              updatedCount++
              totalCount++
            } catch (componentError) {
              console.error(`❌ ${component.id} 업데이트 실패:`, componentError)
              errors.push(`${component.id}: ${componentError}`)
              totalCount++
            }
          }

          try {
            await batch.commit()
            console.log(`✅ ${category} - 배치 ${batchIndex + 1} 완료`)
          } catch (batchError) {
            console.error(`❌ ${category} - 배치 ${batchIndex + 1} 실패:`, batchError)
            errors.push(`배치 ${batchIndex + 1} 실패: ${batchError}`)
          }
        }
      }

      const success = errors.length === 0
      const message = success
        ? `모든 AI 점수 업데이트 완료: ${updatedCount}개 부품 업데이트`
        : `AI 점수 업데이트 완료 (일부 오류): ${updatedCount}/${totalCount}개 업데이트, ${errors.length}개 오류`

      console.log(`✅ AI 점수 업데이트 완료: ${updatedCount}/${totalCount}개 업데이트, ${errors.length}개 오류`)

      return {
        success,
        updatedCount,
        totalCount,
        errors,
        message, // 추가된 속성
      }
    } catch (error) {
      console.error("❌ AI 점수 업데이트 전체 실패:", error)
      errors.push(`전체 오류: ${error}`)

      return {
        success: false,
        updatedCount,
        totalCount,
        errors,
        message: `AI 점수 업데이트 실패: ${error}`, // 추가된 속성
      }
    } finally {
      this.isUpdating = false
    }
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
   * AI 트렌드 점수 계산
   */
  private calculateAITrendScore(component: FirebaseComponentData): number {
    let score = 0

    // 1. 가격 점수 (30점) - 합리적인 가격대 선호
    const price = component.price || 0
    if (price >= 50000 && price <= 300000) {
      score += 30 // 개인용 PC 적정 가격대
    } else if (price >= 300000 && price <= 800000) {
      score += 25 // 고성능 PC 가격대
    } else if (price >= 30000 && price <= 50000) {
      score += 20 // 저가 제품
    } else if (price >= 800000 && price <= 1500000) {
      score += 15 // 하이엔드 가격대
    } else if (price > 1500000) {
      score += 5 // 너무 비싼 제품
    } else {
      score += 10 // 기타
    }

    // 2. 브랜드 점수 (25점) - 신뢰할 수 있는 브랜드 선호
    const name = (component.name || "").toLowerCase()
    const topTierBrands = ["intel", "amd", "nvidia", "samsung", "asus", "msi"]
    const midTierBrands = ["gigabyte", "asrock", "corsair", "kingston", "crucial", "western digital"]
    const gamingBrands = ["rog", "gaming", "tuf", "aorus", "suprim", "strix"]

    let brandScore = 0
    if (topTierBrands.some((brand) => name.includes(brand))) {
      brandScore = 25
    } else if (midTierBrands.some((brand) => name.includes(brand))) {
      brandScore = 20
    } else if (gamingBrands.some((brand) => name.includes(brand))) {
      brandScore = 22
    } else {
      brandScore = 15
    }
    score += brandScore

    // 3. 최신성 점수 (20점) - 최신 기술/세대 선호
    let recencyScore = 0

    // CPU 세대 감지
    if (name.includes("14th") || name.includes("14세대") || name.includes("7800x3d") || name.includes("7900x3d")) {
      recencyScore = 20 // 최신 세대
    } else if (name.includes("13th") || name.includes("13세대") || name.includes("7000") || name.includes("ryzen 7")) {
      recencyScore = 18 // 신세대
    } else if (name.includes("12th") || name.includes("12세대") || name.includes("5000") || name.includes("ryzen 5")) {
      recencyScore = 15 // 이전 세대
    }

    // GPU 세대 감지
    if (name.includes("rtx 40") || name.includes("rx 7000") || name.includes("4070") || name.includes("4080")) {
      recencyScore = Math.max(recencyScore, 20)
    } else if (name.includes("rtx 30") || name.includes("rx 6000") || name.includes("3070") || name.includes("3080")) {
      recencyScore = Math.max(recencyScore, 16)
    }

    // DDR5, PCIe 5.0 등 최신 기술
    if (name.includes("ddr5") || name.includes("pcie 5") || name.includes("gen5")) {
      recencyScore = Math.max(recencyScore, 18)
    } else if (name.includes("ddr4") || name.includes("pcie 4") || name.includes("gen4")) {
      recencyScore = Math.max(recencyScore, 14)
    }

    if (recencyScore === 0) recencyScore = 10 // 기본점수
    score += recencyScore

    // 4. 게이밍/창작 적합성 점수 (15점)
    let usabilityScore = 0
    if (name.includes("gaming") || name.includes("게이밍") || name.includes("rog") || name.includes("tuf")) {
      usabilityScore = 15
    } else if (name.includes("creator") || name.includes("pro") || name.includes("workstation")) {
      usabilityScore = 13
    } else if (name.includes("office") || name.includes("business")) {
      usabilityScore = 10
    } else if (name.includes("server") || name.includes("enterprise")) {
      usabilityScore = 5 // 개인용으로는 부적합
    } else {
      usabilityScore = 12 // 기본점수
    }
    score += usabilityScore

    // 5. 특별 보너스/페널티 (10점)
    let bonusScore = 0

    // 긍정적 요소
    if (name.includes("super") || name.includes("ti") || name.includes("xt")) {
      bonusScore += 3 // 상위 모델
    }
    if (name.includes("rgb") || name.includes("led")) {
      bonusScore += 2 // RGB 등 부가기능
    }
    if (name.includes("overclocking") || name.includes("oc")) {
      bonusScore += 2 // 오버클럭 지원
    }

    // 부정적 요소
    if (name.includes("refurbished") || name.includes("중고") || name.includes("리퍼")) {
      bonusScore -= 5 // 중고/리퍼 제품
    }
    if (name.includes("oem") || name.includes("bulk")) {
      bonusScore -= 3 // OEM 제품
    }
    if (name.includes("low profile") || name.includes("mini")) {
      bonusScore -= 2 // 성능 제한적인 폼팩터
    }

    score += Math.max(-5, Math.min(10, bonusScore)) // -5점 ~ +10점 범위

    // 최종 점수를 0-100 범위로 제한
    return Math.max(0, Math.min(100, score))
  }

  /**
   * 특정 카테고리의 AI 점수만 업데이트
   */
  async updateCategoryAIScores(category: string): Promise<{
    success: boolean
    updatedCount: number
    errors: string[]
    message?: string
  }> {
    let updatedCount = 0
    const errors: string[] = []

    try {
      console.log(`🤖 ${category} 카테고리 AI 점수 업데이트 시작...`)

      const allComponents = await fetchComponents()
      const categoryComponents = allComponents[category]

      if (!categoryComponents || categoryComponents.length === 0) {
        return {
          success: false,
          updatedCount: 0,
          errors: [`${category} 카테고리에 부품이 없습니다.`],
          message: `${category} 카테고리에 부품이 없습니다.`,
        }
      }

      const batches = this.createBatches(categoryComponents, 400)

      for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
        const batch = writeBatch(db) // 새로운 배치 생성
        const batchComponents = batches[batchIndex]

        console.log(
          `📦 ${category} - 배치 ${batchIndex + 1}/${batches.length} 처리 중... (${batchComponents.length}개)`,
        )

        for (const component of batchComponents) {
          try {
            const aiScore = this.calculateAITrendScore(component)
            const docRef = doc(db, "crawled_components", category, "items", component.id)

            batch.update(docRef, {
              ai_trend_score: aiScore,
              last_ai_analysis: new Date().toISOString(),
              ai_analysis_version: "v1.0",
            })

            updatedCount++
          } catch (componentError) {
            console.error(`❌ ${component.id} 업데이트 실패:`, componentError)
            errors.push(`${component.id}: ${componentError}`)
          }
        }

        // 각 배치마다 commit
        try {
          await batch.commit()
          console.log(`✅ ${category} - 배치 ${batchIndex + 1}/${batches.length} 완료`)
        } catch (batchError) {
          console.error(`❌ ${category} - 배치 ${batchIndex + 1} 커밋 실패:`, batchError)
          errors.push(`배치 ${batchIndex + 1} 커밋 실패: ${batchError}`)
        }
      }

      const success = errors.length === 0
      const message = success
        ? `${category} 카테고리 AI 점수 업데이트 완료: ${updatedCount}개 부품`
        : `${category} 카테고리 AI 점수 업데이트 완료 (일부 오류): ${updatedCount}개 부품, ${errors.length}개 오류`

      return {
        success,
        updatedCount,
        errors,
        message,
      }
    } catch (error) {
      console.error(`❌ ${category} AI 점수 업데이트 실패:`, error)
      return {
        success: false,
        updatedCount,
        errors: [...errors, `전체 오류: ${error}`],
        message: `${category} AI 점수 업데이트 실패: ${error}`,
      }
    }
  }
}

// 싱글톤 인스턴스 export
export const aiTrendManager = AITrendManager.getInstance()

// 편의 함수들 export
export const checkAIScoreStatus = () => aiTrendManager.checkAIScoreStatus()
export const updateAllAIScores = () => aiTrendManager.updateAllAIScores()
export const updateCategoryAIScores = (category: string) => aiTrendManager.updateCategoryAIScores(category)
