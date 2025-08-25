"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Sparkles, TrendingUp, RefreshCw, CheckCircle, AlertCircle, Clock, Database, Zap, Info } from "lucide-react"
import {
  checkAIScoreStatus,
  updateAIScoresInFirebase,
  updateAllAIScores,
  refreshAIScoreCache,
  type AIScoreStatus,
  type AIScoreUpdateResult,
} from "@/lib/ai-score-manager"

export default function AIScoresAdminPage() {
  const [status, setStatus] = useState<AIScoreStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState<string | null>(null)
  const [updateResults, setUpdateResults] = useState<Record<string, AIScoreUpdateResult>>({})
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date())

  const categories = ["Cpu", "Vga", "Memory", "SSD", "M.B", "Power", "Case", "Cooler"]

  const categoryNames: Record<string, string> = {
    Cpu: "CPU",
    Vga: "그래픽카드",
    Memory: "메모리",
    SSD: "SSD",
    "M.B": "메인보드",
    Power: "파워서플라이",
    Case: "케이스",
    Cooler: "쿨러",
  }

  // 초기 상태 로드
  useEffect(() => {
    loadStatus()
  }, [])

  const loadStatus = async () => {
    try {
      setLoading(true)
      const statusData = await checkAIScoreStatus()
      setStatus(statusData)
      setLastRefresh(new Date())
    } catch (error) {
      console.error("상태 로드 실패:", error)
    } finally {
      setLoading(false)
    }
  }

  // 개별 카테고리 업데이트
  const handleUpdateCategory = async (category: string) => {
    setUpdating(category)

    try {
      console.log(`🚀 ${category} AI 점수 업데이트 시작...`)

      const result = await updateAIScoresInFirebase(category)

      setUpdateResults((prev) => ({
        ...prev,
        [category]: result,
      }))

      // 캐시 새로고침
      refreshAIScoreCache(category)

      // 상태 새로고침
      await loadStatus()

      console.log(`✅ ${category} 업데이트 완료:`, result)
    } catch (error) {
      console.error(`❌ ${category} 업데이트 실패:`, error)
    } finally {
      setUpdating(null)
    }
  }

  // 전체 카테고리 업데이트
  const handleUpdateAll = async () => {
    setUpdating("all")

    try {
      console.log("🚀 전체 AI 점수 업데이트 시작...")

      const results = await updateAllAIScores()
      setUpdateResults(results)

      // 전체 캐시 새로고침
      refreshAIScoreCache()

      // 상태 새로고침
      await loadStatus()

      console.log("✅ 전체 업데이트 완료:", results)
    } catch (error) {
      console.error("❌ 전체 업데이트 실패:", error)
    } finally {
      setUpdating(null)
    }
  }

  const formatDate = (dateString: string | null) => {
    if (!dateString) return "없음"
    return new Date(dateString).toLocaleString("ko-KR")
  }

  const getStatusColor = (percentage: number) => {
    if (percentage >= 90) return "text-green-400"
    if (percentage >= 50) return "text-yellow-400"
    return "text-red-400"
  }

  const getStatusIcon = (percentage: number) => {
    if (percentage >= 90) return <CheckCircle className="h-4 w-4 text-green-400" />
    if (percentage >= 50) return <AlertCircle className="h-4 w-4 text-yellow-400" />
    return <AlertCircle className="h-4 w-4 text-red-400" />
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-black text-white flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-400 mx-auto mb-4"></div>
          <p className="text-gray-400">AI 점수 상태 로딩 중...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {/* 헤더 */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <h1 className="text-3xl font-bold flex items-center">
              <Sparkles className="h-8 w-8 text-blue-400 mr-3" />
              AI 트렌드 점수 관리
            </h1>
            <p className="text-gray-400 mt-2">한 번 업데이트하면 Firebase에 저장되어 빠른 정렬이 가능합니다</p>
          </div>
          <div className="flex gap-2">
            <Button
              onClick={loadStatus}
              variant="outline"
              className="border-gray-600 text-gray-300 hover:bg-gray-800 bg-transparent"
              disabled={!!updating}
            >
              <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
              새로고침
            </Button>
            <div className="text-xs text-gray-500 flex items-center">
              <Clock className="h-3 w-3 mr-1" />
              {lastRefresh.toLocaleTimeString()}
            </div>
          </div>
        </div>

        {/* 안내 메시지 */}
        <Alert className="mb-8 bg-blue-900/20 border-blue-500/30">
          <Info className="h-4 w-4" />
          <AlertDescription className="text-blue-200">
            <strong>중요:</strong> AI 점수는 한 번만 업데이트하면 Firebase에 저장됩니다. 그 후 Parts DB에서 AI 트렌드
            정렬을 선택하면 저장된 점수로 빠르게 정렬됩니다. 새로운 제품이 추가되거나 점수를 다시 계산하고 싶을 때만
            업데이트하세요.
          </AlertDescription>
        </Alert>

        {/* 전체 상태 카드 */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
          <Card className="bg-gray-900 border-gray-700">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-400 flex items-center">
                <Database className="h-4 w-4 mr-2" />
                전체 부품
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-white">{status?.total_components.toLocaleString() || 0}</div>
            </CardContent>
          </Card>

          <Card className="bg-gray-900 border-gray-700">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-400 flex items-center">
                <CheckCircle className="h-4 w-4 mr-2" />
                점수 완료
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-green-400">{status?.scored_components.toLocaleString() || 0}</div>
              <div className="text-xs text-gray-500 mt-1">
                {status?.total_components
                  ? `${Math.round((status.scored_components / status.total_components) * 100)}% 완료`
                  : "0% 완료"}
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gray-900 border-gray-700">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-400 flex items-center">
                <Zap className="h-4 w-4 mr-2" />
                완료율
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className={`text-2xl font-bold ${getStatusColor(status?.completion_percentage || 0)}`}>
                {status?.completion_percentage.toFixed(1) || 0}%
              </div>
              <Progress value={status?.completion_percentage || 0} className="mt-2 h-2" />
            </CardContent>
          </Card>

          <Card className="bg-gray-900 border-gray-700">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium text-gray-400 flex items-center">
                <Clock className="h-4 w-4 mr-2" />
                마지막 업데이트
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-sm text-white">{formatDate(status?.last_update)}</div>
              {status?.needs_update && (
                <Badge variant="destructive" className="mt-2 text-xs">
                  업데이트 필요
                </Badge>
              )}
            </CardContent>
          </Card>
        </div>

        {/* 전체 업데이트 버튼 */}
        <div className="mb-8">
          <Card className="bg-gradient-to-r from-blue-900/30 to-purple-900/30 border-blue-500/30">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-semibold text-white mb-2">전체 카테고리 업데이트</h3>
                  <p className="text-gray-300 text-sm">
                    모든 카테고리의 AI 트렌드 점수를 계산하여 Firebase에 저장합니다 (시간이 오래 걸릴 수 있습니다)
                  </p>
                </div>
                <Button
                  onClick={handleUpdateAll}
                  disabled={!!updating}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2"
                >
                  {updating === "all" ? (
                    <>
                      <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                      업데이트 중...
                    </>
                  ) : (
                    <>
                      <TrendingUp className="h-4 w-4 mr-2" />
                      전체 업데이트
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 카테고리별 상태 */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          {categories.map((category) => {
            const categoryStatus = status?.categories[category]
            const result = updateResults[category]

            return (
              <Card key={category} className="bg-gray-900 border-gray-700">
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg font-semibold text-white flex items-center justify-between">
                    {categoryNames[category]}
                    {getStatusIcon(categoryStatus?.percentage || 0)}
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-400">전체:</span>
                    <span className="text-white">{categoryStatus?.total || 0}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-400">완료:</span>
                    <span className="text-green-400">{categoryStatus?.scored || 0}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-400">완료율:</span>
                    <span className={getStatusColor(categoryStatus?.percentage || 0)}>
                      {categoryStatus?.percentage.toFixed(1) || 0}%
                    </span>
                  </div>

                  <Progress value={categoryStatus?.percentage || 0} className="h-2" />

                  <Separator className="bg-gray-700" />

                  <Button
                    onClick={() => handleUpdateCategory(category)}
                    disabled={!!updating}
                    className="w-full bg-gray-700 hover:bg-gray-600 text-white text-sm"
                    size="sm"
                  >
                    {updating === category ? (
                      <>
                        <RefreshCw className="h-3 w-3 mr-2 animate-spin" />
                        업데이트 중...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3 w-3 mr-2" />
                        업데이트
                      </>
                    )}
                  </Button>

                  {/* 업데이트 결과 표시 */}
                  {result && (
                    <div className="mt-3 p-2 bg-gray-800 rounded text-xs">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-gray-400">결과:</span>
                        {result.success ? (
                          <CheckCircle className="h-3 w-3 text-green-400" />
                        ) : (
                          <AlertCircle className="h-3 w-3 text-red-400" />
                        )}
                      </div>
                      <div className="text-white">
                        {result.updated_count}/{result.total_count} 업데이트
                      </div>
                      <div className="text-gray-400">{result.duration_ms}ms 소요</div>
                      {result.error && <div className="text-red-400 mt-1">{result.error}</div>}
                    </div>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>

        {/* 사용 안내 */}
        <Card className="bg-gray-900 border-gray-700 mt-8">
          <CardHeader>
            <CardTitle className="text-lg font-semibold text-white">사용 안내</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-gray-300">
            <p>
              • <strong>한 번만 업데이트:</strong> AI 점수는 Firebase에 저장되므로 한 번만 업데이트하면 됩니다
            </p>
            <p>
              • <strong>빠른 정렬:</strong> 업데이트 후 Parts DB에서 AI 트렌드 정렬 시 저장된 점수로 빠르게 정렬됩니다
            </p>
            <p>
              • <strong>재업데이트 시기:</strong> 새로운 제품 추가 시 또는 점수 기준 변경 시에만 다시 업데이트하세요
            </p>
            <p>
              • <strong>점수 기준:</strong> 최신성, 성능, 가성비, 브랜드 등을 종합하여 0-1000점으로 계산됩니다
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
