"use client"

import { useSearchParams, useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Cpu,
  HardDrive,
  Monitor,
  Zap,
  DollarSign,
  Star,
  CheckCircle,
  AlertCircle,
  ArrowRight,
  Lightbulb,
  Award,
  TrendingUp,
  Shield,
  Sparkles,
  Target,
  ThumbsUp,
} from "lucide-react"
import { Suspense } from "react"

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

function RecommendResultContent() {
  const searchParams = useSearchParams()
  const router = useRouter()

  const purpose = searchParams.get("purpose") || ""
  const budget = searchParams.get("budget") || ""
  const brand = searchParams.get("brand") || ""
  const design = searchParams.get("design") || ""
  const performance = searchParams.get("performance") || ""
  const size = searchParams.get("size") || ""

  // 설문 결과에 따른 PC 추천 로직
  const getRecommendedPC = (): RecommendedPC => {
    let baseConfig: RecommendedPC = {
      name: "균형잡힌 올라운드 PC",
      description: "다양한 작업에 적합한 균형잡힌 성능의 PC",
      totalPrice: "1,200,000원",
      priceRange: "100-150만원",
      badge: "🎯 추천",
      components: {
        cpu: "AMD Ryzen 5 7600",
        gpu: "RTX 4060",
        ram: "DDR5 16GB (8GB x2)",
        storage: "NVMe SSD 1TB",
        motherboard: "B650M 메인보드",
        psu: "650W 80+ Gold",
        case: "미드타워 케이스",
        cooler: "공랭 쿨러",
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

    // 용도에 따른 조정
    switch (purpose) {
      case "gaming":
        baseConfig = {
          name: "고성능 게이밍 PC",
          description: "최신 게임을 최고 옵션으로 즐길 수 있는 게이밍 전용 PC",
          totalPrice: "1,800,000원",
          priceRange: "150-200만원",
          badge: "🎮 게이밍 특화",
          components: {
            cpu: "AMD Ryzen 7 7700X",
            gpu: "RTX 4070 Super",
            ram: "DDR5 32GB (16GB x2)",
            storage: "NVMe SSD 1TB + HDD 2TB",
            motherboard: "B650 게이밍 메인보드",
            psu: "750W 80+ Gold",
            case: "RGB 게이밍 케이스",
            cooler: "AIO 수랭 쿨러",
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
          name: "크리에이티브 워크스테이션",
          description: "영상편집, 3D 렌더링, 디자인 작업에 최적화된 전문가용 PC",
          totalPrice: "2,500,000원",
          priceRange: "200-300만원",
          badge: "🎨 크리에이터 전용",
          components: {
            cpu: "AMD Ryzen 9 7900X",
            gpu: "RTX 4070 Ti Super",
            ram: "DDR5 64GB (32GB x2)",
            storage: "NVMe SSD 2TB",
            motherboard: "X670 워크스테이션 메인보드",
            psu: "850W 80+ Platinum",
            case: "풀타워 워크스테이션 케이스",
            cooler: "고성능 AIO 수랭",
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
          name: "효율적인 사무용 PC",
          description: "문서작업과 업무에 최적화된 경제적이고 안정적인 PC",
          totalPrice: "700,000원",
          priceRange: "50-80만원",
          badge: "💼 사무용 최적화",
          components: {
            cpu: "AMD Ryzen 5 5600G",
            gpu: "내장 그래픽 (Radeon Graphics)",
            ram: "DDR4 16GB (8GB x2)",
            storage: "NVMe SSD 512GB",
            motherboard: "A520M 메인보드",
            psu: "500W 80+ Bronze",
            case: "컴팩트 미니 케이스",
            cooler: "기본 공랭 쿨러",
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
          name: "스트리밍 & 콘텐츠 제작 PC",
          description: "방송과 콘텐츠 제작에 최적화된 멀티태스킹 PC",
          totalPrice: "2,000,000원",
          priceRange: "180-220만원",
          badge: "📺 스트리머 전용",
          components: {
            cpu: "Intel i7-13700K",
            gpu: "RTX 4060 Ti",
            ram: "DDR5 32GB (16GB x2)",
            storage: "NVMe SSD 1TB + NVMe SSD 1TB",
            motherboard: "Z690 스트리밍 메인보드",
            psu: "750W 80+ Gold",
            case: "방송용 RGB 케이스",
            cooler: "240mm AIO 수랭",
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

    // 예산에 따른 조정
    switch (budget) {
      case "low":
        baseConfig.totalPrice = "600,000원"
        baseConfig.priceRange = "50만원 이하"
        baseConfig.components.gpu = "GTX 1650 또는 내장그래픽"
        baseConfig.components.ram = "DDR4 8GB"
        baseConfig.components.storage = "NVMe SSD 256GB"
        baseConfig.performance.gaming = Math.max(25, baseConfig.performance.gaming - 40)
        baseConfig.performance.value = Math.min(98, baseConfig.performance.value + 15)
        baseConfig.badge = "💰 초절약형"
        break
      case "mid-low":
        baseConfig.totalPrice = "900,000원"
        baseConfig.priceRange = "50-100만원"
        baseConfig.performance.value = Math.min(95, baseConfig.performance.value + 10)
        baseConfig.badge = "💵 가성비 최고"
        break
      case "mid":
        baseConfig.totalPrice = "1,500,000원"
        baseConfig.priceRange = "100-200만원"
        baseConfig.components.gpu = "RTX 4070"
        baseConfig.performance.gaming = Math.min(95, baseConfig.performance.gaming + 10)
        baseConfig.badge = "⚡ 고성능"
        break
      case "high":
        baseConfig.totalPrice = "2,500,000원"
        baseConfig.priceRange = "200-300만원"
        baseConfig.components.gpu = "RTX 4080"
        baseConfig.components.cpu = "Intel i9-13900K"
        baseConfig.performance.gaming = Math.min(98, baseConfig.performance.gaming + 15)
        baseConfig.performance.productivity = Math.min(98, baseConfig.performance.productivity + 10)
        baseConfig.badge = "💎 하이엔드"
        break
      case "premium":
        baseConfig.totalPrice = "4,000,000원"
        baseConfig.priceRange = "300만원 이상"
        baseConfig.components.gpu = "RTX 4090"
        baseConfig.components.cpu = "Intel i9-13900KS"
        baseConfig.components.ram = "DDR5 64GB"
        baseConfig.performance.gaming = 98
        baseConfig.performance.productivity = 98
        baseConfig.performance.overall = 95
        baseConfig.badge = "👑 최고급"
        break
    }

    return baseConfig
  }

  const recommendedPC = getRecommendedPC()

  const handleCreateQuote = () => {
    router.push("/quote")
  }

  const handleRetakeSurvey = () => {
    router.push("/recommend-survey")
  }

  const handleCustomBuild = () => {
    router.push("/custom")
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
                    <span className="font-semibold text-white">{recommendedPC.components.cpu}</span>
                  </div>
                  <div className="flex items-center p-4 bg-gradient-to-r from-green-500/10 to-green-600/10 rounded-lg border border-green-500/20">
                    <Monitor className="w-5 h-5 text-green-400 mr-3" />
                    <span className="text-gray-300 mr-3 min-w-[80px] font-medium">GPU:</span>
                    <span className="font-semibold text-white">{recommendedPC.components.gpu}</span>
                  </div>
                  <div className="flex items-center p-4 bg-gradient-to-r from-purple-500/10 to-purple-600/10 rounded-lg border border-purple-500/20">
                    <Zap className="w-5 h-5 text-purple-400 mr-3" />
                    <span className="text-gray-300 mr-3 min-w-[80px] font-medium">RAM:</span>
                    <span className="font-semibold text-white">{recommendedPC.components.ram}</span>
                  </div>
                  <div className="flex items-center p-4 bg-gradient-to-r from-orange-500/10 to-orange-600/10 rounded-lg border border-orange-500/20">
                    <HardDrive className="w-5 h-5 text-orange-400 mr-3" />
                    <span className="text-gray-300 mr-3 min-w-[80px] font-medium">저장장치:</span>
                    <span className="font-semibold text-white">{recommendedPC.components.storage}</span>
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
                    <span className="font-semibold text-white">{recommendedPC.components.motherboard}</span>
                  </div>
                  <div className="flex justify-between items-center p-4 bg-white/5 rounded-lg">
                    <span className="text-gray-300 font-medium">파워:</span>
                    <span className="font-semibold text-white">{recommendedPC.components.psu}</span>
                  </div>
                  <div className="flex justify-between items-center p-4 bg-white/5 rounded-lg">
                    <span className="text-gray-300 font-medium">케이스:</span>
                    <span className="font-semibold text-white">{recommendedPC.components.case}</span>
                  </div>
                  <div className="flex justify-between items-center p-4 bg-white/5 rounded-lg">
                    <span className="text-gray-300 font-medium">쿨러:</span>
                    <span className="font-semibold text-white">{recommendedPC.components.cooler}</span>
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
            size="lg"
            className="bg-gradient-to-r from-green-600 to-green-500 hover:from-green-700 hover:to-green-600 text-white font-bold px-8 py-4 shadow-lg transform hover:scale-105 transition-all"
          >
            <CheckCircle className="w-5 h-5 mr-2" />이 구성으로 견적서 만들기
            <ArrowRight className="w-5 h-5 ml-2" />
          </Button>

          <Button
            onClick={handleCustomBuild}
            size="lg"
            variant="outline"
            className="bg-blue-600/20 border-blue-400/50 text-blue-300 hover:bg-blue-600/30 px-8 py-4 transform hover:scale-105 transition-all"
          >
            <Cpu className="w-5 h-5 mr-2" />
            직접 부품 선택하기
          </Button>

          <Button
            onClick={handleRetakeSurvey}
            size="lg"
            variant="outline"
            className="bg-white/5 border-white/20 text-white hover:bg-white/10 px-8 py-4 transform hover:scale-105 transition-all"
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
                <span className="text-green-200">일반적인 사용 패턴 기준</span>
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
