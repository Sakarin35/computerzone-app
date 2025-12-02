"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { RefreshCw, CheckCircle, AlertCircle, TrendingUp, Database } from "lucide-react"

interface AIScoreStatus {
  hasAIScores: boolean
  totalComponents: number
  scoredComponents: number
  categories: string[]
  lastUpdated?: string
  needsUpdate: boolean
}

interface UpdateResult {
  success: boolean
  updatedCount: number
  totalCount?: number
  errors: string[]
  message?: string
}

export default function AIScoresPage() {
  const [status, setStatus] = useState<AIScoreStatus | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isUpdating, setIsUpdating] = useState(false)
  const [updateResult, setUpdateResult] = useState<UpdateResult | null>(null)
  const [selectedCategory, setSelectedCategory] = useState<string>("")

  useEffect(() => {
    handleCheckStatus()
  }, [])

  const handleCheckStatus = async () => {
    setIsLoading(true)
    try {
      console.log("AI 점수 상태 확인 중...")
      const response = await fetch("/api/ai-scores/update")
      const result = await response.json()
      setStatus(result)
    } catch (error) {
      console.error("상태 확인 실패:", error)
    } finally {
      setIsLoading(false)
    }
  }

  const handleUpdateAll = async () => {
    if (isUpdating) return

    setIsUpdating(true)
    setUpdateResult(null)

    try {
      console.log("모든 AI 점수 업데이트 시작...")
      const response = await fetch("/api/ai-scores/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "all" }),
      })

      const result = await response.json()
      setUpdateResult(result)

      if (result.success) {
        await handleCheckStatus()
      }
    } catch (error) {
      console.error("AI 점수 업데이트 실패:", error)
      setUpdateResult({
        success: false,
        updatedCount: 0,
        totalCount: 0,
        errors: [`업데이트 실패: ${error}`],
      })
    } finally {
      setIsUpdating(false)
    }
  }

  const handleUpdateCategory = async (category: string) => {
    if (isUpdating || !category) return

    setIsUpdating(true)
    setSelectedCategory(category)
    setUpdateResult(null)

    try {
      console.log(`${category} 카테고리 AI 점수 업데이트 시작...`)
      const response = await fetch("/api/ai-scores/update", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "category", category }),
      })

      const result = await response.json()
      setUpdateResult(result)

      if (result.success) {
        await handleCheckStatus()
      }
    } catch (error) {
      console.error(`${category} AI 점수 업데이트 실패:`, error)
      setUpdateResult({
        success: false,
        updatedCount: 0,
        errors: [`${category} 업데이트 실패: ${error}`],
      })
    } finally {
      setIsUpdating(false)
      setSelectedCategory("")
    }
  }

  const getScorePercentage = () => {
    if (!status) return 0
    return status.totalComponents > 0 ? Math.round((status.scoredComponents / status.totalComponents) * 100) : 0
  }

  const getStatusColor = () => {
    const percentage = getScorePercentage()
    if (percentage >= 80) return "text-green-400"
    if (percentage >= 50) return "text-yellow-400"
    return "text-red-400"
  }

  const getStatusIcon = () => {
    const percentage = getScorePercentage()
    if (percentage >= 80) return <CheckCircle className="h-5 w-5 text-green-400" />
    return <AlertCircle className="h-5 w-5 text-yellow-400" />
  }

  return (
    <div className="container mx-auto p-6 max-w-4xl">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2 flex items-center gap-2 text-white">
          <TrendingUp className="h-8 w-8" />
          AI 점수 관리
        </h1>
        <p className="text-gray-300">컴포넌트들의 AI 트렌드 점수를 관리하고 업데이트합니다.</p>
      </div>

      {/* 현재 상태 카드 */}
      <Card className="mb-6 bg-gray-900 border-gray-700">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-white">
            <Database className="h-5 w-5" />
            현재 상태
            <Button
              variant="outline"
              size="sm"
              onClick={handleCheckStatus}
              disabled={isLoading}
              className="ml-auto text-white border-gray-600 hover:bg-gray-800 bg-transparent"
            >
              <RefreshCw className={`h-4 w-4 mr-1 ${isLoading ? "animate-spin" : ""}`} />
              새로고침
            </Button>
          </CardTitle>
          <CardDescription className="text-gray-400">
            Firebase 데이터베이스의 AI 점수 현황을 확인합니다.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-center py-8">
              <RefreshCw className="h-8 w-8 animate-spin mx-auto mb-2 text-blue-400" />
              <p className="text-gray-300">상태 확인 중...</p>
            </div>
          ) : status ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {getStatusIcon()}
                  <span className="font-semibold text-white">전체 현황</span>
                </div>
                <Badge variant={status.hasAIScores ? "default" : "destructive"} className="text-white">
                  {status.hasAIScores ? "AI 점수 있음" : "AI 점수 없음"}
                </Badge>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-gray-800 p-4 rounded-lg border border-gray-700">
                  <div className="text-2xl font-bold text-white">{status.totalComponents}</div>
                  <div className="text-sm text-gray-400">전체 컴포넌트</div>
                </div>
                <div className="bg-gray-800 p-4 rounded-lg border border-gray-700">
                  <div className={`text-2xl font-bold ${getStatusColor()}`}>{status.scoredComponents}</div>
                  <div className="text-sm text-gray-400">AI 점수 보유</div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-sm mb-2">
                  <span className="text-white">AI 점수 적용 진행률</span>
                  <span className="text-white font-bold">{getScorePercentage()}%</span>
                </div>
                <Progress value={getScorePercentage()} className="w-full bg-gray-700" />
              </div>

              {status.categories.length > 0 && (
                <div>
                  <h4 className="font-semibold mb-2 text-white">카테고리 ({status.categories.length}개)</h4>
                  <div className="flex flex-wrap gap-2">
                    {status.categories.map((category) => (
                      <Badge key={category} variant="outline" className="text-gray-300 border-gray-600 bg-gray-800">
                        {category}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {status.lastUpdated && (
                <div className="text-sm text-gray-400">
                  마지막 업데이트: {new Date(status.lastUpdated).toLocaleString("ko-KR")}
                </div>
              )}
            </div>
          ) : (
            <div className="text-center py-8 text-gray-400">상태 정보를 불러올 수 없습니다.</div>
          )}
        </CardContent>
      </Card>

      {/* 업데이트 액션 카드 */}
      <Card className="mb-6 bg-gray-900 border-gray-700">
        <CardHeader>
          <CardTitle className="text-white">AI 점수 업데이트</CardTitle>
          <CardDescription className="text-gray-400">
            모든 컴포넌트 또는 특정 카테고리의 AI 점수를 업데이트합니다.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2">
            <Button
              onClick={handleUpdateAll}
              disabled={isUpdating}
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white"
            >
              <TrendingUp className={`h-4 w-4 mr-2 ${isUpdating && !selectedCategory ? "animate-pulse" : ""}`} />
              {isUpdating && !selectedCategory ? "업데이트 중..." : "전체 AI 점수 업데이트"}
            </Button>
          </div>

          {status && status.categories.length > 0 && (
            <div>
              <Separator className="my-4 bg-gray-700" />
              <h4 className="font-semibold mb-2 text-white">카테고리별 업데이트</h4>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                {status.categories.map((category) => (
                  <Button
                    key={category}
                    variant="outline"
                    size="sm"
                    onClick={() => handleUpdateCategory(category)}
                    disabled={isUpdating}
                    className="text-gray-300 border-gray-600 hover:bg-gray-800 hover:text-white"
                  >
                    {isUpdating && selectedCategory === category ? (
                      <RefreshCw className="h-3 w-3 mr-1 animate-spin" />
                    ) : null}
                    {category}
                  </Button>
                ))}
              </div>
            </div>
          )}

          {isUpdating && (
            <Alert className="bg-blue-950 border-blue-900">
              <RefreshCw className="h-4 w-4 animate-spin text-blue-400" />
              <AlertTitle className="text-white">업데이트 진행 중</AlertTitle>
              <AlertDescription className="text-gray-300">
                AI 점수 업데이트가 진행 중입니다. 완료될 때까지 기다려주세요.
                {selectedCategory && ` (${selectedCategory} 카테고리)`}
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* 업데이트 결과 */}
      {updateResult && (
        <Card className="bg-gray-900 border-gray-700">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-white">
              {updateResult.success ? (
                <CheckCircle className="h-5 w-5 text-green-400" />
              ) : (
                <AlertCircle className="h-5 w-5 text-red-400" />
              )}
              업데이트 결과
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="text-center p-3 bg-gray-800 rounded-lg border border-gray-700">
                  <div className="text-2xl font-bold text-green-400">{updateResult.updatedCount}</div>
                  <div className="text-sm text-gray-400">업데이트 성공</div>
                </div>
                {updateResult.totalCount !== undefined && (
                  <div className="text-center p-3 bg-gray-800 rounded-lg border border-gray-700">
                    <div className="text-2xl font-bold text-white">{updateResult.totalCount}</div>
                    <div className="text-sm text-gray-400">전체 대상</div>
                  </div>
                )}
                <div className="text-center p-3 bg-gray-800 rounded-lg border border-gray-700">
                  <div className="text-2xl font-bold text-red-400">{updateResult.errors.length}</div>
                  <div className="text-sm text-gray-400">오류 개수</div>
                </div>
              </div>

              {updateResult.message && (
                <Alert
                  variant={updateResult.success ? "default" : "destructive"}
                  className={updateResult.success ? "bg-green-950 border-green-900" : "bg-red-950 border-red-900"}
                >
                  <AlertDescription className="text-white">{updateResult.message}</AlertDescription>
                </Alert>
              )}

              {updateResult.errors.length > 0 && (
                <Alert variant="destructive" className="bg-red-950 border-red-900">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle className="text-white">오류 발생</AlertTitle>
                  <AlertDescription className="text-gray-300">
                    <div className="mt-2 max-h-40 overflow-y-auto">
                      {updateResult.errors.map((error, index) => (
                        <div key={index} className="text-xs font-mono bg-red-900 p-1 rounded mb-1 text-white">
                          {error}
                        </div>
                      ))}
                    </div>
                  </AlertDescription>
                </Alert>
              )}

              <div className="text-sm text-gray-400">업데이트 완료 시간: {new Date().toLocaleString("ko-KR")}</div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
