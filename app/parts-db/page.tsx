"use client"

import type React from "react"
import { useState, useEffect, useMemo, useCallback } from "react"
import { useRouter } from "next/navigation"
import { PremiumLoading } from "@/components/premium-loading"
import { ProductImage } from "@/components/product-image"
import { normalizeBuildSlot } from "@/lib/component-categories"
import { Card, CardContent } from "@/components/ui/card"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Button } from "@/components/ui/button"
import {
  ChevronRight,
  X,
  ShoppingCart,
  RotateCcw,
  CheckCircle,
  Sparkles,
  TrendingUp,
  Target,
} from "lucide-react"
import {
  fetchComponentsWithEnhancedCache as fetchComponents,
  fetchComponentsByCategoryWithEnhancedCache as fetchComponentsByCategory,
  type FirebaseComponentData,
} from "@/lib/firebase-cache-enhanced"
import PartsSearch from "@/components/parts-search"
import { selectCatalogByCategory, selectCatalogItems } from "@/lib/step4-catalog-visibility"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import PartsFilter, { type FilterState } from "@/components/parts-filter"
import { generateFiltersFromComponents, applyFilters } from "@/lib/filter-utils"
import { calculatePopularityScore } from "@/lib/popularity-utils"
import { rankComponentsForRecommendation } from "@/lib/recommendation-ranking"
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination"
import { componentNames, componentOrder, type ComponentType } from "@/app/data/components"
import { useAuthState } from "react-firebase-hooks/auth"
import { auth } from "@/lib/firebase"

const ITEMS_PER_PAGE = 20

// 견적 진행상황 타입
interface QuoteProgress {
  selectedComponents: Record<string, any>
  currentStep: string
  timestamp: number
}

// 사용자별 키 생성 함수들
function getQuoteProgressKey(userId?: string): string {
  return userId ? `quoteProgress_${userId}` : "quoteProgress_guest"
}

function getPcConfigKey(userId?: string): string {
  return userId ? `pc_config_${userId}` : "pc_config_guest"
}

// 견적 진행상황 불러오기 - 사용자별 키 사용
function loadQuoteProgress(userId?: string): QuoteProgress | null {
  try {
    const progressKey = getQuoteProgressKey(userId)
    const pcConfigKey = getPcConfigKey(userId)

    // 1. sessionStorage에서 먼저 확인
    const sessionSaved = sessionStorage.getItem(progressKey)
    if (sessionSaved) {
      const sessionData = JSON.parse(sessionSaved)
      console.log(`📱 [부품DB] sessionStorage에서 견적 진행상황 로드 [${userId || "guest"}]:`, sessionData)
      return sessionData
    }

    // 2. localStorage의 pc_config도 확인
    const localSaved = localStorage.getItem(pcConfigKey)
    if (localSaved) {
      const localData = JSON.parse(localSaved)
      console.log(`💾 [부품DB] localStorage에서 pc_config 로드 [${userId || "guest"}]:`, localData)

      // pc_config 형식을 quoteProgress 형식으로 변환
      const convertedData = {
        selectedComponents: localData,
        currentStep: "",
        timestamp: Date.now(),
      }

      // sessionStorage에도 저장
      sessionStorage.setItem(progressKey, JSON.stringify(convertedData))
      return convertedData
    }

    console.log(`⚠️ [부품DB] 저장된 견적 진행상황이 없습니다 [${userId || "guest"}]`)
    return null
  } catch (error) {
    console.error("견적 진행상황 불러오기 실패:", error)
    return null
  }
}

// 견적 진행상황 저장 - 사용자별 키 사용
function saveQuoteProgress(components: Record<string, any>, currentStep: string, userId?: string) {
  try {
    const progressKey = getQuoteProgressKey(userId)
    const pcConfigKey = getPcConfigKey(userId)

    const progressData = {
      selectedComponents: components,
      currentStep,
      timestamp: Date.now(),
    }

    // sessionStorage에 저장
    sessionStorage.setItem(progressKey, JSON.stringify(progressData))

    // localStorage의 pc_config에도 저장
    localStorage.setItem(pcConfigKey, JSON.stringify(components))

    console.log(`💾 [부품DB] 견적 진행상황 저장됨 [${userId || "guest"}]:`, progressData)

    // 커스텀 이벤트 발생으로 다른 컴포넌트에 알림
    window.dispatchEvent(
      new CustomEvent("quoteProgressUpdated", {
        detail: { ...progressData, userId },
      }),
    )
  } catch (error) {
    console.error("견적 진행상황 저장 실패:", error)
  }
}

// 견적 초기화 - 사용자별 키 사용
function clearQuoteProgress(userId?: string) {
  try {
    const progressKey = getQuoteProgressKey(userId)
    const pcConfigKey = getPcConfigKey(userId)

    sessionStorage.removeItem(progressKey)
    localStorage.removeItem(pcConfigKey)
    console.log(`🗑️ [부품DB] 견적 진행상황 초기화됨 [${userId || "guest"}]`)

    // 커스텀 이벤트 발생
    window.dispatchEvent(
      new CustomEvent("quoteProgressUpdated", {
        detail: { selectedComponents: {}, currentStep: "", timestamp: Date.now(), userId },
      }),
    )
  } catch (error) {
    console.error("견적 진행상황 초기화 실패:", error)
  }
}

// Firebase 카테고리를 ComponentType으로 매핑하는 함수
function mapFirebaseCategoryToComponentType(firebaseCategory: string): ComponentType {
  const categoryMapping: Record<string, ComponentType> = {
    Cpu: "cpu",
    CPU: "cpu",
    cpu: "cpu",
    Vga: "vga",
    VGA: "vga",
    vga: "vga",
    Memory: "memory",
    MEMORY: "memory",
    memory: "memory",
    SSD: "ssd",
    Ssd: "ssd",
    ssd: "ssd",
    "M.B": "mb",
    MB: "mb",
    mb: "mb",
    Power: "power",
    POWER: "power",
    power: "power",
    Case: "case",
    CASE: "case",
    case: "case",
    Cooler: "cooler",
    COOLER: "cooler",
    cooler: "cooler",
  }

  return categoryMapping[firebaseCategory] || (firebaseCategory.toLowerCase() as ComponentType)
}

export default function PartsDB() {
  const router = useRouter()
  const [user, authLoading] = useAuthState(auth)
  const [selectedType, setSelectedType] = useState<string>("")
  const [components, setComponents] = useState<Record<string, FirebaseComponentData[]>>({})
  const [currentComponents, setCurrentComponents] = useState<FirebaseComponentData[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState("")
  const [categories, setCategories] = useState<string[]>([])
  const [sortOption, setSortOption] = useState<
    "recommend" | "price-asc" | "price-desc" | "popularity" | "ai-trend"
  >(
    "recommend",
  )
  const [trendResult,setTrendResult]=useState<{uid:string;category:string;expiresAt:number;weights:Record<string,number>;features:{key:string;label:string}[];scores:{id:string;score:number}[];total:number;eligible:number;excluded:number}|null>(null)
  const [trendBusy,setTrendBusy]=useState(false)
  const [trendError,setTrendError]=useState('')
  const currentTrend=trendResult&&trendResult.uid===user?.uid&&trendResult.category===normalizeBuildSlot(selectedType)&&trendResult.expiresAt>Date.now()?trendResult:null
  const trendScores=useMemo(()=>currentTrend?new Map(currentTrend.scores.map(r=>[r.id,r.score])):null,[currentTrend])
  async function analyzeTechnology(){
    if(!user||trendBusy||!selectedType)return
    setTrendBusy(true);setTrendError('')
    try{const response=await fetch('/api/technology-trend',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${await user.getIdToken()}`},body:JSON.stringify({category:selectedType})}),data=await response.json()
      if(!response.ok||data.policy!=='step7-tech-value-v2'||!Array.isArray(data.scores))throw Error(data.error||'기술 특성 평가 실패')
      if(auth.currentUser?.uid===user.uid)setTrendResult({...data,uid:user.uid})
    }catch(e){setTrendError(e instanceof Error?e.message:'기술 특성 평가 실패')}finally{setTrendBusy(false)}
  }
  const [error, setError] = useState<string | null>(null)
  const [filters, setFilters] = useState<FilterState>({})
  const [availableFilters, setAvailableFilters] = useState<any[]>([])
  const [loadingStage, setLoadingStage] = useState<string>("")
  const [performanceInfo, setPerformanceInfo] = useState<string>("")
  const [currentPage, setCurrentPage] = useState(1)
  const [hoveredComponent, setHoveredComponent] = useState<string | null>(null)
  const [addedComponents, setAddedComponents] = useState<Set<string>>(new Set()) // 담기된 제품 추적
  // 견적 진행상황 상태
  const [quoteProgress, setQuoteProgress] = useState<QuoteProgress>({
    selectedComponents: {},
    currentStep: "",
    timestamp: Date.now(),
  })

  // 견적 진행상황 불러오기 및 실시간 업데이트
  const updateQuoteProgress = useCallback(() => {
    const progress = loadQuoteProgress(user?.uid)
    if (progress) {
      console.log(`🔄 [부품DB] 견적 진행상황 업데이트 [${user?.uid || "guest"}]:`, progress)
      setQuoteProgress(prev => JSON.stringify(prev) === JSON.stringify(progress) ? prev : progress)
    } else {
      // 빈 상태로 초기화
      setQuoteProgress({
        selectedComponents: {},
        currentStep: "",
        timestamp: Date.now(),
      })
    }
  }, [user?.uid])

  useEffect(() => {
    // 초기 로드
    updateQuoteProgress()

    // 커스텀 이벤트 리스너 추가
    const handleQuoteUpdate = (event: CustomEvent) => {
      const eventUserId = event.detail.userId
      const currentUserId = user?.uid || "guest"

      // 현재 사용자의 이벤트만 처리
      if (eventUserId === currentUserId) {
        console.log(`📡 [부품DB] 견적 업데이트 이벤트 수신 [${currentUserId}]:`, event.detail)
        setQuoteProgress(event.detail)
      }
    }

    // storage 이벤트 리스너 추가 (다른 탭에서의 변경사항 감지)
    const handleStorageChange = (event: StorageEvent) => {
      const currentUserId = user?.uid || "guest"
      const expectedProgressKey = getQuoteProgressKey(currentUserId)
      const expectedPcConfigKey = getPcConfigKey(currentUserId)

      if (event.key === expectedProgressKey || event.key === expectedPcConfigKey) {
        console.log(`🔄 [부품DB] Storage 변경 감지 [${currentUserId}]:`, event.key)
        updateQuoteProgress()
      }
    }

    window.addEventListener("quoteProgressUpdated", handleQuoteUpdate as EventListener)
    window.addEventListener("storage", handleStorageChange)

    // Same-tab changes dispatch quoteProgressUpdated. On return to the tab, re-read once.
    window.addEventListener("focus", updateQuoteProgress)

    return () => {
      window.removeEventListener("quoteProgressUpdated", handleQuoteUpdate as EventListener)
      window.removeEventListener("storage", handleStorageChange)
      window.removeEventListener("focus", updateQuoteProgress)
    }
  }, [updateQuoteProgress, user?.uid])

  // 모든 컴포넌트 로드 함수 (강화된 캐시 적용)
  const loadAllComponents = async () => {
    const requestedUid=auth.currentUser?.uid
    try {
      setLoading(true)
      setError(null)
      setLoadingStage("캐시 확인 중...")
      setPerformanceInfo("")
      const startTime = performance.now()
      console.log("🚀 강화된 캐시 시스템으로 fetchComponents 호출...")
      const data = selectCatalogByCategory(await fetchComponents())
      if(auth.currentUser?.uid!==requestedUid)return
      const loadTime = performance.now() - startTime
      setPerformanceInfo(`로딩 시간: ${loadTime.toFixed(2)}ms`)
      console.log("📦 로드된 카테고리들:", Object.keys(data))

      // Check if data is empty
      const hasData = Object.values(data).some((arr) => arr && arr.length > 0)
      if (!hasData) {
        console.error("No components data available")
        setError("부품 데이터를 불러올 수 없습니다.")
        setLoading(false)
        return
      }

      setComponents(data)

      // Set categories and select first one
      const availableCategories = Object.keys(data).filter((cat) => data[cat]?.length > 0)
      console.log("Available categories:", availableCategories)
      setCategories(availableCategories)

      if (availableCategories.length > 0 && !selectedType) {
        setSelectedType(availableCategories[0])
      }

      setLoading(false)
      setLoadingStage("")
    } catch (error) {
      console.error("Error loading all components:", error)
      setError("부품 데이터를 불러오는 중 오류가 발생했습니다.")
      setLoading(false)
      setLoadingStage("")
    }
  }

  // Fetch all component categories
  useEffect(() => {
    if(authLoading)return
    if(process.env.NODE_ENV==="development"&&process.env.NEXT_PUBLIC_COMPUTERZONE_SHARED_CATALOG==="true"&&!user){setComponents({});setCategories([]);setCurrentComponents([]);setSelectedType("");setLoading(false);return}
    loadAllComponents()
  }, [authLoading,user?.uid])

  // Fetch components for selected category (강화된 캐시 적용)
  useEffect(() => {
    const loadCategoryComponents = async () => {
      if (!selectedType) return

      try {
        setLoading(true)
        setError(null)
        setLoadingStage(`${selectedType} 카테고리 로딩 중...`)
        const startTime = performance.now()

        // 항상 fetchComponentsByCategory를 호출하여 캐시 시스템이 작동하도록 함
        console.log(`🚀 강화된 캐시로 ${selectedType} 로딩...`)
        const categoryComponents = selectCatalogItems(await fetchComponentsByCategory(selectedType))
        const loadTime = performance.now() - startTime
        setPerformanceInfo(`${selectedType} 로딩: ${loadTime.toFixed(2)}ms`)
        console.log(`📊 ${selectedType}: ${categoryComponents.length}개 부품 로드됨`)

        if (categoryComponents.length === 0) {
          console.warn(`No components found for category ${selectedType}`)
        }

        setCurrentComponents(categoryComponents)

        // Update the components state for reference
        setComponents((prev) => ({
          ...prev,
          [selectedType]: categoryComponents,
        }))

        setLoading(false)
        setLoadingStage("")
      } catch (error) {
        console.error(`Error loading components for category ${selectedType}:`, error)
        setError(`${selectedType} 카테고리의 부품을 불러오는 중 오류가 발생했습니다.`)
        setLoading(false)
        setLoadingStage("")
      }
    }

    loadCategoryComponents()
  }, [selectedType])

  // 컴포넌트가 로드될 때 필터 생성
  useEffect(() => {
    if (currentComponents && currentComponents.length > 0) {
      const generatedFilters = generateFiltersFromComponents(currentComponents, selectedType)
      setAvailableFilters(generatedFilters)
    }
  }, [currentComponents, selectedType])

  // 카테고리나 필터가 변경될 때 첫 페이지로 이동
  useEffect(() => {
    setCurrentPage(1)
  }, [selectedType, filters, searchQuery])

  // 추천순은 카테고리 전체 데이터를 기준으로 계산해 검색·필터 변경 시에도 순위를 유지합니다.
  // Firestore 점수 업데이트나 AI API 호출 없이 현재 불러온 데이터만 사용합니다.
  const recommendationResults = useMemo(
    () => rankComponentsForRecommendation(currentComponents, selectedType),
    [currentComponents, selectedType],
  )
  const recommendationRankById = useMemo(() =>
    new Map(recommendationResults.map((result, index) => [result.component.id, { ...result, rank: index + 1 }])),
    [recommendationResults],
  )

  // Filter components based on search query
  const filteredComponents = useMemo(() => {
    if (!currentComponents) return []
    let filtered = [...currentComponents]

    // 필터 적용
    filtered = applyFilters(filtered, filters, selectedType)

    // 검색 쿼리 적용
    if (searchQuery) {
      const lowerQuery = searchQuery.toLowerCase()
      filtered = filtered.filter((component) => {
        const nameMatch = component.name?.toLowerCase().includes(lowerQuery) || false
        const descMatch = component.description?.toLowerCase().includes(lowerQuery) || false
        const specsMatch = component.specs?.toLowerCase().includes(lowerQuery) || false
        return nameMatch || descMatch || specsMatch
      })
    }

    // 정렬 적용
    switch (sortOption) {
      case "recommend":
        filtered.sort((a, b) =>
          (recommendationRankById.get(a.id)?.rank ?? Number.MAX_SAFE_INTEGER) -
          (recommendationRankById.get(b.id)?.rank ?? Number.MAX_SAFE_INTEGER),
        )
        break
      case "ai-trend":
        if(trendScores)filtered.sort((a,b)=>(trendScores.get(b.id)??-1)-(trendScores.get(a.id)??-1)||a.price-b.price||a.id.localeCompare(b.id))
        else filtered.sort((a,b)=>a.price-b.price||a.id.localeCompare(b.id))
        break
      case "popularity":
        filtered.sort((a, b) => calculatePopularityScore(b) - calculatePopularityScore(a))
        break
      case "price-asc":
        filtered.sort((a, b) => (a.price || 0) - (b.price || 0))
        break
      case "price-desc":
        filtered.sort((a, b) => (b.price || 0) - (a.price || 0))
        break
    }

    return filtered
  }, [currentComponents, searchQuery, sortOption, filters, selectedType, recommendationRankById, trendScores])

  // 페이지네이션 계산
  const totalPages = Math.ceil(filteredComponents.length / ITEMS_PER_PAGE)
  const startIndex = (currentPage - 1) * ITEMS_PER_PAGE
  const endIndex = startIndex + ITEMS_PER_PAGE
  const currentPageComponents = filteredComponents.slice(startIndex, endIndex)

  // Handle component selection - 선택한 부품 정보를 더 상세하게 저장하고 정확한 카테고리 매핑
  const handleComponentSelect = useCallback(
    (component: FirebaseComponentData) => {
      console.log(`🎯 Selected component: ${component.id} (${selectedType})`, component)

      // Firebase 카테고리를 ComponentType으로 정확히 매핑
      const mappedCategory = mapFirebaseCategoryToComponentType(selectedType)
      console.log(`🔄 카테고리 매핑: ${selectedType} → ${mappedCategory}`)

      // 견적 진행상황 업데이트 - 더 상세한 정보 포함
      const updatedComponents = {
        ...quoteProgress.selectedComponents,
        [mappedCategory]: {
          id: component.id,
          name: component.name,
          price: component.price,
          image: component.image || "/placeholder.svg",
          category: mappedCategory, // 매핑된 카테고리 사용
          description: component.description || component.specs || "상세 정보가 없습니다.",
          specs: component.specs || component.description || "스펙 정보가 없습니다.",
        },
      }

      // 견적 진행상황 저장 (사용자별)
      saveQuoteProgress(updatedComponents, mappedCategory, user?.uid)

      console.log(`✅ 견적 진행상황 저장 완료: ${mappedCategory}`, updatedComponents[mappedCategory])

      // custom 페이지로 직접 이동하고 정확한 카테고리로 설정
      router.push(`/custom?category=${mappedCategory}&selected=${component.id}`)
    },
    [selectedType, quoteProgress.selectedComponents, router, user?.uid],
  )

  // 빠른 담기 기능 - 페이지 이동 없이 견적에 추가하고 시각적 피드백 제공
  const handleQuickAdd = useCallback(
    (component: FirebaseComponentData, event: React.MouseEvent) => {
      event.stopPropagation() // 부모 클릭 이벤트 방지

      console.log(`🛒 Quick add component: ${component.id} (${selectedType})`, component)

      // Firebase 카테고리를 ComponentType으로 정확히 매핑
      const mappedCategory = mapFirebaseCategoryToComponentType(selectedType)
      console.log(`🔄 담기 카테고리 매핑: ${selectedType} → ${mappedCategory}`)

      // 견적 진행상황 업데이트
      const updatedComponents = {
        ...quoteProgress.selectedComponents,
        [mappedCategory]: {
          id: component.id,
          name: component.name,
          price: component.price,
          image: component.image || "/placeholder.svg",
          category: mappedCategory, // 매핑된 카테고리 사용
          description: component.description || component.specs || "상세 정보가 없습니다.",
          specs: component.specs || component.description || "스펙 정보가 없습니다.",
        },
      }

      // 견적 진행상황 저장 (사용자별)
      saveQuoteProgress(updatedComponents, mappedCategory, user?.uid)

      // 담기된 제품 추적에 추가
      setAddedComponents((prev) => new Set([...prev, component.id]))

      // 3초 후 담기 표시 제거
      setTimeout(() => {
        setAddedComponents((prev) => {
          const newSet = new Set(prev)
          newSet.delete(component.id)
          return newSet
        })
      }, 3000)

      console.log("✅ 제품이 견적에 추가되었습니다!", mappedCategory)
    },
    [selectedType, quoteProgress.selectedComponents, user?.uid],
  )

  // 견적에서 컴포넌트 제거
  const handleRemoveComponent = useCallback(
    (category: string) => {
      const updatedComponents = { ...quoteProgress.selectedComponents }
      delete updatedComponents[category]

      // 견적 진행상황 저장 (사용자별)
      saveQuoteProgress(updatedComponents, selectedType, user?.uid)
    },
    [selectedType, quoteProgress.selectedComponents, user?.uid],
  )

  // 견적 초기화
  const handleResetQuote = useCallback(() => {
    clearQuoteProgress(user?.uid)
    setAddedComponents(new Set()) // 담기 표시도 초기화
  }, [user?.uid])

  const handleFilterChange = (newFilters: FilterState) => {
    setFilters(newFilters)
  }

  const handleResetFilters = () => {
    setFilters({})
  }

  // Handle search
  const handleSearch = (query: string) => {
    setSearchQuery(query)
  }

  // Handle category change
  const handleCategoryChange = (category: string) => {
    setSelectedType(category)
    setSearchQuery("") // Reset search query when changing category
    setFilters({}) // Reset filters when changing category
  }

  // Handle sort option change
  const handleSortChange = (
    option: "recommend" | "price-asc" | "price-desc" | "popularity" | "ai-trend",
  ) => {
    setSortOption(option)
    setCurrentPage(1)
  }

  // 페이지 변경 핸들러
  const handlePageChange = (page: number) => {
    setCurrentPage(page)
    // 페이지 변경 시 상단으로 스크롤
    window.scrollTo({ top: 0, behavior: "smooth" })
  }

  // Format category name for display
  const formatCategoryName = (category: string): string => {
    const categoryMap: Record<string, string> = {
      vga: "그래픽카드",
      cpu: "CPU",
      mb: "메인보드",
      memory: "메모리",
      ssd: "SSD",
      case: "케이스",
      cooler: "쿨러",
      power: "파워서플라이",
      "m.b": "메인보드",
      // Firebase에서 실제 사용되는 카테고리 이름들
      Vga: "그래픽카드",
      Cpu: "CPU",
      "M.B": "메인보드",
      Memory: "메모리",
      SSD: "SSD",
      Ssd: "SSD",
      Case: "케이스",
      Cooler: "쿨러",
      Power: "파워서플라이",
    }
    return categoryMap[category] || category?.toUpperCase() || ""
  }

  // 툴팁 위치 계산 함수 - 오른쪽 제품의 경우 제품을 가리지 않도록 수정
  const getTooltipPosition = (index: number) => {
    const isRightColumn = index % 3 === 2 // 3열 그리드에서 오른쪽 끝
    if (isRightColumn) {
      // 오른쪽 끝 제품의 경우 툴팁을 왼쪽에 표시
      return "right-full mr-4"
    } else {
      // 나머지 제품들은 오른쪽에 표시
      return "left-full ml-4"
    }
  }

  // 견적 진행상황으로 커스텀 페이지 이동
  const goToCustomPage = () => {
    router.push("/custom")
  }

  // 총 가격 계산
  const totalPrice = useMemo(() => {
    return Object.values(quoteProgress.selectedComponents).reduce((sum: number, comp: any) => {
      return sum + (comp?.price || 0)
    }, 0)
  }, [quoteProgress.selectedComponents])

  // 선택된 컴포넌트 개수
  const selectedCount = Object.keys(quoteProgress.selectedComponents).length

  if (authLoading || loading) {
    return <PremiumLoading message={loadingStage || "부품 데이터 확인 중…"}/>
  }

  return (
    <div className="min-h-screen bg-black text-white">
      {/* 메인 컨텐츠 영역 - 항상 우측 패널 공간 확보 */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 pr-80">
        <div className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold">부품 DB</h1>
          {/* 사용자 정보 표시 */}
          <div className="text-sm text-gray-400">
            {user ? `${user.displayName || user.email}님의 부품 선택` : "게스트 부품 선택"}
          </div>
        </div>

        {error && (
          <div className="bg-red-900/50 border border-red-500 text-white p-4 rounded-md mb-6">
            <p>{error}</p>
          </div>
        )}

        {/* Category tabs */}
        {categories.length > 0 ? (
          <Tabs value={selectedType} onValueChange={handleCategoryChange} className="mb-8">
            <TabsList className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-2">
              {categories.map((type) => (
                <TabsTrigger key={type} value={type} className="text-sm">
                  {formatCategoryName(type)}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        ) : (
          <div className="text-center py-6 mb-8 bg-gray-900 rounded-lg">
            <p className="text-gray-400">사용 가능한 카테고리가 없습니다.</p>
          </div>
        )}

        {/* Filter section - 상단 가로 배치 */}
        {availableFilters.length > 0 && (
          <PartsFilter
            category={selectedType}
            totalCount={currentComponents.length}
            filters={availableFilters}
            selectedFilters={filters}
            onFilterChange={handleFilterChange}
            onResetFilters={handleResetFilters}
          />
        )}

        {/* Search and sort options */}
        <div className="flex flex-col md:flex-row items-center justify-between gap-4 mb-8">
          <div className="w-full md:w-64">
            <PartsSearch onSearch={handleSearch} className="w-full" />
          </div>
          <div className="flex items-center space-x-4">
            <div className="flex items-center space-x-2">
              <span className="text-sm text-gray-400">정렬:</span>
              <select
                value={sortOption}
                onChange={(e) => handleSortChange(e.target.value as any)}
                className="bg-gray-800 text-white border border-gray-700 rounded px-2 py-1 text-sm"
              >
                <option value="recommend">추천순 (가격·규격)</option>
                <option value="ai-trend">AI 기술 트렌드순</option>
                <option value="price-asc">가격 낮은순</option>
                <option value="price-desc">가격 높은순</option>
              </select>
            </div>


          </div>
        </div>



        {sortOption === "recommend" && (
          <p className="text-xs text-gray-400 -mt-5 mb-6 leading-relaxed">
            기존 가격·규격 기반 참고 순위입니다. CPU·GPU는 기존 내장 성능표를 사용하므로 최신 D9 연구 벤치마크와는 다릅니다. 판매량이나 실제 품질 순위가 아닙니다.
          </p>
        )}

        {sortOption === "ai-trend" && (
          <div className="text-xs text-gray-400 -mt-5 mb-6 leading-relaxed space-y-2">
            <p>{currentTrend?`일반 소비자용 기술·가격 균형 지표 (기술 65% + 가격 35%, ${currentTrend.scores.length}/${currentTrend.eligible}개 평가, 범위 제외 ${currentTrend.excluded}개). 실측 성능·판매량·최신 출시 순위가 아닙니다.`:'AI 평가 전입니다. 현재는 가격 낮은 순으로 표시합니다.'}</p>
            {currentTrend&&<p>{currentTrend.features.map(f=>`${f.label} ${currentTrend.weights[f.key]}/5`).join(' · ')} · 전문용·범위 제외 또는 규격 누락 상품은 미평가</p>}
            <Button type="button" size="sm" variant="outline" disabled={trendBusy||!user} onClick={analyzeTechnology}>{trendBusy?'AI 평가 중…':'현재 분류 AI 기술 특성 평가'}</Button>
            {trendError&&<p role="alert" className="text-amber-300">{trendError}</p>}
          </div>
        )}

        {/* Results info with pagination */}
        <div className="flex flex-col md:flex-row justify-between items-center mb-6">
          <div className="text-gray-300 mb-4 md:mb-0">
            <p>
              전체 {filteredComponents.length}개 중 {startIndex + 1}-{Math.min(endIndex, filteredComponents.length)}개
              표시
              {searchQuery && ` ("${searchQuery}" 검색 결과)`}
            </p>
          </div>
          {totalPages > 1 && (
            <div className="text-sm text-gray-400">
              페이지 {currentPage} / {totalPages}
            </div>
          )}
        </div>

        {/* Main content */}
        <div className="relative">
          {/* Component list - 3열 그리드, 고정 크기 */}
          {!loading && (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 mb-8">
              {currentPageComponents.length > 0 ? (
                currentPageComponents.map((component, index) => {
                  const isAdded = addedComponents.has(component.id)
                  const isSelected =
                    quoteProgress.selectedComponents[mapFirebaseCategoryToComponentType(selectedType)]?.id ===
                    component.id
                  const aiScore = sortOption === "ai-trend" ? (trendScores?.get(component.id)??null) : null
                  const recommendation = sortOption === "recommend" ? recommendationRankById.get(component.id) : undefined

                  return (
                    <div key={component.id} className="relative">
                      <Card
                        className={`bg-gray-950 border-gray-800 transition-all duration-300 hover:scale-105 h-[500px] flex flex-col ${
                          isSelected ? "ring-2 ring-blue-500 bg-blue-950/20" : ""
                        }`}
                      >
                        <CardContent className="p-6 flex flex-col h-full">
                          {/* 이미지 영역 - 클릭 시 견적 페이지로 이동 */}
                          <div
                            className="w-full h-80 relative mb-4 cursor-pointer"
                            onClick={() => handleComponentSelect(component)}
                            onMouseEnter={() => setHoveredComponent(component.id)}
                            onMouseLeave={() => setHoveredComponent(null)}
                          >
                            <ProductImage
                              src={component.image || "/placeholder.svg"}
                              alt={component.name || "부품 이미지"}
                              className="object-contain w-full h-full"
                            />

                            {/* 추천순: 검증 가능한 후보만 순위 배지를 표시합니다. */}
                            {recommendation && (
                              <div
                                className={`absolute top-2 left-2 px-2 py-1 rounded-full text-xs font-medium flex items-center ${
                                  recommendation.tier === "recommended"
                                    ? "bg-emerald-700 text-white"
                                    : "bg-gray-700 text-gray-100"
                                }`}
                              >
                                <Target className="h-3 w-3 mr-1" />
                                {recommendation.tier === "recommended"
                                  ? `추천 #${recommendation.rank}`
                                  : recommendation.tier === "excluded" ? "추천 제외" : "확인 필요"}
                              </div>
                            )}

                            {/* AI 트렌드 점수 배지 */}
                            {sortOption === "ai-trend" && (
                              <div className="absolute top-2 left-2 bg-gradient-to-r from-blue-600 to-purple-600 text-white px-2 py-1 rounded-full text-xs font-medium flex items-center">
                                <TrendingUp className="h-3 w-3 mr-1" />
                                {aiScore === null ? "미평가" : `기술·가격 ${Math.round(aiScore)}`}
                              </div>
                            )}

                            {/* 선택됨 표시 */}
                            {isSelected && (
                              <div className="absolute top-2 right-2 bg-blue-600 text-white px-2 py-1 rounded-full text-xs font-medium flex items-center">
                                <CheckCircle className="h-3 w-3 mr-1" />
                                선택됨
                              </div>
                            )}
                          </div>

                          {/* 제품 정보 영역 - 고정 높이 */}
                          <div className="flex-1 flex flex-col justify-between">
                            <div className="mb-2">
                              <h3 className="text-lg font-semibold text-white line-clamp-2 h-14 leading-7">
                                {component.name}
                              </h3>
                              {recommendation && (
                                <p className="text-xs text-gray-400 line-clamp-1 mt-1" title={recommendation.reasons.join(" · ")}>
                                  {recommendation.reasons[0] || "추천 기준 검토 중"}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center justify-between">
                              <p className="text-xl font-bold text-white">{component.price?.toLocaleString()}원</p>

                              {/* 담기 버튼 - 상태에 따라 다른 표시 */}
                              <Button
                                onClick={(e) => handleQuickAdd(component, e)}
                                className={`px-4 py-2 text-sm transition-all duration-300 ${
                                  isAdded
                                    ? "bg-green-600 hover:bg-green-700 text-white"
                                    : isSelected
                                      ? "bg-blue-600 hover:bg-blue-700 text-white"
                                      : "bg-gray-600 hover:bg-gray-700 text-white"
                                }`}
                                size="sm"
                              >
                                {isAdded ? (
                                  <>
                                    <CheckCircle className="h-4 w-4 mr-1" />
                                    담김
                                  </>
                                ) : (
                                  <>
                                    <ShoppingCart className="h-4 w-4 mr-1" />
                                    담기
                                  </>
                                )}
                              </Button>
                            </div>
                          </div>
                        </CardContent>
                      </Card>

                      {/* 스크롤 가능한 툴팁 - 스크롤 기능 개선 */}
                      {hoveredComponent === component.id && (
                        <div
                          className={`absolute top-0 ${getTooltipPosition(index)} z-50 w-96 max-w-md bg-gray-800 border border-gray-600 rounded-lg shadow-2xl overflow-hidden`}
                          style={{
                            animation: "fadeIn 0.2s ease-out",
                          }}
                          onMouseEnter={() => setHoveredComponent(component.id)}
                          onMouseLeave={() => setHoveredComponent(null)}
                        >
                          <div className="p-6">
                            <div className="space-y-4">
                              <div className="border-b border-gray-600 pb-3">
                                <h4 className="font-bold text-lg text-white line-clamp-2">{component.name}</h4>
                                <p className="text-blue-400 font-semibold text-xl">
                                  {component.price?.toLocaleString()}원
                                </p>
                                <p className="text-gray-400 text-sm">{formatCategoryName(component.category || "")}</p>
                                {recommendation && (
                                  <div className="flex items-start mt-2 gap-1 text-sm text-emerald-300">
                                    <Target className="h-4 w-4 mt-0.5 shrink-0" />
                                    <span>{recommendation.reasons.join(" · ")}</span>
                                  </div>
                                )}
                                {sortOption === "ai-trend" && (
                                  <div className="flex items-center mt-2">
                                    <Sparkles className="h-4 w-4 text-blue-400 mr-1" />
                                    <span className="text-blue-400 text-sm">AI 기술·가격 균형 지표: {aiScore === null ? "미평가" : Math.round(aiScore)}</span>
                                  </div>
                                )}
                              </div>
                              <div className="pt-3">
                                <h5 className="font-semibold text-white mb-2">상세 정보</h5>
                                <div className="max-h-64 overflow-y-auto scrollbar-thin scrollbar-thumb-gray-600 scrollbar-track-gray-800">
                                  <p className="text-gray-300 text-sm leading-relaxed whitespace-pre-wrap pr-2">
                                    {component.specs || component.description || "상세 정보가 없습니다."}
                                  </p>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })
              ) : (
                <div className="col-span-full text-center py-12">
                  <p className="text-xl text-gray-400">
                    {searchQuery ? "검색 결과가 없습니다." : "이 카테고리에 부품이 없습니다."}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Pagination */}
        {!loading && totalPages > 1 && (
          <div className="flex justify-center">
            <Pagination>
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    onClick={() => currentPage > 1 && handlePageChange(currentPage - 1)}
                    className={currentPage <= 1 ? "pointer-events-none opacity-50" : "cursor-pointer"}
                  />
                </PaginationItem>
                {/* 첫 페이지 */}
                {currentPage > 3 && (
                  <>
                    <PaginationItem>
                      <PaginationLink onClick={() => handlePageChange(1)} className="cursor-pointer">
                        1
                      </PaginationLink>
                    </PaginationItem>
                    {currentPage > 4 && (
                      <PaginationItem>
                        <PaginationEllipsis />
                      </PaginationItem>
                    )}
                  </>
                )}
                {/* 현재 페이지 주변 */}
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  const pageNum = Math.max(1, Math.min(totalPages - 4, currentPage - 2)) + i
                  if (pageNum > totalPages) return null
                  return (
                    <PaginationItem key={pageNum}>
                      <PaginationLink
                        onClick={() => handlePageChange(pageNum)}
                        isActive={pageNum === currentPage}
                        className="cursor-pointer"
                      >
                        {pageNum}
                      </PaginationLink>
                    </PaginationItem>
                  )
                })}
                {/* 마지막 페이지 */}
                {currentPage < totalPages - 2 && (
                  <>
                    {currentPage < totalPages - 3 && (
                      <PaginationItem>
                        <PaginationEllipsis />
                      </PaginationItem>
                    )}
                    <PaginationItem>
                      <PaginationLink onClick={() => handlePageChange(totalPages)} className="cursor-pointer">
                        {totalPages}
                      </PaginationLink>
                    </PaginationItem>
                  </>
                )}
                <PaginationItem>
                  <PaginationNext
                    onClick={() => currentPage < totalPages && handlePageChange(currentPage + 1)}
                    className={currentPage >= totalPages ? "pointer-events-none opacity-50" : "cursor-pointer"}
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          </div>
        )}
      </div>

      {/* Fixed Quote Progress Panel - 항상 표시 */}
      <div
        className="fixed top-16 right-4 w-72 bg-gray-900 border border-gray-700 rounded-lg shadow-2xl z-40 flex flex-col"
        style={{ height: "calc(100vh - 80px)" }}
      >
        {/* 헤더 */}
        <div className="flex-shrink-0 p-4 border-b border-gray-700 bg-gray-800">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-white">PC 주요구성</h3>
            <Button
              variant="ghost"
              size="sm"
              onClick={goToCustomPage}
              className="text-blue-400 hover:text-blue-300 hover:bg-blue-900/20"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          {/* 사용자 정보 표시 */}
          <div className="text-xs text-gray-400 mt-1">
            {user ? `${user.displayName || user.email}님의 견적` : "게스트 견적"}
          </div>
        </div>

        {/* 스크롤 영역 - 유연한 높이 */}
        <div className="flex-1 overflow-hidden">
          <ScrollArea className="h-full">
            <div className="p-3 space-y-2">
              {componentOrder.map((category, index) => {
                const selected = quoteProgress.selectedComponents[category]
                const isCurrentCategory = mapFirebaseCategoryToComponentType(selectedType) === category

                return (
                  <div
                    key={category}
                    className={`p-3 rounded-lg border transition-all duration-200 ${
                      isCurrentCategory
                        ? "bg-red-900/30 border-red-500"
                        : selected
                          ? "bg-gray-800 border-gray-600"
                          : "bg-gray-800/50 border-gray-700"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-white mb-1">
                          {index + 1}. {componentNames[category as ComponentType]}
                        </div>
                        {selected ? (
                          <>
                            <div className="text-sm text-gray-300 line-clamp-2 mb-1 leading-tight">{selected.name}</div>
                            <div className="text-sm font-semibold text-blue-400">
                              + {selected.price?.toLocaleString()}원
                            </div>
                          </>
                        ) : (
                          <div className="text-xs text-gray-500 mt-1">선택되지 않음</div>
                        )}
                      </div>

                      <div className="flex items-center ml-2 space-x-1">
                        {selected && (
                          <>
                            <div className="w-8 h-8 relative flex-shrink-0">
                              <ProductImage
                                src={selected.image || "/placeholder.svg"}
                                alt={selected.name || ""}
                                className="object-contain w-full h-full rounded"
                              />
                            </div>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={(e) => {
                                e.stopPropagation()
                                handleRemoveComponent(category)
                              }}
                              className="w-6 h-6 p-0 text-red-400 hover:text-red-300 hover:bg-red-900/20"
                            >
                              <X className="h-3 w-3" />
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </ScrollArea>
        </div>

        {/* 하단 가격 및 버튼 영역 - 고정 높이 */}
        <div className="flex-shrink-0 p-4 border-t border-gray-700 bg-gray-800">
          <div className="text-center">
            <div className="text-sm text-gray-400 mb-2">예상 가격</div>
            <div className="text-xl font-bold text-blue-400 mb-3 break-words">{totalPrice.toLocaleString()}원</div>
            <div className="space-y-2">
              <Button onClick={goToCustomPage} className="w-full bg-blue-600 hover:bg-blue-700 text-white" size="sm">
                견적 계속하기 ({selectedCount}/8)
              </Button>
              <Button
                onClick={handleResetQuote}
                variant="outline"
                className="w-full border-red-500 text-red-400 hover:bg-red-900/20 hover:text-red-300 bg-transparent"
                size="sm"
              >
                <RotateCcw className="h-4 w-4 mr-1" />
                견적 초기화
              </Button>
            </div>
          </div>
        </div>
      </div>

      <style jsx>{`
        @keyframes fadeIn {
          from {
            opacity: 0;
            transform: translateY(10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        
        .scrollbar-thin {
          scrollbar-width: thin;
          scrollbar-color: #4b5563 #1f2937;
        }
        
        .scrollbar-thin::-webkit-scrollbar {
          width: 6px;
        }
        
        .scrollbar-thin::-webkit-scrollbar-track {
          background: #1f2937;
          border-radius: 3px;
        }
        
        .scrollbar-thin::-webkit-scrollbar-thumb {
          background: #4b5563;
          border-radius: 3px;
        }
        
        .scrollbar-thin::-webkit-scrollbar-thumb:hover {
          background: #6b7280;
        }
      `}</style>
    </div>
  )
}
