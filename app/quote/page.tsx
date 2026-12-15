"use client"

import { useState, useEffect, useLayoutEffect, useRef, useMemo, Suspense } from "react"
import { useSearchParams, useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Minus, Plus, ArrowLeft, Save, Share, Trash, Edit, Camera, Brain, RefreshCw } from "lucide-react"
import { auth, db } from "../../lib/firebase"
import {
  collection,
  addDoc,
  getDocs,
  query,
  where,
  deleteDoc,
  doc,
  updateDoc,
  getDoc,
  serverTimestamp,
} from "firebase/firestore"
import { useAuthState } from "react-firebase-hooks/auth"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Separator } from "@/components/ui/separator"
import {PremiumLoading} from "@/components/premium-loading"
import { ProductImage } from "@/components/product-image"
import { summarizeBuildVerification, BUILD_ASSEMBLY_NOTICE } from "@/lib/build-verification-presentation"
import { VerificationNextSteps } from "@/components/verification-next-steps"
import {readSystemQuoteHandoff,systemQuoteKey,validQuoteNonce,parseQuoteAnalysisContext,type QuoteAnalysisContext,type SystemQuoteSnapshot} from "@/lib/recommendation-system-quote"
import { makeBuildExperimentRecord, downloadBuildExperimentRecord } from "@/lib/build-experiment-export"

interface QuoteItem {
  id?: string
  category: string
  name: string
  quantity: number
  price: number
  image?: string
  specs?: string
}

interface SavedQuote {
  id: string
  name: string
}

interface QuoteVerification {
  status: "pass" | "fail" | "unverified"
  dbStatus?: "pass" | "fail"
  dbChecks: { category: string; id: string; match: boolean; reason: string }[]
  price: { total: number; budgetLimit: number | null; withinBudget: boolean | null }
  errors: string[]
  unverified: string[]
  confirmed: string[]
  compatibility?: {
    status: "pass" | "fail" | "unverified"
    checks: { id: string; slots: string[]; status: "pass" | "fail" | "unverified"; detail: string }[]
  }
  requirements?: {
    status: "pass" | "fail" | "unverified"
    errors: string[]
    unverified: string[]
    confirmed: string[]
  }
  verifiedAt?: string
}

interface QuoteAnalysis {
  analysisMode?: "ai-evidence-selected" | "rule-evidence-fallback"
  analysisPolicy?: string
  researchEvidence?:{core:{slot:string;seriesId:string;metric:string;unit:string;score:number;samples:number;direction:string}[];support:{id:string;status:string;detail:string}[];datasetVersion:string|null;limitation:string}
  powerEstimate?: {recommendedPsu:number|null;calculation:string;issues:string[];selectionStatus:string}
  verification?: QuoteVerification
  summary: string
  strengths: string[]
  weaknesses: string[]
  recommendations: string[]
  compatibility_issues: string[]
  performance_analysis: string
  value_rating: string
}

const categoryNames: Record<string, string> = {
  vga: "그래픽카드",
  cpu: "CPU",
  mb: "메인보드",
  memory: "메모리",
  ssd: "SSD",
  case: "케이스",
  cooler: "쿨러/튜닝",
  power: "파워",
}

// 안전한 JSON 파싱 함수
function safeParseQuoteData(data: string | null) {
  if (!data) return null

  try {
    return JSON.parse(decodeURIComponent(data))
  } catch (error) {
    console.error("견적 데이터 파싱 오류:", error)
    return null
  }
}

// 이미지 URL 최적화 함수
function optimizeImageUrl(url: string | undefined, size = 200): string {
  if (!url || url === "/placeholder.svg") return "/placeholder.svg"

  // 이미 최적화된 URL인지 확인
  if (url.includes("w_") || url.includes("h_")) return url

  // Cloudinary URL 최적화
  if (url.includes("cloudinary")) {
    return url.replace("/upload/", `/upload/w_${size},h_${size},c_fit,f_auto,q_auto/`)
  }

  return url
}

// 제품명 표시 최적화 함수
function getDisplayNameFromModelId(modelId: string): string {
  if (!modelId) return "이름 없음"

  // 모델 ID가 너무 길면 축약
  if (modelId.length > 50) {
    return modelId.substring(0, 47) + "..."
  }

  return modelId
}

// 견적 진행상황 키 생성 (사용자별)
function getQuoteProgressKey(userId?: string): string {
  return userId ? `quoteProgress_${userId}` : "quoteProgress_guest"
}

function getCustomQuoteDataKey(userId?: string): string {
  return userId ? `customQuoteData_${userId}` : "customQuoteData_guest"
}

// 견적 진행상황 만료 확인 (1시간 = 3600초)
function isQuoteProgressExpired(timestamp: number): boolean {
  const EXPIRY_TIME = 60 * 60 * 1000 // 1시간 (밀리초)
  return Date.now() - timestamp > EXPIRY_TIME
}

// 견적 진행상황 초기화 함수 (사용자별)
function clearQuoteProgress(userId?: string) {
  try {
    const progressKey = getQuoteProgressKey(userId)
    const customDataKey = getCustomQuoteDataKey(userId)
    const pcConfigKey = userId ? `pc_config_${userId}` : "pc_config_guest"

    // sessionStorage 초기화
    sessionStorage.removeItem(progressKey)
    sessionStorage.removeItem(customDataKey)

    // localStorage 초기화
    localStorage.removeItem(pcConfigKey)

    console.log(`✅ [${userId || "guest"}] 견적 진행상황이 초기화되었습니다.`)

    // 다른 탭/창에도 알림
    window.dispatchEvent(
      new CustomEvent("quoteProgressCleared", {
        detail: { userId: userId || "guest" },
      }),
    )
  } catch (error) {
    console.error("견적 진행상황 초기화 실패:", error)
  }
}

// 만료된 견적 진행상황 정리
function cleanupExpiredQuoteProgress() {
  try {
    // sessionStorage 정리
    const sessionKeys = Object.keys(sessionStorage)
    sessionKeys.forEach((key) => {
      if (key.startsWith("quoteProgress_") || key.startsWith("customQuoteData_")) {
        try {
          const data = JSON.parse(sessionStorage.getItem(key) || "{}")
          if (data.timestamp && isQuoteProgressExpired(data.timestamp)) {
            sessionStorage.removeItem(key)
            console.log(`🗑️ 만료된 sessionStorage 데이터 삭제: ${key}`)
          }
        } catch (e) {
          // 파싱 실패한 데이터는 삭제
          sessionStorage.removeItem(key)
        }
      }
    })

    // localStorage 정리
    const localKeys = Object.keys(localStorage)
    localKeys.forEach((key) => {
      if (key.startsWith("pc_config_")) {
        try {
          const data = JSON.parse(localStorage.getItem(key) || "{}")
          if (data.timestamp && isQuoteProgressExpired(data.timestamp)) {
            localStorage.removeItem(key)
            console.log(`🗑️ 만료된 localStorage 데이터 삭제: ${key}`)
          }
        } catch (e) {
          // 파싱 실패한 데이터는 삭제하지 않음 (기존 데이터 호환성)
        }
      }
    })
  } catch (error) {
    console.error("만료된 견적 진행상황 정리 실패:", error)
  }
}

function QuotePageContent() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const [user, authLoading] = useAuthState(auth)
  const systemSource = searchParams.get("source") === "system"
  const systemNonce = searchParams.get("handoff")
  const [systemSnapshot,setSystemSnapshot] = useState<SystemQuoteSnapshot|null>(null)
  const [systemOwner,setSystemOwner] = useState<string|null>(null)
  const [systemLoaded,setSystemLoaded] = useState(false)
  const [loadedSystemNonce,setLoadedSystemNonce] = useState<string|null>(null)
  const [savedOrigin,setSavedOrigin] = useState<{verifiedAt:string;initialTotal:number;maxBudget:number;purchaseReady:false;analysisContext?:QuoteAnalysisContext}|null>(null)
  const [savedAccess,setSavedAccess] = useState<{id:string;uid:string;ok:boolean}|null>(null)

  // 사용자 변경 감지 및 이전 사용자 데이터 정리
  const prevUserRef = useRef<string | null>(null)

  useEffect(() => {
    const currentUserId = user?.uid || null
    const prevUserId = prevUserRef.current

    // 사용자가 변경된 경우 (로그인/로그아웃/계정 변경)
    if (prevUserId !== currentUserId) {
      console.log(`👤 사용자 변경 감지: ${prevUserId} → ${currentUserId}`)

      // 이전 사용자의 견적 진행상황 정리
      if (prevUserId) {
        clearQuoteProgress(prevUserId)
      }

      // 현재 사용자 ID 업데이트
      prevUserRef.current = currentUserId
    }

    // 만료된 데이터 정리 (앱 시작시)
    cleanupExpiredQuoteProgress()
  }, [user?.uid])

  // 초기 상태 최적화 - sessionStorage와 URL 파라미터 모두 지원
  const initialItems = useMemo(() => {
    const source = searchParams.get("source")
    const userId = user?.uid
    if (source === "system") return []

    console.log(`🔍 견적서 데이터 소스 확인: ${source}`)

    // 추천 견적에서 온 경우 sessionStorage에서 데이터 가져오기 (우선순위 높음)
    if (source === "recommend") {
      try {
        const customDataKey = getCustomQuoteDataKey(userId)
        const progressKey = getQuoteProgressKey(userId)

        console.log(`🎯 추천 견적 데이터 로딩 시도 [${userId || "guest"}]`)

        // 1. customQuoteData에서 먼저 확인
        let customData = sessionStorage.getItem(customDataKey)
        console.log(`customQuoteData 확인:`, customData ? "있음" : "없음")

        // 2. customQuoteData가 없으면 quoteProgress에서 확인
        if (!customData) {
          const progressData = sessionStorage.getItem(progressKey)
          if (progressData) {
            const parsed = JSON.parse(progressData)
            if (parsed.selectedComponents) {
              console.log("quoteProgress에서 데이터 변환 중...")
              // selectedComponents를 customQuoteData 형식으로 변환
              const convertedData = Object.fromEntries(
                Object.entries(parsed.selectedComponents).map(([category, component]: [string, any]) => [
                  category,
                  {
                    id: component.id,
                    name: component.name,
                    price: component.price,
                    image: component.image,
                    specs: typeof component.specs === "string" ? component.specs : "",
                    category: category,
                  },
                ]),
              )
              customData = JSON.stringify(convertedData)
              // customQuoteData에도 저장
              sessionStorage.setItem(customDataKey, customData)
              console.log("변환된 데이터를 customQuoteData에 저장")
            }
          }
        }

        if (customData) {
          const parsed = JSON.parse(customData)

          // 만료 확인
          if (parsed.timestamp && isQuoteProgressExpired(parsed.timestamp)) {
            console.log("⏰ 견적 진행상황이 만료되어 삭제됩니다.")
            sessionStorage.removeItem(customDataKey)
            return []
          }

          const decoded = parsed.data || parsed
          console.log("추천 견적 파싱된 데이터:", decoded)

          const items = Object.entries(decoded)
            .map(([category, component]: [string, any]) => {
              if (!component || typeof component !== "object") {
                console.error(`유효하지 않은 컴포넌트 데이터 (${category}):`, component)
                return null
              }

              return {
                id: component.id || "",
                category,
                name: component.name || "이름 없음",
                quantity: 1,
                price: Number(component.price) || 0,
                image: component.image || "/placeholder.svg",
                specs: typeof component.specs === "string" ? component.specs : "",
              }
            })
            .filter(Boolean) as QuoteItem[]

          console.log("추천 견적 변환된 아이템:", items)
          return items
        } else {
          console.log("⚠️ 추천 견적 데이터를 찾을 수 없습니다.")
        }
      } catch (e) {
        console.error("추천 견적 데이터 파싱 오류:", e)
      }
    }

    // 커스텀 페이지에서 온 경우 sessionStorage에서 데이터 가져오기
    if (source === "custom") {
      try {
        const customDataKey = getCustomQuoteDataKey(userId)
        const customData = sessionStorage.getItem(customDataKey)
        console.log(`sessionStorage에서 데이터 확인 [${userId || "guest"}]:`, customData ? "있음" : "없음")

        if (customData) {
          const parsed = JSON.parse(customData)

          // 만료 확인
          if (parsed.timestamp && isQuoteProgressExpired(parsed.timestamp)) {
            console.log("⏰ 견적 진행상황이 만료되어 삭제됩니다.")
            sessionStorage.removeItem(customDataKey)
            return []
          }

          const decoded = parsed.data || parsed
          console.log("파싱된 데이터:", decoded)

          const items = Object.entries(decoded)
            .map(([category, component]: [string, any]) => {
              if (!component || typeof component !== "object") {
                console.error(`유효하지 않은 컴포넌트 데이터 (${category}):`, component)
                return null
              }

              return {
                id: component.id || "",
                category,
                name: component.name || "이름 없음",
                quantity: 1,
                price: Number(component.price) || 0,
                image: component.image || "/placeholder.svg",
                specs: typeof component.specs === "string" ? component.specs : "",
              }
            })
            .filter(Boolean) as QuoteItem[]

          console.log("변환된 견적 아이템:", items)
          return items
        }
      } catch (e) {
        console.error("sessionStorage 데이터 파싱 오류:", e)
      }
    }

    // 기존 URL 파라미터 방식 (하위 호환성)
    const paramsData = searchParams.get("components")
    if (!paramsData) return []

    try {
      console.log("견적 데이터 파싱 시작...")
      const startTime = performance.now()

      const decoded = safeParseQuoteData(paramsData)
      if (!decoded || typeof decoded !== "object") {
        console.error("유효하지 않은 데이터 형식:", decoded)
        return []
      }

      const items = Object.entries(decoded)
        .map(([category, component]: [string, any]) => {
          if (!component || typeof component !== "object") {
            console.error(`유효하지 않은 컴포넌트 데이터 (${category}):`, component)
            return null
          }

          return {
            id: component.id || "",
            category,
            name: component.name || "이름 없음",
            quantity: 1,
            price: Number(component.price) || 0,
            image: component.image || "/placeholder.svg",
            specs: typeof component.specs === "string" ? component.specs : "",
          }
        })
        .filter(Boolean) as QuoteItem[]

      const endTime = performance.now()
      console.log(`견적 데이터 파싱 완료: ${endTime - startTime}ms`)

      return items
    } catch (e) {
      console.error("🚨 Failed to parse components data:", e)
      return []
    }
  }, [searchParams, user?.uid])

  const [items, setItems] = useState<QuoteItem[]>(initialItems)
  useEffect(()=>{
    if(!systemSource)return
    let snapshot:SystemQuoteSnapshot|null=null
    if(user?.uid&&validQuoteNonce(systemNonce))try{snapshot=readSystemQuoteHandoff(sessionStorage.getItem(systemQuoteKey(user.uid,systemNonce)),user.uid)}catch{}
    setItems(snapshot?.items??[]);setSystemSnapshot(snapshot);setSystemOwner(snapshot?user?.uid??null:null);setSystemLoaded(!authLoading);setLoadedSystemNonce(systemNonce)
    setCurrentQuoteId(null);setCurrentQuoteName("이름 없는 견적");setSelectedQuote("new");setSavedQuotes([])
  },[systemSource,systemNonce,user?.uid,authLoading])
  const [isSaveDialogOpen, setIsSaveDialogOpen] = useState(false)
  const [isShareDialogOpen, setIsShareDialogOpen] = useState(false)
  const [quoteName, setQuoteName] = useState("")
  const [savedQuotes, setSavedQuotes] = useState<SavedQuote[]>([])
  const [selectedQuote, setSelectedQuote] = useState<string>("new")
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const [currentQuoteId, setCurrentQuoteId] = useState<string | null>(null)
  const [currentQuoteName, setCurrentQuoteName] = useState<string>("이름 없는 견적")
  const [isRenameDialogOpen, setIsRenameDialogOpen] = useState(false)
  const [newQuoteName, setNewQuoteName] = useState<string>("")
  const [isEmailSending, setIsEmailSending] = useState(false)
  const [emailSendError, setEmailSendError] = useState<string | null>(null)

  // GPT 분석 관련 상태
  const [analysis, setAnalysis] = useState<QuoteAnalysis | null>(null)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [analysisError, setAnalysisError] = useState<string | null>(null)
  const [verificationResult, setVerificationResult] = useState<QuoteVerification | null>(null)
  const analysisRequestRef = useRef<AbortController | null>(null)

  // 견적서 요소에 대한 ref 추가
  const quoteRef = useRef<HTMLDivElement>(null)

  // URL에서 견적서 ID 가져오기 - 최적화
  useEffect(() => {
    const quoteId = searchParams.get("id")
    if (!quoteId || systemSource || !user?.uid) return
    let active = true

    setCurrentQuoteId(null)
    setSavedAccess(null)
    setSavedOrigin(null)
    setItems([])

    // 견적서 이름 가져오기
    const fetchQuoteName = async () => {
      try {
        console.log("견적서 정보 로딩 시작...")
        const startTime = performance.now()

        const quoteDoc = await getDoc(doc(db, "quotes", quoteId))
        if (active && quoteDoc.exists() && quoteDoc.data().userId === user.uid) {
          const quoteData = quoteDoc.data()
          setCurrentQuoteId(quoteId)
          setSavedAccess({id:quoteId,uid:user.uid,ok:true})
          const origin=quoteData.recommendationSnapshot
          if(origin&&origin.purchaseReady===false&&typeof origin.verifiedAt==='string'&&Number.isFinite(Date.parse(origin.verifiedAt))&&Number.isSafeInteger(origin.initialTotal)&&Number.isSafeInteger(origin.maxBudget))setSavedOrigin({verifiedAt:origin.verifiedAt,initialTotal:origin.initialTotal,maxBudget:origin.maxBudget,purchaseReady:false,...(parseQuoteAnalysisContext(origin.analysisContext)?{analysisContext:parseQuoteAnalysisContext(origin.analysisContext)!}:{})})
          setCurrentQuoteName(quoteData.name || "이름 없는 견적")
          setNewQuoteName(quoteData.name || "이름 없는 견적")

          // 견적서 아이템 설정
          if (quoteData.items && Array.isArray(quoteData.items)) {
            setItems(quoteData.items)
          }
        } else if(active) setSavedAccess({id:quoteId,uid:user.uid,ok:false})

        const endTime = performance.now()
        console.log(`견적서 정보 로딩 완료: ${endTime - startTime}ms`)
      } catch (error) {
        if(active)setSavedAccess({id:quoteId,uid:user.uid,ok:false})
        console.error("Error fetching quote name:", error)
      }
    }

    fetchQuoteName()
    return ()=>{active=false}
  }, [searchParams,user?.uid,systemSource])

  // 견적/요청 조건이 변경되면 이전 응답이 새 견적에 표시되지 않도록 취소한다.
  // 화면이 갱신되기 전 무효화하며, 서버가 취소를 무시해도 응답 반영을 차단한다.
  const analysisContext = searchParams.toString()
  useLayoutEffect(() => {
    setAnalysis(null)
    setAnalysisError(null)
    setVerificationResult(null)
    setIsAnalyzing(false)
    return () => {
      analysisRequestRef.current?.abort()
      analysisRequestRef.current = null
    }
  }, [items, analysisContext, user?.uid])

  const handleQuantityChange = (index: number, change: number) => {
    setItems((current) =>
      current.map((item, i) => {
        if (i === index) {
          const newQuantity = item.quantity + change
          // 수량이 0이면 해당 아이템을 제거
          if (newQuantity <= 0) {
            return { ...item, quantity: 0 }
          }
          return { ...item, quantity: newQuantity }
        }
        return item
      }),
    )
  }

  const totalPrice = useMemo(() => {
    return items.reduce((sum, item) => sum + item.price * item.quantity, 0)
  }, [items])

  // GPT 견적 분석 함수
  const analyzeQuote = async () => {
    if (items.length === 0 || !items.some(item => item.quantity > 0)) {
      setAnalysisError("분석할 견적 항목이 없습니다.")
      return
    }
    // Firestore 문서 ID 없이는 모델명만으로 특정 상품을 동일 제품이라 확정할 수 없다.
    const missingIds = items.filter(item => item.quantity > 0 &&
      (typeof item.id !== "string" || !item.id.trim() || /[/\\]/.test(item.id)))
    if (missingIds.length > 0) {
      setVerificationResult(null)
      setAnalysisError(`Firestore 문서 ID가 없는 부품 ${missingIds.length}개: ${missingIds.map(item => categoryNames[item.category] || item.category).join(", ")}. 부품 DB에서 다시 선택해 주세요.`)
      return
    }
    analysisRequestRef.current?.abort()
    const request = new AbortController()
    analysisRequestRef.current = request
    const isCurrent = () => analysisRequestRef.current === request && !request.signal.aborted
    setIsAnalyzing(true)
    setAnalysis(null)
    setAnalysisError(null)
    setVerificationResult(null)

    try {
      const context=systemSnapshot?.analysisContext??savedOrigin?.analysisContext
      const token=user?await user.getIdToken():null
      if(!isCurrent())return
      const response = await fetch("/api/analyze-quote", {
        method: "POST",
        signal: request.signal,
        headers: {
          "Content-Type": "application/json",
          ...(token ? {Authorization: `Bearer ${token}`} : {}),
        },
        body: JSON.stringify({
          items: items.map((item) => ({
            id: item.id,
            category: item.category,
            name: item.name,
            price: item.price,
            quantity: item.quantity,
            specs: item.specs || "",
          })),
          totalPrice,
          purpose: searchParams.get("purpose") || context?.purpose || "",
          workload: context?.workload || "",
          budget: searchParams.get("budget") || String(systemSnapshot?.maxBudget ?? savedOrigin?.maxBudget ?? ""),
          allowIntegratedGpu: !items.some(i=>i.category === "vga" && i.quantity > 0),
          size: searchParams.get("size") || "",
          ramMin: Number(searchParams.get("ramMin") || context?.ramMin || 0),
          ssdMin: Number(searchParams.get("ssdMin") || context?.ssdMin || 0),
        }),
      })

      const result = await response.json()
      if (!isCurrent()) return
      // pass 여부와 관계없이 서버 검증 보고서를 보존한다.
      if (result.verification) setVerificationResult(result.verification as QuoteVerification)
      if (!response.ok) {
        setAnalysisError(result.error || "견적 검증을 완료하지 못했습니다.")
        return
      }

      if (result.success) {
        setAnalysis(result.analysis)
      } else {
        setAnalysisError(result.error || "분석 중 오류가 발생했습니다.")
      }
    } catch (error) {
      if (!isCurrent()) return
      console.error("견적 분석 오류:", error)
      setAnalysisError(error instanceof Error ? error.message : "견적 분석 실패")
    } finally {
      if (isCurrent()) {
        analysisRequestRef.current = null
        setIsAnalyzing(false)
      }
    }
  }

  // 돌아가기 버튼 - 견적 진행상황 초기화 추가
  const handleBack = () => {
    if (window.confirm("첫 페이지로 돌아가시겠습니까? 현재 견적 내용과 진행상황이 모두 초기화됩니다.")) {
      // 현재 사용자의 견적 진행상황 완전 초기화
      if(systemSource&&user?.uid&&validQuoteNonce(systemNonce)){try{sessionStorage.removeItem(systemQuoteKey(user.uid,systemNonce))}catch{}}else clearQuoteProgress(user?.uid)

      // 홈페이지로 이동
      router.push("/")
    }
  }

  const openSaveDialog = async () => {
    if (!user) {
      alert("로그인이 필요합니다.")
      return
    }

    // 사용자의 저장된 견적 목록 가져오기
    try {
      const q = query(collection(db, "quotes"), where("userId", "==", user.uid))
      const querySnapshot = await getDocs(q)
      const quotes: SavedQuote[] = []
      querySnapshot.forEach((doc) => {
        const data = doc.data()
        quotes.push({ id: doc.id, name: data.name || "이름 없는 견적" })
      })
      setSavedQuotes(quotes)

      // 현재 견적서 이름을 기본값으로 설정
      if (currentQuoteId) {
        setSelectedQuote(currentQuoteId)
        setQuoteName(currentQuoteName)
      } else {
        setSelectedQuote("new")
        setQuoteName(generateDefaultQuoteName())
      }

      setIsSaveDialogOpen(true)
    } catch (error) {
      console.error("Error fetching saved quotes:", error)
    }
  }

  // 기본 견적서 이름 생성 (현재 날짜와 시간 포함)
  const generateDefaultQuoteName = () => {
    const now = new Date()
    const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`
    const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`
    return `견적서 ${dateStr} ${timeStr}`
  }

  const handleDeleteQuote = async () => {
    if (!user) {
      alert("로그인이 필요합니다.")
      return
    }

    try {
      if (currentQuoteId) {
        // Firestore에서 문서 존재 여부 확인
        console.log("Attempting to delete quote with ID:", currentQuoteId)

        // 문서 삭제 시도 - 존재 여부 확인 없이 바로 삭제 시도
        await deleteDoc(doc(db, "quotes", currentQuoteId))
        console.log("문서가 성공적으로 삭제되었습니다.")

        // 상태 갱신
        setSavedQuotes((prev) => prev.filter((quote) => quote.id !== currentQuoteId))
        setItems([])
        setIsDeleteDialogOpen(false)

        // 삭제 성공 메시지 표시
        alert("견적서가 삭제되었습니다.")

        // 저장된 견적 목록 페이지로 이동
        router.push("/saved-quotes")
      } else {
        // 현재 견적서가 저장되지 않은 경우
        console.log("저장되지 않은 견적서입니다.")
        setItems([])
        setIsDeleteDialogOpen(false)

        // 견적 진행상황도 초기화
        clearQuoteProgress(user?.uid)

        router.push("/")
      }
    } catch (error) {
      console.error("삭제 실패:", error)
      alert(`견적서 삭제에 실패했습니다: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  const handleSave = async () => {
    if (!user) {
      alert("로그인이 필요합니다.")
      return
    }

    try {
      const finalQuoteName = quoteName || generateDefaultQuoteName()
      const recommendationSnapshot = systemSource&&systemSnapshot ? {verifiedAt:systemSnapshot.verifiedAt,initialTotal:systemSnapshot.totalPrice,maxBudget:systemSnapshot.maxBudget,purchaseReady:false,...(systemSnapshot.analysisContext?{analysisContext:systemSnapshot.analysisContext}:{})} : savedOrigin

      if (selectedQuote !== "new" && savedQuotes.some((q) => q.id === selectedQuote)) {
        // 기존 견적서 업데이트
        await updateDoc(doc(db, "quotes", selectedQuote), {
          name: finalQuoteName,
          items,
          totalPrice,
          recommendationSnapshot,
          updatedAt: serverTimestamp(),
        })
        setCurrentQuoteId(selectedQuote)
        setCurrentQuoteName(finalQuoteName)
      } else {
        // 새 견적서 생성
        const quoteRef = await addDoc(collection(db, "quotes"), {
          userId: user.uid,
          name: finalQuoteName,
          items,
          totalPrice,
          recommendationSnapshot,
          createdAt: serverTimestamp(),
        })
        setCurrentQuoteId(quoteRef.id)
        setCurrentQuoteName(finalQuoteName)
      }

      setIsSaveDialogOpen(false)
      alert("견적이 저장되었습니다.")
    } catch (error) {
      console.error("Error saving quote:", error)
      alert("견적 저장에 실패했습니다.")
    }
  }

  const handleRename = async () => {
    if (!user || !currentQuoteId) {
      alert("로그인이 필요하거나 저장된 견적서가 아닙니다.")
      return
    }

    try {
      const finalQuoteName = newQuoteName || "이름 없는 견적"

      // 견적서 이름 업데이트
      await updateDoc(doc(db, "quotes", currentQuoteId), {
        name: finalQuoteName,
        updatedAt: serverTimestamp(),
      })

      setCurrentQuoteName(finalQuoteName)
      setIsRenameDialogOpen(false)
      alert("견적서 이름이 변경되었습니다.")
    } catch (error) {
      console.error("Error renaming quote:", error)
      alert("견적서 이름 변경에 실패했습니다.")
    }
  }

  const handleShare = () => {
    if (!user) {
      alert("로그인이 필요합니다.")
      return
    }
    setIsShareDialogOpen(true)
    setEmailSendError(null)
  }

  // 견적서를 이미지로 저장하는 함수
  const saveAsImage = async () => {
    if (!items.length) {
      alert("견적 항목이 없습니다.")
      return
    }

    try {
      // 사용자 이름 가져오기 (이메일 사용자의 경우 이메일 앞부분 사용)
      const userName = user?.displayName || (user?.email ? user.email.split("@")[0] : undefined)

      // 견적서 데이터 준비
      const quoteData = {
        quoteId: currentQuoteId, // Firebase에서 견적 정보를 가져오기 위한 ID
        quoteName: currentQuoteName,
        items: items.map((item) => ({
          category: item.category,
          name: item.name,
          quantity: item.quantity,
          price: item.price,
        })),
        totalPrice,
        userName: userName,
        userEmail: user?.email || undefined,
        createdAt: new Date().toISOString(), // 현재 시간을 ISO 문자열로 전달
        isSaved: !!currentQuoteId, // 저장 여부 플래그 추가
      }

      // URL 파라미터로 전달하기 위해 데이터 인코딩
      const encodedData = encodeURIComponent(JSON.stringify(quoteData))

      // 새 창에서 견적서 열기 (작은 창으로 설정)
      const width = 800
      const height = 1000
      const left = (window.screen.width - width) / 2
      const top = (window.screen.height - height) / 2

      const printWindow = window.open(
        `/quote/print?data=${encodedData}`,
        "_blank",
        `width=${width},height=${height},left=${left},top=${top},toolbar=0,location=0,menubar=0,status=0,scrollbars=1`,
      )

      if (!printWindow) {
        alert("팝업 창이 차단되었습니다. 팝업 차단을 해제해주세요.")
      }

      setIsSaveDialogOpen(false)
    } catch (error) {
      console.error("Error opening quote print view:", error)
      alert("견적서 열기에 실패했습니다.")
    }
  }

  // 사용자 이름 가져오기 로직 수정 - displayName 우선 사용
  const sendEmail = async () => {
    if (!user || !user.email) {
      alert("이메일 주소를 찾을 수 없습니다.")
      return
    }

    try {
      setIsEmailSending(true)
      setEmailSendError(null)

      // 사용자 이름 가져오기 (displayName 우선 사용)
      const userName = user.displayName || (user.email ? user.email.split("@")[0] : "고객님")

      // 견적서 데이터 준비
      const quoteData = {
        quoteId: currentQuoteId,
        quoteName: currentQuoteName,
        items: items.map((item) => ({
          category: item.category,
          name: item.name,
          quantity: item.quantity,
          price: item.price,
        })),
        totalPrice,
        userName: userName,
        userEmail: user.email,
      }

      // 견적서 이미지 생성을 위한 임시 div 생성
      const tempDiv = document.createElement("div")
      tempDiv.style.position = "absolute"
      tempDiv.style.left = "-9999px"
      tempDiv.style.top = "-9999px"
      document.body.appendChild(tempDiv)

      // QuoteTemplate 컴포넌트를 임시로 렌더링하기 위해 React DOM 사용
      const ReactDOM = await import("react-dom/client")
      const QuoteTemplate = (await import("@/components/quote-template")).default

      // 임시 div에 QuoteTemplate 렌더링
      const root = ReactDOM.createRoot(tempDiv)
      root.render(
        <div style={{ backgroundColor: "white", padding: "20px", width: "800px" }}>
          <QuoteTemplate
            quoteId={quoteData.quoteId || undefined}
            quoteName={quoteData.quoteName}
            items={quoteData.items}
            totalPrice={quoteData.totalPrice}
            userName={quoteData.userName}
            userEmail={quoteData.userEmail}
            createdAt={new Date()} // 현재 시간 사용
            isSaved={!!quoteData.quoteId}
          />
        </div>,
      )

      // 렌더링이 완료될 때까지 잠시 대기
      await new Promise((resolve) => setTimeout(resolve, 500))

      // html2canvas로 이미지 캡처
      const html2canvas = (await import("html2canvas")).default
      const canvas = await html2canvas(tempDiv.firstChild as HTMLElement, {
        scale: 2,
        backgroundColor: "#ffffff",
        logging: false,
        useCORS: true,
        windowWidth: 800,
        windowHeight: tempDiv.firstChild instanceof HTMLElement ? tempDiv.firstChild.scrollHeight : 1200,
      })

      // 임시 요소 제거
      root.unmount()
      document.body.removeChild(tempDiv)

      // 이미지를 Base64 문자열로 변환
      const imageData = canvas.toDataURL("image/png")

      // 이미지 업로드 대신 직접 API에 이미지 데이터 전송
      try {
        const response = await fetch("/api/send-email", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            email: user.email,
            imageUrl: imageData, // Base64 이미지 데이터 직접 전송
            quoteName: currentQuoteName,
            totalPrice,
            userName: userName, // 사용자 이름 추가
            items: items.map((item) => ({
              category: categoryNames[item.category] || item.category,
              name: getDisplayNameFromModelId(item.name),
              quantity: item.quantity,
              price: item.price * item.quantity,
            })),
          }),
        })

        if (!response.ok) {
          throw new Error(`서버 응답 오류: ${response.status}`)
        }

        const result = await response.json()

        if (result.success) {
          alert(`견적서가 ${user.email}로 전송되었습니다.`)
          setIsShareDialogOpen(false)
        } else {
          setEmailSendError(result.error || "이메일 전송에 실패했습니다.")
        }
      } catch (error) {
        console.error("이메일 전송 오류:", error)
        setEmailSendError(
          "이메일 전송 중 오류가 발생했습니다: " + (error instanceof Error ? error.message : String(error)),
        )
      } finally {
        setIsEmailSending(false)
      }
    } catch (error) {
      console.error("이메일 전송 오류:", error)
      setEmailSendError("이메일 전송 중 오류가 발생했습니다.")
      setIsEmailSending(false)
    }
  }

  if(systemSource&&(authLoading||!systemLoaded||loadedSystemNonce!==systemNonce))return <PremiumLoading message="추천 견적서 확인 중…"/>
  if(systemSource&&(!systemSnapshot||systemOwner!==user?.uid))return <div className="p-8 text-white"><p>전달된 견적이 없거나 만료되었습니다. 로그인한 계정에서 다시 추천해 주세요.</p><Button onClick={()=>router.push('/recommend-survey')}>추천 설문으로</Button></div>
  const savedId=systemSource?null:searchParams.get("id")
  if(savedId&&(authLoading||(user&&(!savedAccess||savedAccess.id!==savedId||savedAccess.uid!==user.uid))))return <PremiumLoading message="저장된 견적 확인 중…"/>
  if(savedId&&(!user||!savedAccess?.ok))return <div className="p-8 text-white"><p>저장된 견적을 열 수 없습니다.</p><Button onClick={()=>router.push('/saved-quotes')}>저장된 견적으로</Button></div>
  return (
    <div className="min-h-screen bg-black text-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center">
            <Button variant="ghost" onClick={handleBack} className="mr-4">
              <ArrowLeft className="h-4 w-4 mr-2" />
              돌아가기
            </Button>
            <div className="flex items-center">
              <h1 className="text-2xl font-bold">{currentQuoteId ? currentQuoteName : "새 견적서"}</h1>
              {currentQuoteId && (
                <Button variant="ghost" onClick={() => setIsRenameDialogOpen(true)} className="ml-2">
                  <Edit className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
          <div className="flex space-x-4">
            <Button onClick={openSaveDialog}>
              <Save className="h-4 w-4 mr-2" />
              저장
            </Button>
            <Button onClick={handleShare}>
              <Share className="h-4 w-4 mr-2" />
              이메일로 공유
            </Button>
            <Button onClick={() => setIsDeleteDialogOpen(true)} variant="destructive" className="flex items-center">
              <Trash className="h-4 w-4 mr-2" />
              삭제
            </Button>
          </div>
        </div>

        <div ref={quoteRef} className="bg-gray-900 rounded-lg">
          <div className="grid grid-cols-12 gap-4 p-4 text-sm font-medium text-gray-400 border-b border-gray-800">
            <div className="col-span-2">분류</div>
            <div className="col-span-5">상품명</div>
            <div className="col-span-3 text-center">수량</div>
            <div className="col-span-2 text-right">가격</div>
          </div>

          <div className="divide-y divide-gray-800">
            {items.map((item, index) => (
              <div key={index} className="grid grid-cols-12 gap-4 p-4 items-center">
                <div className="col-span-2 font-medium text-gray-300">
                  {categoryNames[item.category] || item.category}
                </div>
                <div className="col-span-5 flex items-center space-x-3">
                  {item.image && (
                    <div className="w-12 h-12 relative flex-shrink-0">
                      <ProductImage src={optimizeImageUrl(item.image, 48)} alt={item.name} className="w-12 h-12 object-contain rounded"/>
                    </div>
                  )}
                  <span>{getDisplayNameFromModelId(item.name)}</span>
                </div>
                <div className="col-span-3 flex justify-center items-center space-x-2">
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8 bg-gray-800 hover:bg-gray-700"
                    onClick={() => handleQuantityChange(index, -1)}
                  >
                    <Minus className="h-4 w-4" />
                  </Button>
                  <span className="w-8 text-center">{item.quantity}</span>
                  <Button
                    variant="outline"
                    size="icon"
                    className="h-8 w-8 bg-gray-800 hover:bg-gray-700"
                    onClick={() => handleQuantityChange(index, 1)}
                  >
                    <Plus className="h-4 w-4" />
                  </Button>
                </div>
                <div className="col-span-2 text-right">{Math.round(item.price * item.quantity).toLocaleString()}원</div>
              </div>
            ))}
          </div>

          <div className="p-4 border-t border-gray-800">
            <div className="flex justify-between items-center text-lg font-bold mb-4">
              <span>총 예상금액</span>
              <span>{Math.round(totalPrice).toLocaleString()}원</span>
            </div>
          </div>
        </div>

        {/* GPT 견적 분석 섹션 */}
        {items.length > 0 && (
          <div className="mt-8">
            <Card className="bg-gray-900 border-gray-800">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center text-white">
                    <Brain className="h-5 w-5 mr-2 text-blue-400" />
                    AI 견적 분석
                  </CardTitle>
                  <Button
                    onClick={analyzeQuote}
                    disabled={isAnalyzing}
                    variant="outline"
                    size="sm"
                    className="bg-blue-600 hover:bg-blue-700 text-white border-blue-600"
                  >
                    {isAnalyzing ? (
                      <>
                        <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                        분석 중...
                      </>
                    ) : (
                      <>
                        <Brain className="h-4 w-4 mr-2" />
                        견적 분석하기
                      </>
                    )}
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="text-white">
                {analysisError && (
                  <div className="bg-red-900/20 border border-red-800 rounded-lg p-4 mb-4">
                    <p className="text-red-400">{analysisError}</p>
                  </div>
                )}

                {/* 서버 원본 검증 결과는 AI 분석이 차단되어도 항상 표시한다. */}
                {verificationResult && (
                  <div className="rounded-lg border border-slate-600 bg-slate-800 p-4 space-y-4 mb-5">
                    <h3 className="text-lg font-semibold">부품 DB · 공학적 호환성 검사 결과</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-sm">
                      <p className={verificationResult.dbStatus === "pass" ? "text-green-300" : "text-red-300"}>
                        DB 일치: {verificationResult.dbChecks.filter(c => c.match).length}/{verificationResult.dbChecks.length}
                      </p>
                      <p className={verificationResult.compatibility?.status === "fail" ? "text-red-300" : verificationResult.compatibility?.status === "pass" ? "text-green-300" : "text-yellow-300"}>
                        공학적 호환성: {verificationResult.compatibility?.status === "fail" ? "충돌 발견" : verificationResult.compatibility?.status === "pass" ? "검사 통과" : "일부 확인 필요"}
                      </p>
                      <p className={verificationResult.requirements?.status === "fail" ? "text-red-300" : verificationResult.requirements?.status === "unverified" ? "text-yellow-300" : "text-green-300"}>
                        요청 조건: {verificationResult.requirements?.status === "fail" ? "미충족" : verificationResult.requirements?.status === "unverified" ? "확인 필요" : "충족 또는 제한 없음"}
                      </p>
                    </div>
                    {verificationResult.status !== "unverified" && <VerificationNextSteps verification={verificationResult} view="quote" />}
                    {verificationResult.status === "unverified" && <p className="text-sm text-amber-200">확인된 충돌은 없습니다. 구매 전 미확인 규격을 확인하세요.</p>}
                    {analysis?.researchEvidence?.support.filter(c=>c.status==='reject').map(c=><p key={c.id} className="text-sm text-red-300">지원 정책 미충족: {c.detail}</p>)}
                    <p className="text-sm text-slate-300">Firestore 원본 기준 조회 총액: {verificationResult.price.total.toLocaleString()}원</p>
                    {verificationResult.price.budgetLimit !== null && (
                      <p className="text-sm text-slate-300">예산 상한: {verificationResult.price.budgetLimit.toLocaleString()}원 · {verificationResult.price.withinBudget ? "범위 내" : "초과"}</p>
                    )}
                    {verificationResult.dbChecks.some(c => !c.match) && (
                      <div className="space-y-1">
                        <h4 className="font-medium text-red-300">DB 원본과 불일치</h4>
                        {verificationResult.dbChecks.filter(c => !c.match).map(c => (
                          <p key={c.category} className="text-sm text-red-200">{categoryNames[c.category] || c.category}: {c.reason}</p>
                        ))}
                      </div>
                    )}
                    {verificationResult.compatibility?.checks?.some(c => c.status === "fail") && (
                      <div className="space-y-1">
                        <h4 className="font-medium text-red-300">확인된 비호환 조건</h4>
                        {verificationResult.compatibility.checks.filter(c => c.status === "fail").map(c => (
                          <p key={c.id} className="text-sm text-red-200">{c.detail}</p>
                        ))}
                      </div>
                    )}
                    {verificationResult.requirements?.errors && verificationResult.requirements.errors.length > 0 && (
                      <div className="space-y-1">
                        <h4 className="font-medium text-red-300">요청 조건 미충족</h4>
                        {verificationResult.requirements.errors.map((reason,i) => <p key={i} className="text-sm text-red-200">{reason}</p>)}
                      </div>
                    )}
                    {(verificationResult.unverified.length > 0 || analysis?.researchEvidence?.support.some(c=>c.status==='unverified')) && (
                      <details className="text-sm text-amber-200">
                        <summary className="cursor-pointer font-medium">구매 전 확인 사항 자세히 보기 ({verificationResult.unverified.length}건 · 지원 규격 {analysis?.researchEvidence?.support.filter(c=>c.status==='unverified').length??0}건)</summary>
                        <div className="mt-2 space-y-3">
                          {verificationResult.unverified.length > 0 && verificationResult.status !== 'fail' && <VerificationNextSteps verification={verificationResult} view="quote" />}
                          {verificationResult.unverified.filter(reason=>verificationResult.status==='fail'||!(verificationResult.compatibility?.checks??[]).some(c=>c.status==='unverified'&&c.detail===reason)).map((reason,i)=><p key={`extra-${i}`} className="text-xs pl-3">{reason}</p>)}
                          {analysis?.researchEvidence?.support.filter(c=>c.status==='unverified').map(c=><p key={c.id} className="text-xs pl-3">{c.detail}</p>)}
                        </div>
                      </details>
                    )}
                    {verificationResult.confirmed.length > 0 && (
                      <details className="text-sm text-green-200">
                        <summary className="cursor-pointer font-medium">확인된 조건 {verificationResult.confirmed.length}건</summary>
                        <div className="mt-2 pl-3 space-y-1 border-l border-green-600/40">
                          {verificationResult.confirmed.map((reason,i) => <p key={i}>{reason}</p>)}
                        </div>
                      </details>
                    )}
                    {verificationResult.compatibility?.checks && (
                      <p className="text-xs text-slate-300">공학적 검사 항목: 확인 {summarizeBuildVerification(verificationResult).counts.passed}건 · 미확인 {summarizeBuildVerification(verificationResult).counts.unverified}건 · 충돌 {summarizeBuildVerification(verificationResult).counts.failed}건</p>
                    )}
                    <p className="text-xs text-slate-300">{BUILD_ASSEMBLY_NOTICE}</p>
                    <button type="button" className="px-3 py-1.5 text-xs rounded border border-blue-300/50 text-blue-200 hover:bg-blue-300/10"
                      onClick={() => {
                        const chosenParts = Object.fromEntries(items.filter(item => item.quantity > 0).map(item => [
                          ({Cpu:'cpu',Vga:'vga',Memory:'memory',SSD:'ssd','M.B':'mb',Power:'power',Case:'case',Cooler:'cooler'} as Record<string,string>)[item.category] || item.category.toLowerCase(),
                          {name:item.name,price:item.price},
                        ]))
                        downloadBuildExperimentRecord(makeBuildExperimentRecord({
                          verification: verificationResult, parts:chosenParts, origin:'quote',
                          scenario:{purpose:searchParams.get('purpose') || '',budget:searchParams.get('budget') || '',size:searchParams.get('size') || '',ramMin:searchParams.get('ramMin') || '',ssdMin:searchParams.get('ssdMin') || ''},
                        }))
                      }}>
                      논문 실험용 검증 기록 JSON 저장
                    </button>
                    {verificationResult.status === "fail" && (
                      <p className="text-xs text-red-200">확인된 규격 충돌 또는 DB 불일치가 있어 AI 분석을 차단했습니다.</p>
                    )}
                  </div>
                )}

                {analysis && (
                  <div className="space-y-6">
                    {/* 실제 DB 및 물리 규격 검증 상태: AI가 부여한 임의 100점 제거 */}
                    {analysis.verification && !verificationResult && (
                      <div className="rounded-lg border border-slate-600 bg-slate-800 p-4 space-y-2">
                        <h3 className="text-lg font-semibold">변경 견적 재검증</h3>
                        <p className={analysis.verification.status === "pass" ? "text-green-300" : "text-yellow-300"}>
                          {analysis.verification.status === "pass" ? "확인된 규격 검증 통과" : "일부 규격은 확인 필요"}
                        </p>
                        <p>Firestore 모델명·가격 일치: {analysis.verification.dbChecks.filter(c=>c.match).length}/{analysis.verification.dbChecks.length}개</p>
                        <p>DB 기준 견적 총액: {analysis.verification.price.total.toLocaleString()}원</p>
                        {analysis.verification.price.withinBudget === null
                          ? <p className="text-amber-300">예산 상한 미설정 — 예산 판정 보류</p>
                          : <p>{analysis.verification.price.withinBudget ? "예산 준수" : "예산 초과"}</p>}
                        {analysis.verification.unverified.map((item,i)=><p key={i} className="text-amber-300 text-sm">확인 필요: {item}</p>)}
                      </div>
                    )}

                    {analysis.researchEvidence&&analysis.researchEvidence.core.length>0&&(
                      <div className="bg-gray-800/50 rounded-lg p-4 space-y-2">
                        <h4 className="font-semibold text-white">확인된 모델별 성능 지표</h4>
                        {analysis.researchEvidence.core.map(e=><p key={`${e.slot}:${e.seriesId}`} className="text-sm text-gray-300">{categoryNames[e.slot]||e.slot} · {e.seriesId}: {e.score.toLocaleString()} {e.unit} (표본 {e.samples}개, {e.direction==='lower'?'낮을수록 우수':'높을수록 우수'})</p>)}
                        <p className="text-xs text-gray-400">{analysis.researchEvidence.limitation}</p>
                      </div>
                    )}
                    {analysis.powerEstimate && (
                      <div className="bg-white/5 rounded-lg p-4 border border-yellow-500/30">
                        <h3 className="text-lg font-semibold mb-2">DB 기반 전력 추정</h3>
                        <p className="text-yellow-300">{analysis.powerEstimate.recommendedPsu == null ? "권장 출력 미확인" : `${analysis.powerEstimate.recommendedPsu}W 참고 권장`}</p>
                        <p className="text-gray-300 text-sm">{analysis.powerEstimate.calculation}</p>
                        {analysis.powerEstimate.selectionStatus === 'below-policy' && <p className="text-amber-300 text-sm">선택 PSU가 공통 전력 선정 기준에 미달합니다.</p>}
                        {analysis.powerEstimate.issues.map((issue,i)=><p key={i} className="text-gray-400 text-xs">{issue}</p>)}
                        <p className="text-gray-400 text-xs mt-1">실제 시스템 최대 전력 검증과는 구분합니다.</p>
                      </div>
                    )}
                    {/* 총평 */}
                    <div>
                      <h3 className="text-lg font-semibold mb-2">총평</h3>
                      {analysis.analysisMode && <p className="text-xs text-gray-400 mb-2">{analysis.analysisMode === "ai-evidence-selected" ? "AI가 검토할 주요 근거를 선정했습니다." : "AI 응답을 검증하지 못해 시스템 근거로 분석합니다."}</p>}
                      <p className="text-gray-300 leading-relaxed">{analysis.summary}</p>
                    </div>

                    <Separator className="bg-gray-700" />

                    {/* 장점과 단점 */}
                    <div className="grid md:grid-cols-2 gap-6">
                      {analysis.strengths.length > 0 && (
                        <div>
                          <h3 className="text-lg font-semibold mb-3 text-green-400">👍 장점</h3>
                          <ul className="space-y-2">
                            {analysis.strengths.map((strength, index) => (
                              <li key={index} className="flex items-start">
                                <span className="text-green-400 mr-2">•</span>
                                <span className="text-gray-300">{strength}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {analysis.weaknesses.length > 0 && (
                        <div>
                          <h3 className="text-lg font-semibold mb-3 text-red-400">👎 개선점</h3>
                          <ul className="space-y-2">
                            {analysis.weaknesses.map((weakness, index) => (
                              <li key={index} className="flex items-start">
                                <span className="text-red-400 mr-2">•</span>
                                <span className="text-gray-300">{weakness}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    {/* 추천사항 */}
                    {analysis.recommendations.length > 0 && (
                      <div>
                        <h3 className="text-lg font-semibold mb-3 text-blue-400">💡 추천사항</h3>
                        <ul className="space-y-2">
                          {analysis.recommendations.map((recommendation, index) => (
                            <li key={index} className="flex items-start">
                              <span className="text-blue-400 mr-2">•</span>
                              <span className="text-gray-300">{recommendation}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* 호환성 문제 */}
                    {!verificationResult && !analysis.verification && analysis.compatibility_issues.length > 0 && (
                      <div className="bg-yellow-900/20 border border-yellow-800 rounded-lg p-4">
                        <h3 className="text-lg font-semibold mb-3 text-yellow-400">⚠️ 호환성 주의사항</h3>
                        <ul className="space-y-2">
                          {analysis.compatibility_issues.map((issue, index) => (
                            <li key={index} className="flex items-start">
                              <span className="text-yellow-400 mr-2">•</span>
                              <span className="text-gray-300">{issue}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {/* 성능 분석 */}
                    {analysis.performance_analysis && (
                      <div>
                        <h3 className="text-lg font-semibold mb-2">🚀 성능 분석</h3>
                        <p className="text-gray-300 leading-relaxed whitespace-pre-line">{analysis.performance_analysis}</p>
                      </div>
                    )}

                    {/* 가성비 평가 */}
                    {analysis.value_rating && (
                      <div>
                        <h3 className="text-lg font-semibold mb-2">💰 가성비 평가</h3>
                        <p className="text-gray-300 leading-relaxed">{analysis.value_rating}</p>
                      </div>
                    )}
                  </div>
                )}

                {!analysis && !isAnalyzing && !analysisError && (
                  <div className="text-center py-8">
                    <Brain className="h-12 w-12 mx-auto text-gray-600 mb-4" />
                    <p className="text-gray-400 mb-4">AI가 현재 견적을 분석하여 전문적인 조언을 제공합니다.</p>
                    <p className="text-sm text-gray-500">
                      부품 간 호환성, 성능 밸런스, 가성비 등을 종합적으로 평가합니다.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>

      {/* 견적서 저장 모달 */}
      <AlertDialog open={isSaveDialogOpen} onOpenChange={setIsSaveDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-black">견적함</AlertDialogTitle>
            <AlertDialogDescription>
              <div className="mt-4">
                <RadioGroup value={selectedQuote} onValueChange={setSelectedQuote} className="mb-4">
                  <div className="flex items-center space-x-2 p-2 rounded bg-gray-100">
                    <RadioGroupItem value="new" id="new" />
                    <Label htmlFor="new">새 견적함</Label>
                  </div>

                  {savedQuotes.map((quote) => (
                    <div key={quote.id} className="flex items-center space-x-2 p-2 rounded bg-gray-100 mt-2">
                      <RadioGroupItem value={quote.id} id={quote.id} />
                      <Label htmlFor={quote.id}>{quote.name}</Label>
                    </div>
                  ))}
                </RadioGroup>

                <div className="mb-4">
                  <div className="flex items-center space-x-2 mb-2">
                    <Label htmlFor="quoteName">견적함 이름</Label>
                    <Input
                      id="quoteName"
                      value={quoteName}
                      onChange={(e) => setQuoteName(e.target.value)}
                      placeholder="견적함 이름을 입력하세요."
                      className="flex-1"
                    />
                  </div>
                  <Button onClick={handleSave} className="w-full">
                    저장하기
                  </Button>
                </div>

                <div className="text-sm text-gray-500 mt-4">
                  <p className="mb-1">견적 저장 안내:</p>
                  <ul className="list-disc pl-5 space-y-1">
                    <li>장바구니에 담긴 상품을 견적함에 저장할 수 있습니다.</li>
                    <li>저장한 견적은 '견적함 클릭'에서 확인할 수 있습니다.</li>
                    <li>견적이 저장되어 있는 견적함에 새로게 저장 시 기존 견적은 삭제됩니다.</li>
                    <li>저장 가능한 견적함은 최대 10개입니다.</li>
                    <li>견적함에 저장된 상품은 1년간 유지됩니다.</li>
                    <li>견적함은 최대 30자, 한글, 영문, 숫자만 입력할 수 있습니다.</li>
                    <li>견적 진행상황은 1시간 후 자동으로 삭제됩니다.</li>
                  </ul>
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <Button variant="outline" onClick={saveAsImage} className="flex items-center text-black bg-transparent">
              <Camera className="h-4 w-4 mr-2" />
              이미지 저장
            </Button>
            <AlertDialogCancel className="text-black">취소</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 견적서 이름 변경 모달 */}
      <AlertDialog open={isRenameDialogOpen} onOpenChange={setIsRenameDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-black">견적서 이름 변경</AlertDialogTitle>
            <AlertDialogDescription>
              <div className="mt-4">
                <div className="flex items-center space-x-2 mb-2">
                  <Label htmlFor="newQuoteName">새 이름</Label>
                  <Input
                    id="newQuoteName"
                    value={newQuoteName}
                    onChange={(e) => setNewQuoteName(e.target.value)}
                    placeholder="새 견적서 이름을 입력하세요."
                    className="flex-1"
                  />
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-black">취소</AlertDialogCancel>
            <AlertDialogAction onClick={handleRename}>변경</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 견적서 공유 모달 */}
      <AlertDialog open={isShareDialogOpen} onOpenChange={setIsShareDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-black">견적서 공유</AlertDialogTitle>
            <AlertDialogDescription>
              <div className="space-y-4">
                <p>현재 로그인한 이메일 주소({user?.email})로 견적서 이미지를 보내시겠습니까?</p>
                <p className="text-sm text-gray-500">견적서 이미지가 이메일에 첨부되어 전송됩니다.</p>
                {emailSendError && (
                  <div className="text-red-500 text-sm bg-red-50 p-3 rounded border border-red-200">
                    {emailSendError}
                  </div>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-black">취소</AlertDialogCancel>
            <AlertDialogAction onClick={sendEmail} disabled={isEmailSending}>
              {isEmailSending ? "전송 중..." : "이메일로 보내기"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 견적서 삭제 모달 */}
      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-black">견적서 삭제</AlertDialogTitle>
            <AlertDialogDescription>
              {currentQuoteId ? `"${currentQuoteName}" 견적서를 삭제하시겠습니까?` : "현재 견적서를 삭제하시겠습니까?"}{" "}
              이 작업은 되돌릴 수 없습니다.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-black">취소</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteQuote}>삭제</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
export default function QuotePage() {
  return (
    <Suspense fallback={<PremiumLoading message="견적서 확인 중…"/>}>
      <QuotePageContent />
    </Suspense>
  )
}
