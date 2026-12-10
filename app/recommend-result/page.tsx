"use client"

import { useSearchParams, useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Cpu, HardDrive, Monitor, Zap, DollarSign, Star, CheckCircle, AlertCircle, ArrowRight, Lightbulb, Award, TrendingUp, Shield, Sparkles, Target, ThumbsUp, Info, BarChart3, Layers, Settings2 } from 'lucide-react'
import { Suspense, useState, useEffect, useCallback } from "react"
import { useAuthState } from "react-firebase-hooks/auth"
import { auth, db } from "@/lib/firebase"
import { collection, addDoc, serverTimestamp } from "firebase/firestore"
import { fetchComponents, type FirebaseComponentData } from "@/lib/fetch-components"
import { isAutoRecommendationCandidate } from "@/lib/step4-auto-recommendation-policy"
import { findCpuBenchmark, findGpuBenchmark, findSsdBenchmark, findMemoryBenchmark, getCpuSocket } from "@/lib/benchmark-data-updated"
import { getMbSocket } from "@/lib/get-mb-socket"
import { CompatibilityFlowDiagram } from "@/components/compatibility-flow-diagram"
import { getPurposeLabel, getBudgetLabel, getBrandLabel, getDesignLabel, getPerformanceLabel, getSizeLabel } from "@/lib/survey-labels"
import { calculatePowerRequirement, generateCoolerRecommendation } from "@/lib/compatibility-checker"
import { recommendFromPresets } from "@/lib/preset-based-recommender"
import { validateRecommendedBuild, budgetLimit } from "@/lib/recommendation-build-validator"
import { getRamCapacityGb, getSsdCapacityGb } from "@/lib/requirement-capacity"
import { summarizeBuildVerification, BUILD_ASSEMBLY_NOTICE, distinctIssueDescription, getVerificationIssueView } from "@/lib/build-verification-presentation"
import { VerificationNextSteps } from "@/components/verification-next-steps"
import { makeBuildExperimentRecord, downloadBuildExperimentRecord } from "@/lib/build-experiment-export"


interface RecommendedPC {
  name: string
  description: string
  totalPrice: string
  priceRange: string
  components: {
    cpu: string
    gpu: string
    ram: string
    storage: string
    motherboard: string
    psu: string
    case: string
    cooler: string
  }
  pros: string[]
  considerations: string[]
  bestFor: string[]
  badge: string
}

// AI 분석 결과 인터페이스 (표준 리포트 형식)
interface AIAnalysisResult {
  summary: string
  componentAnalysis: {
    category: string
    name: string
    benchmarkScore: string
    reasoning: string
  }[]
  compatibility: {
    status: "pass" | "warning" | "fail"
    details: string
  }
  powerRecommendation: {
    totalPower: number | null
    recommendedPsu: number | null
    calculation: string
    issues?: string[]
    cpu?: {source:string; meaning:string}
    gpu?: {source:string; meaning:string}
  }
  coolerRecommendation: {
    type: string
    examples: string[]
    reason: string
  }
  advice: string
}

// 사용자별 키 생성 함수들
function getQuoteProgressKey(userId?: string): string {
  return userId ? `quoteProgress_${userId}` : "quoteProgress_guest"
}

function getPcConfigKey(userId?: string): string {
  return userId ? `pc_config_${userId}` : "pc_config_guest"
}

function getCustomQuoteDataKey(userId?: string): string {
  return userId ? `customQuoteData_${userId}` : "customQuoteData_guest"
}

// 견적 진행상황 초기화 함수
function clearQuoteProgress(userId?: string) {
  try {
    const progressKey = getQuoteProgressKey(userId)
    const customDataKey = getCustomQuoteDataKey(userId)
    const pcConfigKey = getPcConfigKey(userId)

    // sessionStorage 초기화
    sessionStorage.removeItem(progressKey)
    sessionStorage.removeItem(customDataKey)

    // localStorage 초기화
    localStorage.removeItem(pcConfigKey)

    console.log(`[${userId || "guest"}] 기존 견적 진행상황 초기화 완료`)
  } catch (error) {
    console.error("견적 진행상황 초기화 실패:", error)
  }
}

// Category mapping
const categoryMapping: Record<string, string> = {
  cpu: "Cpu",
  vga: "Vga",
  memory: "Memory",
  ssd: "SSD",
  mb: "M.B",
  power: "Power",
  case: "Case",
  cooler: "Cooler"
}

// Firebase 데이터에서 추천 부품 선택하는 함수 (프리셋 기반)
async function getRecommendedComponents(
  purpose: string,
  budget: string,
  brand: string,
  size?: string,
  performance?: string,
  ramMin = 0,
  ssdMin = 0,
): Promise<Record<string, FirebaseComponentData> | null> {
  console.log("[v0] ===== 프리셋 기반 추천 시작 =====")
  console.log("[v0] 요청 파라미터:", { purpose, budget, brand, size, performance })
  try {
    console.log(`추천 부품 검색 시작 - 용도: ${purpose}, 예산: ${budget}`)

    const firebaseData = await fetchComponents()
    const hasFirebaseData = Object.values(firebaseData).some((arr) => arr.length > 0)

    if (!hasFirebaseData) {
      console.log("Firebase 데이터가 없어서 기본 구성 사용")
      return null
    }

    // ===== 전문가 프리셋 기반 추천만 사용 =====
    console.log("[v0] 전문가 프리셋 매칭 시작...")
    console.log("[v0] 요청: budget=" + budget + ", purpose=" + purpose + ", brand=" + brand)

    const presetRecommendation = recommendFromPresets(budget, purpose, brand, firebaseData, size, performance)
    if (presetRecommendation) {
      const updated = { ...presetRecommendation }
      const chooseCapacity = (
        category: "memory" | "ssd", minimum: number,
        readCapacity: (part?: FirebaseComponentData) => number | null,
      ) => {
        if (!minimum || (readCapacity(updated[category]) ?? 0) >= minimum) return
        const group = category === "memory" ? "Memory" : "SSD"
        const candidates = Object.entries(firebaseData)
          .filter(([key])=>key.toLowerCase()===group.toLowerCase())
          .flatMap(([,list])=>list)
        const currentDdr = `${updated.mb?.name || ""} ${updated.mb?.specs || ""}`.match(/DDR\s*([45])/i)?.[1]
        const withoutOld = Object.values(updated).reduce((sum,c)=>sum+Number(c.price || 0),0)-Number(updated[category]?.price || 0)
        const max = budgetLimit(budget)
        const selectable = candidates.filter(item => {
          if (!isAutoRecommendationCandidate(item) || !item?.id || !item.name || !Number.isFinite(item.price) || item.price<=0) return false
          if ((readCapacity(item)??0) < minimum || withoutOld + item.price > max) return false
          if (category === "memory" && currentDdr) {
            const itemDdr = `${item.name} ${item.specs || ""}`.match(/DDR\s*([45])/i)?.[1]
            if (itemDdr !== currentDdr) return false
          }
          return true
        }).sort((a,b)=>a.price-b.price)
        if (selectable[0]) updated[category] = selectable[0]
      }
      chooseCapacity("memory",ramMin,getRamCapacityGb)
      chooseCapacity("ssd",ssdMin,getSsdCapacityGb)
      const safety = validateRecommendedBuild(updated,budget,purpose === "office",size)
      // 레거시 추정 규격 검사는 진단용으로만 사용한다. 최종 DB 기반 검증이 확정 fail인 경우에만 차단.
      if (!safety.ok) console.warn("[v0] 구형 추정 검사 참고:", safety.reasons)
      if ((ramMin<=0 || (getRamCapacityGb(updated.memory)??0)>=ramMin) &&
          (ssdMin<=0 || (getSsdCapacityGb(updated.ssd)??0)>=ssdMin)) {
        console.log("[v0] 추천 프리셋 검증 대기:",Object.keys(updated))
        return updated
      }
      console.warn("[v0] RAM/SSD 최소 용량 미충족")
    }

    console.log("[v0] ❌ 프리셋 매칭 완전 실패 - 데이터 부족 또는 Firebase 연결 문제")
    return null
  } catch (error) {
    console.error("[v0] 추천 부품 선택 실패:", error)
    return null
  }
}

// ===== getRecommendedComponents 함수 종료 =====

// 추천 결과 페이지 컴포넌트
function RecommendResultContent() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const [user] = useAuthState(auth)
  const [isLoading, setIsLoading] = useState(false)
  const [verification, setVerification] = useState<{
    status: "pass" | "fail" | "unverified";
    dbChecks: {category:string; id:string; match:boolean; reason:string}[];
    price: {total:number;budgetLimit:number|null;withinBudget:boolean|null};
    errors:string[];unverified:string[];confirmed:string[];verifiedAt:string;
    dbStatus?: "pass" | "fail";
    compatibility?: {status:"pass" | "fail" | "unverified"; checks:{id:string;status:"pass" | "fail" | "unverified";detail:string;slots:string[]}[]};
    requirements?: {status:"pass" | "fail" | "unverified"};
  } | null>(null)
  const [validationError, setValidationError] = useState<string | null>(null)
  const [actualComponents, setActualComponents] = useState<Record<string, FirebaseComponentData> | null>(null)
  const [componentsLoaded, setComponentsLoaded] = useState(false)

  // 호환성 체크 상태
  const compatibilityResult = verification ? getVerificationIssueView(verification) : null

  // AI 분석 상태
  const [aiAnalysis, setAiAnalysis] = useState<AIAnalysisResult | null>(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)
  const [useAISelection, setUseAISelection] = useState(false) // 템플릿 기반 방식 사용 (안정적)
  const [aiSelectionLoading, setAiSelectionLoading] = useState(false)
  const [aiSelectedComponents, setAiSelectedComponents] = useState<Record<string, any> | null>(null)

  const purpose = searchParams.get("purpose") || ""
  const budget = searchParams.get("budget") || ""
  const brand = searchParams.get("brand") || ""
  const performance = searchParams.get("performance") || ""
  const design = searchParams.get("design") || ""
  const size = searchParams.get("size") || ""
  const ramMin = searchParams.get("ramMin") || ""
  const ssdMin = searchParams.get("ssdMin") || ""

  // Firestore 원본 문서 대조: 확정 오류는 차단, 규격 미확인은 경고와 함께 표시.
  const verifyWithDatabase = useCallback(async (components: Record<string, FirebaseComponentData>) => {
    const response = await fetch("/api/verify-recommendation", {
      method: "POST", headers: {"Content-Type":"application/json"},
      body: JSON.stringify({ components, budget, size, ramMin, ssdMin, purpose }),
      cache: "no-store",
    })
    if (!response.ok) throw new Error("Firestore DB 대조를 완료하지 못했습니다.")
    const data = await response.json()
    setVerification(data)
    if (data.status === "fail" || data.dbStatus !== "pass" || !Array.isArray(data.dbChecks) || data.dbChecks.some((c: any)=>!c.match)) {
      const details = [...(data.errors || []), ...(data.dbChecks || []).filter((c: any)=>!c.match).map((c: any)=>`${c.category} DB 불일치`)]
      throw new Error(`최종 검증 실패: ${details.join("; ") || "원본 DB 또는 필수 규격 확인 실패"}`)
    }
    return data
  }, [budget, size, ramMin, ssdMin, purpose])

  // AI 함수 호출 방식으로 부품 선택 요청
  const requestAISelection = useCallback(async () => {
    try {
      setAiSelectionLoading(true)
      setAiError(null)

      const response = await fetch("/api/ai-recommend-with-tools", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose,
          budget,
          brand,
          performance,
          design,
          size,
          requestType: "ai_selection"
        })
      })

      if (!response.ok) {
        throw new Error("AI 추천 요청 실패")
      }

      const data = await response.json()

      if (data.success && data.recommendation?.components) {
        const aiComponents: Record<string, FirebaseComponentData> = {}
        for (const [category, comp] of Object.entries(data.recommendation.components)) {
          const c = comp as any
          aiComponents[category] = {
            id: c.id,
            name: c.name,
            price: c.price,
            category: category,
            specs: "",
            description: c.reason
          }
        }

        const verified = await verifyWithDatabase(aiComponents)
        const trusted = verified.canonicalComponents as Record<string, FirebaseComponentData>
        setAiSelectedComponents(trusted)
        setActualComponents(trusted)
        setComponentsLoaded(true)

        if (data.recommendation.ai_summary) {
          setAiAnalysis({
            summary: data.recommendation.ai_summary,
            componentAnalysis: Object.entries(data.recommendation.components).map(([cat, comp]: [string, any]) => ({
              category: cat,
              name: comp.name,
              benchmarkScore: comp.benchmarkInfo ? JSON.stringify(comp.benchmarkInfo) : "N/A",
              reasoning: comp.reason
            })),
            compatibility: { status: "warning", details: "실제 규격 검사 결과를 확인하세요." },
            powerRecommendation: calculatePowerRequirement(trusted),
            coolerRecommendation: { type: "AI 추천", examples: [], reason: "CPU에 맞게 선택됨" },
            advice: data.recommendation.ai_summary
          })
        }

        console.log("[v0] AI 선택 완료:", data.recommendation)
      }
    } catch (error) {
      console.error("AI 선택 오류:", error)
      setAiError("AI 추천을 가져오는데 실패했습니다.")
      setUseAISelection(false)
    } finally {
      setAiSelectionLoading(false)
    }
  }, [purpose, budget, brand, performance, design, size, verifyWithDatabase])

  // AI 분석 요청 함수
  const requestAIAnalysis = useCallback(async (components: Record<string, FirebaseComponentData>) => {
    try {
      setAiLoading(true)
      setAiError(null)

      const componentList = Object.entries(components).map(([category, comp]) => ({
        category,
        id: comp.id,
        name: comp.name,
        price: comp.price,
        specs: comp.specs || comp.description || ""
      }))

      const response = await fetch("/api/ai-recommend-with-tools", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          purpose,
          budget,
          ramMin, ssdMin,
          components: componentList,
          requestType: "analysis"
        })
      })

      if (!response.ok) {
        throw new Error("AI 분석 요청 실패")
      }

      const data = await response.json()

      if (data.success && data.analysis) {
        setAiAnalysis(data.analysis)
      } else if (data.success && data.recommendation) {
        setAiAnalysis({
          summary: data.recommendation,
          componentAnalysis: componentList.map(comp => ({
            category: comp.category,
            name: comp.name,
            benchmarkScore: "N/A",
            reasoning: "규칙 기반 선택"
          })),
          compatibility: {
            status: "warning" as const,
            details: "별도 규격 검증 결과를 확인하세요."
          },
          powerRecommendation: actualComponents ? calculatePowerRequirement(actualComponents) : { totalPower: null, recommendedPsu: null, calculation: "부품 정보 없음" },
          coolerRecommendation: actualComponents ? generateCoolerRecommendation(actualComponents) : { type: "알 수 없음", examples: [], reason: "부품 정보 없음" },
          advice: "추가 분석이 필요합니다."
        })
      } else {
        throw new Error(data.error || "AI 분석 데이터를 확인하지 못했습니다.")
      }
    } catch (error) {
      console.error("AI 분석 오류:", error)
      setAiError(error instanceof Error ? error.message : "AI 분석 실패")
    } finally {
      setAiLoading(false)
    }
  }, [purpose, budget, ramMin, ssdMin])

  // 실제 Firebase 부품 데이터 로드
  useEffect(() => {
    const loadComponents = async () => {
      if (useAISelection) {
        // AI 함수 호출 방식
        await requestAISelection()
      } else {
        // 기존 규칙 기반 추천 (검증된 방식)
        try {
          const components = await getRecommendedComponents(purpose, budget, brand, size, performance, Number(ramMin), Number(ssdMin))

          if (!components || Object.keys(components).length === 0) {
            console.log("[v0] 추천 결과 없음 - 부품 데이터 부족")
            setComponentsLoaded(true)
            return
          }

          const localSafety = validateRecommendedBuild(components, budget, purpose === "office", size)
          // 기존 추정 기반 검사는 경고 참고만 사용. 최종 차단은 Firestore 원본 대조와
          // 명시적 구조화 규격에 의한 결정론적 fail에 한정한다.
          if (!localSafety.ok) console.warn("구형 추정 검사 참고 (최종 차단 아님):", localSafety.reasons)
          const verified = await verifyWithDatabase(components)
          const trusted = verified.canonicalComponents as Record<string, FirebaseComponentData>
          setActualComponents(trusted)
          setComponentsLoaded(true)

          const totalPrice = Object.values(trusted).reduce((sum, c) => sum + (c.price || 0), 0)
          console.log("[v0] 추천 완료:", {
            부품수: Object.keys(components).length,
            총가격: totalPrice
          })

          // 전문가 분석의 규격 카드는 동일한 최종 검증 응답(verification)에서 파생한다.
          // 별도의 /api/compatibility-check 재조회로 상·하단 판정이 달라지지 않도록 한다.

          // AI 분석도 요청
          requestAIAnalysis(trusted)
        } catch (error) {
          console.error("추천 실패:", error)
          setValidationError(error instanceof Error ? error.message : "추천 생성 실패")
          setActualComponents(null)
          setComponentsLoaded(true)
        }
      }
    }

    if (purpose && budget) {
      loadComponents()
    }
  }, [purpose, budget, useAISelection, requestAIAnalysis, requestAISelection, verifyWithDatabase])

  // 실제 Firestore 데이터에 존재하는 부품만 표시한다. 예시 부품명/임의 평가 점수를 사용하지 않는다.
  const getRecommendedPC = (): RecommendedPC => {
    const parts = actualComponents || {}
    const label: Record<string,string> = {gaming:"게이밍 PC",creative:"그래픽 작업 PC",office:"사무용 PC",streaming:"방송용 PC"}
    const getName = (key:string) => parts[key]?.name || "선택되지 않음"
    return {
      name: label[purpose] || "맞춤 PC",
      description: "선택한 사용자 조건과 DB 부품을 기반으로 구성된 견적입니다.",
      totalPrice: `${Object.values(parts as Record<string, FirebaseComponentData>).reduce((sum: number,c: FirebaseComponentData)=>sum+Number(c.price || 0),0).toLocaleString()}원`,
      priceRange: getBudgetLabel(budget), badge: "DB 기반 추천",
      components: {
        cpu:getName("cpu"), gpu:getName("vga"), ram:getName("memory"), storage:getName("ssd"),
        motherboard:getName("mb"), psu:getName("power"), case:getName("case"), cooler:getName("cooler"),
      },
      pros: [], considerations: [], bestFor: [],
    }
  }

  const recommendedPC = getRecommendedPC()

  // 추천 견적을 견적 진행상황에 저장하는 함수
  const saveRecommendedQuote = async () => {
    try {
      setIsLoading(true)
      const userId = user?.uid

      let selectedComponents: Record<string, any> = {}

      if (!actualComponents) {
        alert("완성된 유효 견적이 없습니다. 추천 조건이나 부품 데이터를 확인해 주세요.")
        return null
      }
      const renewed = await verifyWithDatabase(actualComponents)
      if (renewed.status === "unverified" && !window.confirm(
        "일부 제조사 규격이 확인되지 않았습니다. 실제 조립 가능성을 보장하지 않으며 장착 조건을 별도로 확인해야 합니다. 이 견적을 저장하고 계속 진행하시겠습니까?",
      )) return null
      selectedComponents = Object.entries(renewed.canonicalComponents as Record<string, FirebaseComponentData>).reduce((acc, [category, component]) => {
        acc[category] = {
          id: component.id,
          name: component.name,
          price: component.price,
          image: component.image || "/placeholder.svg",
          description: component.description || component.specs || "상세 정보가 없습니다.",
          specs: component.specs || "",
          rank: 1,
        }
        return acc
      }, {} as Record<string, any>)

      clearQuoteProgress(userId)
      const progressKey = getQuoteProgressKey(userId)
      const pcConfigKey = getPcConfigKey(userId)
      const customDataKey = getCustomQuoteDataKey(userId)

      const progressData = {
        selectedComponents,
        currentStep: "vga",
        timestamp: Date.now(),
        source: "recommend",
        purpose,
        budget,
      }

      const quoteData = Object.fromEntries(
        Object.entries(selectedComponents)
          .filter(([_, component]) => component !== null && component !== undefined)
          .map(([category, component]) => [
            category,
            { id: component!.id, name: component!.name, price: component!.price, image: component!.image, category: category, specs: component!.specs || "" },
          ]),
      )

      sessionStorage.setItem(progressKey, JSON.stringify(progressData))
      sessionStorage.setItem(customDataKey, JSON.stringify(quoteData))
      localStorage.setItem(pcConfigKey, JSON.stringify(selectedComponents))

      window.dispatchEvent(
        new CustomEvent("quoteProgressUpdated", {
          detail: { ...progressData, userId },
        }),
      )

      return selectedComponents
    } catch (error) {
      console.error("추천 견적 저장 실패:", error)
      alert(error instanceof Error ? error.message : "최종 검증 실패")
      return null
    } finally {
      setIsLoading(false)
    }
  }

  const handleCreateQuote = async () => {
    const savedComponents = await saveRecommendedQuote()

    if (savedComponents) {
      router.push(`/quote?source=recommend&purpose=${encodeURIComponent(purpose)}&budget=${encodeURIComponent(budget)}&size=${encodeURIComponent(size)}&ramMin=${encodeURIComponent(ramMin)}&ssdMin=${encodeURIComponent(ssdMin)}`)
    } else {
      alert("견적 저장에 실패했습니다. 다시 시도해주세요.")
    }
  }

  const handleRetakeSurvey = () => {
    router.push("/recommend-survey")
  }

  const handleCustomBuild = async () => {
    const savedComponents = await saveRecommendedQuote()

    if (savedComponents) {
      router.push("/custom")
    } else {
      alert("견적 저장에 실패했습니다. 다시 시도해주세요.")
    }
  }

  if (!componentsLoaded || aiSelectionLoading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="relative">
            <div className="animate-spin rounded-full h-32 w-32 border-b-4 border-blue-400 mx-auto mb-6"></div>
            <div className="absolute inset-0 flex items-center justify-center">
              <Sparkles className="w-8 h-8 text-yellow-400 animate-pulse" />
            </div>
          </div>
          <h2 className="text-2xl font-bold text-white mb-2">
            {useAISelection ? "AI가 최적의 부품을 선택하고 있습니다..." : "추천 부품 분석 중..."}
          </h2>
          {useAISelection && (
            <p className="text-blue-300 text-sm">함수 호출 방식으로 부품을 검색하고 호환성을 검증합니다</p>
          )}
          <p className="text-blue-200">Firebase에서 최적의 부품을 찾고 있습니다</p>
          <div className="flex justify-center space-x-1 mt-4">
            <div className="w-2 h-2 bg-blue-400 rounded-full animate-bounce"></div>
            <div className="w-2 h-2 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: "0.1s" }}></div>
            <div className="w-2 h-2 bg-pink-400 rounded-full animate-bounce" style={{ animationDelay: "0.2s" }}></div>
          </div>
        </div>
      </div>
    )
  }

  if (!actualComponents) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 flex items-center justify-center p-6">
        <div className="max-w-lg bg-slate-800 border border-yellow-500/40 rounded-xl p-8 text-center text-white">
          <AlertCircle className="mx-auto mb-4 text-yellow-400" size={44} />
          <h1 className="text-2xl font-bold mb-3">조건에 맞는 완성 견적을 만들지 못했습니다</h1>
          <p className="text-slate-300 mb-4">현재 부품 데이터와 설문 조건으로 검증 가능한 견적을 생성하지 못했습니다.</p>
          {validationError && <p className="text-amber-200 text-sm mb-5 break-words">{validationError}</p>}
          <Button onClick={handleRetakeSurvey}>추천 조건 다시 선택</Button>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900">
      <div className="max-w-6xl mx-auto px-4 py-8">
        {/* 헤더 */}
        <div className="text-center mb-10">
          <div className="flex items-center justify-center mb-6">
            <Sparkles className="w-12 h-12 text-yellow-400 mr-3 animate-pulse" />
            <h1 className="text-4xl font-bold text-white">추천 결과</h1>
          </div>
          <p className="text-blue-200 text-xl">설문 조건과 DB 부품 정보를 바탕으로 구성한 견적입니다</p>
          <div className="inline-block mt-4 px-4 py-2 bg-gradient-to-r from-blue-600 to-purple-600 rounded-full text-white font-semibold">
            {recommendedPC.badge}
          </div>
          {actualComponents && (
            <div className="mt-2 text-sm text-green-400">
              Firebase 실제 부품 데이터 기반 추천
            </div>
          )}
        </div>

        {/* 메인 추천 카드 */}
        <Card className="mb-8 shadow-2xl bg-white/5 backdrop-blur-xl border-white/10">
          <CardHeader>
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center mb-3">
                  <Shield className="w-8 h-8 text-blue-400 mr-3" />
                  <CardTitle className="text-3xl text-white">{recommendedPC.name}</CardTitle>
                </div>
                <p className="text-blue-200 text-lg mb-4">{recommendedPC.description}</p>
              </div>
              <div className="text-right">
                <div className="text-4xl font-bold text-green-400 mb-2">{recommendedPC.totalPrice}</div>
                <div className="inline-block px-3 py-1 bg-green-500/20 text-green-300 text-sm rounded-full border border-green-500/30">
                  {recommendedPC.priceRange}
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-8">
            {/* 검증된 가격·DB·물리 규격 상태만 노출 (근거 없는 100점 평가 제거) */}
            {verification && (
              <div className="rounded-xl border border-blue-400/30 bg-blue-500/10 p-5 space-y-3">
                <h3 className="font-bold text-white text-lg">최종 견적 검증 결과</h3>
                <div className="flex gap-3 flex-wrap text-sm">
                  <span className={verification.status === "pass" ? "text-green-300" : verification.status === "fail" ? "text-red-300" : "text-yellow-300"}>
                    {verification.status === "pass" ? "확인된 규격 검증 통과" : verification.status === "fail" ? "검증 실패" : "일부 규격 확인 필요"}
                  </span>
                  <span className={verification.price.withinBudget === null ? "text-amber-300" : verification.price.withinBudget ? "text-green-300" : "text-red-300"}>
                    {verification.price.withinBudget === null ? "예산 확인 필요" : verification.price.withinBudget ? "예산 충족" : "예산 초과"}: {verification.price.total.toLocaleString()}원
                  </span>
                  <span className="text-blue-200">모델명·가격 DB 일치 {verification.dbChecks.filter(c=>c.match).length}/{verification.dbChecks.length}개</span>
                </div>
                <VerificationNextSteps verification={verification} view="recommend" />
                {verification.unverified.length > 0 && (
                  <details className="text-amber-200 text-xs">
                    <summary className="cursor-pointer">검증기의 세부 판정 원문 보기</summary>
                    <ul className="mt-2 space-y-1 list-disc list-inside">
                      {verification.unverified.map((item,i)=><li key={i}>{item}</li>)}
                    </ul>
                  </details>
                )}
                {verification.errors.map((error,i)=><p key={i} className="text-red-300 text-sm">{error}</p>)}
                {verification.compatibility?.checks && (
                  <p className="text-slate-300 text-sm">공학적 검사 항목: 확인 {summarizeBuildVerification(verification).counts.passed}건 · 미확인 {summarizeBuildVerification(verification).counts.unverified}건 · 충돌 {summarizeBuildVerification(verification).counts.failed}건</p>
                )}
                <p className="text-slate-300 text-xs">{BUILD_ASSEMBLY_NOTICE}</p>
                <button type="button" className="px-3 py-1.5 text-sm rounded border border-blue-300/50 text-blue-200 hover:bg-blue-300/10"
                  onClick={() => {
                    if (!actualComponents) return
                    downloadBuildExperimentRecord(makeBuildExperimentRecord({
                      verification, parts:actualComponents, origin:'recommend-result',
                      scenario:{purpose,budget,size,ramMin,ssdMin},
                    }))
                  }}>
                  논문 실험용 검증 기록 JSON 저장
                </button>
                <p className="text-slate-400 text-xs">가격·모델 ID·사양은 Firestore 기준이며, 규격 정보가 없는 항목은 검증 완료로 표시하지 않습니다.</p>
              </div>
            )}

            {/* 주요 부품 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              <div className="space-y-4">
                <h3 className="font-bold text-xl text-white mb-4 flex items-center">
                  <Cpu className="w-6 h-6 text-blue-400 mr-2" />
                  핵심 부품
                </h3>
                <div className="space-y-3">
                  <div className="flex items-center p-4 bg-gradient-to-r from-blue-500/10 to-blue-600/10 rounded-lg border border-blue-500/20">
                    <Cpu className="w-5 h-5 text-blue-400 mr-3" />
                    <span className="text-gray-300 mr-3 min-w-[80px] font-medium">CPU:</span>
                    <span className="font-semibold text-white text-sm">{recommendedPC.components.cpu}</span>
                  </div>
                  <div className="flex items-center p-4 bg-gradient-to-r from-green-500/10 to-green-600/10 rounded-lg border border-green-500/20">
                    <Monitor className="w-5 h-5 text-green-400 mr-3" />
                    <span className="text-gray-300 mr-3 min-w-[80px] font-medium">GPU:</span>
                    <span className="font-semibold text-white text-sm">{recommendedPC.components.gpu}</span>
                  </div>
                  <div className="flex items-center p-4 bg-gradient-to-r from-purple-500/10 to-purple-600/10 rounded-lg border border-purple-500/20">
                    <Zap className="w-5 h-5 text-purple-400 mr-3" />
                    <span className="text-gray-300 mr-3 min-w-[80px] font-medium">RAM:</span>
                    <span className="font-semibold text-white text-sm">{recommendedPC.components.ram}</span>
                  </div>
                  <div className="flex items-center p-4 bg-gradient-to-r from-orange-500/10 to-orange-600/10 rounded-lg border border-orange-500/20">
                    <HardDrive className="w-5 h-5 text-orange-400 mr-3" />
                    <span className="text-gray-300 mr-3 min-w-[80px] font-medium">저장장치:</span>
                    <span className="font-semibold text-white text-sm">{recommendedPC.components.storage}</span>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <h3 className="font-bold text-xl text-white mb-4 flex items-center">
                  <HardDrive className="w-6 h-6 text-orange-400 mr-2" />
                  기타 부품
                </h3>
                <div className="space-y-3">
                  <div className="flex justify-between items-center p-4 bg-white/5 rounded-lg">
                    <span className="text-gray-300 font-medium">메인보드:</span>
                    <span className="font-semibold text-white text-sm text-right">{recommendedPC.components.motherboard}</span>
                  </div>
                  <div className="flex justify-between items-center p-4 bg-white/5 rounded-lg">
                    <span className="text-gray-300 font-medium">파워:</span>
                    <span className="font-semibold text-white text-sm text-right">{recommendedPC.components.psu}</span>
                  </div>
                  <div className="flex justify-between items-center p-4 bg-white/5 rounded-lg">
                    <span className="text-gray-300 font-medium">케이스:</span>
                    <span className="font-semibold text-white text-sm text-right">{recommendedPC.components.case}</span>
                  </div>
                  <div className="flex justify-between items-center p-4 bg-white/5 rounded-lg">
                    <span className="text-gray-300 font-medium">쿨러:</span>
                    <span className="font-semibold text-white text-sm text-right">{recommendedPC.components.cooler}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 검증 전 AI 단정 문구 제거, 실제 설문 조건만 표시 */}
            <div className="grid grid-cols-1 gap-6">
              <div className="bg-gradient-to-br from-blue-500/10 to-blue-600/10 p-6 rounded-xl border border-blue-500/20">
                <h3 className="font-bold text-lg text-white mb-4 flex items-center">
                  <Target className="w-6 h-6 text-blue-400 mr-2" />
                  귀하의 설문 답변
                </h3>
                <ul className="space-y-3">
                  <li className="flex items-start text-sm text-blue-200">
                    <Star className="w-4 h-4 text-blue-400 mr-2 flex-shrink-0 mt-0.5" />
                    <span><strong>용도:</strong> {getPurposeLabel(purpose)}</span>
                  </li>
                  <li className="flex items-start text-sm text-blue-200">
                    <Star className="w-4 h-4 text-blue-400 mr-2 flex-shrink-0 mt-0.5" />
                    <span><strong>예산:</strong> {getBudgetLabel(budget)}</span>
                  </li>
                  {ramMin && <li className="text-blue-200 text-sm">최소 RAM: {ramMin}GB</li>}
                  {ssdMin && <li className="text-blue-200 text-sm">최소 SSD: {Number(ssdMin) >= 1024 ? `${Number(ssdMin)/1024}TB` : `${ssdMin}GB`}</li>}
                  {brand && (
                    <li className="flex items-start text-sm text-blue-200">
                      <Star className="w-4 h-4 text-blue-400 mr-2 flex-shrink-0 mt-0.5" />
                      <span><strong>브랜드:</strong> {getBrandLabel(brand)}</span>
                    </li>
                  )}
                  {design && (
                    <li className="flex items-start text-sm text-blue-200">
                      <Star className="w-4 h-4 text-blue-400 mr-2 flex-shrink-0 mt-0.5" />
                      <span><strong>디자인:</strong> {getDesignLabel(design)}</span>
                    </li>
                  )}
                  {performance && (
                    <li className="flex items-start text-sm text-blue-200">
                      <Star className="w-4 h-4 text-blue-400 mr-2 flex-shrink-0 mt-0.5" />
                      <span><strong>성능 우선:</strong> {getPerformanceLabel(performance)}</span>
                    </li>
                  )}
                  {size && (
                    <li className="flex items-start text-sm text-blue-200">
                      <Star className="w-4 h-4 text-blue-400 mr-2 flex-shrink-0 mt-0.5" />
                      <span><strong>크기:</strong> {getSizeLabel(size)}</span>
                    </li>
                  )}
                </ul>
              </div>
            </div>

            {/* AI 전문가 분석 섹션 */}
            <div className="p-6 bg-gradient-to-br from-purple-500/10 to-indigo-600/10 rounded-xl border border-purple-500/20">
              <h3 className="font-bold text-xl text-white mb-4 flex items-center">
                <Sparkles className="w-6 h-6 text-purple-400 mr-2" />
                AI 전문가 분석
                <span className="ml-2 text-xs bg-purple-500/30 px-2 py-1 rounded-full text-purple-200">
                  함수 호출 + 벤치마크 기반
                </span>
              </h3>

              {aiLoading ? (
                <div className="flex items-center justify-center py-8">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-purple-400 mr-3"></div>
                  <span className="text-purple-200">AI가 부품을 분석하고 있습니다...</span>
                </div>
              ) : aiError ? (
                <div className="text-center py-6">
                  <AlertCircle className="w-8 h-8 text-orange-400 mx-auto mb-2" />
                  <p className="text-orange-200">{aiError}</p>
                  <Button
                    onClick={() => actualComponents && requestAIAnalysis(actualComponents)}
                    className="mt-3 bg-purple-600 hover:bg-purple-700"
                    size="sm"
                  >
                    다시 시도
                  </Button>
                </div>
              ) : aiAnalysis ? (
                <div className="space-y-6">
                  {/* 호환성 체크 결과 */}
                  {compatibilityResult && (
                    <div className={`p-5 rounded-xl border-2 ${verification?.status === "fail"
                        ? "bg-gradient-to-br from-red-500/10 to-red-600/10 border-red-400/40"
                        : verification?.status === "unverified"
                          ? "bg-gradient-to-br from-amber-500/10 to-amber-600/10 border-amber-400/40"
                          : "bg-gradient-to-br from-green-500/10 to-green-600/10 border-green-400/40"
                      }`}>
                      <div className="flex items-center justify-between mb-4">
                        <h4 className={`font-bold text-lg flex items-center ${verification?.status === "fail" ? "text-red-300" : verification?.status === "unverified" ? "text-yellow-300" : "text-green-300"
                          }`}>
                          {verification?.status !== "fail" ? (
                            <><CheckCircle className="w-6 h-6 mr-2" /> {verification?.status === "pass" ? "검사한 규격에서 충돌 미발견" : "추천 조합 유지 · 구매 전 확인할 규격 있음"}</>
                          ) : (
                            <><AlertCircle className="w-6 h-6 mr-2" /> 호환성 문제 발견</>
                          )}
                        </h4>

                      </div>

                      {/* 치명적 문제 */}
                      {compatibilityResult.issues.length > 0 && (
                        <div className="space-y-3 mb-4">
                          {compatibilityResult.issues.map((issue) => (
                            <div key={issue.id} className="bg-red-500/20 border border-red-400/50 rounded-lg p-4">
                              <div className="flex items-start gap-3">
                                <AlertCircle className="w-5 h-5 text-red-300 flex-shrink-0 mt-0.5" />
                                <div className="flex-1">
                                  <div className="font-bold text-red-200 mb-1">{issue.title}</div>
                                  {distinctIssueDescription(issue.title, issue.description) && (
                                    <div className="text-sm text-red-100 mb-2">{issue.description}</div>
                                  )}
                                  <div className="text-xs text-red-300">
                                    영향: {issue.affected.join(", ")}
                                  </div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* 경고 */}
                      {compatibilityResult.warnings.length > 0 && (
                        <div className="space-y-2 mb-4">
                          {compatibilityResult.warnings.map((warning) => (
                            <div key={warning.id} className="bg-orange-500/20 border border-orange-400/50 rounded-lg p-3">
                              <div className="flex items-start gap-3">
                                <AlertCircle className="w-4 h-4 text-orange-300 flex-shrink-0 mt-0.5" />
                                <div className="flex-1">
                                  <div className="font-semibold text-orange-200 text-sm mb-1">{warning.title}</div>
                                  {distinctIssueDescription(warning.title, warning.description) && (
                                    <div className="text-xs text-orange-100">{warning.description}</div>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* 정보 */}
                      {(compatibilityResult.info ?? []).length > 0 && (
                        <div className="space-y-2">
                          {(compatibilityResult.info ?? []).map((info) => (
                            <div key={info.id} className="bg-blue-500/20 border border-blue-400/50 rounded-lg p-3">
                              <div className="flex items-start gap-3">
                                <Info className="w-4 h-4 text-blue-300 flex-shrink-0 mt-0.5" />
                                <div className="flex-1">
                                  <div className="font-semibold text-blue-200 text-sm mb-1">{info.title}</div>
                                  {distinctIssueDescription(info.title, info.description) && (
                                    <div className="text-xs text-blue-100">{info.description}</div>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}

                      {verification?.status === "pass" && compatibilityResult.warnings.length === 0 && (
                        <p className="text-green-200 text-sm">
                          확인된 조건에서 치명적인 충돌이 없습니다. 미확인 규격은 별도 확인이 필요합니다.
                        </p>
                      )}
                    </div>
                  )}

                  {/* AI 종합 요약 */}
                  <div className="bg-white/5 p-4 rounded-lg">
                    <h4 className="font-semibold text-white mb-2 flex items-center">
                      <Award className="w-5 h-5 text-yellow-400 mr-2" />
                      AI 구성 설명
                    </h4>
                    <p className="text-gray-300 text-sm leading-relaxed whitespace-pre-wrap">
                      {aiAnalysis.summary}
                    </p>
                  </div>

                  {/* 부품별 분석 (CPU, GPU, SSD, Memory만) */}
                  {aiAnalysis.componentAnalysis && aiAnalysis.componentAnalysis.length > 0 && (
                    <div>
                      <h4 className="font-semibold text-white mb-3 flex items-center">
                        <Cpu className="w-5 h-5 text-blue-400 mr-2" />
                        부품별 선택 이유
                      </h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {aiAnalysis.componentAnalysis
                          .filter(comp => ["cpu", "vga", "gpu", "ssd", "memory", "ram", "storage", "mb", "power", "case", "cooler"].includes(comp.category.toLowerCase()))
                          .map((comp, index) => (
                            <div key={index} className="bg-white/5 p-3 rounded-lg">
                              <div className="flex items-center justify-between mb-1">
                                <span className="text-purple-300 font-medium text-sm">
                                  {comp.category.toUpperCase()}
                                </span>
                                {comp.benchmarkScore && comp.benchmarkScore !== "N/A" && (
                                  <span className="text-xs bg-green-500/20 text-green-300 px-2 py-0.5 rounded">
                                    {comp.benchmarkScore}
                                  </span>
                                )}
                              </div>
                              <p className="text-white text-sm font-semibold">{comp.name}</p>
                              <p className="text-gray-400 text-xs mt-1">{comp.reasoning}</p>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}

                  {/* 호환성 플로우 다이어그램 - 화살표로 연결 */}
                  <div className="bg-white/5 p-6 rounded-xl border border-white/10">
                    <CompatibilityFlowDiagram
                      cpuSocket={actualComponents?.cpu ? getCpuSocket(actualComponents.cpu.name) : "Unknown"}
                      mbSocket={actualComponents?.mb ? getMbSocket(actualComponents.mb.name, actualComponents.mb.specs, actualComponents.mb.description) : "Unknown"}
                      cpuName={actualComponents?.cpu?.name}
                      mbName={actualComponents?.mb?.name}
                    />
                  </div>

                  {/* 전력 및 쿨러 */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">

                    {/* 권장 파워 */}
                    <div className="bg-white/5 p-4 rounded-lg border border-yellow-500/30">
                      <h4 className="font-semibold text-white mb-2 flex items-center">
                        <Zap className="w-5 h-5 text-yellow-400 mr-2" />
                        권장 파워 (DB 기반 추정)
                      </h4>
                      {aiAnalysis.powerRecommendation ? (
                        <div>
                          <p className="text-yellow-300 text-lg font-bold">
                            {aiAnalysis.powerRecommendation.recommendedPsu == null ? "미확인" : `${aiAnalysis.powerRecommendation.recommendedPsu}W`}
                          </p>
                          <p className="text-gray-400 text-xs mt-1">
                            {aiAnalysis.powerRecommendation.calculation}
                          </p>
                          {aiAnalysis.powerRecommendation.cpu && <p className="text-gray-400 text-xs mt-1">CPU: {aiAnalysis.powerRecommendation.cpu.meaning} ({aiAnalysis.powerRecommendation.cpu.source})</p>}
                          {aiAnalysis.powerRecommendation.gpu && <p className="text-gray-400 text-xs mt-1">GPU: {aiAnalysis.powerRecommendation.gpu.meaning} ({aiAnalysis.powerRecommendation.gpu.source})</p>}
                          {aiAnalysis.powerRecommendation.issues?.map((issue,i)=><p key={i} className="text-gray-400 text-xs mt-1">{issue}</p>)}
                          <p className="text-gray-400 text-xs mt-1">DB 규격과 확인 가능한 참고값 기반 추정이며 시스템 전체 최대 전력 검증 결과가 아닙니다.</p>
                        </div>
                      ) : (
                        <p className="text-yellow-300 text-sm">전력 정보 없음</p>
                      )}
                    </div>

                    {/* 쿨러 추천 */}
                    <div className="bg-white/5 p-4 rounded-lg border border-blue-500/30">
                      <h4 className="font-semibold text-white mb-2 flex items-center">
                        <TrendingUp className="w-5 h-5 text-blue-400 mr-2" />
                        쿨러 추천
                      </h4>
                      {aiAnalysis.coolerRecommendation ? (
                        <div>
                          <p className="text-blue-300 text-sm font-bold">
                            {aiAnalysis.coolerRecommendation.type}
                          </p>
                          <p className="text-gray-400 text-xs mt-1">
                            {aiAnalysis.coolerRecommendation.reason}
                          </p>
                        </div>
                      ) : (
                        <p className="text-blue-300 text-sm">쿨러 정보 없음</p>
                      )}
                    </div>
                  </div>

                  {/* 종합 조언 */}
                  {aiAnalysis.advice && (
                    <div className="bg-gradient-to-r from-indigo-500/10 to-purple-500/10 p-4 rounded-lg border border-indigo-500/20">
                      <h4 className="font-semibold text-white mb-2 flex items-center">
                        <Lightbulb className="w-5 h-5 text-indigo-400 mr-2" />
                        전문가 조언
                      </h4>
                      <p className="text-indigo-200 text-sm">{aiAnalysis.advice}</p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-6 text-gray-400">
                  <p>AI 분석을 불러오는 중...</p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* 액션 버튼 */}
        <div className="flex flex-col sm:flex-row gap-4 justify-center mb-8">
          <Button
            onClick={handleCreateQuote}
            disabled={isLoading}
            size="lg"
            className="bg-gradient-to-r from-green-600 to-green-500 hover:from-green-700 hover:to-green-600 text-white font-bold px-8 py-4 shadow-lg transform hover:scale-105 transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
          >
            {isLoading ? (
              <>
                <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div>
                견적 준비 중...
              </>
            ) : (
              <>
                <CheckCircle className="w-5 h-5 mr-2" />
                이 구성으로 견적서 만들기
                <ArrowRight className="w-5 h-5 ml-2" />
              </>
            )}
          </Button>

          <Button
            onClick={handleCustomBuild}
            disabled={isLoading}
            size="lg"
            variant="outline"
            className="bg-transparent border-blue-400/50 text-blue-300 hover:bg-blue-600/30 px-8 py-4 transform hover:scale-105 transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
          >
            {isLoading ? (
              <>
                <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-300 mr-2"></div>
                견적 준비 중...
              </>
            ) : (
              <>
                <Cpu className="w-5 h-5 mr-2" />
                직접 부품 선택하기
              </>
            )}
          </Button>

          <Button
            onClick={handleRetakeSurvey}
            disabled={isLoading}
            size="lg"
            variant="outline"
            className="bg-transparent border-white/20 text-white hover:bg-white/10 px-8 py-4 transform hover:scale-105 transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
          >
            <Lightbulb className="w-5 h-5 mr-2" />
            다시 설문하기
          </Button>

        </div>

        {/* 추가 정보 */}
        <div className="text-center">
          <div className="bg-gradient-to-r from-white/5 to-white/10 backdrop-blur-sm rounded-xl p-6 border border-white/10">
            <div className="flex items-center justify-center mb-4">
              <Sparkles className="w-6 h-6 text-yellow-400 mr-2" />
              <h3 className="text-xl font-bold text-white">참고사항</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
              <div className="flex items-center justify-center p-3 bg-blue-500/10 rounded-lg">
                <DollarSign className="w-4 h-4 text-blue-400 mr-2" />
                <span className="text-blue-200">가격은 시장 상황에 따라 변동</span>
              </div>
              <div className="flex items-center justify-center p-3 bg-purple-500/10 rounded-lg">
                <Cpu className="w-4 h-4 text-purple-400 mr-2" />
                <span className="text-purple-200">부품DB에서 세부 조정 가능</span>
              </div>
              <div className="flex items-center justify-center p-3 bg-green-500/10 rounded-lg">
                <Target className="w-4 h-4 text-green-400 mr-2" />
                <span className="text-green-200">Firebase 실제 부품 데이터 기반</span>
              </div>
            </div>
          </div>
        </div>
      </div>

    </div>
  )
}

export default function RecommendResult() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 flex items-center justify-center">
          <div className="text-center">
            <div className="relative">
              <div className="animate-spin rounded-full h-32 w-32 border-b-4 border-blue-400 mx-auto mb-6"></div>
              <div className="absolute inset-0 flex items-center justify-center">
                <Sparkles className="w-8 h-8 text-yellow-400 animate-pulse" />
              </div>
            </div>
            <h2 className="text-2xl font-bold text-white mb-2">추천 결과 분석 중...</h2>
            <p className="text-blue-200">최적의 PC 구성을 찾고 있습니다</p>
            <div className="flex justify-center space-x-1 mt-4">
              <div className="w-2 h-2 bg-blue-400 rounded-full animate-bounce"></div>
              <div className="w-2 h-2 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: "0.1s" }}></div>
              <div className="w-2 h-2 bg-pink-400 rounded-full animate-bounce" style={{ animationDelay: "0.2s" }}></div>
            </div>
          </div>
        </div>
      }
    >
      <RecommendResultContent />
    </Suspense>
  )
}
