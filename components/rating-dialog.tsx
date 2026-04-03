"use client"

import { useState } from "react"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Star, DollarSign, Layers, Shield, Target, TrendingUp, CheckCircle } from "lucide-react"
import { db } from "@/lib/firebase"
import { collection, addDoc, serverTimestamp } from "firebase/firestore"

interface RatingDialogProps {
  open: boolean
  onClose: () => void
  userId: string
  userEmail: string
  pcConfig: {
    name: string
    totalPrice: string
    purpose: string
    budget: string
    components: Record<string, string>
    performance: {
      value: number
      balance: number
      stability: number
      purposeFit: number
      upgradability: number
    }
  }
}

const RATING_ITEMS = [
  { key: "value",        label: "가성비",        desc: "지불한 금액 대비 성능이 효율적인가?",     icon: DollarSign, color: "text-yellow-400" },
  { key: "balance",      label: "균형·호환성",   desc: "부품 간 병목 없이 조화로운 구성인가?",    icon: Layers,     color: "text-blue-400"   },
  { key: "stability",    label: "안정성·품질",   desc: "고장 없이 오래 쓸 수 있는 신뢰성인가?",  icon: Shield,     color: "text-green-400"  },
  { key: "purposeFit",   label: "용도 적합성",   desc: "원래 목적에 얼마나 충실한 구성인가?",    icon: Target,     color: "text-orange-400" },
  { key: "upgradability",label: "확장성",        desc: "추후 부품 업그레이드가 용이한가?",        icon: TrendingUp, color: "text-purple-400" },
] as const

type RatingKey = typeof RATING_ITEMS[number]["key"]

export function RatingDialog({ open, onClose, userId, userEmail, pcConfig }: RatingDialogProps) {
  const [scores, setScores] = useState<Record<RatingKey, number>>({
    value: 0, balance: 0, stability: 0, purposeFit: 0, upgradability: 0,
  })
  const [comment, setComment] = useState("")
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  const totalScore = Object.values(scores).reduce((a, b) => a + b, 0)
  const allFilled = Object.values(scores).every((s) => s > 0)

  const handleStar = (key: RatingKey, value: number) => {
    setScores((prev) => ({ ...prev, [key]: value }))
  }

  const handleSubmit = async () => {
    if (!allFilled) return
    setSaving(true)
    try {
      await addDoc(collection(db, "pc_ratings"), {
        userId,
        userEmail,
        createdAt: serverTimestamp(),
        scores,
        totalScore,
        comment: comment.trim(),
        pcConfig: {
          name: pcConfig.name,
          totalPrice: pcConfig.totalPrice,
          purpose: pcConfig.purpose,
          budget: pcConfig.budget,
          components: pcConfig.components,
          systemScores: pcConfig.performance,
        },
      })
      setSaved(true)
    } catch (e) {
      console.error("[RatingDialog] Firebase 저장 실패:", e)
    } finally {
      setSaving(false)
    }
  }

  const handleClose = () => {
    setScores({ value: 0, balance: 0, stability: 0, purposeFit: 0, upgradability: 0 })
    setComment("")
    setSaved(false)
    onClose()
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="bg-[#1a1f35] border border-white/10 text-white max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold text-white">
            이 PC 구성 평가하기
          </DialogTitle>
          <p className="text-sm text-gray-400 mt-1">{pcConfig.name} · {pcConfig.totalPrice}</p>
        </DialogHeader>

        {saved ? (
          <div className="flex flex-col items-center py-8 gap-3">
            <CheckCircle className="w-12 h-12 text-green-400" />
            <p className="text-lg font-semibold text-white">평가해주셔서 감사합니다!</p>
            <p className="text-sm text-gray-400">총점 {totalScore}/100점으로 저장되었습니다.</p>
            <Button onClick={handleClose} className="mt-2 bg-green-600 hover:bg-green-700 text-white">
              닫기
            </Button>
          </div>
        ) : (
          <div className="space-y-5">
            {RATING_ITEMS.map(({ key, label, desc, icon: Icon, color }) => (
              <div key={key} className="space-y-1.5">
                <div className="flex items-center gap-2">
                  <Icon className={`w-4 h-4 ${color}`} />
                  <span className="font-medium text-white text-sm">{label}</span>
                  <span className="text-gray-500 text-xs ml-1">— {desc}</span>
                </div>
                <div className="flex gap-1">
                  {Array.from({ length: 20 }, (_, i) => i + 1).map((n) => {
                    // 별 5개 × 4단계 = 20점: 별 하나당 4점
                    const starIndex = Math.ceil(n / 4)  // 1~5
                    const filled = scores[key] >= n
                    const isStarBoundary = n % 4 === 0
                    return (
                      <button
                        key={n}
                        onClick={() => handleStar(key, n)}
                        className={`w-5 h-5 rounded-sm transition-colors ${
                          filled ? "bg-yellow-400" : "bg-gray-600 hover:bg-yellow-400/50"
                        } ${isStarBoundary ? "mr-1" : ""}`}
                        title={`${n}점`}
                        aria-label={`${label} ${n}점`}
                      />
                    )
                  })}
                  <span className={`text-sm font-bold ml-2 ${color}`}>{scores[key]}/20</span>
                </div>
              </div>
            ))}

            <div className="space-y-1.5">
              <label className="text-sm font-medium text-gray-300">한 줄 평 (선택)</label>
              <textarea
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="이 구성에 대한 의견을 남겨주세요..."
                maxLength={200}
                rows={2}
                className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-white text-sm placeholder-gray-500 resize-none focus:outline-none focus:border-blue-400/60"
              />
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-white/10">
              <div className="text-sm text-gray-400">
                총점 <span className="text-white font-bold text-base">{totalScore}</span>/100
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={handleClose} className="bg-transparent border-white/20 text-gray-300 hover:bg-white/10">
                  취소
                </Button>
                <Button
                  onClick={handleSubmit}
                  disabled={!allFilled || saving}
                  className="bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-40"
                >
                  {saving ? "저장 중..." : "평가 제출"}
                </Button>
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
