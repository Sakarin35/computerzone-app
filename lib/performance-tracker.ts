import { db } from "./firebase"
import { collection, addDoc, query, where, orderBy, limit, getDocs, Timestamp } from "firebase/firestore"

export interface PerformanceMetric {
  timestamp: Date
  endpoint: string
  cacheLevel: 1 | 2 | 3 | null // null = 캐시 미사용
  responseTime: number // ms
  success: boolean
  category?: string
  itemCount?: number
}

export interface PerformanceStats {
  totalRequests: number
  cacheHitRate: {
    level1: { hits: number; rate: number }
    level2: { hits: number; rate: number }
    level3: { hits: number; rate: number }
  }
  avgResponseTime: {
    overall: number
    byLevel: {
      level1: number
      level2: number
      level3: number
    }
  }
  firebaseQueries: number
  period: {
    start: Date
    end: Date
  }
}

class PerformanceTracker {
  private metrics: PerformanceMetric[] = []
  private saveInterval: NodeJS.Timeout | null = null
  private readonly SAVE_INTERVAL = 60000 // 1분마다 Firebase에 저장
  private readonly MAX_METRICS_IN_MEMORY = 1000 // 메모리에 최대 1000개까지만 보관

  constructor() {
    // 브라우저 환경에서만 자동 저장 시작
    if (typeof window !== "undefined") {
      this.startAutoSave()
    }
  }

  // 요청 추적 시작
  startTracking(endpoint: string, category?: string) {
    return {
      endpoint,
      category,
      startTime: performance.now(),
    }
  }

  // 요청 완료 및 메트릭 기록
  endTracking(
    tracking: { endpoint: string; category?: string; startTime: number },
    cacheLevel: 1 | 2 | 3 | null,
    success: boolean = true,
    itemCount?: number
  ) {
    const responseTime = performance.now() - tracking.startTime

    const metric: PerformanceMetric = {
      timestamp: new Date(),
      endpoint: tracking.endpoint,
      cacheLevel,
      responseTime,
      success,
      category: tracking.category,
      itemCount,
    }

    this.metrics.push(metric)

    // 메모리 제한 체크
    if (this.metrics.length > this.MAX_METRICS_IN_MEMORY) {
      this.metrics.shift() // 가장 오래된 메트릭 제거
    }

    console.log(
      `[Performance] ${tracking.endpoint} | Level ${cacheLevel || "N/A"} | ${responseTime.toFixed(2)}ms | ${success ? "✓" : "✗"}`
    )

    return metric
  }

  // 현재 메트릭 통계 계산
  getStats(periodMinutes?: number): PerformanceStats {
    let metricsToAnalyze = this.metrics

    // 특정 기간만 분석
    if (periodMinutes) {
      const cutoffTime = Date.now() - periodMinutes * 60 * 1000
      metricsToAnalyze = this.metrics.filter((m) => m.timestamp.getTime() > cutoffTime)
    }

    const totalRequests = metricsToAnalyze.length

    // 캐시 레벨별 히트 카운트
    const level1Hits = metricsToAnalyze.filter((m) => m.cacheLevel === 1).length
    const level2Hits = metricsToAnalyze.filter((m) => m.cacheLevel === 2).length
    const level3Hits = metricsToAnalyze.filter((m) => m.cacheLevel === 3).length

    // 캐시 레벨별 평균 응답 시간
    const level1Times = metricsToAnalyze.filter((m) => m.cacheLevel === 1).map((m) => m.responseTime)
    const level2Times = metricsToAnalyze.filter((m) => m.cacheLevel === 2).map((m) => m.responseTime)
    const level3Times = metricsToAnalyze.filter((m) => m.cacheLevel === 3).map((m) => m.responseTime)

    const avgLevel1 = level1Times.length > 0 ? level1Times.reduce((a, b) => a + b, 0) / level1Times.length : 0
    const avgLevel2 = level2Times.length > 0 ? level2Times.reduce((a, b) => a + b, 0) / level2Times.length : 0
    const avgLevel3 = level3Times.length > 0 ? level3Times.reduce((a, b) => a + b, 0) / level3Times.length : 0

    const allTimes = metricsToAnalyze.map((m) => m.responseTime)
    const avgOverall = allTimes.length > 0 ? allTimes.reduce((a, b) => a + b, 0) / allTimes.length : 0

    const period = {
      start: metricsToAnalyze.length > 0 ? metricsToAnalyze[0].timestamp : new Date(),
      end: metricsToAnalyze.length > 0 ? metricsToAnalyze[metricsToAnalyze.length - 1].timestamp : new Date(),
    }

    return {
      totalRequests,
      cacheHitRate: {
        level1: {
          hits: level1Hits,
          rate: totalRequests > 0 ? (level1Hits / totalRequests) * 100 : 0,
        },
        level2: {
          hits: level2Hits,
          rate: totalRequests > 0 ? (level2Hits / totalRequests) * 100 : 0,
        },
        level3: {
          hits: level3Hits,
          rate: totalRequests > 0 ? (level3Hits / totalRequests) * 100 : 0,
        },
      },
      avgResponseTime: {
        overall: avgOverall,
        byLevel: {
          level1: avgLevel1,
          level2: avgLevel2,
          level3: avgLevel3,
        },
      },
      firebaseQueries: level3Hits, // Level 3 = Firebase 직접 조회
      period,
    }
  }

  // Firebase에 메트릭 저장
  async saveToFirebase() {
    if (typeof window === "undefined" || this.metrics.length === 0) return

    try {
      const stats = this.getStats()
      const metricsRef = collection(db, "performance_metrics")

      await addDoc(metricsRef, {
        timestamp: Timestamp.now(),
        stats,
        rawMetrics: this.metrics.slice(-100), // 최근 100개만 저장
      })

      console.log(`[Performance] Saved ${this.metrics.length} metrics to Firebase`)
    } catch (error) {
      console.error("[Performance] Failed to save metrics:", error)
    }
  }

  // Firebase에서 과거 통계 조회
  async loadHistoricalStats(days: number = 7): Promise<PerformanceStats[]> {
    try {
      const metricsRef = collection(db, "performance_metrics")
      const cutoffDate = new Date()
      cutoffDate.setDate(cutoffDate.getDate() - days)

      const q = query(metricsRef, where("timestamp", ">=", Timestamp.fromDate(cutoffDate)), orderBy("timestamp", "desc"), limit(100))

      const snapshot = await getDocs(q)

      return snapshot.docs.map((doc) => doc.data().stats as PerformanceStats)
    } catch (error) {
      console.error("[Performance] Failed to load historical stats:", error)
      return []
    }
  }

  // 자동 저장 시작
  private startAutoSave() {
    if (this.saveInterval) return

    this.saveInterval = setInterval(() => {
      this.saveToFirebase()
    }, this.SAVE_INTERVAL)

    // 페이지 언로드 시 저장
    window.addEventListener("beforeunload", () => {
      this.saveToFirebase()
    })
  }

  // 자동 저장 중지
  stopAutoSave() {
    if (this.saveInterval) {
      clearInterval(this.saveInterval)
      this.saveInterval = null
    }
  }

  // 메트릭 초기화
  reset() {
    this.metrics = []
  }

  // 콘솔에 상세 통계 출력
  printDetailedStats() {
    const stats = this.getStats()

    console.log("\n📊 ========== 성능 통계 상세 ==========")
    console.log(`📅 기간: ${stats.period.start.toLocaleString()} ~ ${stats.period.end.toLocaleString()}`)
    console.log(`📈 총 요청: ${stats.totalRequests}건`)
    console.log("\n💾 캐시 히트율:")
    console.log(`  L1 (메모리):      ${stats.cacheHitRate.level1.rate.toFixed(2)}% (${stats.cacheHitRate.level1.hits}건)`)
    console.log(`  L2 (localStorage): ${stats.cacheHitRate.level2.rate.toFixed(2)}% (${stats.cacheHitRate.level2.hits}건)`)
    console.log(`  L3 (Firebase):     ${stats.cacheHitRate.level3.rate.toFixed(2)}% (${stats.cacheHitRate.level3.hits}건)`)
    console.log("\n⚡ 평균 응답 시간:")
    console.log(`  전체 평균:  ${stats.avgResponseTime.overall.toFixed(2)}ms`)
    console.log(`  L1 평균:    ${stats.avgResponseTime.byLevel.level1.toFixed(2)}ms`)
    console.log(`  L2 평균:    ${stats.avgResponseTime.byLevel.level2.toFixed(2)}ms`)
    console.log(`  L3 평균:    ${stats.avgResponseTime.byLevel.level3.toFixed(2)}ms`)
    console.log(`\n🔥 Firebase 쿼리: ${stats.firebaseQueries}회`)
    console.log("=====================================\n")
  }

  // 카테고리별 통계
  getStatsByCategory(category: string): PerformanceStats {
    const categoryMetrics = this.metrics.filter((m) => m.category === category)
    const tempMetrics = this.metrics
    this.metrics = categoryMetrics
    const stats = this.getStats()
    this.metrics = tempMetrics
    return stats
  }
}

// 싱글톤 인스턴스
export const performanceTracker = new PerformanceTracker()

// 브라우저 전역 접근 (디버깅용)
if (typeof window !== "undefined") {
  ;(window as any).performanceTracker = performanceTracker
}
