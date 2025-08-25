import {
  saveAITrendScoresToFirebase,
  checkAITrendScoreStatus,
  invalidateComponentCache,
} from "./firebase-cache-enhanced"

// AI 점수 상태 인터페이스
export interface AIScoreStatus {
  total_components: number
  scored_components: number
  completion_percentage: number
  last_update: string | null
  needs_update: boolean
  categories: Record<
    string,
    {
      total: number
      scored: number
      percentage: number
    }
  >
}

// AI 점수 업데이트 결과 인터페이스
export interface AIScoreUpdateResult {
  success: boolean
  updated_count: number
  total_count: number
  category: string
  duration_ms: number
  error?: string
}

// 전체 AI 점수 상태 확인
export async function checkAIScoreStatus(category?: string): Promise<AIScoreStatus> {
  const categories = category ? [category] : ["Cpu", "Vga", "Memory", "SSD", "M.B", "Power", "Case", "Cooler"]

  const status: AIScoreStatus = {
    total_components: 0,
    scored_components: 0,
    completion_percentage: 0,
    last_update: null,
    needs_update: false,
    categories: {},
  }

  for (const cat of categories) {
    try {
      const categoryStatus = await checkAITrendScoreStatus(cat)

      status.categories[cat] = {
        total: categoryStatus.total,
        scored: categoryStatus.scored,
        percentage: categoryStatus.percentage,
      }

      status.total_components += categoryStatus.total
      status.scored_components += categoryStatus.scored

      if (!status.last_update || (categoryStatus.lastUpdate && categoryStatus.lastUpdate > status.last_update)) {
        status.last_update = categoryStatus.lastUpdate
      }

      if (categoryStatus.needsUpdate) {
        status.needs_update = true
      }
    } catch (error) {
      console.error(`❌ ${cat} 상태 확인 실패:`, error)
      status.categories[cat] = {
        total: 0,
        scored: 0,
        percentage: 0,
      }
    }
  }

  status.completion_percentage =
    status.total_components > 0 ? (status.scored_components / status.total_components) * 100 : 0

  return status
}

// 특정 카테고리 AI 점수 업데이트 (한 번만 실행하면 됨)
export async function updateAIScoresInFirebase(category: string): Promise<AIScoreUpdateResult> {
  const startTime = Date.now()

  try {
    console.log(`🚀 ${category} AI 점수 업데이트 시작...`)

    const result = await saveAITrendScoresToFirebase(category)

    return {
      success: result.success,
      updated_count: result.updated,
      total_count: result.total,
      category,
      duration_ms: Date.now() - startTime,
      error: result.error,
    }
  } catch (error) {
    console.error(`❌ ${category} AI 점수 업데이트 실패:`, error)

    return {
      success: false,
      updated_count: 0,
      total_count: 0,
      category,
      duration_ms: Date.now() - startTime,
      error: error instanceof Error ? error.message : String(error),
    }
  }
}

// 전체 카테고리 AI 점수 업데이트
export async function updateAllAIScores(): Promise<Record<string, AIScoreUpdateResult>> {
  const categories = ["Cpu", "Vga", "Memory", "SSD", "M.B", "Power", "Case", "Cooler"]
  const results: Record<string, AIScoreUpdateResult> = {}

  console.log("🚀 전체 카테고리 AI 점수 업데이트 시작...")

  for (const category of categories) {
    console.log(`📂 ${category} 처리 중...`)

    results[category] = await updateAIScoresInFirebase(category)

    // 카테고리 간 1초 대기 (Firebase 부하 방지)
    await new Promise((resolve) => setTimeout(resolve, 1000))
  }

  console.log("🎉 전체 AI 점수 업데이트 완료!")
  return results
}

// 캐시 무효화 (새로운 점수로 다시 로드)
export function refreshAIScoreCache(category?: string) {
  invalidateComponentCache(category)
  console.log(`🔄 ${category || "전체"} AI 점수 캐시 새로고침`)
}
