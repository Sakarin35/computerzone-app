import { Sparkles, Award, TrendingUp } from "lucide-react"

export default function Loading() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-900 to-slate-900 flex items-center justify-center">
      <div className="text-center max-w-md mx-auto px-4">
        <div className="relative mb-8">
          <div className="animate-spin rounded-full h-32 w-32 border-b-4 border-blue-400 mx-auto"></div>
          <div className="absolute inset-0 flex items-center justify-center">
            <Award className="w-12 h-12 text-yellow-400 animate-pulse" />
          </div>
        </div>

        <h2 className="text-3xl font-bold text-white mb-4">추천 결과 분석 중...</h2>
        <p className="text-blue-200 text-lg mb-6">설문 답변을 바탕으로 최적의 PC 구성을 찾고 있습니다</p>

        <div className="space-y-3 mb-6">
          <div className="flex items-center justify-center text-blue-300">
            <TrendingUp className="w-4 h-4 mr-2" />
            <span className="text-sm">성능 분석 중...</span>
          </div>
          <div className="flex items-center justify-center text-purple-300">
            <Sparkles className="w-4 h-4 mr-2" />
            <span className="text-sm">가성비 계산 중...</span>
          </div>
          <div className="flex items-center justify-center text-green-300">
            <Award className="w-4 h-4 mr-2" />
            <span className="text-sm">최적 구성 선별 중...</span>
          </div>
        </div>

        <div className="flex justify-center space-x-2">
          <div className="w-3 h-3 bg-blue-500 rounded-full animate-bounce"></div>
          <div className="w-3 h-3 bg-purple-500 rounded-full animate-bounce" style={{ animationDelay: "0.1s" }}></div>
          <div className="w-3 h-3 bg-pink-500 rounded-full animate-bounce" style={{ animationDelay: "0.2s" }}></div>
        </div>
      </div>
    </div>
  )
}
