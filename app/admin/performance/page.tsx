"use client"

import { useEffect, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { performanceTracker, type PerformanceStats } from "@/lib/performance-tracker"
import { BarChart3, RefreshCw, TrendingUp, Database, Zap, Clock, Download, Trash2 } from "lucide-react"

export default function PerformancePage() {
  const [currentStats, setCurrentStats] = useState<PerformanceStats | null>(null)
  const [historicalStats, setHistoricalStats] = useState<PerformanceStats[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [autoRefresh, setAutoRefresh] = useState(false)

  const refreshStats = () => {
    const stats = performanceTracker.getStats()
    setCurrentStats(stats)
  }

  const loadHistoricalData = async () => {
    setIsLoading(true)
    try {
      const data = await performanceTracker.loadHistoricalStats(7)
      setHistoricalStats(data)
    } catch (error) {
      console.error("Failed to load historical data:", error)
    } finally {
      setIsLoading(false)
    }
  }

  useEffect(() => {
    refreshStats()
    loadHistoricalData()
  }, [])

  useEffect(() => {
    if (autoRefresh) {
      const interval = setInterval(refreshStats, 1000)
      return () => clearInterval(interval)
    }
  }, [autoRefresh])

  const handleSave = async () => {
    await performanceTracker.saveToFirebase()
    alert("성능 데이터가 Firebase에 저장되었습니다.")
  }

  const handleReset = () => {
    if (confirm("현재 성능 데이터를 초기화하시겠습니까?")) {
      performanceTracker.reset()
      refreshStats()
    }
  }

  const handleExport = () => {
    const data = JSON.stringify(currentStats, null, 2)
    const blob = new Blob([data], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `performance-stats-${new Date().toISOString()}.json`
    a.click()
  }

  const getCacheEfficiency = () => {
    if (!currentStats || currentStats.totalRequests === 0) return 0
    const { level1, level2 } = currentStats.cacheHitRate
    return level1.rate + level2.rate
  }

  const getPerformanceGrade = () => {
    const efficiency = getCacheEfficiency()
    if (efficiency >= 80) return { grade: "A", color: "text-green-600", bg: "bg-green-100" }
    if (efficiency >= 60) return { grade: "B", color: "text-blue-600", bg: "bg-blue-100" }
    if (efficiency >= 40) return { grade: "C", color: "text-yellow-600", bg: "bg-yellow-100" }
    return { grade: "D", color: "text-red-600", bg: "bg-red-100" }
  }

  if (!currentStats) {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center">
        <RefreshCw className="h-8 w-8 animate-spin" />
      </div>
    )
  }

  const perfGrade = getPerformanceGrade()

  return (
    <div className="min-h-screen bg-black text-white p-8">
      <div className="max-w-7xl mx-auto">
        {/* 헤더 */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-4xl font-bold flex items-center gap-3 text-white">
              <BarChart3 className="h-10 w-10 text-blue-400" />
              성능 모니터링 대시보드
            </h1>
            <p className="text-gray-300 mt-2">3계층 캐싱 시스템의 실시간 성능을 측정합니다</p>
          </div>
          <div className="flex gap-2">
            <Button onClick={refreshStats} variant="outline" size="sm">
              <RefreshCw className="h-4 w-4 mr-1" />
              새로고침
            </Button>
            <Button
              onClick={() => setAutoRefresh(!autoRefresh)}
              variant={autoRefresh ? "destructive" : "default"}
              size="sm"
            >
              {autoRefresh ? "자동 새로고침 중지" : "자동 새로고침"}
            </Button>
            <Button onClick={handleSave} variant="outline" size="sm">
              <Database className="h-4 w-4 mr-1" />
              저장
            </Button>
            <Button onClick={handleExport} variant="outline" size="sm">
              <Download className="h-4 w-4 mr-1" />
              내보내기
            </Button>
            <Button onClick={handleReset} variant="destructive" size="sm">
              <Trash2 className="h-4 w-4 mr-1" />
              초기화
            </Button>
          </div>
        </div>

        <Tabs defaultValue="overview" className="space-y-6">
          <TabsList className="bg-gray-900">
            <TabsTrigger value="overview" className="text-white data-[state=active]:text-white">
              개요
            </TabsTrigger>
            <TabsTrigger value="cache" className="text-white data-[state=active]:text-white">
              캐시 성능
            </TabsTrigger>
            <TabsTrigger value="response" className="text-white data-[state=active]:text-white">
              응답 시간
            </TabsTrigger>
            <TabsTrigger value="history" className="text-white data-[state=active]:text-white">
              과거 데이터
            </TabsTrigger>
          </TabsList>

          {/* 개요 탭 */}
          <TabsContent value="overview" className="space-y-6">
            {/* 성능 등급 카드 */}
            <Card className="bg-gradient-to-br from-gray-900 to-gray-800 border-gray-700">
              <CardHeader>
                <CardTitle className="text-2xl flex items-center gap-2 text-white">
                  <TrendingUp className="h-6 w-6" />
                  성능 등급
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-6">
                  <div className={`text-8xl font-bold ${perfGrade.color} ${perfGrade.bg} rounded-2xl px-8 py-4`}>
                    {perfGrade.grade}
                  </div>
                  <div className="flex-1">
                    <div className="text-4xl font-bold mb-2 text-white">{getCacheEfficiency().toFixed(1)}%</div>
                    <div className="text-gray-300">캐시 효율성 (L1 + L2)</div>
                    <Progress value={getCacheEfficiency()} className="mt-4" />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* 주요 메트릭 */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <Card className="bg-gray-900 border-gray-700">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm text-gray-300">총 요청</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold text-blue-400">{currentStats.totalRequests}</div>
                  <div className="text-xs text-gray-400 mt-1">건</div>
                </CardContent>
              </Card>

              <Card className="bg-gray-900 border-gray-700">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm text-gray-300">평균 응답 시간</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold text-green-400">
                    {currentStats.avgResponseTime.overall.toFixed(1)}
                  </div>
                  <div className="text-xs text-gray-400 mt-1">ms</div>
                </CardContent>
              </Card>

              <Card className="bg-gray-900 border-gray-700">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm text-gray-300">Firebase 쿼리</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold text-orange-400">{currentStats.firebaseQueries}</div>
                  <div className="text-xs text-gray-400 mt-1">회</div>
                </CardContent>
              </Card>

              <Card className="bg-gray-900 border-gray-700">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm text-gray-300">DB 절감률</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold text-purple-400">
                    {currentStats.totalRequests > 0
                      ? (
                          ((currentStats.totalRequests - currentStats.firebaseQueries) / currentStats.totalRequests) *
                          100
                        ).toFixed(1)
                      : 0}
                  </div>
                  <div className="text-xs text-gray-400 mt-1">%</div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* 캐시 성능 탭 */}
          <TabsContent value="cache" className="space-y-6">
            <Card className="bg-gray-900 border-gray-700">
              <CardHeader>
                <CardTitle className="text-white">3계층 캐시 히트율</CardTitle>
                <CardDescription className="text-gray-300">각 캐시 레벨의 성능을 확인합니다</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Level 1 */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <Zap className="h-5 w-5 text-yellow-400" />
                      <span className="font-semibold text-white">Level 1 - 메모리 캐시</span>
                    </div>
                    <div className="flex items-center gap-4">
                      <Badge variant="outline" className="text-yellow-400 border-yellow-400">
                        {currentStats.cacheHitRate.level1.hits}건
                      </Badge>
                      <span className="text-2xl font-bold text-yellow-400">
                        {currentStats.cacheHitRate.level1.rate.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <Progress value={currentStats.cacheHitRate.level1.rate} className="h-3 bg-gray-800" />
                  <div className="text-sm text-gray-300 mt-2">
                    평균 응답: {currentStats.avgResponseTime.byLevel.level1.toFixed(2)}ms
                  </div>
                </div>

                {/* Level 2 */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <Database className="h-5 w-5 text-orange-400" />
                      <span className="font-semibold text-white">Level 2 - localStorage</span>
                    </div>
                    <div className="flex items-center gap-4">
                      <Badge variant="outline" className="text-orange-400 border-orange-400">
                        {currentStats.cacheHitRate.level2.hits}건
                      </Badge>
                      <span className="text-2xl font-bold text-orange-400">
                        {currentStats.cacheHitRate.level2.rate.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <Progress value={currentStats.cacheHitRate.level2.rate} className="h-3 bg-gray-800" />
                  <div className="text-sm text-gray-300 mt-2">
                    평균 응답: {currentStats.avgResponseTime.byLevel.level2.toFixed(2)}ms
                  </div>
                </div>

                {/* Level 3 */}
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <Database className="h-5 w-5 text-red-400" />
                      <span className="font-semibold text-white">Level 3 - Firebase</span>
                    </div>
                    <div className="flex items-center gap-4">
                      <Badge variant="outline" className="text-red-400 border-red-400">
                        {currentStats.cacheHitRate.level3.hits}건
                      </Badge>
                      <span className="text-2xl font-bold text-red-400">
                        {currentStats.cacheHitRate.level3.rate.toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <Progress value={currentStats.cacheHitRate.level3.rate} className="h-3 bg-gray-800" />
                  <div className="text-sm text-gray-300 mt-2">
                    평균 응답: {currentStats.avgResponseTime.byLevel.level3.toFixed(2)}ms
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* 응답 시간 탭 */}
          <TabsContent value="response" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Card className="bg-gray-900 border-gray-700">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-white">
                    <Clock className="h-5 w-5" />
                    전체 평균 응답 시간
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-5xl font-bold text-green-400 mb-4">
                    {currentStats.avgResponseTime.overall.toFixed(2)}
                  </div>
                  <div className="text-gray-300">밀리초 (ms)</div>
                </CardContent>
              </Card>

              <Card className="bg-gray-900 border-gray-700">
                <CardHeader>
                  <CardTitle className="text-white">레벨별 응답 시간</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex justify-between items-center">
                    <span className="text-yellow-400">Level 1</span>
                    <span className="text-2xl font-bold text-white">
                      {currentStats.avgResponseTime.byLevel.level1.toFixed(2)}ms
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-orange-400">Level 2</span>
                    <span className="text-2xl font-bold text-white">
                      {currentStats.avgResponseTime.byLevel.level2.toFixed(2)}ms
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-red-400">Level 3</span>
                    <span className="text-2xl font-bold text-white">
                      {currentStats.avgResponseTime.byLevel.level3.toFixed(2)}ms
                    </span>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* 과거 데이터 탭 */}
          <TabsContent value="history" className="space-y-6">
            <Card className="bg-gray-900 border-gray-700">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-white">과거 성능 데이터</CardTitle>
                    <CardDescription className="text-gray-300">최근 7일간의 성능 추이</CardDescription>
                  </div>
                  <Button onClick={loadHistoricalData} disabled={isLoading} size="sm" variant="outline">
                    <RefreshCw className={`h-4 w-4 mr-1 ${isLoading ? "animate-spin" : ""}`} />
                    불러오기
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {historicalStats.length === 0 ? (
                  <div className="text-center py-8 text-gray-300">과거 데이터가 없습니다.</div>
                ) : (
                  <div className="space-y-2">
                    {historicalStats.map((stat, index) => (
                      <div key={index} className="flex items-center justify-between p-3 bg-gray-800 rounded">
                        <div className="text-sm text-gray-300">{new Date(stat.period.end).toLocaleString("ko-KR")}</div>
                        <div className="flex gap-4 text-sm text-white">
                          <span>요청: {stat.totalRequests}</span>
                          <span>평균: {stat.avgResponseTime.overall.toFixed(2)}ms</span>
                          <span className="text-yellow-400">L1: {stat.cacheHitRate.level1.rate.toFixed(1)}%</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* 측정 안내 */}
        <Card className="bg-gray-900 border-gray-700 mt-6">
          <CardHeader>
            <CardTitle className="text-white">측정 방법</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="list-decimal list-inside space-y-2 text-gray-200">
              <li>parts-db 페이지에서 여러 카테고리를 탐색하세요</li>
              <li>같은 카테고리를 여러 번 방문하여 캐시 효과를 확인하세요</li>
              <li>이 페이지에서 실시간 통계를 확인하세요</li>
              <li>자동 새로고침을 활성화하여 실시간 모니터링하세요</li>
              <li>저장 버튼을 눌러 Firebase에 통계를 영구 보관하세요</li>
            </ol>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
