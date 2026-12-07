"use client"

import { useState, useEffect, useMemo, useCallback, useRef } from "react"
import Image from "next/image"
import { useRouter, useSearchParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet"
import { ChevronLeft, ChevronRight, ChevronDown, X, Trash2 } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { ScrollArea } from "@/components/ui/scroll-area"
import { motion, AnimatePresence } from "framer-motion"
import { useAuthState } from "react-firebase-hooks/auth"
import { auth } from "@/lib/firebase"
import {
  componentOrder,
  componentNames,
  type ComponentType,
  type ComponentOption,
} from "@/app/data/components"
import {
  fetchComponentsWithEnhancedCache as fetchComponents,
  type FirebaseComponentData,
} from "@/lib/firebase-cache-enhanced"
import {
  selectCatalogItems,
  selectCatalogByCategory,
  reconcileSelectedCatalog,
} from "@/lib/step4-catalog-visibility"

type SelectedComponents = Partial<Record<ComponentType, ComponentOption & { description: string }>>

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

// 견적 진행상황 저장/불러오기 함수들 - 사용자별 키 사용
function loadQuoteProgress(
  userId?: string,
): { selectedComponents: SelectedComponents; currentStep: ComponentType } | null {
  try {
    const progressKey = getQuoteProgressKey(userId)
    const pcConfigKey = getPcConfigKey(userId)

    // 1. sessionStorage에서 먼저 확인
    const sessionSaved = sessionStorage.getItem(progressKey)
    if (sessionSaved) {
      const sessionData = JSON.parse(sessionSaved)
      console.log(`📱 sessionStorage에서 견적 진행상황 로드 [${userId || "guest"}]:`, sessionData)
      return {
        selectedComponents: sessionData.selectedComponents || {},
        currentStep: sessionData.currentStep || "vga",
      }
    }

    // 2. localStorage의 pc_config도 확인
    const localSaved = localStorage.getItem(pcConfigKey)
    if (localSaved) {
      const localData = JSON.parse(localSaved)
      console.log(`💾 localStorage에서 pc_config 로드 [${userId || "guest"}]:`, localData)
      // pc_config 형식을 quoteProgress 형식으로 변환
      const convertedData = {
        selectedComponents: localData,
        currentStep: "vga",
        timestamp: Date.now(),
      }
      // sessionStorage에도 저장
      sessionStorage.setItem(progressKey, JSON.stringify(convertedData))
      return {
        selectedComponents: localData,
        currentStep: "vga",
      }
    }

    console.log(`⚠️ 저장된 견적 진행상황이 없습니다 [${userId || "guest"}]`)
    return null
  } catch (error) {
    console.error("견적 진행상황 불러오기 실패:", error)
    return null
  }
}

function saveQuoteProgress(components: SelectedComponents, currentStep: ComponentType, userId?: string) {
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

    console.log(`💾 견적 진행상황 저장됨 [${userId || "guest"}]:`, progressData)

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

// Firebase 데이터를 커스텀 페이지 형식으로 변환하는 함수 - 전체 데이터 사용
function convertFirebaseToCustomFormat(
  firebaseData: Record<string, FirebaseComponentData[]>,
  selectedComponents: SelectedComponents,
): Record<ComponentType, ComponentOption[]> {
  const customData: Record<ComponentType, ComponentOption[]> = {
    cpu: [],
    vga: [],
    memory: [],
    ssd: [],
    mb: [],
    power: [],
    case: [],
    cooler: [],
  }

  // Firebase 카테고리 이름을 커스텀 형식으로 매핑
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

  // Firebase 데이터를 커스텀 형식으로 변환 - 전체 데이터 사용 (10개 제한 제거)
  Object.entries(firebaseData).forEach(([firebaseCategory, components]) => {
    const customCategory = categoryMapping[firebaseCategory]
    if (customCategory && components) {
      console.log(`🔄 [${customCategory}] 전체 제품 목록 구성 시작 (${components.length}개 제품)`)
      // 추천순 정렬 - 전체 데이터 사용
      const sortedComponents = selectCatalogItems(components)
        .filter((comp) => comp.name && comp.price)
        .sort((a, b) => {
          const priceScoreA = Math.abs(a.price - 500000)
          const priceScoreB = Math.abs(b.price - 500000)
          const nameScoreA = a.name.length
          const nameScoreB = b.name.length
          const descScoreA = a.description || a.specs ? 100 : 0
          const descScoreB = b.description || b.specs ? 100 : 0
          const totalScoreA = nameScoreA + descScoreA - priceScoreA / 10000
          const totalScoreB = nameScoreB + descScoreB - priceScoreB / 10000
          return totalScoreB - totalScoreA
        })

      // 전체 컴포넌트 사용 (10개 제한 제거)
      customData[customCategory] = sortedComponents.map((comp, index) => ({
        id: comp.id || "",
        name: comp.name || "",
        price: comp.price || 0,
        image: comp.image || "/placeholder.svg",
        description: comp.description || comp.specs || "상세 정보가 없습니다.",
        rank: index + 1,
        reviewRequired: comp.catalogScreening?.status === "unverified",
      }))
      console.log(`✅ [${customCategory}] 최종 ${customData[customCategory].length}개 제품 구성 완료`)
    }
  })

  return customData
}

// 제네시스 스타일 로딩 컴포넌트
function PremiumLoading({ progress }: { progress: number }) {
  return (
    <div className="fixed inset-0 z-50 bg-black flex items-center justify-center">
      <div className="absolute inset-0 bg-gradient-to-br from-gray-900 via-black to-gray-900" />
      <div className="relative z-10 flex flex-col items-center justify-center w-full max-w-2xl px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.2 }}
          className="text-center mb-16"
        >
          <h1 className="text-4xl md:text-6xl font-light text-white tracking-[0.2em] mb-4">COMPUTERZONE</h1>
          <p className="text-sm md:text-base text-gray-400 tracking-[0.1em] font-light">CUSTOM PC CONFIGURATOR</p>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.5 }}
          className="w-full max-w-md"
        >
          <div className="relative mb-8">
            <div className="w-full h-[2px] bg-gray-800 rounded-full overflow-hidden">
              <motion.div
                className="h-full bg-gradient-to-r from-blue-500 to-white rounded-full"
                initial={{ width: "0%" }}
                animate={{ width: `${progress}%` }}
                transition={{ duration: 0.3, ease: "easeOut" }}
              />
            </div>
            <motion.div
              className="absolute top-0 h-[2px] bg-white rounded-full blur-sm opacity-60"
              initial={{ width: "0%" }}
              animate={{ width: `${progress}%` }}
              transition={{ duration: 0.3, ease: "easeOut" }}
            />
          </div>
          <div className="flex justify-between items-center">
            <motion.span
              key={Math.floor(progress)}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-2xl md:text-3xl font-light text-white tracking-wider"
            >
              {Math.floor(progress)}%
            </motion.span>
            <span className="text-sm text-gray-500 tracking-wider">LOADING</span>
          </div>
        </motion.div>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 1 }}
          className="mt-12 text-center"
        >
          <div className="flex items-center justify-center space-x-1">
            {["전", "체", " ", "제", "품", " ", "로", "딩", " ", "중"].map((char, index) => (
              <motion.span
                key={index}
                initial={{ opacity: 0.3 }}
                animate={{ opacity: [0.3, 1, 0.3] }}
                transition={{
                  duration: 1.5,
                  repeat: Number.POSITIVE_INFINITY,
                  delay: index * 0.1,
                }}
                className="text-gray-400 text-sm tracking-wider"
              >
                {char === " " ? "\u00A0" : char}
              </motion.span>
            ))}
          </div>
        </motion.div>
      </div>
      <div className="absolute top-8 left-8 w-12 h-12 border-l-2 border-t-2 border-gray-700" />
      <div className="absolute top-8 right-8 w-12 h-12 border-r-2 border-t-2 border-gray-700" />
      <div className="absolute bottom-8 left-8 w-12 h-12 border-l-2 border-b-2 border-gray-700" />
      <div className="absolute bottom-8 right-8 w-12 h-12 border-r-2 border-b-2 border-gray-700" />
    </div>
  )
}

// 성능 최적화된 애니메이션
const containerVariants = {
  hidden: { opacity: 0, x: -50 },
  visible: {
    opacity: 1,
    x: 0,
    transition: {
      duration: 0.6,
      ease: "easeOut",
      staggerChildren: 0.1,
    },
  },
}

const itemVariants = {
  hidden: { opacity: 0, x: -30 },
  visible: {
    opacity: 1,
    x: 0,
    transition: {
      duration: 0.5,
      ease: "easeOut",
    },
  },
}

export default function CustomBuild() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [user, authLoading, authError] = useAuthState(auth)
  const [loading, setLoading] = useState(true)
  const [loadingProgress, setLoadingProgress] = useState(0)
  const [currentComponent, setCurrentComponent] = useState<ComponentType>("vga")
  const [selectedComponents, setSelectedComponents] = useState<SelectedComponents>({})
  const [componentOptions, setComponentOptions] = useState<Record<ComponentType, ComponentOption[]>>({
    cpu: [],
    vga: [],
    memory: [],
    ssd: [],
    mb: [],
    power: [],
    case: [],
    cooler: [],
  })

  // 상태 추가
  const [dataLoaded, setDataLoaded] = useState(false)
  const [catalogLoadError, setCatalogLoadError] = useState<string | null>(null)
  const [urlProcessed, setUrlProcessed] = useState(false)
  const startTimeRef = useRef<number>(Date.now())
  const intervalRef = useRef<NodeJS.Timeout | null>(null)
  const prevUserRef = useRef<string | null>(null)

  // 로딩 진행률 애니메이션
  useEffect(() => {
    const targetTime = 2000
    startTimeRef.current = Date.now()
    const updateProgress = () => {
      const elapsed = Date.now() - startTimeRef.current
      if (!dataLoaded) {
        const progress = Math.min((elapsed / targetTime) * 70, 70)
        setLoadingProgress(progress)
      } else {
        setLoadingProgress((prev) => {
          const newProgress = Math.min(prev + 4, 100)
          if (newProgress >= 100) {
            if (intervalRef.current) {
              clearInterval(intervalRef.current)
              intervalRef.current = null
            }
            setTimeout(() => setLoading(false), 500)
          }
          return newProgress
        })
      }
    }
    updateProgress()
    intervalRef.current = setInterval(updateProgress, 50)
    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current)
        intervalRef.current = null
      }
    }
  }, [dataLoaded])

  // Firestore 보안 규칙이 인증 사용자를 요구하므로 Auth 초기화가 끝난 뒤 읽는다.
  // 부품 DB 화면과 같은 완전조회 캐시를 사용하여 5천여 개 문서 중복 요청을 줄인다.
  useEffect(() => {
    if (authLoading) return
    let cancelled = false

    const loadFirebaseData = async () => {
      try {
        if (authError) throw authError
        if (!user) {
          throw Object.assign(new Error('부품 데이터 조회에는 로그인이 필요합니다.'), {
            code: 'auth/login-required',
          })
        }
        console.log('🚀 [커스텀] 인증 확인 후 전체 제품 데이터 로딩 시작...')
        const firebaseData = selectCatalogByCategory(await fetchComponents())
        const convertedData = convertFirebaseToCustomFormat(firebaseData, {})
        const missingCategories = componentOrder.filter(category => convertedData[category].length === 0)
        if (missingCategories.length) {
          throw new Error(`선택 가능한 부품이 없는 카테고리: ${missingCategories.join(', ')}`)
        }
        if (cancelled) return
        setCatalogLoadError(null)
        setComponentOptions(convertedData)
        setSelectedComponents(previous => reconcileSelectedCatalog(previous, convertedData))
        Object.entries(convertedData).forEach(([category, items]) => {
          console.log(`📦 [커스텀] ${category}: ${items.length}개 선택 가능 제품`)
        })
      } catch (error) {
        // 숨기지 않고 Firebase 오류 코드를 표시하여 Rules/네트워크/색인을 구분한다.
        if (cancelled) return
        const code = typeof (error as { code?: unknown })?.code === 'string'
          ? (error as { code: string }).code
          : null
        console.error('❌ [커스텀] Firestore 조회 실패:', error)
        const reason = code === 'permission-denied'
          ? 'Firestore 읽기 권한이 거부되었습니다. 로그인 상태와 보안 규칙을 확인해 주세요.'
          : code === 'auth/login-required'
            ? '부품 DB 조회에는 로그인이 필요합니다. 로그인한 뒤 다시 시도해 주세요.'
            : '부품 DB를 불러오지 못했습니다. Firebase 연결과 브라우저 콘솔 오류를 확인해 주세요.'
        setCatalogLoadError(code ? `${reason} (오류 코드: ${code})` : reason)
        setComponentOptions({cpu: [], vga: [], memory: [], ssd: [], mb: [], power: [], case: [], cooler: []})
      } finally {
        if (!cancelled) setDataLoaded(true)
      }
    }

    void loadFirebaseData()
    return () => { cancelled = true }
  }, [authLoading, authError, user?.uid])

  // 사용자 변경 감지 및 견적 진행상황 로드
  useEffect(() => {
    const currentUserId = user?.uid || null
    const prevUserId = prevUserRef.current

    // 사용자가 변경된 경우 (로그인/로그아웃/계정 변경)
    if (prevUserId !== currentUserId) {
      console.log(`👤 [커스텀] 사용자 변경 감지: ${prevUserId} → ${currentUserId}`)

      // 이전 사용자와 다른 경우 현재 상태 초기화
      if (prevUserId !== null) {
        console.log("🔄 계정 변경으로 인한 상태 초기화")
        setSelectedComponents({})
        setCurrentComponent("vga")
      }

      // 새로운 사용자의 견적 진행상황 불러오기
      const savedProgress = loadQuoteProgress(currentUserId)
      if (savedProgress) {
        console.log(`저장된 견적 진행상황 [${currentUserId || "guest"}]:`, savedProgress)
        setSelectedComponents(dataLoaded ? reconcileSelectedCatalog(savedProgress.selectedComponents, componentOptions) : savedProgress.selectedComponents)
        setCurrentComponent(savedProgress.currentStep)
      }

      prevUserRef.current = currentUserId
    }

    // storage 이벤트 리스너 추가 (다른 탭에서의 변경사항 감지)
    const handleStorageChange = (event: StorageEvent) => {
      const currentUserId = user?.uid || "guest"
      const expectedProgressKey = getQuoteProgressKey(currentUserId)
      const expectedPcConfigKey = getPcConfigKey(currentUserId)

      // 현재 사용자의 키만 처리
      if (event.key === expectedProgressKey || event.key === expectedPcConfigKey) {
        console.log(`🔄 Storage 변경 감지 [${currentUserId}]:`, event.key)
        const progress = loadQuoteProgress(currentUserId)
        if (progress) {
          setSelectedComponents(dataLoaded ? reconcileSelectedCatalog(progress.selectedComponents, componentOptions) : progress.selectedComponents)
          setCurrentComponent(progress.currentStep)
        }
      }
    }

    window.addEventListener("storage", handleStorageChange)
    return () => {
      window.removeEventListener("storage", handleStorageChange)
    }
  }, [user?.uid, dataLoaded, componentOptions])

  // URL 파라미터 처리 - 카테고리 매핑 수정
  useEffect(() => {
    if (loading || urlProcessed) return
    const category = searchParams.get("category") as string | null
    const selectedId = searchParams.get("selected")
    const type = searchParams.get("type") as ComponentType | null
    const id = searchParams.get("id")

    // 부품 DB에서 카테고리와 선택된 제품 ID가 함께 온 경우
    if (category && selectedId) {
      console.log(`🎯 부품 DB에서 선택된 제품: ${category} - ${selectedId}`)
      // Firebase 카테고리를 ComponentType으로 매핑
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

      const mappedCategory = categoryMapping[category] || (category as ComponentType)
      const userId = user?.uid

      // localStorage와 sessionStorage에서 해당 제품 정보 가져오기
      try {
        const pcConfigKey = getPcConfigKey(userId)
        const progressKey = getQuoteProgressKey(userId)

        const configStr = localStorage.getItem(pcConfigKey)
        const progressStr = sessionStorage.getItem(progressKey)
        let selectedComponent = null

        // localStorage에서 먼저 확인
        if (configStr) {
          const config = JSON.parse(configStr)
          selectedComponent = config[mappedCategory] || config[category]
        }

        // sessionStorage에서도 확인
        if (!selectedComponent && progressStr) {
          const progress = JSON.parse(progressStr)
          selectedComponent = progress.selectedComponents?.[mappedCategory] || progress.selectedComponents?.[category]
        }

        const canonicalComponent = componentOptions[mappedCategory]?.find(item => item.id === selectedId)
        if (selectedComponent && selectedComponent.id === selectedId && canonicalComponent) {
          console.log(`✅ 선택된 제품 정보 확인: ${mappedCategory}`, selectedComponent)
          // 견적 진행상황에 추가
          const updatedComponents = {
            ...selectedComponents,
            [mappedCategory]: canonicalComponent,

          }
          console.log("🔄 선택된 컴포넌트 업데이트:", updatedComponents)
          setSelectedComponents(updatedComponents)
          saveQuoteProgress(updatedComponents, mappedCategory, userId)
          setCurrentComponent(mappedCategory)
          console.log(`🎯 카테고리 ${mappedCategory}로 이동 완료`)
        } else {
          console.log(`⚠️ 선택된 제품 정보를 찾을 수 없음: ${mappedCategory} - ${selectedId}`)
          // 카테고리만 설정
          setCurrentComponent(mappedCategory)
        }
      } catch (error) {
        console.error("제품 정보 로딩 실패:", error)
        // 에러 발생 시에도 카테고리는 설정
        const mappedCategory = categoryMapping[category] || (category as ComponentType)
        setCurrentComponent(mappedCategory)
      }

      // URL 파라미터 정리
      const newUrl = new URL(window.location.href)
      newUrl.searchParams.delete("category")
      newUrl.searchParams.delete("selected")
      window.history.replaceState({}, "", newUrl.toString())
      setUrlProcessed(true)
      return
    }

    // 기존 로직 - select-type에서 온 경우
    if (type && id && componentOptions[type]) {
      const component = componentOptions[type]?.find((c) => c.id === id)
      if (component) {
        const updatedComponents = {
          ...selectedComponents,
          [type]: { ...component, description: component.description },
        }
        setSelectedComponents(updatedComponents)
        saveQuoteProgress(updatedComponents, type, user?.uid)
        setCurrentComponent(type)
      } else {
        setCurrentComponent(type)
      }
      // URL 파라미터 정리
      const newUrl = new URL(window.location.href)
      newUrl.searchParams.delete("type")
      newUrl.searchParams.delete("id")
      window.history.replaceState({}, "", newUrl.toString())
      setUrlProcessed(true)
    }

    if (!category && !selectedId && !type && !id) {
      setUrlProcessed(true)
    }
  }, [loading, urlProcessed, searchParams, componentOptions, selectedComponents, user?.uid])

  const handleSelect = useCallback(
    (component: ComponentOption) => {
      const updated = {
        ...selectedComponents,
        [currentComponent]: { ...component, description: component.description },
      }
      setSelectedComponents(updated)
      saveQuoteProgress(updated, currentComponent, user?.uid)
    },
    [currentComponent, selectedComponents, user?.uid],
  )

  // 제품 제거 함수
  const handleRemoveComponent = useCallback(
    (componentType: ComponentType) => {
      const updated = { ...selectedComponents }
      delete updated[componentType]
      setSelectedComponents(updated)
      saveQuoteProgress(updated, currentComponent, user?.uid)
    },
    [currentComponent, selectedComponents, user?.uid],
  )

  const currentIndex = useMemo(() => componentOrder.indexOf(currentComponent), [currentComponent])

  const goToNext = useCallback(() => {
    const nextIndex = currentIndex + 1
    if (nextIndex < componentOrder.length) {
      const nextComponent = componentOrder[nextIndex] as ComponentType
      setCurrentComponent(nextComponent)
      saveQuoteProgress(selectedComponents, nextComponent, user?.uid)
    } else if (currentComponent === "power") {
      try {
        const userId = user?.uid
        const customDataKey = getCustomQuoteDataKey(userId)

        const liveSelected = reconcileSelectedCatalog(selectedComponents, componentOptions)
        if (Object.keys(liveSelected).length !== Object.keys(selectedComponents).length) {
          alert('저장된 일부 부품이 현재 DB의 선택 가능 목록과 일치하지 않습니다. 부품을 다시 선택해 주세요.')
          setSelectedComponents(liveSelected)
          return
        }
        const quoteData = Object.fromEntries(
          Object.entries(liveSelected)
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

        // 사용자별 견적 데이터 저장
        sessionStorage.setItem(customDataKey, JSON.stringify(quoteData))
        console.log(`견적서 ���이터 저장됨 [${userId || "guest"}]:`, Object.keys(quoteData))
        router.push("/quote?source=custom")
      } catch (error) {
        console.error("견적서 데이터 저장 오류:", error)
        alert("견적서 생성 중 오류가 발생했습니다.")
      }
    }
  }, [currentIndex, currentComponent, selectedComponents, componentOptions, router, user?.uid])

  const goToPrev = useCallback(() => {
    const prevIndex = currentIndex - 1
    if (prevIndex >= 0) {
      const prevComponent = componentOrder[prevIndex] as ComponentType
      setCurrentComponent(prevComponent)
      saveQuoteProgress(selectedComponents, prevComponent, user?.uid)
    }
  }, [currentIndex, selectedComponents, user?.uid])

  // 가격 계산 로직
  const totalPrice = useMemo(() => {
    return Object.values(selectedComponents).reduce((sum, component) => {
      if (component && typeof component.price === "number" && !isNaN(component.price)) {
        return sum + component.price
      }
      return sum
    }, 0)
  }, [selectedComponents])

  const handleClose = useCallback(() => {
    saveQuoteProgress(selectedComponents, currentComponent, user?.uid)
    router.push("/")
  }, [router, selectedComponents, currentComponent, user?.uid])

  // 현재 카테고리의 전체 제품 목록
  const currentCategoryProducts = useMemo(() => {
    const products = componentOptions[currentComponent] || []
    console.log(`🎯 [${currentComponent}] 전체 제품 목록 표시: ${products.length}개`)
    return products
  }, [componentOptions, currentComponent])

  if (loading) {
    return <PremiumLoading progress={loadingProgress} />
  }

  if (catalogLoadError) {
    return <div role="alert" className="min-h-screen bg-black text-white p-12 text-center">
      <p className="text-xl text-red-300 mb-6">{catalogLoadError}</p>
      <button onClick={() => window.location.reload()} className="border border-gray-400 rounded px-6 py-3">다시 시도</button>
    </div>
  }

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={containerVariants}
      className="min-h-screen bg-black text-white custom-scrollbar-container"
    >
      {/* Top Navigation */}
      <motion.div variants={itemVariants} className="border-b border-gray-800">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex items-center h-16 space-x-8">
            {/* 사용자 정보 표시 */}
            <div className="text-sm text-gray-400">
              {user ? `${user.displayName || user.email}님의 PC 구성` : "게스트 PC 구성"}
            </div>

            {/* Component selection dropdown */}
            <Sheet>
              <SheetTrigger asChild>
                <button className="flex items-center space-x-2 text-gray-400 hover:text-white transition-colors duration-300">
                  <span>{selectedComponents[currentComponent]?.name || "부품 선택"}</span>
                  <ChevronDown className="h-4 w-4" />
                </button>
              </SheetTrigger>
              <SheetContent side="left" className="w-[400px] sm:w-[540px] bg-gray-900 text-white">
                <div className="grid gap-4 py-4">
                  {componentOrder.map((comp) => (
                    <motion.button
                      key={comp}
                      whileHover={{ x: 5 }}
                      className="text-left px-4 py-2 hover:bg-gray-800 rounded-lg transition-colors duration-300"
                      onClick={() => {
                        setCurrentComponent(comp as ComponentType)
                        saveQuoteProgress(selectedComponents, comp as ComponentType, user?.uid)
                      }}
                    >
                      <div className="font-medium">{componentNames[comp as keyof typeof componentNames]}</div>
                      <div className="text-sm text-gray-400">{selectedComponents[comp]?.name || "선택되지 않음"}</div>
                    </motion.button>
                  ))}
                </div>
              </SheetContent>
            </Sheet>

            {/* Component navigation */}
            <div className="flex-1 flex items-center justify-between overflow-x-auto scrollbar-hide">
              {componentOrder.map((comp) => (
                <button
                  key={comp}
                  onClick={() => {
                    setCurrentComponent(comp as ComponentType)
                    saveQuoteProgress(selectedComponents, comp as ComponentType, user?.uid)
                  }}
                  className={`px-4 py-2 whitespace-nowrap transition-all duration-300 ${
                    currentComponent === comp
                      ? "text-white border-b-2 border-white"
                      : "text-gray-400 hover:text-white hover:border-b-2 hover:border-gray-400"
                  }`}
                >
                  {componentNames[comp as keyof typeof componentNames]}
                </button>
              ))}
            </div>

            {/* Close button */}
            <button className="p-2 hover:bg-gray-800 rounded-full transition-colors duration-300" onClick={handleClose}>
              <X className="h-6 w-6" />
            </button>
          </div>
        </div>
      </motion.div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="grid grid-cols-12 gap-8">
          {/* Previously selected components */}
          <motion.div
            variants={itemVariants}
            className="col-span-12 md:col-span-3 space-y-4 max-h-[calc(100vh-200px)] overflow-y-auto"
          >
            {componentOrder.map((comp, index) => {
              const selected = selectedComponents[comp]
              return (
                <motion.div
                  key={comp}
                  initial={{ opacity: 0, x: -30 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: index * 0.1 }}
                  whileHover={{ scale: 1.02, x: 5 }}
                  whileTap={{ scale: 0.98 }}
                  className="bg-gray-900 p-4 rounded-lg hover:bg-gray-800 transition-all duration-300 group"
                >
                  <div className="flex items-center justify-between">
                    <div
                      className="flex-1 cursor-pointer"
                      onClick={() => {
                        setCurrentComponent(comp as ComponentType)
                        saveQuoteProgress(selectedComponents, comp as ComponentType, user?.uid)
                      }}
                    >
                      <div className="text-sm text-gray-400">
                        {index + 1}. {componentNames[comp as keyof typeof componentNames]}
                      </div>
                      {selected ? (
                        <>
                          <div className="font-medium text-white">{selected.name}</div>
                          <div className="text-sm text-blue-400">+ {selected.price?.toLocaleString()}원</div>
                        </>
                      ) : (
                        <div className="text-sm text-gray-500">선택되지 않음</div>
                      )}
                    </div>
                    {/* 제품 제거 버튼 */}
                    {selected && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          handleRemoveComponent(comp as ComponentType)
                        }}
                        className="opacity-0 group-hover:opacity-100 p-2 text-red-400 hover:text-red-300 hover:bg-red-900/20 rounded transition-all duration-200"
                        title="제품 제거"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </motion.div>
              )
            })}
          </motion.div>

          {/* Current component display */}
          <motion.div variants={itemVariants} className="col-span-12 md:col-span-5">
            <div className="space-y-6">
              {/* Product Image */}
              <div className="aspect-[4/3] relative bg-gray-900 rounded-lg overflow-hidden">
                <AnimatePresence mode="wait">
                  {selectedComponents[currentComponent] ? (
                    <motion.div
                      key={selectedComponents[currentComponent]?.id}
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.8 }}
                      transition={{ duration: 0.3 }}
                      className="w-full h-full"
                    >
                      <Image
                        src={selectedComponents[currentComponent]?.image || "/placeholder.svg"}
                        alt={selectedComponents[currentComponent]?.name || ""}
                        fill
                        className="object-contain p-6"
                        priority
                      />
                    </motion.div>
                  ) : (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="flex items-center justify-center h-full text-gray-400"
                    >
                      제품을 선택해주세요
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Description Card */}
              <Card className="bg-gray-900 border-gray-800 text-white">
                <CardContent className="p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-xl font-semibold">제품 상세 정보</h3>
                    {selectedComponents[currentComponent] && (
                      <button
                        onClick={() => handleRemoveComponent(currentComponent)}
                        className="p-2 text-red-400 hover:text-red-300 hover:bg-red-900/20 rounded transition-all duration-200"
                        title="현재 제품 제거"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  {selectedComponents[currentComponent] && (
                    <div className="mb-4 pb-4 border-b border-gray-700">
                      <h4 className="text-lg font-medium text-white mb-2">
                        {selectedComponents[currentComponent]?.name}
                      </h4>
                      <div className="text-xl font-bold text-blue-400">
                        {selectedComponents[currentComponent]?.price?.toLocaleString()}원
                      </div>
                    </div>
                  )}
                  <div className="mb-3">
                    <h5 className="text-sm font-medium text-gray-300 mb-2">제품 설명</h5>
                    <ScrollArea className="h-[300px]">
                      <AnimatePresence mode="wait">
                        <motion.div
                          key={selectedComponents[currentComponent]?.id || "empty"}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.2 }}
                          className="text-gray-400 text-sm leading-relaxed space-y-3"
                        >
                          {selectedComponents[currentComponent] ? (
                            <div className="space-y-4">
                              <div>
                                <p className="whitespace-pre-wrap">
                                  {selectedComponents[currentComponent]?.description || "상세 설명이 없습니다."}
                                </p>
                              </div>
                              <div className="border-t border-gray-700 pt-4">
                                <h6 className="text-xs font-medium text-gray-300 mb-2">카테고리 정보</h6>
                                <p className="text-xs text-gray-500">
                                  {componentNames[currentComponent]} • 선택된 제품
                                </p>
                              </div>
                              <div className="bg-gray-800/50 p-4 rounded-lg">
                                <h6 className="text-xs font-medium text-gray-300 mb-2">구매 가이드</h6>
                                <p className="text-xs text-gray-400 leading-relaxed">
                                  이 제품은 현재 카테고리에서 선택된 제품입니다. 성능과 가격을 종합적으로 고려하여
                                  안정적인 PC 구성에 적합합니다.
                                </p>
                              </div>
                            </div>
                          ) : (
                            <div className="text-center py-8">
                              <p className="text-gray-500 mb-4">제품을 선택하면 상세 정보가 표시됩니다.</p>
                              <div className="text-xs text-gray-600">오른쪽 목록에서 원하는 제품을 클릭해보세요.</div>
                            </div>
                          )}
                        </motion.div>
                      </AnimatePresence>
                    </ScrollArea>
                  </div>
                </CardContent>
              </Card>
            </div>
          </motion.div>

          {/* Component options */}
          <motion.div variants={itemVariants} className="col-span-12 md:col-span-4">
            <div className="space-y-4 max-h-[calc(100vh-200px)] overflow-y-auto custom-scrollbar">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold">
                  {currentIndex + 1}. {componentNames[currentComponent]}
                </h2>
                <div className="text-sm text-gray-400">전체 {currentCategoryProducts.length}개</div>
              </div>
              <div className="text-sm text-blue-400 mb-4 flex items-center">🔍 전체 제품 목록</div>
              <AnimatePresence>
                {currentCategoryProducts.map((option, index) => (
                  <motion.div
                    key={option.id}
                    initial={{ opacity: 0, x: 30 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -30 }}
                    transition={{ duration: 0.3, delay: index * 0.01 }}
                    whileHover={{ scale: 1.02, x: -5 }}
                    whileTap={{ scale: 0.98 }}
                    className={`p-4 rounded-lg cursor-pointer transition-all duration-300 ${
                      selectedComponents[currentComponent]?.id === option.id
                        ? "bg-blue-900/30 border border-blue-500"
                        : "bg-gray-900 hover:bg-gray-800 border border-transparent"
                    }`}
                    onClick={() => handleSelect(option)}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="font-medium">{option.name}</div>
                        {option.reviewRequired && <div className="text-xs text-amber-300 mt-1">일부 규격 미확인 · 최종 견적 검증에서 안내</div>}
                        <div className="text-sm text-blue-400 mb-2">+ {option.price?.toLocaleString()}원</div>
                        <p className="text-xs text-gray-500 line-clamp-2">{option.description}</p>
                      </div>
                      <div className="ml-2 flex flex-col items-end gap-1">
                        {selectedComponents[currentComponent]?.id === option.id ? (
                          <div className="text-xs bg-blue-600 text-white px-2 py-1 rounded">선택됨</div>
                        ) : (
                          <div className="text-xs bg-gray-600 text-white px-2 py-1 rounded">#{index + 1}</div>
                        )}
                      </div>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
              {currentCategoryProducts.length === 0 && (
                <div className="text-center text-gray-400 py-8">이 카테고리에는 아직 제품이 없습니다</div>
              )}
              <div className="text-center py-4">
                <Button
                  variant="outline"
                  onClick={() => {
                    saveQuoteProgress(selectedComponents, currentComponent, user?.uid)
                    router.push(`/parts-db?category=${currentComponent}`)
                  }}
                  className="bg-transparent text-white border-white hover:bg-gray-800"
                >
                  부품 DB에서 더 보기 →
                </Button>
              </div>
            </div>
          </motion.div>
        </div>

        {/* Bottom navigation */}
        <motion.div
          variants={itemVariants}
          className="flex flex-col md:flex-row justify-between items-center mt-8 px-4 gap-4"
        >
          <div className="text-xl font-bold">
            예상 가격: <span className="text-blue-400">{totalPrice.toLocaleString()}원</span>
          </div>
          <div className="flex space-x-4">
            <Button
              onClick={goToPrev}
              disabled={currentIndex === 0}
              variant="outline"
              className="px-8 bg-transparent text-white border-white hover:bg-gray-800 hover:text-white transition-colors duration-300"
            >
              <ChevronLeft className="mr-2 h-4 w-4" />
              이전
            </Button>
            <Button onClick={goToNext} className="px-8 bg-blue-600 hover:bg-blue-700 text-white">
              {currentComponent === "power" ? "견적서 보기" : "다음"}
              {currentComponent !== "power" && <ChevronRight className="ml-2 h-4 w-4" />}
            </Button>
          </div>
        </motion.div>
      </div>
    </motion.div>
  )
}
