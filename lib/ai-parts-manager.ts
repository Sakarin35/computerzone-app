import {
  getAllComponents,
  getTrendingComponents,
  type ComponentData,
  type TrendAnalysis,
  generateMarketTrends,
} from "./firebase-ai-integration"

export interface AIRecommendationRequest {
  purpose: "gaming" | "creative" | "office" | "streaming" | "workstation"
  budget_range: "low" | "mid-low" | "mid" | "high" | "premium"
  brand_preference?: "intel-nvidia" | "amd" | "mixed" | "no-preference"
  performance_priority?: "gaming-performance" | "multitasking" | "rendering" | "energy-efficiency"
  special_requirements?: string
}

export interface OptimizedBuild {
  build_name: string
  total_price: number
  components: {
    [category: string]: {
      component: ComponentData
      selection_reason: string
      alternatives: ComponentData[]
    }
  }
  performance_score: number
  value_score: number
  compatibility_score: number
}

/**
 * AI 기반 부품 추천 엔진
 */
export class AIPartsManager {
  private componentsCache: Record<string, ComponentData[]> = {}
  private trendsCache: TrendAnalysis | null = null
  private cacheTimestamp = 0
  private readonly CACHE_DURATION = 30 * 60 * 1000 // 30분

  /**
   * 캐시된 부품 데이터 가져오기
   */
  private async getComponentsData(): Promise<Record<string, ComponentData[]>> {
    const now = Date.now()

    if (now - this.cacheTimestamp > this.CACHE_DURATION || Object.keys(this.componentsCache).length === 0) {
      console.log("🔄 Refreshing components cache...")
      this.componentsCache = await getAllComponents()
      this.cacheTimestamp = now
    }

    return this.componentsCache
  }

  /**
   * 트렌드 데이터 가져오기
   */
  private async getTrendsData(): Promise<TrendAnalysis> {
    const now = Date.now()

    if (now - this.cacheTimestamp > this.CACHE_DURATION || !this.trendsCache) {
      console.log("🔄 Refreshing trends cache...")
      this.trendsCache = await generateMarketTrends()
    }

    return this.trendsCache!
  }

  /**
   * 예산에 따른 가격 범위 계산
   */
  private getBudgetRange(budget: string): { min: number; max: number } {
    const ranges = {
      low: { min: 300000, max: 500000 },
      "mid-low": { min: 500000, max: 1000000 },
      mid: { min: 1000000, max: 2000000 },
      high: { min: 2000000, max: 3000000 },
      premium: { min: 3000000, max: 10000000 },
    }

    return ranges[budget as keyof typeof ranges] || ranges["mid"]
  }

  /**
   * 용도별 부품 우선순위 가중치
   */
  private getPurposeWeights(purpose: string): Record<string, number> {
    const weights = {
      gaming: { vga: 0.35, cpu: 0.25, memory: 0.15, ssd: 0.1, mb: 0.08, power: 0.05, case: 0.02 },
      creative: { cpu: 0.3, vga: 0.25, memory: 0.2, ssd: 0.15, mb: 0.05, power: 0.03, case: 0.02 },
      office: { cpu: 0.25, memory: 0.2, ssd: 0.2, mb: 0.15, vga: 0.1, power: 0.05, case: 0.05 },
      streaming: { cpu: 0.3, vga: 0.25, memory: 0.2, ssd: 0.1, mb: 0.08, power: 0.05, case: 0.02 },
      workstation: { cpu: 0.35, memory: 0.25, vga: 0.2, ssd: 0.1, mb: 0.05, power: 0.03, case: 0.02 },
    }

    return weights[purpose as keyof typeof weights] || weights["gaming"]
  }

  /**
   * 트렌드 기반 부품 정렬
   */
  async sortComponentsByTrend(category: string, limit = 20): Promise<ComponentData[]> {
    try {
      const components = await getTrendingComponents(category, limit)

      // 트렌드 점수, 인기도, 가성비를 종합한 점수로 정렬
      return components.sort((a, b) => {
        const scoreA = (a.trend_score || 0) * 0.4 + (a.popularity_score || 0) * 0.3 + (a.value_rating || 0) * 0.3
        const scoreB = (b.trend_score || 0) * 0.4 + (b.popularity_score || 0) * 0.3 + (b.value_rating || 0) * 0.3
        return scoreB - scoreA
      })
    } catch (error) {
      console.error(`❌ Error sorting ${category} components by trend:`, error)
      return []
    }
  }

  /**
   * AI 기반 최적 빌드 생성
   */
  async generateOptimizedBuild(request: AIRecommendationRequest): Promise<OptimizedBuild> {
    try {
      console.log("🤖 AI 빌드 생성 시작:", request)

      const allComponents = await this.getComponentsData()
      const budgetRange = this.getBudgetRange(request.budget_range)
      const purposeWeights = this.getPurposeWeights(request.purpose)

      const selectedComponents: Record<string, any> = {}
      const totalBudget = budgetRange.max
      let allocatedBudget = 0

      // 카테고리별 예산 할당
      const categoryBudgets: Record<string, number> = {}
      Object.entries(purposeWeights).forEach(([category, weight]) => {
        categoryBudgets[category] = Math.round(totalBudget * weight)
      })

      console.log("💰 카테고리별 예산 할당:", categoryBudgets)

      // 각 카테고리별로 최적 부품 선택
      for (const [category, budget] of Object.entries(categoryBudgets)) {
        const categoryComponents = allComponents[category] || []

        if (categoryComponents.length === 0) {
          console.log(`⚠️ ${category} 카테고리에 부품이 없습니다.`)
          continue
        }

        // 예산 범위 내 부품 필터링
        const budgetComponents = categoryComponents.filter(
          (comp) => comp.price <= budget * 1.2 && comp.price >= budget * 0.3,
        )

        if (budgetComponents.length === 0) {
          console.log(`⚠️ ${category} 카테고리에서 예산(${budget.toLocaleString()}원) 범위 내 부품을 찾을 수 없습니다.`)
          continue
        }

        // 브랜드 선호도 적용
        let filteredComponents = budgetComponents
        if (request.brand_preference && request.brand_preference !== "no-preference") {
          const brandFiltered = this.filterByBrandPreference(budgetComponents, request.brand_preference)
          if (brandFiltered.length > 0) {
            filteredComponents = brandFiltered
          }
        }

        // 성능 우선순위에 따른 정렬
        const sortedComponents = this.sortByPerformancePriority(
          filteredComponents,
          request.performance_priority || "gaming-performance",
        )

        // 최적 부품 선택 (가성비와 성능의 균형)
        const selectedComponent = this.selectOptimalComponent(sortedComponents, budget)

        if (selectedComponent) {
          selectedComponents[category] = {
            component: selectedComponent,
            selection_reason: this.generateSelectionReason(selectedComponent, request),
            alternatives: sortedComponents.slice(1, 4), // 대안 3개
          }
          allocatedBudget += selectedComponent.price

          console.log(`✅ ${category}: ${selectedComponent.name} (${selectedComponent.price.toLocaleString()}원)`)
        }
      }

      // 남은 예산으로 업그레이드 가능한 부품 찾기
      const remainingBudget = totalBudget - allocatedBudget
      if (remainingBudget > 50000) {
        console.log(`💡 남은 예산 ${remainingBudget.toLocaleString()}원으로 업그레이드 검토`)
        await this.optimizeWithRemainingBudget(selectedComponents, remainingBudget, allComponents)
      }

      // 빌드 점수 계산
      const performanceScore = this.calculatePerformanceScore(selectedComponents, request.purpose)
      const valueScore = this.calculateValueScore(selectedComponents, allocatedBudget)
      const compatibilityScore = this.calculateCompatibilityScore(selectedComponents)

      const buildName = this.generateBuildName(request, performanceScore)

      return {
        build_name: buildName,
        total_price: allocatedBudget,
        components: selectedComponents,
        performance_score: performanceScore,
        value_score: valueScore,
        compatibility_score: compatibilityScore,
      }
    } catch (error) {
      console.error("❌ AI 빌드 생성 실패:", error)
      throw new Error("AI 빌드 생성 중 오류가 발생했습니다.")
    }
  }

  /**
   * 브랜드 선호도에 따른 필터링
   */
  private filterByBrandPreference(components: ComponentData[], preference: string): ComponentData[] {
    const brandKeywords = {
      "intel-nvidia": ["Intel", "NVIDIA", "GeForce", "RTX", "GTX"],
      amd: ["AMD", "Ryzen", "Radeon", "RX"],
      mixed: [], // 모든 브랜드 허용
    }

    const keywords = brandKeywords[preference as keyof typeof brandKeywords] || []
    if (keywords.length === 0) return components

    return components.filter((comp) =>
      keywords.some(
        (keyword) =>
          comp.name.toLowerCase().includes(keyword.toLowerCase()) ||
          (comp.brand && comp.brand.toLowerCase().includes(keyword.toLowerCase())),
      ),
    )
  }

  /**
   * 성능 우선순위에 따른 정렬
   */
  private sortByPerformancePriority(components: ComponentData[], priority: string): ComponentData[] {
    return components.sort((a, b) => {
      switch (priority) {
        case "gaming-performance":
          return (b.performance_rating || 0) - (a.performance_rating || 0)
        case "multitasking":
          return (b.popularity_score || 0) - (a.popularity_score || 0)
        case "rendering":
          return (b.performance_rating || 0) - (a.performance_rating || 0)
        case "energy-efficiency":
          return (b.value_rating || 0) - (a.value_rating || 0)
        default:
          return (b.performance_rating || 0) - (a.performance_rating || 0)
      }
    })
  }

  /**
   * 최적 부품 선택 (가성비와 성능의 균형)
   */
  private selectOptimalComponent(components: ComponentData[], budget: number): ComponentData | null {
    if (components.length === 0) return null

    // 예산의 80-120% 범위에서 가성비가 가장 좋은 부품 선택
    const optimalRange = components.filter((comp) => comp.price >= budget * 0.8 && comp.price <= budget * 1.2)

    if (optimalRange.length === 0) {
      // 범위 내 부품이 없으면 가장 가까운 가격의 부품 선택
      return components.reduce((closest, current) =>
        Math.abs(current.price - budget) < Math.abs(closest.price - budget) ? current : closest,
      )
    }

    // 가성비 점수 계산 (성능 대비 가격)
    return optimalRange.reduce((best, current) => {
      const currentScore = (current.performance_rating || 0) / (current.price / 100000)
      const bestScore = (best.performance_rating || 0) / (best.price / 100000)
      return currentScore > bestScore ? current : best
    })
  }

  /**
   * 부품 선택 이유 생성
   */
  private generateSelectionReason(component: ComponentData, request: AIRecommendationRequest): string {
    const reasons = []

    if (component.trend_score && component.trend_score > 80) {
      reasons.push("최신 트렌드를 반영한 인기 모델")
    }

    if (component.value_rating && component.value_rating > 85) {
      reasons.push("뛰어난 가성비")
    }

    if (component.performance_rating && component.performance_rating > 90) {
      reasons.push("고성능 제품")
    }

    if (request.purpose === "gaming" && component.category === "vga") {
      reasons.push("게이밍에 최적화된 그래픽 성능")
    }

    return reasons.length > 0 ? reasons.join(", ") : "균형잡힌 성능과 가격"
  }

  /**
   * 남은 예산으로 업그레이드 최적화
   */
  private async optimizeWithRemainingBudget(
    selectedComponents: Record<string, any>,
    remainingBudget: number,
    allComponents: Record<string, ComponentData[]>,
  ): Promise<void> {
    // 업그레이드 우선순위: VGA > CPU > Memory > SSD
    const upgradeOrder = ["vga", "cpu", "memory", "ssd"]

    for (const category of upgradeOrder) {
      if (!selectedComponents[category]) continue

      const currentComponent = selectedComponents[category].component
      const categoryComponents = allComponents[category] || []

      // 현재 부품보다 성능이 좋고 예산 내인 업그레이드 옵션 찾기
      const upgradeOptions = categoryComponents.filter(
        (comp) =>
          comp.performance_rating > (currentComponent.performance_rating || 0) &&
          comp.price - currentComponent.price <= remainingBudget &&
          comp.price - currentComponent.price >= 30000, // 최소 3만원 이상 차이
      )

      if (upgradeOptions.length > 0) {
        // 가장 가성비 좋은 업그레이드 선택
        const bestUpgrade = upgradeOptions.reduce((best, current) => {
          const currentValue =
            (current.performance_rating - currentComponent.performance_rating) /
            (current.price - currentComponent.price)
          const bestValue =
            (best.performance_rating - currentComponent.performance_rating) / (best.price - currentComponent.price)
          return currentValue > bestValue ? current : best
        })

        console.log(`🔄 ${category} 업그레이드: ${currentComponent.name} → ${bestUpgrade.name}`)
        selectedComponents[category].component = bestUpgrade
        selectedComponents[category].selection_reason += " (예산 최적화로 업그레이드)"
        break
      }
    }
  }

  /**
   * 성능 점수 계산
   */
  private calculatePerformanceScore(selectedComponents: Record<string, any>, purpose: string): number {
    const weights = this.getPurposeWeights(purpose)
    let totalScore = 0
    let totalWeight = 0

    Object.entries(selectedComponents).forEach(([category, data]) => {
      const weight = weights[category] || 0
      const performance = data.component.performance_rating || 70
      totalScore += performance * weight
      totalWeight += weight
    })

    return totalWeight > 0 ? Math.round(totalScore / totalWeight) : 75
  }

  /**
   * 가성비 점수 계산
   */
  private calculateValueScore(selectedComponents: Record<string, any>, totalPrice: number): number {
    let totalValue = 0
    let componentCount = 0

    Object.values(selectedComponents).forEach((data: any) => {
      const valueRating = data.component.value_rating || 70
      totalValue += valueRating
      componentCount++
    })

    const averageValue = componentCount > 0 ? totalValue / componentCount : 70

    // 가격 대비 성능 보정
    const priceBonus = totalPrice < 1000000 ? 10 : totalPrice > 3000000 ? -5 : 0

    return Math.min(100, Math.round(averageValue + priceBonus))
  }

  /**
   * 호환성 점수 계산
   */
  private calculateCompatibilityScore(selectedComponents: Record<string, any>): number {
    // 간단한 호환성 체크 (실제로는 더 복잡한 로직 필요)
    const hasEssentialComponents = ["cpu", "vga", "memory", "mb"].every((category) => selectedComponents[category])

    return hasEssentialComponents ? 95 : 80
  }

  /**
   * 빌드 이름 생성
   */
  private generateBuildName(request: AIRecommendationRequest, performanceScore: number): string {
    const purposeNames = {
      gaming: "게이밍",
      creative: "크리에이티브",
      office: "사무용",
      streaming: "스트리밍",
      workstation: "워크스테이션",
    }

    const budgetNames = {
      low: "보급형",
      "mid-low": "실용형",
      mid: "중급형",
      high: "고급형",
      premium: "프리미엄",
    }

    const performanceLevel =
      performanceScore >= 90
        ? "하이엔드"
        : performanceScore >= 80
          ? "고성능"
          : performanceScore >= 70
            ? "균형형"
            : "기본형"

    const purposeName = purposeNames[request.purpose] || "범용"
    const budgetName = budgetNames[request.budget_range] || "맞춤형"

    return `${performanceLevel} ${purposeName} ${budgetName} PC`
  }
}

// 싱글톤 인스턴스
export const aiPartsManager = new AIPartsManager()
