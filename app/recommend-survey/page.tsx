"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ChevronLeft, ChevronRight, Lightbulb, Monitor, Cpu, HardDrive, Palette, Zap, Home } from "lucide-react"

interface SurveyData {
  purpose: string
  budget: string
  brand: string
  design: string
  performance: string
  size: string
  ramMin: string
  ssdMin: string
}

const questions = [
  {
    id: "purpose",
    title: "PC 사용 목적",
    description: "주로 어떤 용도로 PC를 사용하실 예정인가요?",
    icon: Monitor,
    options: [
      {
        value: "office",
        label: "사무용",
        description: "문서작업, 인터넷 검색, 이메일",
        color: "from-blue-500 to-blue-600",
        emoji: "💼",
      },
      {
        value: "gaming",
        label: "게이밍",
        description: "게임, 스트리밍 시청",
        color: "from-red-500 to-red-600",
        emoji: "🎮",
      },
      {
        value: "creative",
        label: "크리에이티브",
        description: "영상편집, 디자인, 3D 작업",
        color: "from-purple-500 to-purple-600",
        emoji: "🎨",
      },
      {
        value: "streaming",
        label: "방송/스트리밍",
        description: "게임 방송, 콘텐츠 제작",
        color: "from-pink-500 to-pink-600",
        emoji: "📺",
      },
    ],
  },
  {
    id: "budget",
    title: "예산 범위",
    description: "PC 구매에 투자할 수 있는 예산은 얼마인가요?",
    icon: HardDrive,
    options: [
      {
        value: "mid-low",
        label: "50-100만원",
        description: "가성비 FHD 게이밍 PC · 가벼운 사무",
        color: "from-green-400 to-green-500",
        emoji: "💰",
      },
      {
        value: "mid-a",
        label: "100-150만원",
        description: "중급 FHD 게이밍 · 원활한 멀티태스킹",
        color: "from-green-500 to-green-600",
        emoji: "💵",
      },
      {
        value: "mid-b",
        label: "150-200만원",
        description: "고성능 FHD/QHD 게이밍 · 영상편집 입문",
        color: "from-yellow-500 to-yellow-600",
        emoji: "💸",
      },
      {
        value: "mid-c",
        label: "200-250만원",
        description: "고성능 QHD 게이밍 · 크리에이티브 작업",
        color: "from-orange-500 to-orange-600",
        emoji: "💎",
      },
      {
        value: "mid-d",
        label: "250-300만원",
        description: "하이엔드 QHD/4K 게이밍 · 전문 작업",
        color: "from-purple-500 to-purple-600",
        emoji: "🚀",
      },
      {
        value: "high",
        label: "300만원 이상",
        description: "최고급 4K 게이밍 · 고사양 워크스테이션",
        color: "from-red-500 to-red-600",
        emoji: "👑",
      },
    ],
  },
  {
    id: "brand",
    title: "브랜드 선호도",
    description: "선호하는 CPU/GPU 브랜드가 있나요?",
    icon: Cpu,
    options: [
      {
        value: "intel-nvidia",
        label: "Intel + NVIDIA",
        description: "안정성과 호환성 중시",
        color: "from-blue-600 to-blue-700",
        emoji: "🔵",
      },
      {
        value: "amd-amd",
        label: "AMD + 라데온",
        description: "가성비와 멀티코어 성능",
        color: "from-red-600 to-red-700",
        emoji: "🔴",
      },
      {
        value: "intel-amd",
        label: "AMD + NVIDIA",
        description: "CPU는 AMD, GPU는 NVIDIA",
        color: "from-purple-600 to-purple-700",
        emoji: "🟣",
      },
      {
        value: "no-preference",
        label: "상관없음",
        description: "성능과 가격만 중요",
        color: "from-gray-600 to-gray-700",
        emoji: "⚪",
      },
    ],
  },
  {
  id: "design",
  title: "케이스 디자인 선호도",
  description: "본인이 선호하는 컴퓨터 외형(케이스) 스타일을 선택해주세요",
  icon: Palette,
  options: [
    {
      value: "glass-full",
      label: "전·측면 통유리형",
      description: "화려한 '어항' 디자인 — 내부가 훤히 보이는 주인공 같은 PC",
      color: "from-cyan-400 via-blue-500 to-indigo-600",
      emoji: "💎",
    },
    {
      value: "mesh",
      label: "통풍 중심 메쉬형",
      description: "성능 우선 디자인 — 열 배출이 빠른 탄탄한 느낌의 PC",
      color: "from-orange-500 to-red-600",
      emoji: "🌪️",
    },
    {
      value: "solid",
      label: "깔끔한 밀폐형",
      description: "미니멀 상자 디자인 — 어디든 조용히 녹아드는 단정한 PC",
      color: "from-zinc-700 to-zinc-900",
      emoji: "🏢",
    },
    {
      value: "mini",
      label: "공간 절약 미니형",
      description: "컴팩트 디자인 — 책상을 넓게 쓰는 아기자기하고 작은 PC",
      color: "from-teal-500 to-emerald-600",
      emoji: "📦",
    },
    {
      value: "glass-front",
      label: "전면 강화유리형",
      description: "고급스러운 광택 — 매끄럽고 세련된 느낌의 일체형 디자인",
      color: "from-slate-300 via-slate-500 to-slate-700",
      emoji: "✨",
    },
    {
      value: "dont-care",
      label: "상관없음",
      description: "디자인보다 성능 우선 — 외형은 크게 신경 쓰지 않음",
      color: "from-slate-500 to-slate-600",
      emoji: "⚖️",
    },
  ],
},
  
  {
    id: "performance",
    title: "성능 우선순위",
    description: "어떤 성능을 가장 중요하게 생각하시나요?",
    icon: Zap,
    options: [
      {
        value: "cpu",
        label: "CPU 성능",
        description: "연산 처리, 멀티태스킹",
        color: "from-blue-600 to-blue-700",
        emoji: "🧠",
      },
      {
        value: "gpu",
        label: "GPU 성능",
        description: "게임, 그래픽 작업",
        color: "from-green-600 to-green-700",
        emoji: "🎯",
      },
      {
        value: "memory",
        label: "메모리 용량",
        description: "RAM, 멀티태스킹",
        color: "from-purple-600 to-purple-700",
        emoji: "🧮",
      },
      {
        value: "storage",
        label: "저장장치 속도",
        description: "SSD, 로딩 시간",
        color: "from-orange-600 to-orange-700",
        emoji: "⚡",
      },
    ],
  },
  {
    id: "ramMin",
    title: "필요한 메모리 용량",
    description: "최소 RAM 용량을 선택하세요. 추천 결과에서 조건을 다시 확인합니다.",
    icon: Cpu,
    options: [
      { value: "16", label: "16GB 이상", description: "일반 작업 및 게이밍", color: "from-blue-500 to-blue-600", emoji: "🧠" },
      { value: "32", label: "32GB 이상", description: "멀티태스킹·그래픽 작업", color: "from-purple-500 to-purple-600", emoji: "🧠" },
      { value: "64", label: "64GB 이상", description: "대규모 작업·복잡한 장면", color: "from-orange-500 to-orange-600", emoji: "🧠" },
    ],
  },
  {
    id: "ssdMin",
    title: "필요한 SSD 저장 공간",
    description: "최소 SSD 용량을 선택하세요. 가격과 함께 확인합니다.",
    icon: HardDrive,
    options: [
      { value: "512", label: "512GB 이상", description: "일반적인 용량", color: "from-green-500 to-green-600", emoji: "💾" },
      { value: "1024", label: "1TB 이상", description: "게임 및 작업 파일", color: "from-blue-500 to-blue-600", emoji: "💾" },
      { value: "2048", label: "2TB 이상", description: "대규모 프로젝트", color: "from-purple-500 to-purple-600", emoji: "💾" },
    ],
  },
  {
    id: "size",
    title: "크기 선호도",
    description: "PC의 크기와 휴대성을 어떻게 생각하시나요?",
    icon: Home,
    options: [
      {
        value: "full-tower",
        label: "풀타워",
        description: "최대 확장성과 쿨링",
        color: "from-gray-800 to-gray-900",
        emoji: "🏢",
      },
      {
        value: "mid-tower",
        label: "미드타워",
        description: "적당한 크기와 성능",
        color: "from-gray-600 to-gray-700",
        emoji: "🏠",
      },
      {
        value: "mini-itx",
        label: "미니 ITX",
        description: "컴팩트하고 휴대 가능",
        color: "from-blue-600 to-blue-700",
        emoji: "🏘️",
      },
      {
        value: "no-preference",
        label: "상관없음",
        description: "크기보다는 성능이 우선 — 케이스 크기에 특별한 선호 없음",
        color: "from-slate-400 to-slate-500",
        emoji: "⚖️",
      },
    ],
  },
]

export default function RecommendSurvey() {
  const router = useRouter()
  const [currentStep, setCurrentStep] = useState(0)
  const [answers, setAnswers] = useState<SurveyData>({
    purpose: "",
    budget: "",
    brand: "",
    design: "",
    performance: "",
    size: "",
    ramMin: "",
    ssdMin: "",
  })

  const currentQuestion = questions[currentStep]
  const progress = ((currentStep + 1) / questions.length) * 100
  const IconComponent = currentQuestion.icon

  const handleAnswer = (value: string) => {
    setAnswers((prev) => ({
      ...prev,
      [currentQuestion.id]: value,
    }))
  }

  const handleNext = () => {
    if (currentStep < questions.length - 1) {
      setCurrentStep(currentStep + 1)
    } else {
      // 설문 완료 - 결과 페이지로 이동
      const params = new URLSearchParams()
      Object.entries(answers).forEach(([key, value]) => {
        if (value) params.append(key, String(value))
      })
      router.push(`/recommend-result?${params.toString()}`)
    }
  }

  const handlePrevious = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1)
    }
  }

  const isAnswered = answers[currentQuestion.id as keyof SurveyData] !== ""

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900">
      <div className="container mx-auto px-4 py-8">
        {/* 헤더 */}
        <div className="text-center mb-8">
          <div className="flex items-center justify-center mb-4">
            <Lightbulb className="w-10 h-10 text-yellow-400 mr-3 animate-pulse" />
            <h1 className="text-4xl font-bold text-white">PC 추천 설문조사</h1>
          </div>
          <p className="text-blue-200 text-lg">몇 가지 질문에 답해주시면 최적의 PC를 추천해드립니다</p>
        </div>

        {/* 진행률 */}
        <div className="max-w-3xl mx-auto mb-10">
          <div className="flex justify-between text-sm text-blue-200 mb-3">
            <span className="font-medium">진행률</span>
            <span className="font-bold">
              {currentStep + 1} / {questions.length}
            </span>
          </div>
          <div className="w-full bg-white/10 rounded-full h-3 shadow-inner">
            <div
              className="bg-gradient-to-r from-blue-500 to-purple-500 h-3 rounded-full transition-all duration-500 ease-out shadow-lg"
              style={{ width: `${progress}%` }}
            />
          </div>
          <div className="text-center mt-2">
            <span className="text-blue-300 text-sm">{Math.round(progress)}% 완료</span>
          </div>
        </div>

        {/* 질문 카드 */}
        <div className="max-w-3xl mx-auto">
          <Card className="bg-white/5 backdrop-blur-xl border-white/10 shadow-2xl">
            <CardHeader className="text-center pb-6">
              <div className="flex items-center justify-center mb-4">
                <div className="p-3 bg-white/10 rounded-full">
                  <IconComponent className="w-8 h-8 text-blue-400" />
                </div>
              </div>
              <CardTitle className="text-3xl text-white mb-3">{currentQuestion.title}</CardTitle>
              <p className="text-blue-200 text-lg">{currentQuestion.description}</p>
            </CardHeader>
            <CardContent className="space-y-4 px-8 pb-8">
              {currentQuestion.options.map((option, index) => (
                <button
                  key={option.value}
                  onClick={() => handleAnswer(option.value)}
                  className={`w-full p-6 rounded-xl border-2 transition-all duration-300 text-left group hover:scale-[1.02] ${
                    answers[currentQuestion.id as keyof SurveyData] === option.value
                      ? "border-blue-400 bg-blue-500/20 text-white shadow-lg shadow-blue-500/25"
                      : "border-white/10 bg-white/5 text-gray-300 hover:border-blue-300/50 hover:bg-blue-500/10"
                  }`}
                  style={{
                    animationDelay: `${index * 100}ms`,
                  }}
                >
                  <div className="flex items-center">
                    <div
                      className={`w-12 h-12 rounded-full bg-gradient-to-r ${option.color} flex items-center justify-center mr-4 text-2xl`}
                    >
                      {option.emoji}
                    </div>
                    <div className="flex-1">
                      <div className="font-bold text-xl mb-2 group-hover:text-blue-300 transition-colors">
                        {option.label}
                      </div>
                      <div className="text-sm opacity-75 group-hover:opacity-90 transition-opacity">
                        {option.description}
                      </div>
                    </div>
                  </div>
                </button>
              ))}
            </CardContent>
          </Card>

          {/* 네비게이션 버튼 */}
          <div className="flex justify-between mt-8">
            <Button
              onClick={handlePrevious}
              disabled={currentStep === 0}
              variant="outline"
              size="lg"
              className="bg-white/5 border-white/20 text-white hover:bg-white/10 disabled:opacity-30 px-8"
            >
              <ChevronLeft className="w-5 h-5 mr-2" />
              이전
            </Button>

            <Button
              onClick={handleNext}
              disabled={!isAnswered}
              size="lg"
              className="bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 disabled:opacity-50 px-8 shadow-lg"
            >
              {currentStep === questions.length - 1 ? "결과 보기" : "다음"}
              <ChevronRight className="w-5 h-5 ml-2" />
            </Button>
          </div>

          {/* 단계 표시 */}
          <div className="flex justify-center mt-8 space-x-3">
            {questions.map((_, index) => (
              <div
                key={index}
                className={`w-4 h-4 rounded-full transition-all duration-300 ${
                  index < currentStep
                    ? "bg-green-500 shadow-lg shadow-green-500/50"
                    : index === currentStep
                      ? "bg-blue-500 shadow-lg shadow-blue-500/50 scale-125"
                      : "bg-white/20"
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
