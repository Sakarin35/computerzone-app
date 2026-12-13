// 캐싱 성능 모니터링 시스템

interface CacheStats {
  level1Hits: number // 메모리 캐시 히트
  level2Hits: number // localStorage 히트
  level3Hits: number // Firebase 조회
  totalRequests: number
  responseTimes: number[] // 응답 시간 배열
}

class CacheMonitor {
  private stats: CacheStats = {
    level1Hits: 0,
    level2Hits: 0,
    level3Hits: 0,
    totalRequests: 0,
    responseTimes: [],
  }

  // 요청 시작
  startRequest() {
    this.stats.totalRequests++
    return performance.now()
  }

  // 요청 종료 및 응답 시간 기록
  endRequest(startTime: number) {
    const duration = performance.now() - startTime
    this.stats.responseTimes.push(duration)
    if(this.stats.responseTimes.length>1000)this.stats.responseTimes.shift()
  }

  // 캐시 히트 기록
  recordHit(level: 1 | 2 | 3) {
    if (level === 1) this.stats.level1Hits++
    else if (level === 2) this.stats.level2Hits++
    else if (level === 3) this.stats.level3Hits++
  }

  // 통계 계산
  getStats() {
    const total = this.stats.totalRequests
    const level1Rate = total > 0 ? (this.stats.level1Hits / total) * 100 : 0
    const level2Rate = total > 0 ? (this.stats.level2Hits / total) * 100 : 0
    const level3Rate = total > 0 ? (this.stats.level3Hits / total) * 100 : 0

    const avgResponseTime =
      this.stats.responseTimes.length > 0
        ? this.stats.responseTimes.reduce((a, b) => a + b, 0) / this.stats.responseTimes.length
        : 0

    const minResponseTime = this.stats.responseTimes.length > 0 ? Math.min(...this.stats.responseTimes) : 0

    const maxResponseTime = this.stats.responseTimes.length > 0 ? Math.max(...this.stats.responseTimes) : 0

    return {
      totalRequests: total,
      cacheHitRates: {
        level1: {
          hits: this.stats.level1Hits,
          rate: level1Rate.toFixed(2) + "%",
        },
        level2: {
          hits: this.stats.level2Hits,
          rate: level2Rate.toFixed(2) + "%",
        },
        level3: {
          hits: this.stats.level3Hits,
          rate: level3Rate.toFixed(2) + "%",
        },
      },
      responseTimes: {
        average: avgResponseTime.toFixed(2) + "ms",
        min: minResponseTime.toFixed(2) + "ms",
        max: maxResponseTime.toFixed(2) + "ms",
      },
    }
  }

  // 통계 초기화
  reset() {
    this.stats = {
      level1Hits: 0,
      level2Hits: 0,
      level3Hits: 0,
      totalRequests: 0,
      responseTimes: [],
    }
  }

  // 콘솔에 통계 출력
  printStats() {
    const stats = this.getStats()
    console.log("\n📊 캐싱 성능 통계:")
    console.log(`총 요청 수: ${stats.totalRequests}`)
    console.log("\n캐시 히트율:")
    console.log(`  Level 1 (메모리): ${stats.cacheHitRates.level1.rate} (${stats.cacheHitRates.level1.hits}건)`)
    console.log(`  Level 2 (localStorage): ${stats.cacheHitRates.level2.rate} (${stats.cacheHitRates.level2.hits}건)`)
    console.log(`  Level 3 (Firebase): ${stats.cacheHitRates.level3.rate} (${stats.cacheHitRates.level3.hits}건)`)
    console.log("\n응답 시간:")
    console.log(`  평균: ${stats.responseTimes.average}`)
    console.log(`  최소: ${stats.responseTimes.min}`)
    console.log(`  최대: ${stats.responseTimes.max}`)
  }

  // LocalStorage에 통계 저장 (영구 보관)
  saveStats() {
    if (typeof window !== "undefined") {
      localStorage.setItem("cacheStats", JSON.stringify(this.stats))
    }
  }

  // LocalStorage에서 통계 불러오기
  loadStats() {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("cacheStats")
      if (saved) {
        this.stats = JSON.parse(saved)
      }
    }
  }
}

// 싱글톤 인스턴스
export const cacheMonitor = new CacheMonitor()

// 브라우저에서 전역 접근 가능하도록 설정 (테스트용)
if (typeof window !== "undefined") {
  ;(window as any).cacheMonitor = cacheMonitor
}
