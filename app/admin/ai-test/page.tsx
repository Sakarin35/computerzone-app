"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Loader2, Play, CheckCircle, XCircle, Zap, Database, Clock } from "lucide-react"

interface FunctionCall {
  name: string
  arguments: any
  result: any
  timestamp: number
}

interface TestResult {
  success: boolean
  recommendation: any
  functionCalls: FunctionCall[]
  responseTime: number
  error?: string
}

export default function AITestPage() {
  const [purpose, setPurpose] = useState("gaming")
  const [budget, setBudget] = useState("1500000")
  const [additionalRequirements, setAdditionalRequirements] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [result, setResult] = useState<TestResult | null>(null)
  const [logs, setLogs] = useState<string[]>([])

  const addLog = (message: string) => {
    setLogs((prev) => [...prev, `[${new Date().toLocaleTimeString()}] ${message}`])
  }

  const runTest = async () => {
    setIsLoading(true)
    setResult(null)
    setLogs([])

    addLog("함수 호출 방식 AI 추천 테스트 시작")
    const startTime = Date.now()

    try {
      addLog(`요청: 용도=${purpose}, 예산=${budget}원`)

      const response = await fetch("/api/ai-recommend-with-tools", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(process.env.NODE_ENV==="development"&&process.env.NEXT_PUBLIC_COMPUTERZONE_SHARED_CATALOG==="true"?{Authorization:`Bearer ${await (await import("@/lib/firebase")).auth.currentUser?.getIdToken()}`}:{}) },
        body: JSON.stringify({
          purpose,
          budget_range: budget,
          additionalRequirements,
          preferences: {},
        }),
      })

      const data = await response.json()
      const responseTime = Date.now() - startTime

      if (data.success) {
        addLog(`성공: ${data.recommendation.analysis.function_calls_count}번 함수 호출`)
        addLog(`응답 시간: ${responseTime}ms`)

        setResult({
          success: true,
          recommendation: data.recommendation,
          functionCalls: [],
          responseTime,
        })
      } else {
        addLog(`실패: ${data.error}`)
        setResult({
          success: false,
          recommendation: null,
          functionCalls: [],
          responseTime,
          error: data.error,
        })
      }
    } catch (error) {
      const responseTime = Date.now() - startTime
      const errorMessage = error instanceof Error ? error.message : "Unknown error"
      addLog(`오류: ${errorMessage}`)
      setResult({
        success: false,
        recommendation: null,
        functionCalls: [],
        responseTime,
        error: errorMessage,
      })
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-950 text-white p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex items-center gap-3">
          <Zap className="w-8 h-8 text-yellow-500" />
          <div>
            <h1 className="text-2xl font-bold">AI 함수 호출 테스트</h1>
            <p className="text-gray-400">Function Calling 방식의 AI 추천 시스템을 테스트합니다</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* 입력 패널 */}
          <Card className="bg-gray-900 border-gray-700">
            <CardHeader>
              <CardTitle className="text-white">테스트 설정</CardTitle>
              <CardDescription className="text-gray-400">
                추천 요청 파라미터를 설정하세요
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label className="text-gray-300">용도</Label>
                <Select value={purpose} onValueChange={setPurpose}>
                  <SelectTrigger className="bg-gray-800 border-gray-600 text-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-gray-800 border-gray-600">
                    <SelectItem value="gaming">게이밍</SelectItem>
                    <SelectItem value="office">사무용</SelectItem>
                    <SelectItem value="3d_rendering">3D 렌더링</SelectItem>
                    <SelectItem value="video_editing">영상 편집</SelectItem>
                    <SelectItem value="ai_ml">AI/ML</SelectItem>
                    <SelectItem value="programming">프로그래밍</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-gray-300">예산 (원)</Label>
                <Input
                  type="number"
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  className="bg-gray-800 border-gray-600 text-white"
                  placeholder="1500000"
                />
              </div>

              <div className="space-y-2">
                <Label className="text-gray-300">추가 요구사항 (선택)</Label>
                <textarea
                  value={additionalRequirements}
                  onChange={(e) => setAdditionalRequirements(e.target.value)}
                  className="flex min-h-[80px] w-full rounded-md border border-gray-600 bg-gray-800 px-3 py-2 text-sm text-white placeholder:text-gray-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-yellow-500"
                  placeholder="예: 사이버펑크 2077을 1440p에서 플레이하고 싶습니다"
                  rows={3}
                />
              </div>

              <Button
                onClick={runTest}
                disabled={isLoading}
                className="w-full bg-yellow-600 hover:bg-yellow-700"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    AI 분석 중...
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 mr-2" />
                    함수 호출 테스트 실행
                  </>
                )}
              </Button>
            </CardContent>
          </Card>

          {/* 로그 패널 */}
          <Card className="bg-gray-900 border-gray-700">
            <CardHeader>
              <CardTitle className="text-white flex items-center gap-2">
                <Database className="w-5 h-5" />
                실행 로그
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="bg-gray-950 rounded-lg p-4 h-64 overflow-y-auto font-mono text-sm">
                {logs.length === 0 ? (
                  <p className="text-gray-500">테스트를 실행하면 로그가 표시됩니다</p>
                ) : (
                  logs.map((log, i) => (
                    <div key={i} className="text-green-400 mb-1">
                      {log}
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* 결과 패널 */}
        {result && (
          <Card className="bg-gray-900 border-gray-700">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-white flex items-center gap-2">
                  {result.success ? (
                    <CheckCircle className="w-5 h-5 text-green-500" />
                  ) : (
                    <XCircle className="w-5 h-5 text-red-500" />
                  )}
                  테스트 결과
                </CardTitle>
                <div className="flex items-center gap-4">
                  <Badge variant="outline" className="border-gray-600 text-gray-300">
                    <Clock className="w-3 h-3 mr-1" />
                    {result.responseTime}ms
                  </Badge>
                  {result.recommendation?.analysis?.function_calls_count > 0 && (
                    <Badge className="bg-yellow-600">
                      <Zap className="w-3 h-3 mr-1" />
                      {result.recommendation.analysis.function_calls_count}번 함수 호출
                    </Badge>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {result.success ? (
                <div className="space-y-6">
                  {/* 빌드 정보 */}
                  <div>
                    <h3 className="text-lg font-semibold text-white mb-3">추천 빌드</h3>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                      <div className="bg-gray-800 p-3 rounded-lg">
                        <p className="text-gray-400 text-sm">빌드명</p>
                        <p className="text-white font-medium">
                          {result.recommendation.recommended_build.name}
                        </p>
                      </div>
                      <div className="bg-gray-800 p-3 rounded-lg">
                        <p className="text-gray-400 text-sm">총 가격</p>
                        <p className="text-green-400 font-medium">
                          {result.recommendation.recommended_build.total_price?.toLocaleString()}원
                        </p>
                      </div>
                      <div className="bg-gray-800 p-3 rounded-lg">
                        <p className="text-gray-400 text-sm">성능 점수</p>
                        <p className="text-blue-400 font-medium">
                          {result.recommendation.build_metadata.performance_score}/100
                        </p>
                      </div>
                      <div className="bg-gray-800 p-3 rounded-lg">
                        <p className="text-gray-400 text-sm">가성비 점수</p>
                        <p className="text-purple-400 font-medium">
                          {result.recommendation.build_metadata.value_score}/100
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* 부품 목록 */}
                  <div>
                    <h3 className="text-lg font-semibold text-white mb-3">선택된 부품</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {Object.entries(result.recommendation.recommended_build.components || {}).map(
                        ([category, data]: [string, any]) => (
                          <div key={category} className="bg-gray-800 p-3 rounded-lg">
                            <div className="flex justify-between items-start">
                              <div>
                                <p className="text-gray-400 text-sm uppercase">{category}</p>
                                <p className="text-white font-medium">{data.name}</p>
                              </div>
                              <p className="text-green-400 text-sm">
                                {data.price?.toLocaleString()}원
                              </p>
                            </div>
                            {data.reason && (
                              <p className="text-gray-500 text-xs mt-1">{data.reason}</p>
                            )}
                          </div>
                        )
                      )}
                    </div>
                  </div>

                  {/* AI 분석 결과 */}
                  <div>
                    <h3 className="text-lg font-semibold text-white mb-3">AI 분석 (함수 호출 기반)</h3>
                    <div className="bg-gray-800 p-4 rounded-lg">
                      <pre className="text-gray-300 whitespace-pre-wrap text-sm leading-relaxed">
                        {result.recommendation.analysis.ai_analysis}
                      </pre>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-red-900/30 border border-red-700 p-4 rounded-lg">
                  <p className="text-red-400">{result.error}</p>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* 설명 카드 */}
        <Card className="bg-gray-900 border-gray-700">
          <CardHeader>
            <CardTitle className="text-white">함수 호출 방식이란?</CardTitle>
          </CardHeader>
          <CardContent className="text-gray-300 space-y-4">
            <p>
              기존 방식은 GPT에게 모든 정보를 텍스트로 전달하고 텍스트로 응답받았습니다.
              이 방식은 GPT가 잘못된 정보(환각)를 생성할 수 있습니다.
            </p>
            <p>
              <strong className="text-yellow-500">함수 호출 방식</strong>에서는 GPT가 직접 함수를 호출하여
              실제 데이터를 검증합니다:
            </p>
            <ul className="list-disc list-inside space-y-1 text-gray-400">
              <li><code className="text-blue-400">get_benchmark_data</code>: 실제 벤치마크 성능 조회</li>
              <li><code className="text-blue-400">check_compatibility</code>: CPU-메인보드 호환성 검증</li>
              <li><code className="text-blue-400">calculate_total_power</code>: 총 소비전력 계산</li>
              <li><code className="text-blue-400">get_component_specs</code>: 부품 상세 스펙 조회</li>
            </ul>
            <p className="text-green-400">
              결과: 환각 감소, 실시간 데이터 검증, 더 정확한 추천
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
