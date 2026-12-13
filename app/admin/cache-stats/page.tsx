"use client"

import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { cacheMonitor } from "@/lib/cache-monitor"
import { clearEnhancedCache } from "@/lib/firebase-cache-enhanced"

export default function CacheStatsPage() {
  const [stats, setStats] = useState<any>(null)
  const [autoRefresh, setAutoRefresh] = useState(false)

  const refreshStats = () => {
    cacheMonitor.loadStats()
    const currentStats = cacheMonitor.getStats()
    setStats(currentStats)
  }

  useEffect(() => {
    // 초기 로드
    cacheMonitor.loadStats()
    refreshStats()

    // 자동 새로고침
    let interval: NodeJS.Timeout
    if (autoRefresh) {
      interval = setInterval(refreshStats, 1000)
    }

    return () => {
      if (interval) clearInterval(interval)
    }
  }, [autoRefresh])

  const handleReset = async () => {
    if (confirm("캐싱 통계와 캐시 데이터를 모두 초기화하시겠습니까?")) {
      cacheMonitor.reset()
      cacheMonitor.saveStats()

      clearEnhancedCache()
      if(process.env.NODE_ENV==="development"&&process.env.NEXT_PUBLIC_COMPUTERZONE_SHARED_CATALOG==="true")(await import("@/lib/shared-product-browser")).clearSharedBrowserProducts()

      refreshStats()
      alert("브라우저 캐시와 통계가 초기화되었습니다. 서버 상품 캐시는 별도로 관리됩니다.")
    }
  }

  const handleSave = () => {
    cacheMonitor.saveStats()
    alert("통계가 localStorage에 저장되었습니다.")
  }

  if (!stats) {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center">
        <div className="text-xl">통계 로딩 중...</div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-black text-white p-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <h1 className="text-3xl font-bold">캐싱 성능 모니터링</h1>
          <div className="flex gap-2">
            <Button onClick={handleSave} variant="default">
              통계 저장
            </Button>
            <Button onClick={handleReset} variant="destructive">
              초기화
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
          <Card className="bg-gray-900 border-gray-700">
            <CardHeader>
              <CardTitle className="text-white">총 요청 수</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-4xl font-bold text-blue-400">{stats.totalRequests}</div>
            </CardContent>
          </Card>

          <Card className="bg-gray-900 border-gray-700">
            <CardHeader>
              <CardTitle className="text-white">평균 응답 시간</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-4xl font-bold text-green-400">{stats.responseTimes.average}</div>
              <div className="text-sm text-gray-400 mt-2">
                최소: {stats.responseTimes.min} | 최대: {stats.responseTimes.max}
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="bg-gray-900 border-gray-700 mb-6">
          <CardHeader>
            <CardTitle className="text-white">캐시 히트율</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div>
                <div className="flex justify-between mb-2">
                  <span className="text-lg font-semibold text-white">Level 1 (메모리 캐시)</span>
                  <span className="text-xl font-bold text-yellow-400">{stats.cacheHitRates.level1.rate}</span>
                </div>
                <div className="w-full bg-gray-700 rounded-full h-4">
                  <div
                    className="bg-yellow-400 h-4 rounded-full transition-all duration-300"
                    style={{ width: stats.cacheHitRates.level1.rate }}
                  ></div>
                </div>
                <div className="text-sm text-gray-400 mt-1">{stats.cacheHitRates.level1.hits} 건</div>
              </div>

              <div>
                <div className="flex justify-between mb-2">
                  <span className="text-lg font-semibold text-white">Level 2 (LocalStorage / 서버 파일)</span>
                  <span className="text-xl font-bold text-orange-400">{stats.cacheHitRates.level2.rate}</span>
                </div>
                <div className="w-full bg-gray-700 rounded-full h-4">
                  <div
                    className="bg-orange-400 h-4 rounded-full transition-all duration-300"
                    style={{ width: stats.cacheHitRates.level2.rate }}
                  ></div>
                </div>
                <div className="text-sm text-gray-400 mt-1">{stats.cacheHitRates.level2.hits} 건</div>
              </div>

              <div>
                <div className="flex justify-between mb-2">
                  <span className="text-lg font-semibold text-white">Level 3 (Firestore 조회 요청)</span>
                  <span className="text-xl font-bold text-red-400">{stats.cacheHitRates.level3.rate}</span>
                </div>
                <div className="w-full bg-gray-700 rounded-full h-4">
                  <div
                    className="bg-red-400 h-4 rounded-full transition-all duration-300"
                    style={{ width: stats.cacheHitRates.level3.rate }}
                  ></div>
                </div>
                <div className="text-sm text-gray-400 mt-1">{stats.cacheHitRates.level3.hits} 건</div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gray-900 border-gray-700">
          <CardHeader>
            <CardTitle className="text-white">측정 방법</CardTitle>
          </CardHeader>
          <CardContent className="text-gray-300">
            <ol className="list-decimal list-inside space-y-2">
              <li>parts-db 페이지에서 여러 카테고리를 탐색하세요</li>
              <li>같은 카테고리를 여러 번 방문하여 캐시 효과를 확인하세요</li>
              <li>페이지를 새로고침하여 localStorage 캐시를 테스트하세요</li>
              <li>이 페이지에서 실시간 통계를 확인하세요</li>
              <li>브라우저 콘솔에서 cacheMonitor.printStats()를 실행하세요</li>
            </ol>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
