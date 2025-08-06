"use client"

import { useSearchParams, useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Cpu, HardDrive, Monitor, Zap, DollarSign, Star, CheckCircle, AlertCircle, ArrowRight, Lightbulb, Award, TrendingUp, Shield, Sparkles, Target, ThumbsUp } from 'lucide-react'
import { Suspense, useState, useEffect } from "react"
import { useAuthState } from "react-firebase-hooks/auth"
import { auth } from "@/lib/firebase"
import { fetchComponents, type FirebaseComponentData } from "@/lib/fetch-components"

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

    console.log(`🗑️ [${userId || "guest"}] 기존 견적 진행상황 초기화 완료`)
  } catch (error) {
    console.error("견적 진행상황 초기화 실패:", error)
  }
}

// Firebase 데이터에서 추천 부품 선택하는 함수
async function getRecommendedComponents(
  purpose: string,
  budget: string,
): Promise<Record<string, FirebaseComponentData> | null> {
  try {
    console.log(`🔍 추천 부품 검색 시작 - 용도: ${purpose}, 예산: ${budget}`)
    
    const firebaseData = await fetchComponents()
    const hasFirebaseData = Object.values(firebaseData).some((arr) => arr.length > 0)

    if (!hasFirebaseData) {
      console.log("⚠️ Firebase 데이터가 없어서 기본 구성 사용")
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

    switch (budget) {
      case "low": // 50만원 이하
        priceRanges = {
          cpu: { min: 0, max: 150000 },
          vga: { min: 0, max: 200000 },
          memory: { min: 0, max: 80000 },
          ssd: { min: 0, max: 80000 },
          mb: { min: 0, max: 100000 },
          power: { min: 0, max: 80000 },
          case: { min: 0, max: 60000 },
          cooler: { min: 0, max: 40000 },
        }
        break
      case "mid-low": // 50-100만원
        priceRanges = {
          cpu: { min: 100000, max: 250000 },
          vga: { min: 150000, max: 400000 },
          memory: { min: 60000, max: 120000 },
          ssd: { min: 60000, max: 120000 },
          mb: { min: 80000, max: 150000 },
          power: { min: 60000, max: 120000 },
          case: { min: 40000, max: 100000 },
          cooler: { min: 30000, max: 80000 },
        }
        break
      case "mid": // 100-200만원
        priceRanges = {
          cpu: { min: 200000, max: 400000 },
          vga: { min: 300000, max: 700000 },
          memory: { min: 100000, max: 200000 },
          ssd: { min: 80000, max: 200000 },
          mb: { min: 120000, max: 250000 },
          power: { min: 100000, max: 200000 },
          case: { min: 80000, max: 150000 },
          cooler: { min: 50000, max: 150000 },
        }
        break
      case "high": // 200-300만원
        priceRanges = {
          cpu: { min: 300000, max: 600000 },
          vga: { min: 600000, max: 1200000 },
          memory: { min: 150000, max: 300000 },
          ssd: { min: 150000, max: 300000 },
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

    // 각 카테고리별로 추천 부품 선택
    Object.entries(categoryMapping).forEach(([localCategory, firebaseCategory]) => {
      const components = firebaseData[firebaseCategory]
      if (components && components.length > 0) {
        console.log(`🔍 [${localCategory}] ${components.length}개 부품 검색 중...`)
        
        let filteredComponents = [...components]
        const priceRange = priceRanges[localCategory]

        // 가격 필터링
        filteredComponents = filteredComponents.filter(
          (comp) => comp.price >= priceRange.min && comp.price <= priceRange.max,
        )

        // 필터링된 결과가 없으면 전체에서 선택
        if (filteredComponents.length === 0) {
          console.log(`⚠️ [${localCategory}] 가격 범위 내 부품이 없어서 전체에서 선택`)
          filteredComponents = components
        }

        // 용도와 부품별 점수 계산 및 정렬
        filteredComponents.sort((a, b) => {
          let scoreA = 0
          let scoreB = 0

          const nameA = a.name.toLowerCase()
          const nameB = b.name.toLowerCase()
          const descA = (a.description || a.specs || "").toLowerCase()
          const descB = (b.description || b.specs || "").toLowerCase()

          // 용도별 점수 계산
          switch (purpose) {
            case "gaming":
              if (localCategory === "vga") {
                // 게이밍용 그래픽카드 우선순위
                if (nameA.includes("rtx 4090")) scoreA += 100
                else if (nameA.includes("rtx 4080")) scoreA += 95
                else if (nameA.includes("rtx 4070")) scoreA += 90
                else if (nameA.includes("rtx 4060")) scoreA += 80
                else if (nameA.includes("rtx")) scoreA += 70
                else if (nameA.includes("gtx")) scoreA += 50

                if (nameB.includes("rtx 4090")) scoreB += 100
                else if (nameB.includes("rtx 4080")) scoreB += 95
                else if (nameB.includes("rtx 4070")) scoreB += 90
                else if (nameB.includes("rtx 4060")) scoreB += 80
                else if (nameB.includes("rtx")) scoreB += 70
                else if (nameB.includes("gtx")) scoreB += 50
              }
              if (localCategory === "cpu") {
                // 게이밍용 CPU 우선순위
                if (nameA.includes("i9") || nameA.includes("ryzen 9")) scoreA += 95
                else if (nameA.includes("i7") || nameA.includes("ryzen 7")) scoreA += 90
                else if (nameA.includes("i5") || nameA.includes("ryzen 5")) scoreA += 80

                if (nameB.includes("i9") || nameB.includes("ryzen 9")) scoreB += 95
                else if (nameB.includes("i7") || nameB.includes("ryzen 7")) scoreB += 90
                else if (nameB.includes("i5") || nameB.includes("ryzen 5")) scoreB += 80
              }
              break

            case "creative":
              if (localCategory === "cpu") {
                // 크리에이티브용 고성능 CPU 우선
                if (nameA.includes("i9") || nameA.includes("ryzen 9")) scoreA += 100
                else if (nameA.includes("i7") || nameA.includes("ryzen 7")) scoreA += 85

                if (nameB.includes("i9") || nameB.includes("ryzen 9")) scoreB += 100
                else if (nameB.includes("i7") || nameB.includes("ryzen 7")) scoreB += 85
              }
              if (localCategory === "memory") {
                // 대용량 메모리 우선
                if (nameA.includes("64gb")) scoreA += 100
                else if (nameA.includes("32gb")) scoreA += 90
                else if (nameA.includes("16gb")) scoreA += 70

                if (nameB.includes("64gb")) scoreB += 100
                else if (nameB.includes("32gb")) scoreB += 90
                else if (nameB.includes("16gb")) scoreB += 70
              }
              if (localCategory === "vga") {
                // 크리에이티브용 그래픽카드
                if (nameA.includes("rtx 4090")) scoreA += 100
                else if (nameA.includes("rtx 4080")) scoreA += 95
                else if (nameA.includes("rtx 4070")) scoreA += 85

                if (nameB.includes("rtx 4090")) scoreB += 100
                else if (nameB.includes("rtx 4080")) scoreB += 95
                else if (nameB.includes("rtx 4070")) scoreB += 85
              }
              break

            case "office":
              if (localCategory === "cpu") {
                // 사무용 가성비 CPU 우선
                if (nameA.includes("5600g") || nameA.includes("내장")) scoreA += 100
                else if (nameA.includes("i5") || nameA.includes("ryzen 5")) scoreA += 90
                else if (nameA.includes("i3") || nameA.includes("ryzen 3")) scoreA += 80

                if (nameB.includes("5600g") || nameB.includes("내장")) scoreB += 100
                else if (nameB.includes("i5") || nameB.includes("ryzen 5")) scoreB += 90
                else if (nameB.includes("i3") || nameB.includes("ryzen 3")) scoreB += 80
              }
              if (localCategory === "vga") {
                // 사무용은 내장그래픽 또는 저가형 우선
                if (nameA.includes("내장") || nameA.includes("integrated")) scoreA += 100
                else if (nameA.includes("gtx 1650") || nameA.includes("gtx 1660")) scoreA += 80

                if (nameB.includes("내장") || nameB.includes("integrated")) scoreB += 100
                else if (nameB.includes("gtx 1650") || nameB.includes("gtx 1660")) scoreB += 80
              }
              // 가격 우선 (저렴할수록 높은 점수)
              scoreA += Math.max(0, 50 - a.price / 10000)
              scoreB += Math.max(0, 50 - b.price / 10000)
              break

            case "streaming":
              if (localCategory === "cpu") {
                // 스트리밍용 멀티코어 CPU 우선
                if (nameA.includes("i7") || nameA.includes("ryzen 7")) scoreA += 95
                else if (nameA.includes("i9") || nameA.includes("ryzen 9")) scoreA += 90

                if (nameB.includes("i7") || nameB.includes("ryzen 7")) scoreB += 95
                else if (nameB.includes("i9") || nameB.includes("ryzen 9")) scoreB += 90
              }
              if (localCategory === "vga") {
                // 스트리밍용 인코딩 성능 우선
                if (nameA.includes("rtx 4060") || nameA.includes("rtx 4070")) scoreA += 90
                else if (nameA.includes("rtx")) scoreA += 80

                if (nameB.includes("rtx 4060") || nameB.includes("rtx 4070")) scoreB += 90
                else if (nameB.includes("rtx")) scoreB += 80
              }
              break

            default:
              // 기본: 가성비 우선 (30만원 기준)
              scoreA += Math.max(0, 50 - Math.abs(a.price - 300000) / 10000)
              scoreB += Math.max(0, 50 - Math.abs(b.price - 300000) / 10000)
          }

          // 추가 점수: 설명이 있으면 가산점
          if (a.description || a.specs) scoreA += 10
          if (b.description || b.specs) scoreB += 10

          // 이름 길이 점수 (더 상세한 이름일수록 높은 점수)
          scoreA += Math.min(a.name.length / 10, 10)
          scoreB += Math.min(b.name.length / 10, 10)

          return scoreB - scoreA
        })

        // 최고 점수 부품 선택
        const selectedComponent = filteredComponents[0]
        selectedComponents[localCategory] = selectedComponent
        
        console.log(`✅ [${localCategory}] 선택된 부품: ${selectedComponent.name} (${selectedComponent.price.toLocaleString()}원)`)
      } else {
        console.log(`⚠️ [${localCategory}] Firebase 데이터 없음`)
      }
    })

    console.log(`🎯 추천 부품 선택 완료: ${Object.keys(selectedComponents).length}개 카테고리`)
    return selectedComponents
  } catch (error) {
    console.error("❌ 추천 부품 선택 실패:", error)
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

  const purpose = searchParams.get("purpose") || ""
  const budget = searchParams.get("budget") || ""
  const brand = searchParams.get("brand") || ""
  const design = searchParams.get("design") || ""
  const performance = searchParams.get("performance") || ""
  const size = searchParams.get("size") || ""

  // 실제 Firebase 부품 데이터 로드
  useEffect(() => {
    const loadActualComponents = async () => {
      try {
        console.log("🔍 실제 추천 부품 로딩 시작...")
        const components = await getRecommendedComponents(purpose, budget)
        setActualComponents(components)
        setComponentsLoaded(true)
        console.log("✅ 실제 추천 부품 로딩 완료:", components ? Object.keys(components).length : 0)
      } catch (error) {
        console.error("❌ 실제 추천 부품 로딩 실패:", error)
        setComponentsLoaded(true)
      }
    }

    if (purpose && budget) {
      loadActualComponents()
    }
  }, [purpose, budget])

  // 설문 결과에 따른 PC 추천 로직
  const getRecommendedPC = (): RecommendedPC => {
    let baseConfig: RecommendedPC = {
      name: "균형잡힌 올라운드 PC",
      description: "다양한 작업에 적합한 균형잡힌 성능의 PC",
      totalPrice: "1,200,000원",
      priceRange: "100-150만원",
      badge: "🎯 추천",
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

    // 실제 부품 가격으로 총 가격 계산
    if (actualComponents) {
      const totalPrice = Object.values(actualComponents).reduce((sum, comp) => sum + (comp.price || 0), 0)
      baseConfig.totalPrice = `${totalPrice.toLocaleString()}원`
    }

    // 용도에 따른 조정
    switch (purpose) {
      case "gaming":
        baseConfig = {
          ...baseConfig,
          name: "고성능 게이밍 PC",
          description: "최신 게임을 최고 옵션으로 즐길 수 있는 게이밍 전용 PC",
          badge: "🎮 게이밍 특화",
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
          badge: "🎨 크리에이터 전용",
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
          badge: "💼 사무용 최적화",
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
          badge: "📺 스트리머 전용",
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

    // 실제 부품 가격으로 총 가격 다시 계산
    if (actualComponents) {
      const totalPrice = Object.values(actualComponents).reduce((sum, comp) => sum + (comp.price || 0), 0)
      baseConfig.totalPrice = `${totalPrice.toLocaleString()}원`
      
      // 가격대별 범위 설정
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

      console.log(`🚀 추천 견적 저장 시작 [${userId || "guest"}]`)

      // 기존 견적 진행상황 완전 초기화
      clearQuoteProgress(userId)

      let selectedComponents: Record<string, any> = {}

      if (actualComponents && Object.keys(actualComponents).length > 0) {
        // Firebase 부품이 있는 경우
        console.log("🔥 Firebase 추천 부품 사용:", Object.keys(actualComponents))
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
        // Firebase 부품이 없는 경우 기본 구성 사용
        console.log("📦 Firebase 부품이 없어서 기본 구성 사용")
        selectedComponents = {
          vga: {
            id: "recommended-vga",
            name: recommendedPC.components.gpu,
            price: 400000,
            image: "/placeholder.svg",
            description: "추천 그래픽카드 - " + recommendedPC.components.gpu,
            rank: 1,
          },
          cpu: {
            id: "recommended-cpu",
            name: recommendedPC.components.cpu,
            price: 300000,
            image: "/placeholder.svg",
            description: "추천 프로세서 - " + recommendedPC.components.cpu,
            rank: 1,
          },
          memory: {
            id: "recommended-memory",
            name: recommendedPC.components.ram,
            price: 150000,
            image: "/placeholder.svg",
            description: "추천 메모리 - " + recommendedPC.components.ram,
            rank: 1,
          },
          ssd: {
            id: "recommended-ssd",
            name: recommendedPC.components.storage,
            price: 100000,
            image: "/placeholder.svg",
            description: "추천 저장장치 - " + recommendedPC.components.storage,
            rank: 1,
          },
          mb: {
            id: "recommended-mb",
            name: recommendedPC.components.motherboard,
            price: 150000,
            image: "/placeholder.svg",
            description: "추천 메인보드 - " + recommendedPC.components.motherboard,
            rank: 1,
          },
          power: {
            id: "recommended-power",
            name: recommendedPC.components.psu,
            price: 100000,
            image: "/placeholder.svg",
            description: "추천 파워 - " + recommendedPC.components.psu,
            rank: 1,
          },
          case: {
            id: "recommended-case",
            name: recommendedPC.components.case,
            price: 80000,
            image: "/placeholder.svg",
            description: "추천 케이스 - " + recommendedPC.components.case,
            rank: 1,
          },
          cooler: {
            id: "recommended-cooler",
            name: recommendedPC.components.cooler,
            price: 50000,
            image: "/placeholder.svg",
            description: "추천 쿨러 - " + recommendedPC.components.cooler,
            rank: 1,
          },
        }
      }

      // 견적 진행상황 저장 (기존 것을 덮어쓰기)
      const progressKey = getQuoteProgressKey(userId)
      const pcConfigKey = getPcConfigKey(userId)
      const customDataKey = getCustomQuoteDataKey(userId)

      const progressData = {
        selectedComponents,
        currentStep: "vga",
        timestamp: Date.now(),
        source: "recommend", // 추천 견적에서 온 것임을 표시
        purpose,
        budget,
      }

      // 견적서용 데이터 준비
      const quoteData = Object.fromEntries(
        Object.entries(selectedComponents)
          .filter(([_, component]) => component !== null && component !== undefined)
          .map(([category, component]) => [
            category,
            {
              id: component!.id,
              name: component!.name,
              price: component!.price,
              image: component!.image,
              category: category,
            },
          ]),
      )

      // 모든 저장소에 저장
      sessionStorage.setItem(progressKey, JSON.stringify(progressData))
      sessionStorage.setItem(customDataKey, JSON.stringify(quoteData))
      localStorage.setItem(pcConfigKey, JSON.stringify(selectedComponents))

      console.log(`💾 추천 견적 저장 완료 [${userId || "guest"}]:`, {
        components: Object.keys(selectedComponents).length,
        source: "recommend",
        purpose,
        budget,
      })

      // 커스텀 이벤트 발생으로 다른 컴포넌트에 알림
      window.dispatchEvent(
        new CustomEvent("quoteProgressUpdated", {
          detail: { ...progressData, userId },
        }),
      )

      return selectedComponents
    } catch (error) {
      console.error("❌ 추천 견적 저장 실패:", error)
      return null
    } finally {
      setIsLoading(false)
    }
  }

  const handleCreateQuote = async () => {
    console.log("📋 '이 구성으로 견적서 만들기' 버튼 클릭")
    
    // 추천 견적을 견적 진행상황에 저장
    const savedComponents = await saveRecommendedQuote()
    
    if (savedComponents) {
      console.log("✅ 추천 견적이 견적 진행상황에 저장되었습니다")
      
      // 견적서 페이지로 이동 (source=recommend로 표시)
      router.push("/quote?source=recommend")
    } else {
      console.error("❌ 추천 견적 저장에 실패했습니다")
      alert("견적 저장에 실패했습니다. 다시 시도해주세요.")
    }
  }

  const handleRetakeSurvey = () => {
    console.log("🔄 '다시 설문하기' 버튼 클릭")
    router.push("/recommend-survey")
  }

  const handleCustomBuild = async () => {
    console.log("🔧 '직접 부품 선택하기' 버튼 클릭")
    
    // 추천 견적을 견적 진행상황에 저장
    const savedComponents = await saveRecommendedQuote()
    
    if (savedComponents) {
      console.log("✅ 추천 견적이 견적 진행상황에 저장되었습니다")
      
      // 커스텀 페이지로 이동
      router.push("/custom")
    } else {
      console.error("❌ 추천 견적 저장에 실패했습니다")
      alert("견적 저장에 실패했습니다. 다시 시도해주세요.")
    }
  }

  // 로딩 중일 때
  if (!componentsLoaded) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="relative">
            <div className="animate-spin rounded-full h-32 w-32 border-b-4 border-blue-400 mx-auto mb-6"></div>
            <div className="absolute inset-0 flex items-center justify-center">
              <Sparkles className="w-8 h-8 text-yellow-400 animate-pulse" />
            </div>
          </div>
          <h2 className="text-2xl font-bold text-white mb-2">추천 부품 분석 중...</h2>
          <p className="text-blue-200">Firebase에서 최적의 부품을 찾고 있습니다</p>
          <div className="flex justify-center space-x-1 mt-4">
            <div className="w-2 h-2 bg-blue-400 rounded-full animate-bounce"></div>
            <div
              className="w-2 h-2 bg-purple-400 rounded-full animate-bounce"
              style={{ animationDelay: "0.1s" }}
            ></div>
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
              ✅ Firebase 실제 부품 데이터 기반 추천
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
                  최적 용도
                </h3>
                <ul className="space-y-3">
                  {recommendedPC.bestFor.map((use, index) => (
                    <li key={index} className="flex items-start text-sm text-blue-200">
                      <Star className="w-4 h-4 text-blue-400 mr-2 flex-shrink-0 mt-0.5" />
                      <span>{use}</span>
                    </li>
                  ))}
                </ul>
              </div>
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
            className="bg-blue-600/20 border-blue-400/50 text-blue-300 hover:bg-blue-600/30 px-8 py-4 transform hover:scale-105 transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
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
            className="bg-white/5 border-white/20 text-white hover:bg-white/10 px-8 py-4 transform hover:scale-105 transition-all disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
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
              <div
                className="w-2 h-2 bg-purple-400 rounded-full animate-bounce"
                style={{ animationDelay: "0.1s" }}
              ></div>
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
