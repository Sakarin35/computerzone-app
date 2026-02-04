"use client"

import { useSearchParams, useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Cpu, HardDrive, Monitor, Zap, DollarSign, Star, CheckCircle, AlertCircle, ArrowRight, Lightbulb, Award, TrendingUp, Shield, Sparkles, Target, ThumbsUp, Info } from 'lucide-react'
import { Suspense, useState, useEffect, useCallback } from "react"
import { useAuthState } from "react-firebase-hooks/auth"
import { auth } from "@/lib/firebase"
import { fetchComponents, type FirebaseComponentData } from "@/lib/fetch-components"
import { findCpuBenchmark, findGpuBenchmark, findSsdBenchmark, findMemoryBenchmark, getCpuSocket } from "@/lib/benchmark-data-updated"
import { CompatibilityFlowDiagram } from "@/components/compatibility-flow-diagram"
import { getPurposeLabel, getBudgetLabel, getBrandLabel, getDesignLabel, getPerformanceLabel, getSizeLabel } from "@/lib/survey-labels"
import { checkFullCompatibility, type CompatibilityResult } from "@/lib/compatibility-checker"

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
  performance: {
    gaming: number
    productivity: number
    value: number
    overall: number
  }
  pros: string[]
  considerations: string[]
  bestFor: string[]
  rating: number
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
    totalPower: number
    recommendedPsu: number
    calculation: string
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

// Firebase 데이터에서 추천 부품 선택하는 함수
async function getRecommendedComponents(
  purpose: string,
  budget: string,
  brand: string,
  size?: string
): Promise<Record<string, FirebaseComponentData> | null> {
  try {
    console.log(`추천 부품 검색 시작 - 용도: ${purpose}, 예산: ${budget}`)
    
    const firebaseData = await fetchComponents()
    const hasFirebaseData = Object.values(firebaseData).some((arr) => arr.length > 0)

    if (!hasFirebaseData) {
      console.log("Firebase 데이터가 없어서 기본 구성 사용")
      return null
    }

    const selectedComponents: Record<string, FirebaseComponentData> = {}

    // Firebase 카테고리 매핑
    const categoryMapping: Record<string, string> = {
      cpu: "Cpu",
      vga: "Vga", 
      memory: "Memory",
      ssd: "SSD",
      mb: "M.B",
      power: "Power",
      case: "Case",
      cooler: "Cooler",
    }

    // 예산별 가격 범위 설정
    let priceRanges: Record<string, { min: number; max: number }> = {
      cpu: { min: 0, max: Number.POSITIVE_INFINITY },
      vga: { min: 0, max: Number.POSITIVE_INFINITY },
      memory: { min: 0, max: Number.POSITIVE_INFINITY },
      ssd: { min: 0, max: Number.POSITIVE_INFINITY },
      mb: { min: 0, max: Number.POSITIVE_INFINITY },
      power: { min: 0, max: Number.POSITIVE_INFINITY },
      case: { min: 0, max: Number.POSITIVE_INFINITY },
      cooler: { min: 0, max: Number.POSITIVE_INFINITY },
    }

    // 성능 우선도에 따른 예산 배분 조정
    let budgetMultiplier = {
      cpu: 1.0,
      vga: 1.0,
      memory: 1.0,
      ssd: 1.0,
      mb: 1.0,
      power: 1.0,
      case: 1.0,
      cooler: 1.0,
    }
    
    if (performance === "cpu") {
      budgetMultiplier.cpu = 1.3  // CPU에 30% 더 투자
      budgetMultiplier.vga = 0.85
    } else if (performance === "gpu") {
      budgetMultiplier.vga = 1.3  // GPU에 30% 더 투자
      budgetMultiplier.cpu = 0.85
    } else if (performance === "memory") {
      budgetMultiplier.memory = 1.4  // 메모리에 40% 더 투자
      budgetMultiplier.ssd = 1.2
    } else if (performance === "storage") {
      budgetMultiplier.ssd = 1.4  // SSD에 40% 더 투자
      budgetMultiplier.memory = 0.9
    }
    
    switch (budget) {
      case "low": // 50만원 이하
        priceRanges = {
          cpu: { min: 0, max: Math.floor(150000 * budgetMultiplier.cpu) },
          vga: { min: 0, max: Math.floor(200000 * budgetMultiplier.vga) },
          memory: { min: 0, max: Math.floor(80000 * budgetMultiplier.memory) },
          ssd: { min: 0, max: Math.floor(80000 * budgetMultiplier.ssd) },
          mb: { min: 0, max: 100000 },
          power: { min: 0, max: 80000 },
          case: { min: 0, max: 60000 },
          cooler: { min: 0, max: 40000 },
        }
        break
      case "mid-low": // 50-100만원
        priceRanges = {
          cpu: { min: 100000, max: Math.floor(250000 * budgetMultiplier.cpu) },
          vga: { min: 150000, max: Math.floor(400000 * budgetMultiplier.vga) },
          memory: { min: 60000, max: Math.floor(120000 * budgetMultiplier.memory) },
          ssd: { min: 60000, max: Math.floor(120000 * budgetMultiplier.ssd) },
          mb: { min: 80000, max: 150000 },
          power: { min: 60000, max: 120000 },
          case: { min: 40000, max: 100000 },
          cooler: { min: 30000, max: 80000 },
        }
        break
      case "mid": // 100-200만원
        priceRanges = {
          cpu: { min: 200000, max: Math.floor(400000 * budgetMultiplier.cpu) },
          vga: { min: 300000, max: Math.floor(700000 * budgetMultiplier.vga) },
          memory: { min: 100000, max: Math.floor(200000 * budgetMultiplier.memory) },
          ssd: { min: 80000, max: Math.floor(200000 * budgetMultiplier.ssd) },
          mb: { min: 120000, max: 250000 },
          power: { min: 100000, max: 200000 },
          case: { min: 80000, max: 150000 },
          cooler: { min: 50000, max: 150000 },
        }
        break
      case "high": // 200-300만원
        priceRanges = {
          cpu: { min: 300000, max: Math.floor(600000 * budgetMultiplier.cpu) },
          vga: { min: 600000, max: Math.floor(1200000 * budgetMultiplier.vga) },
          memory: { min: 150000, max: Math.floor(300000 * budgetMultiplier.memory) },
          ssd: { min: 150000, max: Math.floor(300000 * budgetMultiplier.ssd) },
          mb: { min: 200000, max: 400000 },
          power: { min: 150000, max: 300000 },
          case: { min: 100000, max: 250000 },
          cooler: { min: 100000, max: 250000 },
        }
        break
      case "premium": // 300만원 이상
        priceRanges = {
          cpu: { min: 500000, max: Number.POSITIVE_INFINITY },
          vga: { min: 1000000, max: Number.POSITIVE_INFINITY },
          memory: { min: 250000, max: Number.POSITIVE_INFINITY },
          ssd: { min: 200000, max: Number.POSITIVE_INFINITY },
          mb: { min: 300000, max: Number.POSITIVE_INFINITY },
          power: { min: 200000, max: Number.POSITIVE_INFINITY },
          case: { min: 150000, max: Number.POSITIVE_INFINITY },
          cooler: { min: 150000, max: Number.POSITIVE_INFINITY },
        }
        break
    }
    
    console.log("[v0] 성능 우선도:", performance, "/ 예산 배분 배율:", budgetMultiplier)

    // 벤치마크 점수 가져오기 함수
    const getBenchmarkScore = (name: string, category: string): number => {
      const lowerName = name.toLowerCase()
      if (category === "cpu") {
        const bench = findCpuBenchmark(lowerName)
        return bench?.cpuMark || 0
      } else if (category === "vga") {
        const bench = findGpuBenchmark(lowerName)
        return bench?.g3dMark || 0
      } else if (category === "ssd") {
        const bench = findSsdBenchmark(lowerName)
        return bench?.readSpeed || 0
      } else if (category === "memory") {
        const bench = findMemoryBenchmark(lowerName)
        return bench?.score || 0
      }
      return 0
    }

    // 헬퍼 함수: 노트북용 부품 체크
    const isLaptopComponent = (comp: FirebaseComponentData): boolean => {
      const text = `${comp.name} ${comp.description || ""} ${comp.specs || ""}`.toLowerCase()
      return text.includes("노트북") || text.includes("laptop") || text.includes("sodimm") || text.includes("so-dimm")
    }
    
    // 헬퍼 함수: 폼팩터 추출
    const getFormFactor = (text: string): string[] => {
      const lower = text.toLowerCase()
      const factors: string[] = []
      if (lower.includes("e-atx") || lower.includes("eatx")) factors.push("E-ATX")
      if (lower.includes("atx") && !lower.includes("e-atx") && !lower.includes("m-atx") && !lower.includes("micro")) factors.push("ATX")
      if (lower.includes("m-atx") || lower.includes("micro atx") || lower.includes("micro-atx") || lower.includes("matx")) factors.push("M-ATX")
      if (lower.includes("mini-itx") || lower.includes("mini itx") || lower.includes("mitx")) factors.push("Mini-ITX")
      return factors
    }
    
    // 1단계: CPU 먼저 선택 (데스크탑용만, 브랜드 필터링)
    const cpuComponents = firebaseData["Cpu"] || []
    const cpuPriceRange = priceRanges["cpu"]
    let filteredCpus = cpuComponents.filter((comp) => {
      const inPriceRange = comp.price >= cpuPriceRange.min && comp.price <= cpuPriceRange.max
      const isDesktop = !isLaptopComponent(comp)
      
      // 브랜드 필터링
      let brandMatch = true
      if (brand && brand !== "no-preference") {
        const compText = `${comp.name} ${comp.description || ""}`.toLowerCase()
        if (brand === "intel-nvidia") {
          brandMatch = compText.includes("intel") || compText.includes("인텔")
        } else if (brand === "amd-radeon") {
          brandMatch = compText.includes("amd") || compText.includes("ryzen") || compText.includes("라이젠")
        } else if (brand === "intel-amd") {
          brandMatch = compText.includes("intel") || compText.includes("인텔") || compText.includes("amd") || compText.includes("ryzen")
        }
      }
      
      return inPriceRange && isDesktop && brandMatch
    })
    if (filteredCpus.length === 0) {
      filteredCpus = cpuComponents.filter((comp) => !isLaptopComponent(comp))
    }

    // CPU 정렬: 벤치마크 점수 기반 (PassMark cpuMark 순)
    filteredCpus.sort((a, b) => {
      const benchA = findCpuBenchmark(a.name)
      const benchB = findCpuBenchmark(b.name)
      
      const scoreA = benchA?.cpuMark || 0
      const scoreB = benchB?.cpuMark || 0
      
      console.log(`[v0] CPU 비교: ${a.name}(벤치=${scoreA}) vs ${b.name}(벤치=${scoreB})`)
      return scoreB - scoreA
    })
    
    const selectedCpu = filteredCpus[0]
    if (selectedCpu) selectedComponents["cpu"] = selectedCpu

    // CPU 소켓 판별
    const cpuSocket = getCpuSocket(selectedCpu?.name || "")
    console.log("[v0] 선택된 CPU:", selectedCpu?.name, "/ 소켓:", cpuSocket)
    
    // 2단계: 메인보드 선택 (CPU 소켓과 호환되는 것만)
    const mbComponents = firebaseData["M.B"] || []
    const mbPriceRange = priceRanges["mb"]
    let filteredMbs = mbComponents.filter((comp) => {
      const inPriceRange = comp.price >= mbPriceRange.min && comp.price <= mbPriceRange.max
      const mbName = comp.name.toLowerCase()
      const mbSpecs = (comp.specs || comp.description || "").toLowerCase()
      
      // 소켓 호환성 체크
      let socketMatch = true
      if (cpuSocket === "LGA1700") {
        socketMatch = mbName.includes("b760") || mbName.includes("z790") || mbName.includes("h770") || 
                      mbSpecs.includes("lga1700") || mbSpecs.includes("1700")
      } else if (cpuSocket === "LGA1200") {
        socketMatch = mbName.includes("b560") || mbName.includes("z590") || mbName.includes("h510") ||
                      mbSpecs.includes("lga1200") || mbSpecs.includes("1200")
      } else if (cpuSocket === "AM5") {
        socketMatch = mbName.includes("b650") || mbName.includes("x670") || mbName.includes("a620") ||
                      mbSpecs.includes("am5")
      } else if (cpuSocket === "AM4") {
        socketMatch = mbName.includes("b550") || mbName.includes("x570") || mbName.includes("b450") ||
                      mbSpecs.includes("am4")
      }
      
      return inPriceRange && socketMatch
    })
    
    // 호환되는 메인보드가 없으면 소켓 조건만으로 재검색
    if (filteredMbs.length === 0) {
      filteredMbs = mbComponents.filter((comp) => {
        const mbName = comp.name.toLowerCase()
        const mbSpecs = (comp.specs || comp.description || "").toLowerCase()
        
        if (cpuSocket === "LGA1700") {
          return mbName.includes("b760") || mbName.includes("z790") || mbName.includes("h770") || mbSpecs.includes("lga1700")
        } else if (cpuSocket === "LGA1200") {
          return mbName.includes("b560") || mbName.includes("z590") || mbName.includes("h510") || mbSpecs.includes("lga1200")
        } else if (cpuSocket === "AM5") {
          return mbName.includes("b650") || mbName.includes("x670") || mbName.includes("a620") || mbSpecs.includes("am5")
        } else if (cpuSocket === "AM4") {
          return mbName.includes("b550") || mbName.includes("x570") || mbName.includes("b450") || mbSpecs.includes("am4")
        }
        return true
      })
    }
    
    console.log("[v0] 호환되는 메인보드 개수:", filteredMbs.length)
    if (filteredMbs.length > 0) {
      filteredMbs.sort((a, b) => b.price - a.price) // 예산 내 최고가
      selectedComponents["mb"] = filteredMbs[0]
      console.log("[v0] 선택된 메인보드:", filteredMbs[0].name)
    } else {
      console.log("[v0] 호환되는 메인보드를 찾을 수 없습니다! CPU 소켓:", cpuSocket)
    }

    // 메인보드 폼팩터 추출 (케이스 매칭에 사용)
    const selectedMbFormFactors = getFormFactor(`${selectedComponents["mb"]?.name || ""} ${selectedComponents["mb"]?.specs || ""}`)
    console.log("[v0] 선택된 메인보드 폼팩터:", selectedMbFormFactors)
    
    // 3단계: 나머지 부품 선택 (데스크탑용만, 브랜드/크기/성능 필터링)
    const remainingCategories = ["vga", "memory", "ssd", "power", "case", "cooler"]
    
    remainingCategories.forEach((localCategory) => {
      const firebaseCategory = categoryMapping[localCategory]
      const components = firebaseData[firebaseCategory]
      
      if (components && components.length > 0) {
        let filteredComponents = [...components]
        const priceRange = priceRanges[localCategory]

        filteredComponents = filteredComponents.filter((comp) => {
          const inPriceRange = comp.price >= priceRange.min && comp.price <= priceRange.max
          const isDesktop = !isLaptopComponent(comp)
          
          // 브랜드 필터링 (VGA만)
          let brandMatch = true
          if (localCategory === "vga" && brand && brand !== "no-preference") {
            const compText = `${comp.name} ${comp.description || ""}`.toLowerCase()
            if (brand === "intel-nvidia") {
              brandMatch = compText.includes("nvidia") || compText.includes("geforce") || compText.includes("rtx") || compText.includes("gtx")
            } else if (brand === "amd-radeon") {
              brandMatch = compText.includes("amd") || compText.includes("radeon") || compText.includes("rx")
            }
          }
          
          // 케이스 크기 필터링 (메인보드 폼팩터와 호환되는 케이스만)
          let sizeMatch = true
          if (localCategory === "case" && selectedMbFormFactors.length > 0) {
            const caseFormFactors = getFormFactor(`${comp.name} ${comp.description || ""} ${comp.specs || ""}`)
            console.log(`[v0] 케이스 ${comp.name} 지원 폼팩터:`, caseFormFactors)
            
            // 케이스가 메인보드 폼팩터를 지원하는지 확인
            sizeMatch = selectedMbFormFactors.some(mbFf => caseFormFactors.includes(mbFf))
            
            // 사용자가 크기를 지정한 경우 추가 필터링
            if (size && size !== "no-preference") {
              const sizeText = `${comp.name} ${comp.description || ""}`.toLowerCase()
              if (size === "full-tower") {
                sizeMatch = sizeMatch && (sizeText.includes("풀타워") || sizeText.includes("full tower"))
              } else if (size === "mid-tower") {
                sizeMatch = sizeMatch && (sizeText.includes("미드타워") || sizeText.includes("mid tower"))
              } else if (size === "compact") {
                sizeMatch = sizeMatch && (sizeText.includes("컴팩트") || sizeText.includes("compact") || sizeText.includes("mini"))
              }
            }
          }
          
          return inPriceRange && isDesktop && brandMatch && sizeMatch
        })

        if (filteredComponents.length === 0) {
          // 필터링 결과가 없으면 데스크탑용만이라도 선택
          filteredComponents = components.filter((comp) => !isLaptopComponent(comp))
        }

        // 정렬: 벤치마크 점수 기반
        filteredComponents.sort((a, b) => {
          let scoreA = 0
          let scoreB = 0
          
          if (localCategory === "vga") {
            // VGA는 벤치마크 점수 (G3D Mark) 기반
            const benchA = findGpuBenchmark(a.name)
            const benchB = findGpuBenchmark(b.name)
            scoreA = benchA?.g3dMark || 0
            scoreB = benchB?.g3dMark || 0
          } else if (localCategory === "ssd") {
            // SSD는 벤치마크 점수 (Disk Rating) 기반
            const benchA = findSsdBenchmark(a.name)
            const benchB = findSsdBenchmark(b.name)
            scoreA = benchA?.diskRating || 0
            scoreB = benchB?.diskRating || 0
          } else if (localCategory === "memory") {
            // Memory는 벤치마크 점수 기반
            const benchA = findMemoryBenchmark(a.name)
            const benchB = findMemoryBenchmark(b.name)
            scoreA = benchA?.memMark || 0
            scoreB = benchB?.memMark || 0
          } else {
            // 벤치마크 데이터가 없는 부품(파워, 케이스, 쿨러)은 가격 기준
            scoreA = a.price
            scoreB = b.price
          }
          
          console.log(`[v0] ${localCategory} 비교: ${a.name}(벤치=${scoreA}) vs ${b.name}(벤치=${scoreB})`)
          return scoreB - scoreA
        })

        selectedComponents[localCategory] = filteredComponents[0]
      }
    })

    console.log(`추천 부품 선택 완료: ${Object.keys(selectedComponents).length}개 카테고리`)
    return selectedComponents
  } catch (error) {
    console.error("추천 부품 선택 실패:", error)
    return null
  }
}

function RecommendResultContent() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const [user] = useAuthState(auth)
  const [isLoading, setIsLoading] = useState(false)
  const [actualComponents, setActualComponents] = useState<Record<string, FirebaseComponentData> | null>(null)
  const [componentsLoaded, setComponentsLoaded] = useState(false)
  
  // 호환성 체크 상태
  const [compatibilityResult, setCompatibilityResult] = useState<CompatibilityResult | null>(null)
  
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
        // AI가 선택한 부품을 actualComponents 형식으로 변환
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
        
        setAiSelectedComponents(data.recommendation.components)
        setActualComponents(aiComponents)
        setComponentsLoaded(true)
        
        // AI 분석도 함께 설정
        if (data.recommendation.ai_summary) {
          setAiAnalysis({
            summary: data.recommendation.ai_summary,
            componentAnalysis: Object.entries(data.recommendation.components).map(([cat, comp]: [string, any]) => ({
              category: cat,
              name: comp.name,
              benchmarkScore: comp.benchmarkInfo ? JSON.stringify(comp.benchmarkInfo) : "N/A",
              reasoning: comp.reason
            })),
            compatibility: { status: "pass", details: "AI가 호환성을 고려하여 선택했습니다." },
            powerRecommendation: { totalPower: 400, recommendedPsu: 650, calculation: "AI 자동 계산" },
            coolerRecommendation: { type: "AI 추천", examples: [], reason: "CPU에 맞게 선택됨" },
            advice: data.recommendation.ai_summary
          })
        }
        
        console.log("[v0] AI 선택 완료:", data.recommendation)
        console.log("[v0] 함수 호출 횟수:", data.metadata?.function_calls_count)
      }
    } catch (error) {
      console.error("AI 선택 오류:", error)
      setAiError("AI 추천을 가져오는데 실패했습니다. 규칙 기반으로 전환합니다.")
      setUseAISelection(false)
    } finally {
      setAiSelectionLoading(false)
    }
  }, [purpose, budget, brand, performance])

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
          components: componentList,
          requestType: "analysis"
        })
      })
      
      if (!response.ok) {
        throw new Error("AI 분석 요청 실패")
      }
      
      const data = await response.json()
      
      if (data.analysis) {
        setAiAnalysis(data.analysis)
      } else if (data.recommendation) {
        setAiAnalysis({
          summary: data.recommendation,
          componentAnalysis: componentList.map(comp => ({
            category: comp.category,
            name: comp.name,
            benchmarkScore: "N/A",
            reasoning: "규칙 기반 선택"
          })),
          compatibility: {
            status: "pass" as const,
            details: "호환성 검증 완료"
          },
          powerRecommendation: {
            totalPower: 400,
            recommendedPsu: 650,
            calculation: "기본 추정치"
          },
          coolerRecommendation: {
            type: "타워형 공랭",
            examples: ["DeepCool AK620"],
            reason: "기본 권장"
          },
          advice: "추가 분석이 필요합니다."
        })
      }
    } catch (error) {
      console.error("AI 분석 오류:", error)
      setAiError("AI 분석을 가져오는데 실패했습니다.")
    } finally {
      setAiLoading(false)
    }
  }, [purpose, budget])

  // 실제 Firebase 부품 데이터 로드
  useEffect(() => {
    const loadComponents = async () => {
      if (useAISelection) {
        // AI 함수 호출 방식
        await requestAISelection()
      } else {
        // 기존 규칙 기반 추천 (검증된 방식)
        try {
          const components = await getRecommendedComponents(purpose, budget, brand)
          setActualComponents(components)
          setComponentsLoaded(true)
          
          const totalPrice = Object.values(components).reduce((sum, c) => sum + (c.price || 0), 0)
          console.log("[v0] 추천 완료:", {
            부품수: Object.keys(components).length,
            총가격: totalPrice
          })
          
          // 부품 로드 완료 후 호환성 체크 실행
          if (components && Object.keys(components).length > 0) {
            const compatResult = checkFullCompatibility(components)
            setCompatibilityResult(compatResult)
            console.log("[v0] 호환성 체크 결과:", {
              호환여부: compatResult.isCompatible,
              점수: compatResult.score,
              치명적문제: compatResult.issues.length,
              경고: compatResult.warnings.length
            })
            
            // AI 분석도 요청
            requestAIAnalysis(components)
          }
        } catch (error) {
          console.error("추천 실패:", error)
          setComponentsLoaded(true)
        }
      }
    }

    if (purpose && budget) {
      loadComponents()
    }
  }, [purpose, budget, useAISelection, requestAIAnalysis, requestAISelection])

  // 설문 결과에 따른 PC 추천 로직
  const getRecommendedPC = (): RecommendedPC => {
    let baseConfig: RecommendedPC = {
      name: "균형잡힌 올라운드 PC",
      description: "다양한 작업에 적합한 균형잡힌 성능의 PC",
      totalPrice: "1,200,000원",
      priceRange: "100-150만원",
      badge: "추천",
      components: {
        cpu: actualComponents?.cpu?.name || "AMD Ryzen 5 7600",
        gpu: actualComponents?.vga?.name || "RTX 4060",
        ram: actualComponents?.memory?.name || "DDR5 16GB (8GB x2)",
        storage: actualComponents?.ssd?.name || "NVMe SSD 1TB",
        motherboard: actualComponents?.mb?.name || "B650M 메인보드",
        psu: actualComponents?.power?.name || "650W 80+ Gold",
        case: actualComponents?.case?.name || "미드타워 케이스",
        cooler: actualComponents?.cooler?.name || "공랭 쿨러",
      },
      performance: {
        gaming: 75,
        productivity: 70,
        value: 85,
        overall: 77,
      },
      pros: ["뛰어난 가성비", "안정적인 성능", "업그레이드 용이"],
      considerations: ["고사양 게임에서 제한적", "전문 작업용으로는 부족"],
      bestFor: ["일반 게임", "사무 작업", "멀티미디어"],
      rating: 4.2,
    }

    if (actualComponents) {
      const totalPrice = Object.values(actualComponents).reduce((sum, comp) => sum + (comp.price || 0), 0)
      baseConfig.totalPrice = `${totalPrice.toLocaleString()}원`
    }

    switch (purpose) {
      case "gaming":
        baseConfig = {
          ...baseConfig,
          name: "고성능 게이밍 PC",
          description: "최신 게임을 최고 옵션으로 즐길 수 있는 게이밍 전용 PC",
          badge: "게이밍 특화",
          components: {
            cpu: actualComponents?.cpu?.name || "AMD Ryzen 7 7700X",
            gpu: actualComponents?.vga?.name || "RTX 4070 Super",
            ram: actualComponents?.memory?.name || "DDR5 32GB (16GB x2)",
            storage: actualComponents?.ssd?.name || "NVMe SSD 1TB + HDD 2TB",
            motherboard: actualComponents?.mb?.name || "B650 게이밍 메인보드",
            psu: actualComponents?.power?.name || "750W 80+ Gold",
            case: actualComponents?.case?.name || "RGB 게이밍 케이스",
            cooler: actualComponents?.cooler?.name || "AIO 수랭 쿨러",
          },
          performance: {
            gaming: 92,
            productivity: 80,
            value: 78,
            overall: 85,
          },
          pros: ["4K 게이밍 가능", "높은 프레임률", "RGB 조명", "우수한 쿨링"],
          considerations: ["높은 전력 소모", "소음 발생 가능"],
          bestFor: ["AAA 게임", "VR 게임", "게임 스트리밍"],
          rating: 4.7,
        }
        break

      case "creative":
        baseConfig = {
          ...baseConfig,
          name: "크리에이티브 워크스테이션",
          description: "영상편집, 3D 렌더링, 디자인 작업에 최적화된 전문가용 PC",
          badge: "크리에이터 전용",
          components: {
            cpu: actualComponents?.cpu?.name || "AMD Ryzen 9 7900X",
            gpu: actualComponents?.vga?.name || "RTX 4070 Ti Super",
            ram: actualComponents?.memory?.name || "DDR5 64GB (32GB x2)",
            storage: actualComponents?.ssd?.name || "NVMe SSD 2TB",
            motherboard: actualComponents?.mb?.name || "X670 워크스테이션 메인보드",
            psu: actualComponents?.power?.name || "850W 80+ Platinum",
            case: actualComponents?.case?.name || "풀타워 워크스테이션 케이스",
            cooler: actualComponents?.cooler?.name || "고성능 AIO 수랭",
          },
          performance: {
            gaming: 88,
            productivity: 96,
            value: 72,
            overall: 89,
          },
          pros: ["빠른 렌더링", "대용량 메모리", "전문 소프트웨어 최적화", "안정적인 성능"],
          considerations: ["높은 초기 비용", "전력 소모량 많음", "발열 관리 필요"],
          bestFor: ["4K 영상편집", "3D 렌더링", "CAD 작업", "AI 학습"],
          rating: 4.8,
        }
        break

      case "office":
        baseConfig = {
          ...baseConfig,
          name: "효율적인 사무용 PC",
          description: "문서작업과 업무에 최적화된 경제적이고 안정적인 PC",
          badge: "사무용 최적화",
          components: {
            cpu: actualComponents?.cpu?.name || "AMD Ryzen 5 5600G",
            gpu: actualComponents?.vga?.name || "내장 그래픽 (Radeon Graphics)",
            ram: actualComponents?.memory?.name || "DDR4 16GB (8GB x2)",
            storage: actualComponents?.ssd?.name || "NVMe SSD 512GB",
            motherboard: actualComponents?.mb?.name || "A520M 메인보드",
            psu: actualComponents?.power?.name || "500W 80+ Bronze",
            case: actualComponents?.case?.name || "컴팩트 미니 케이스",
            cooler: actualComponents?.cooler?.name || "기본 공랭 쿨러",
          },
          performance: {
            gaming: 35,
            productivity: 82,
            value: 95,
            overall: 71,
          },
          pros: ["저전력 소모", "조용한 동작", "경제적", "컴팩트한 크기"],
          considerations: ["게임 성능 제한적", "그래픽 작업 어려움", "확장성 제한"],
          bestFor: ["문서 작업", "인터넷 검색", "동영상 시청", "간단한 업무"],
          rating: 4.3,
        }
        break

      case "streaming":
        baseConfig = {
          ...baseConfig,
          name: "스트리밍 & 콘텐츠 제작 PC",
          description: "방송과 콘텐츠 제작에 최적화된 멀티태스킹 PC",
          badge: "스트리머 전용",
          components: {
            cpu: actualComponents?.cpu?.name || "Intel i7-13700K",
            gpu: actualComponents?.vga?.name || "RTX 4060 Ti",
            ram: actualComponents?.memory?.name || "DDR5 32GB (16GB x2)",
            storage: actualComponents?.ssd?.name || "NVMe SSD 1TB + NVMe SSD 1TB",
            motherboard: actualComponents?.mb?.name || "Z690 스트리밍 메인보드",
            psu: actualComponents?.power?.name || "750W 80+ Gold",
            case: actualComponents?.case?.name || "방송용 RGB 케이스",
            cooler: actualComponents?.cooler?.name || "240mm AIO 수랭",
          },
          performance: {
            gaming: 85,
            productivity: 92,
            value: 80,
            overall: 86,
          },
          pros: ["우수한 인코딩 성능", "멀티태스킹 강함", "안정적인 방송", "빠른 업로드"],
          considerations: ["네트워크 환경 중요", "추가 장비 필요", "높은 전력 소모"],
          bestFor: ["게임 방송", "유튜브 제작", "라이브 스트리밍", "영상 편집"],
          rating: 4.6,
        }
        break
    }

    if (actualComponents) {
      const totalPrice = Object.values(actualComponents).reduce((sum, comp) => sum + (comp.price || 0), 0)
      baseConfig.totalPrice = `${totalPrice.toLocaleString()}원`
      
      if (totalPrice < 500000) {
        baseConfig.priceRange = "50만원 이하"
      } else if (totalPrice < 1000000) {
        baseConfig.priceRange = "50-100만원"
      } else if (totalPrice < 2000000) {
        baseConfig.priceRange = "100-200만원"
      } else if (totalPrice < 3000000) {
        baseConfig.priceRange = "200-300만원"
      } else {
        baseConfig.priceRange = "300만원 이상"
      }
    }

    return baseConfig
  }

  const recommendedPC = getRecommendedPC()

  // 추천 견적을 견적 진행상황에 저장하는 함수
  const saveRecommendedQuote = async () => {
    try {
      setIsLoading(true)
      const userId = user?.uid

      clearQuoteProgress(userId)

      let selectedComponents: Record<string, any> = {}

      if (actualComponents && Object.keys(actualComponents).length > 0) {
        selectedComponents = Object.entries(actualComponents).reduce((acc, [category, component]) => {
          acc[category] = {
            id: component.id,
            name: component.name,
            price: component.price,
            image: component.image || "/placeholder.svg",
            description: component.description || component.specs || "상세 정보가 없습니다.",
            rank: 1,
          }
          return acc
        }, {} as Record<string, any>)
      } else {
        selectedComponents = {
          vga: { id: "recommended-vga", name: recommendedPC.components.gpu, price: 400000, image: "/placeholder.svg", description: "추천 그래픽카드", rank: 1 },
          cpu: { id: "recommended-cpu", name: recommendedPC.components.cpu, price: 300000, image: "/placeholder.svg", description: "추천 프로세서", rank: 1 },
          memory: { id: "recommended-memory", name: recommendedPC.components.ram, price: 150000, image: "/placeholder.svg", description: "추천 메모리", rank: 1 },
          ssd: { id: "recommended-ssd", name: recommendedPC.components.storage, price: 100000, image: "/placeholder.svg", description: "추천 저장장치", rank: 1 },
          mb: { id: "recommended-mb", name: recommendedPC.components.motherboard, price: 150000, image: "/placeholder.svg", description: "추천 메인보드", rank: 1 },
          power: { id: "recommended-power", name: recommendedPC.components.psu, price: 100000, image: "/placeholder.svg", description: "추천 파워", rank: 1 },
          case: { id: "recommended-case", name: recommendedPC.components.case, price: 80000, image: "/placeholder.svg", description: "추천 케이스", rank: 1 },
          cooler: { id: "recommended-cooler", name: recommendedPC.components.cooler, price: 50000, image: "/placeholder.svg", description: "추천 쿨러", rank: 1 },
        }
      }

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
            { id: component!.id, name: component!.name, price: component!.price, image: component!.image, category: category },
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
      return null
    } finally {
      setIsLoading(false)
    }
  }

  const handleCreateQuote = async () => {
    const savedComponents = await saveRecommendedQuote()
    
    if (savedComponents) {
      router.push("/quote?source=recommend")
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

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900">
      <div className="max-w-6xl mx-auto px-4 py-8">
        {/* 헤더 */}
        <div className="text-center mb-10">
          <div className="flex items-center justify-center mb-6">
            <Sparkles className="w-12 h-12 text-yellow-400 mr-3 animate-pulse" />
            <h1 className="text-4xl font-bold text-white">추천 결과</h1>
          </div>
          <p className="text-blue-200 text-xl">설문 결과를 바탕으로 최적의 PC를 추천해드립니다</p>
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
                <div className="flex items-center space-x-4">
                  <div className="flex items-center">
                    {[...Array(5)].map((_, i) => (
                      <Star
                        key={i}
                        className={`w-5 h-5 ${
                          i < Math.floor(recommendedPC.rating) ? "text-yellow-400 fill-current" : "text-gray-400"
                        }`}
                      />
                    ))}
                    <span className="text-white ml-2 font-semibold">{recommendedPC.rating}</span>
                  </div>
                  <div className="text-blue-300">
                    <TrendingUp className="w-4 h-4 inline mr-1" />
                    추천도 {recommendedPC.performance.overall}%
                  </div>
                </div>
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
            {/* 성능 지표 */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
              <div className="text-center p-4 bg-white/5 rounded-xl">
                <div className="flex items-center justify-center mb-3">
                  <Monitor className="w-6 h-6 text-blue-400 mr-2" />
                  <span className="font-semibold text-white">게이밍</span>
                </div>
                <div className="w-full bg-gray-700 rounded-full h-3 mb-2">
                  <div
                    className="bg-gradient-to-r from-blue-500 to-blue-400 h-3 rounded-full transition-all duration-1000"
                    style={{ width: `${recommendedPC.performance.gaming}%` }}
                  />
                </div>
                <span className="text-blue-300 font-bold text-lg">{recommendedPC.performance.gaming}</span>
                <span className="text-gray-400 text-sm">/100</span>
              </div>
              <div className="text-center p-4 bg-white/5 rounded-xl">
                <div className="flex items-center justify-center mb-3">
                  <Cpu className="w-6 h-6 text-green-400 mr-2" />
                  <span className="font-semibold text-white">생산성</span>
                </div>
                <div className="w-full bg-gray-700 rounded-full h-3 mb-2">
                  <div
                    className="bg-gradient-to-r from-green-500 to-green-400 h-3 rounded-full transition-all duration-1000"
                    style={{ width: `${recommendedPC.performance.productivity}%` }}
                  />
                </div>
                <span className="text-green-300 font-bold text-lg">{recommendedPC.performance.productivity}</span>
                <span className="text-gray-400 text-sm">/100</span>
              </div>
              <div className="text-center p-4 bg-white/5 rounded-xl">
                <div className="flex items-center justify-center mb-3">
                  <DollarSign className="w-6 h-6 text-yellow-400 mr-2" />
                  <span className="font-semibold text-white">가성비</span>
                </div>
                <div className="w-full bg-gray-700 rounded-full h-3 mb-2">
                  <div
                    className="bg-gradient-to-r from-yellow-500 to-yellow-400 h-3 rounded-full transition-all duration-1000"
                    style={{ width: `${recommendedPC.performance.value}%` }}
                  />
                </div>
                <span className="text-yellow-300 font-bold text-lg">{recommendedPC.performance.value}</span>
                <span className="text-gray-400 text-sm">/100</span>
              </div>
              <div className="text-center p-4 bg-white/5 rounded-xl">
                <div className="flex items-center justify-center mb-3">
                  <Award className="w-6 h-6 text-purple-400 mr-2" />
                  <span className="font-semibold text-white">종합</span>
                </div>
                <div className="w-full bg-gray-700 rounded-full h-3 mb-2">
                  <div
                    className="bg-gradient-to-r from-purple-500 to-purple-400 h-3 rounded-full transition-all duration-1000"
                    style={{ width: `${recommendedPC.performance.overall}%` }}
                  />
                </div>
                <span className="text-purple-300 font-bold text-lg">{recommendedPC.performance.overall}</span>
                <span className="text-gray-400 text-sm">/100</span>
              </div>
            </div>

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

            {/* 장점, 고려사항, 최적 용도 */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="bg-gradient-to-br from-green-500/10 to-green-600/10 p-6 rounded-xl border border-green-500/20">
                <h3 className="font-bold text-lg text-white mb-4 flex items-center">
                  <ThumbsUp className="w-6 h-6 text-green-400 mr-2" />
                  장점
                </h3>
                <ul className="space-y-3">
                  {recommendedPC.pros.map((pro, index) => (
                    <li key={index} className="flex items-start text-sm text-green-200">
                      <CheckCircle className="w-4 h-4 text-green-400 mr-2 flex-shrink-0 mt-0.5" />
                      <span>{pro}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="bg-gradient-to-br from-orange-500/10 to-orange-600/10 p-6 rounded-xl border border-orange-500/20">
                <h3 className="font-bold text-lg text-white mb-4 flex items-center">
                  <AlertCircle className="w-6 h-6 text-orange-400 mr-2" />
                  고려사항
                </h3>
                <ul className="space-y-3">
                  {recommendedPC.considerations.map((consideration, index) => (
                    <li key={index} className="flex items-start text-sm text-orange-200">
                      <AlertCircle className="w-4 h-4 text-orange-400 mr-2 flex-shrink-0 mt-0.5" />
                      <span>{consideration}</span>
                    </li>
                  ))}
                </ul>
              </div>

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
                    <div className={`p-5 rounded-xl border-2 ${
                      compatibilityResult.isCompatible
                        ? "bg-gradient-to-br from-green-500/10 to-green-600/10 border-green-400/40"
                        : "bg-gradient-to-br from-red-500/10 to-red-600/10 border-red-400/40"
                    }`}>
                      <div className="flex items-center justify-between mb-4">
                        <h4 className={`font-bold text-lg flex items-center ${
                          compatibilityResult.isCompatible ? "text-green-300" : "text-red-300"
                        }`}>
                          {compatibilityResult.isCompatible ? (
                            <><CheckCircle className="w-6 h-6 mr-2" /> 호환성 검증 통과</>
                          ) : (
                            <><AlertCircle className="w-6 h-6 mr-2" /> 호환성 문제 발견</>
                          )}
                        </h4>
                        <div className="text-2xl font-bold text-white">
                          {compatibilityResult.score}<span className="text-sm text-gray-400">/100</span>
                        </div>
                      </div>
                      
                      {/* 치명적 문제 */}
                      {compatibilityResult.issues.length > 0 && (
                        <div className="space-y-3 mb-4">
                          {compatibilityResult.issues.map((issue, idx) => (
                            <div key={idx} className="bg-red-500/20 border border-red-400/50 rounded-lg p-4">
                              <div className="flex items-start gap-3">
                                <AlertCircle className="w-5 h-5 text-red-300 flex-shrink-0 mt-0.5" />
                                <div className="flex-1">
                                  <div className="font-bold text-red-200 mb-1">{issue.title}</div>
                                  <div className="text-sm text-red-100 mb-2">{issue.description}</div>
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
                          {compatibilityResult.warnings.map((warning, idx) => (
                            <div key={idx} className="bg-orange-500/20 border border-orange-400/50 rounded-lg p-3">
                              <div className="flex items-start gap-3">
                                <AlertCircle className="w-4 h-4 text-orange-300 flex-shrink-0 mt-0.5" />
                                <div className="flex-1">
                                  <div className="font-semibold text-orange-200 text-sm mb-1">{warning.title}</div>
                                  <div className="text-xs text-orange-100">{warning.description}</div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      
                      {/* 정보 */}
                      {compatibilityResult.info.length > 0 && (
                        <div className="space-y-2">
                          {compatibilityResult.info.map((info, idx) => (
                            <div key={idx} className="bg-blue-500/20 border border-blue-400/50 rounded-lg p-3">
                              <div className="flex items-start gap-3">
                                <Info className="w-4 h-4 text-blue-300 flex-shrink-0 mt-0.5" />
                                <div className="flex-1">
                                  <div className="font-semibold text-blue-200 text-sm mb-1">{info.title}</div>
                                  <div className="text-xs text-blue-100">{info.description}</div>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      
                      {compatibilityResult.isCompatible && compatibilityResult.warnings.length === 0 && (
                        <p className="text-green-200 text-sm">
                          모든 부품이 호환되며, 문제없이 작동합니다.
                        </p>
                      )}
                    </div>
                  )}
                
                  {/* AI 종합 요약 */}
                  <div className="bg-white/5 p-4 rounded-lg">
                    <h4 className="font-semibold text-white mb-2 flex items-center">
                      <Award className="w-5 h-5 text-yellow-400 mr-2" />
                      AI 종합 평가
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
                          .filter(comp => ["cpu", "vga", "gpu", "ssd", "memory", "ram", "storage"].includes(comp.category.toLowerCase()))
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
                      mbSocket={actualComponents?.mb ? getCpuSocket(actualComponents.cpu?.name || "") : actualComponents?.mb ? getCpuSocket(actualComponents.mb.name) : "Unknown"}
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
                        권장 파워
                      </h4>
                      {aiAnalysis.powerRecommendation ? (
                        <div>
                          <p className="text-yellow-300 text-lg font-bold">
                            {aiAnalysis.powerRecommendation.recommendedPsu}W
                          </p>
                          <p className="text-gray-400 text-xs mt-1">
                            {aiAnalysis.powerRecommendation.calculation}
                          </p>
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
