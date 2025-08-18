import { db } from "./firebase"
import {
  collection,
  addDoc,
  getDocs,
  query,
  orderBy,
  limit,
  where,
  updateDoc,
  doc,
  increment,
  Timestamp,
} from "firebase/firestore"

export interface UserInteraction {
  user_id?: string
  session_id: string
  interaction_type: "view" | "select" | "purchase" | "recommend" | "analyze"
  component_id?: string
  component_category?: string
  user_preferences?: {
    purpose: string
    budget_range: string
    brand_preference?: string
    performance_priority?: string
  }
  ai_recommendation?: any
  user_feedback?: {
    rating: number
    comments?: string
    selected_alternative?: string
  }
  timestamp: Date
}

export interface LearningData {
  popular_combinations: Array<{
    components: string[]
    frequency: number
    success_rate: number
    user_satisfaction: number
  }>
  trend_patterns: Array<{
    category: string
    trending_components: string[]
    growth_rate: number
    prediction_accuracy: number
  }>
  user_behavior: {
    common_purposes: Record<string, number>
    budget_distributions: Record<string, number>
    brand_preferences: Record<string, number>
    conversion_rates: Record<string, number>
  }
  ai_performance: {
    recommendation_accuracy: number
    user_satisfaction_avg: number
    successful_builds: number
    total_recommendations: number
  }
}

/**
 * AI 학습 시스템 클래스
 */
export class AILearningSystem {
  private readonly LEARNING_COLLECTION = "ai_learning_data"
  private readonly INTERACTIONS_COLLECTION = "user_interactions"
  private readonly FEEDBACK_COLLECTION = "user_feedback"

  /**
   * 사용자 상호작용 데이터 저장
   */
  async recordUserInteraction(interaction: UserInteraction): Promise<void> {
    try {
      const interactionData = {
        ...interaction,
        timestamp: Timestamp.fromDate(interaction.timestamp),
      }

      await addDoc(collection(db, this.INTERACTIONS_COLLECTION), interactionData)
      console.log("✅ 사용자 상호작용 데이터 저장 완료")

      // 실시간 학습 데이터 업데이트
      await this.updateLearningData(interaction)
    } catch (error) {
      console.error("❌ 사용자 상호작용 저장 실패:", error)
    }
  }

  /**
   * 사용자 피드백 저장 및 학습
   */
  async recordUserFeedback(
    recommendation_id: string,
    feedback: {
      rating: number
      comments?: string
      selected_components?: string[]
      would_recommend?: boolean
    },
  ): Promise<void> {
    try {
      const feedbackData = {
        recommendation_id,
        ...feedback,
        timestamp: Timestamp.now(),
      }

      await addDoc(collection(db, this.FEEDBACK_COLLECTION), feedbackData)
      console.log("✅ 사용자 피드백 저장 완료")

      // 피드백 기반 AI 성능 업데이트
      await this.updateAIPerformanceMetrics(feedback.rating, feedback.would_recommend)
    } catch (error) {
      console.error("❌ 사용자 피드백 저장 실패:", error)
    }
  }

  /**
   * 학습 데이터 업데이트
   */
  private async updateLearningData(interaction: UserInteraction): Promise<void> {
    try {
      // 인기 조합 패턴 학습
      if (interaction.interaction_type === "select" && interaction.component_id) {
        await this.updatePopularCombinations(interaction)
      }

      // 트렌드 패턴 학습
      if (interaction.interaction_type === "view" || interaction.interaction_type === "select") {
        await this.updateTrendPatterns(interaction)
      }

      // 사용자 행동 패턴 학습
      if (interaction.user_preferences) {
        await this.updateUserBehaviorPatterns(interaction.user_preferences)
      }
    } catch (error) {
      console.error("❌ 학습 데이터 업데이트 실패:", error)
    }
  }

  /**
   * 인기 조합 패턴 업데이트
   */
  private async updatePopularCombinations(interaction: UserInteraction): Promise<void> {
    // 실제 구현에서는 더 복잡한 조합 분석 로직 필요
    const combinationRef = doc(db, "learning_patterns", "popular_combinations")

    await updateDoc(combinationRef, {
      [`${interaction.component_category}.${interaction.component_id}`]: increment(1),
      last_updated: Timestamp.now(),
    })
  }

  /**
   * 트렌드 패턴 업데이트
   */
  private async updateTrendPatterns(interaction: UserInteraction): Promise<void> {
    if (!interaction.component_category) return

    const trendRef = doc(db, "learning_patterns", "trend_analysis")

    await updateDoc(trendRef, {
      [`${interaction.component_category}.views`]: increment(1),
      [`${interaction.component_category}.last_interaction`]: Timestamp.now(),
    })
  }

  /**
   * 사용자 행동 패턴 업데이트
   */
  private async updateUserBehaviorPatterns(preferences: any): Promise<void> {
    const behaviorRef = doc(db, "learning_patterns", "user_behavior")

    const updates: any = {}

    if (preferences.purpose) {
      updates[`purposes.${preferences.purpose}`] = increment(1)
    }

    if (preferences.budget_range) {
      updates[`budgets.${preferences.budget_range}`] = increment(1)
    }

    if (preferences.brand_preference) {
      updates[`brands.${preferences.brand_preference}`] = increment(1)
    }

    updates.last_updated = Timestamp.now()

    await updateDoc(behaviorRef, updates)
  }

  /**
   * AI 성능 메트릭 업데이트
   */
  private async updateAIPerformanceMetrics(rating: number, would_recommend?: boolean): Promise<void> {
    const performanceRef = doc(db, "learning_patterns", "ai_performance")

    const updates: any = {
      total_feedback: increment(1),
      rating_sum: increment(rating),
      last_updated: Timestamp.now(),
    }

    if (would_recommend !== undefined) {
      updates.recommendation_count = increment(1)
      if (would_recommend) {
        updates.positive_recommendations = increment(1)
      }
    }

    await updateDoc(performanceRef, updates)
  }

  /**
   * 학습된 데이터 조회
   */
  async getLearningData(): Promise<LearningData> {
    try {
      // 인기 조합 데이터
      const combinationsQuery = query(
        collection(db, "learning_patterns"),
        where("type", "==", "popular_combinations"),
        orderBy("frequency", "desc"),
        limit(20),
      )
      const combinationsSnapshot = await getDocs(combinationsQuery)

      // 트렌드 패턴 데이터
      const trendsQuery = query(
        collection(db, "learning_patterns"),
        where("type", "==", "trend_analysis"),
        orderBy("growth_rate", "desc"),
        limit(10),
      )
      const trendsSnapshot = await getDocs(trendsQuery)

      // 사용자 행동 데이터
      const behaviorQuery = query(collection(db, "learning_patterns"), where("type", "==", "user_behavior"))
      const behaviorSnapshot = await getDocs(behaviorQuery)

      // AI 성능 데이터
      const performanceQuery = query(collection(db, "learning_patterns"), where("type", "==", "ai_performance"))
      const performanceSnapshot = await getDocs(performanceQuery)

      // 데이터 조합 및 반환
      const learningData: LearningData = {
        popular_combinations: combinationsSnapshot.docs.map((doc) => doc.data()) as any,
        trend_patterns: trendsSnapshot.docs.map((doc) => doc.data()) as any,
        user_behavior: (behaviorSnapshot.docs[0]?.data() as any) || {
          common_purposes: {},
          budget_distributions: {},
          brand_preferences: {},
          conversion_rates: {},
        },
        ai_performance: (performanceSnapshot.docs[0]?.data() as any) || {
          recommendation_accuracy: 0,
          user_satisfaction_avg: 0,
          successful_builds: 0,
          total_recommendations: 0,
        },
      }

      return learningData
    } catch (error) {
      console.error("❌ 학습 데이터 조회 실패:", error)
      throw new Error("학습 데이터를 가져올 수 없습니다.")
    }
  }

  /**
   * 개인화된 추천을 위한 사용자 프로필 분석
   */
  async analyzeUserProfile(user_id: string): Promise<any> {
    try {
      const userInteractionsQuery = query(
        collection(db, this.INTERACTIONS_COLLECTION),
        where("user_id", "==", user_id),
        orderBy("timestamp", "desc"),
        limit(50),
      )

      const snapshot = await getDocs(userInteractionsQuery)
      const interactions = snapshot.docs.map((doc) => doc.data())

      // 사용자 선호도 분석
      const preferences = this.extractUserPreferences(interactions)

      // 구매 패턴 분석
      const purchasePatterns = this.analyzePurchasePatterns(interactions)

      // 브랜드 선호도 분석
      const brandPreferences = this.analyzeBrandPreferences(interactions)

      return {
        user_id,
        preferences,
        purchase_patterns: purchasePatterns,
        brand_preferences: brandPreferences,
        interaction_count: interactions.length,
        last_activity: interactions[0]?.timestamp || null,
      }
    } catch (error) {
      console.error("❌ 사용자 프로필 분석 실패:", error)
      return null
    }
  }

  /**
   * 사용자 선호도 추출
   */
  private extractUserPreferences(interactions: any[]): any {
    const purposes = interactions.filter((i) => i.user_preferences?.purpose).map((i) => i.user_preferences.purpose)

    const budgets = interactions
      .filter((i) => i.user_preferences?.budget_range)
      .map((i) => i.user_preferences.budget_range)

    return {
      most_common_purpose: this.getMostFrequent(purposes),
      preferred_budget_range: this.getMostFrequent(budgets),
      activity_level: interactions.length > 20 ? "high" : interactions.length > 10 ? "medium" : "low",
    }
  }

  /**
   * 구매 패턴 분석
   */
  private analyzePurchasePatterns(interactions: any[]): any {
    const purchases = interactions.filter((i) => i.interaction_type === "purchase")
    const views = interactions.filter((i) => i.interaction_type === "view")

    return {
      conversion_rate: purchases.length / Math.max(views.length, 1),
      average_decision_time: "분석 중", // 실제로는 시간 계산 필요
      preferred_categories: this.getCategoryPreferences(interactions),
    }
  }

  /**
   * 브랜드 선호도 분석
   */
  private analyzeBrandPreferences(interactions: any[]): any {
    const brandInteractions = interactions.filter((i) => i.user_preferences?.brand_preference)
    const brands = brandInteractions.map((i) => i.user_preferences.brand_preference)

    return {
      preferred_brand: this.getMostFrequent(brands),
      brand_loyalty: brands.length > 0 ? "medium" : "low",
    }
  }

  /**
   * 최빈값 계산
   */
  private getMostFrequent(arr: string[]): string | null {
    if (arr.length === 0) return null

    const frequency: Record<string, number> = {}
    arr.forEach((item) => {
      frequency[item] = (frequency[item] || 0) + 1
    })

    return Object.keys(frequency).reduce((a, b) => (frequency[a] > frequency[b] ? a : b))
  }

  /**
   * 카테고리 선호도 계산
   */
  private getCategoryPreferences(interactions: any[]): Record<string, number> {
    const categories: Record<string, number> = {}

    interactions.forEach((interaction) => {
      if (interaction.component_category) {
        categories[interaction.component_category] = (categories[interaction.component_category] || 0) + 1
      }
    })

    return categories
  }
}

// 싱글톤 인스턴스
export const aiLearningSystem = new AILearningSystem()
