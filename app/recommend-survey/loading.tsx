import { Lightbulb } from "lucide-react"

export default function Loading() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 flex items-center justify-center">
      <div className="text-center">
        <div className="flex items-center justify-center mb-6">
          <Lightbulb className="w-12 h-12 text-yellow-400 animate-pulse mr-3" />
          <h1 className="text-3xl font-bold text-white">설문조사 준비 중...</h1>
        </div>
        <div className="flex justify-center space-x-2 mb-4">
          <div className="w-3 h-3 bg-blue-500 rounded-full animate-bounce"></div>
          <div className="w-3 h-3 bg-purple-500 rounded-full animate-bounce" style={{ animationDelay: "0.1s" }}></div>
          <div className="w-3 h-3 bg-pink-500 rounded-full animate-bounce" style={{ animationDelay: "0.2s" }}></div>
        </div>
        <p className="text-blue-200">잠시만 기다려주세요</p>
      </div>
    </div>
  )
}
