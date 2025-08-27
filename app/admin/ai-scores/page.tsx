"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Separator } from "@/components/ui/separator"
import { checkAIScoreStatus, updateAllAIScores, updateCategoryAIScores } from "@/lib/ai-trend-manager"
import { RefreshCw, CheckCircle, AlertCircle, TrendingUp, Database } from "lucide-react"

interface AIScoreStatus {
  hasAIScores: boolean
  totalComponents: number
  componentsWithScores: number
  categories: string[]
  lastUpdate?: string
}

interface UpdateResult {
  success: boolean
  updatedCount: number
  totalCount: number
  errors: string[]
}

export default function AIScoresPage() {
  const [status, setStatus] = useState<AIScoreStatus | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isUpdating, setIsUpdating] = useState(false)
  const [updateResult, setUpdateResult] = useState<UpdateResult | null>(null)
  const [selectedCategory, setSelectedCategory] = useState<string>("")

  // 컴포넌트 마운트 시 상태 확인
  useEffect(() => {
    handleCheckStatus()
  }, [])

  const handleCheckStatus = async () => {
    setIsLoading(true)
    try {
      console.log("🔍 AI 점수 상태 확인 중...")
      const result = await checkAIScoreStatus()
      setStatus(result)
    } catch (error) {
      console.error("❌ 상태 확인 실패:", error)
    } finally {
      setIsLoading(false)
    }
  }

  const handleUpdateAll = async () => {
    if (isUpdating) return

    setIsUpdating(true)
    setUpdateResult(null)

    try {
      console.log("🤖 모든 AI 점수 업데이트 시작...")
      const result = await updateAllAIScores()
      setUpdateResult(result)

      // 업데이트 후 상태 다시 확인
      if (result.success) {
        await handleCheckStatus()
      }
    } catch (error) {
      console.error("❌ AI 점수 업데이트 실패:", error)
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

    try {
      console.log(`🤖 ${category} 카테고리 AI 점수 업데이트 시작...`)
      const result = await updateCategoryAIScores(category)
      setUpdateResult({
        success: result.success,
        updatedCount: result.updatedCount,
        totalCount: result.updatedCount, // 카테고리별 업데이트는 전체 개수와 동일
        errors: result.errors,
      })

      // 업데이트 후 상태 다시 확인
      if (result.success) {
        await handleCheckStatus()
      }
    } catch (error) {
      console.error(`❌ ${category} AI 점수 업데이트 실패:`, error)
      setUpdateResult({
        success: false,
        updatedCount: 0,
        totalCount: 0,
        errors: [`${category} 업데이트 실패: ${error}`],
      })
    } finally {
      setIsUpdating(false)
      setSelectedCategory("")
    }
  }

  const getScorePercentage = () => {
    if (!status) return 0
    return status.totalComponents > 0 ? Math.round((status.componentsWithScores / status.totalComponents) * 100) : 0
  }

  const getStatusColor = () => {
    const percentage = getScorePercentage()
    if (percentage >= 80) return "text-green-600"
    if (percentage >= 50) return "text-yellow-600"
    return "text-red-600"
  }

  const getStatusIcon = () => {
    const percentage = getScorePercentage()
    if (percentage >= 80) return <CheckCircle className="h-5 w-5 text-green-600" />
    return <AlertCircle className="h-5 w-5 text-yellow-600" />
  }

  return (
    <div className="container mx-auto p-6 max-w-4xl">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2 flex items-center gap-2">
          <TrendingUp className="h-8 w-8" />
          AI 점수 관리
        </h1>
        <p className="text-muted-foreground">컴포넌트들의 AI 트렌드 점수를 관리하고 업데이트합니다.</p>
      </div>

      {/* 현재 상태 카드 */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="h-5 w-5" />
            현재 상태
            <Button variant="outline" size="sm" onClick={handleCheckStatus} disabled={isLoading}>
              <RefreshCw className={`h-4 w-4 mr-1 ${isLoading ? "animate-spin" : ""}`} />
              새로고침
            </Button>
          </CardTitle>
          <CardDescription>Firebase 데이터베이스의 AI 점수 현황을 확인합니다.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-center py-8">
              <RefreshCw className="h-8 w-8 animate-spin mx-auto mb-2" />
              <p>상태 확인 중...</p>
            </div>
          ) : status ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  {getStatusIcon()}
                  <span className="font-semibold">전체 현황</span>
                </div>
                <Badge variant={status.hasAIScores ? "default" : "destructive"}>
                  {status.hasAIScores ? "AI 점수 있음" : "AI 점수 없음"}
                </Badge>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-muted p-4 rounded-lg">
                  <div className="text-2xl font-bold">{status.totalComponents}</div>
                  <div className="text-sm text-muted-foreground">전체 컴포넌트</div>
                </div>
                <div className="bg-muted p-4 rounded-lg">
                  <div className={`text-2xl font-bold ${getStatusColor()}`}>{status.componentsWithScores}</div>
                  <div className="text-sm text-muted-foreground">AI 점수 보유</div>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-sm mb-2">
                  <span>AI 점수 적용 진행률</span>
                  <span>{getScorePercentage()}%</span>
                </div>
                <Progress value={getScorePercentage()} className="w-full" />
              </div>

              {status.categories.length > 0 && (
                <div>
                  <h4 className="font-semibold mb-2">카테고리 ({status.categories.length}개)</h4>
                  <div className="flex flex-wrap gap-2">
                    {status.categories.map((category) => (
                      <Badge key={category} variant="outline">
                        {category}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              {status.lastUpdate && (
                <div className="text-sm text-muted-foreground">
                  마지막 업데이트: {new Date(status.lastUpdate).toLocaleString("ko-KR")}
                </div>
              )}
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground">상태 정보를 불러올 수 없습니다.</div>
          )}
        </CardContent>
      </Card>

      {/* 업데이트 액션 카드 */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>AI 점수 업데이트</CardTitle>
          <CardDescription>모든 컴포넌트 또는 특정 카테고리의 AI 점수를 업데이트합니다.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2">
            <Button onClick={handleUpdateAll} disabled={isUpdating} className="flex-1">
              <TrendingUp className={`h-4 w-4 mr-2 ${isUpdating ? "animate-pulse" : ""}`} />
              {isUpdating ? "업데이트 중..." : "전체 AI 점수 업데이트"}
            </Button>
          </div>

          {status && status.categories.length > 0 && (
            <div>
              <Separator className="my-4" />
              <h4 className="font-semibold mb-2">카테고리별 업데이트</h4>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                {status.categories.map((category) => (
                  <Button
                    key={category}
                    variant="outline"
                    size="sm"
                    onClick={() => handleUpdateCategory(category)}
                    disabled={isUpdating}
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
            <Alert>
              <RefreshCw className="h-4 w-4 animate-spin" />
              <AlertTitle>업데이트 진행 중</AlertTitle>
              <AlertDescription>
                AI 점수 업데이트가 진행 중입니다. 완료될 때까지 기다려주세요.
                {selectedCategory && ` (${selectedCategory} 카테고리)`}
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      {/* 업데이트 결과 */}
      {updateResult && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {updateResult.success ? (
                <CheckCircle className="h-5 w-5 text-green-600" />
              ) : (
                <AlertCircle className="h-5 w-5 text-red-600" />
              )}
              업데이트 결과
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="text-center p-3 bg-muted rounded-lg">
                  <div className="text-2xl font-bold text-green-600">{updateResult.updatedCount}</div>
                  <div className="text-sm text-muted-foreground">업데이트 성공</div>
                </div>
                <div className="text-center p-3 bg-muted rounded-lg">
                  <div className="text-2xl font-bold">{updateResult.totalCount}</div>
                  <div className="text-sm text-muted-foreground">전체 대상</div>
                </div>
                <div className="text-center p-3 bg-muted rounded-lg">
                  <div className="text-2xl font-bold text-red-600">{updateResult.errors.length}</div>
                  <div className="text-sm text-muted-foreground">오류 개수</div>
                </div>
              </div>

              {updateResult.errors.length > 0 && (
                <Alert variant="destructive">
                  <AlertCircle className="h-4 w-4" />
                  <AlertTitle>오류 발생</AlertTitle>
                  <AlertDescription>
                    <div className="mt-2 max-h-40 overflow-y-auto">
                      {updateResult.errors.map((error, index) => (
                        <div key={index} className="text-xs font-mono bg-red-50 p-1 rounded mb-1">
                          {error}
                        </div>
                      ))}
                    </div>
                  </AlertDescription>
                </Alert>
              )}

              <div className="text-sm text-muted-foreground">
                업데이트 완료 시간: {new Date().toLocaleString("ko-KR")}
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
