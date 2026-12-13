"use client"

import type React from "react"
import { useState, useEffect } from "react"
import { db } from "../../lib/firebase"
import { doc, updateDoc, arrayUnion } from "firebase/firestore"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { RefreshCw, Target, TrendingUp, BarChart3, Database, Settings, Sparkles } from 'lucide-react'
import Link from "next/link"

export default function AdminPage() {
  const [type, setType] = useState("")
  const [id, setId] = useState("")
  const [name, setName] = useState("")
  const [price, setPrice] = useState("")
  const [image, setImage] = useState("")
  const [description, setDescription] = useState("")
  // Firebase 실제 컬렉션 명칭과 정확히 일치해야 AI 트렌드 업데이트가 작동함
  const FIREBASE_CATEGORIES = ["Case", "Cooler", "Cpu", "M.B", "Memory", "Power", "SSD", "Vga"]
  const [componentTypes, setComponentTypes] = useState<string[]>(FIREBASE_CATEGORIES)

  // 스마트 밸런스 업데이트 상태
  const [priorityUpdating, setPriorityUpdating] = useState(false)
  const [priorityResult, setPriorityResult] = useState<any>(null)

  // AI 기술 트렌드 정렬 상태
  const [aiCategory, setAiCategory] = useState("")
  const [aiTrendSorting, setAiTrendSorting] = useState(false)
  const [aiTrendResult, setAiTrendResult] = useState<any>(null)

  const handleAITrendSort = async () => {
    if (!aiCategory || aiTrendSorting) return
    setAiTrendSorting(true)
    setAiTrendResult(null)
    try {
      const response = await fetch("/api/ai-scores/update-category", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(process.env.NODE_ENV==="development"&&process.env.NEXT_PUBLIC_COMPUTERZONE_SHARED_CATALOG==="true"?{Authorization:`Bearer ${await (await import("@/lib/firebase")).auth.currentUser?.getIdToken()}`}:{}) },
        body: JSON.stringify({ category: aiCategory }),
      })
      const result = await response.json()
      if(process.env.NODE_ENV==="development"&&process.env.NEXT_PUBLIC_COMPUTERZONE_SHARED_CATALOG==="true")(await import("@/lib/shared-product-browser")).clearSharedBrowserProducts()
      setAiTrendResult(result)
      if (!result.success) alert("AI 트렌드 정렬 실패: " + result.message)
    } catch (error) {
      console.error("AI 트렌드 정렬 오류:", error)
      setAiTrendResult({ success: false, message: "네트워크 오류" })
    } finally {
      setAiTrendSorting(false)
    }
  }



  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const componentRef = doc(db, "components", type)
      await updateDoc(componentRef, {
        items: arrayUnion({
          id,
          name,
          price: Number(price),
          image,
          description,
        }),
      })
      alert("Component added successfully!")
      // Reset form
      setId("")
      setName("")
      setPrice("")
      setImage("")
      setDescription("")
    } catch (error) {
      console.error("Error adding component:", error)
      alert("Error adding component")
    }
  }

  // 스마트 밸런스 업데이트 핸들러
  const handlePriorityUpdate = async () => {
    setPriorityUpdating(true)
    setPriorityResult(null)

    try {
      const response = await fetch("/api/update-priority", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(process.env.NODE_ENV==="development"&&process.env.NEXT_PUBLIC_COMPUTERZONE_SHARED_CATALOG==="true"?{Authorization:`Bearer ${await (await import("@/lib/firebase")).auth.currentUser?.getIdToken()}`}:{}) ,
        },
        body: JSON.stringify({ action: "all" }),
      })

      const result = await response.json()
      if(process.env.NODE_ENV==="development"&&process.env.NEXT_PUBLIC_COMPUTERZONE_SHARED_CATALOG==="true")(await import("@/lib/shared-product-browser")).clearSharedBrowserProducts()
      setPriorityResult(result)

      if (result.success) {
        alert(`전체 ${result.updatedCount}개 부품의 우선순위가 업데이트되었습니다!`)
      } else {
        alert("스마트 밸런스 업데이트에 실패했습니다: " + result.message)
      }
    } catch (error) {
      console.error("스마트 밸런스 업데이트 오류:", error)
      alert("스마트 밸런스 업데이트 중 오류가 발생했습니다")
      setPriorityResult({
        success: false,
        message: "네트워크 오류가 발생했습니다.",
      })
    } finally {
      setPriorityUpdating(false)
    }
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <div className="container mx-auto p-8 space-y-8">
        <div className="mb-8">
          <h1 className="text-4xl font-bold mb-2 flex items-center gap-3">
            <Settings className="h-10 w-10 text-blue-400" />
            관리자 패널
          </h1>
          <p className="text-gray-400">시스템 설정, 성능 모니터링, AI 점수 관리</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Link href="/admin/performance">
            <Card className="bg-gradient-to-br from-blue-900/50 to-blue-800/30 border-blue-700 hover:border-blue-500 transition-all cursor-pointer">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-blue-400">
                  <BarChart3 className="h-5 w-5" />
                  성능 모니터링
                </CardTitle>
                <CardDescription className="text-gray-400">3계층 캐시 성능 추적</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-gray-300">실시간 캐시 히트율, 응답 시간, Firebase 쿼리 절감률을 확인합니다</p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/admin/cache-stats">
            <Card className="bg-gradient-to-br from-yellow-900/50 to-yellow-800/30 border-yellow-700 hover:border-yellow-500 transition-all cursor-pointer">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-yellow-400">
                  <Database className="h-5 w-5" />
                  캐시 통계
                </CardTitle>
                <CardDescription className="text-gray-400">레벨별 캐시 상태</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-gray-300">Level 1, 2, 3 캐시의 히트율과 응답 시간을 모니터링합니다</p>
              </CardContent>
            </Card>
          </Link>

          <Link href="/admin/ai-scores">
            <Card className="bg-gradient-to-br from-green-900/50 to-green-800/30 border-green-700 hover:border-green-500 transition-all cursor-pointer">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-green-400">
                  <TrendingUp className="h-5 w-5" />
                  AI 점수 관리
                </CardTitle>
                <CardDescription className="text-gray-400">부품 AI 트렌드 점수</CardDescription>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-gray-300">카테고리별 AI 점수를 업데이트하고 적용 현황을 확인합니다</p>
              </CardContent>
            </Card>
          </Link>
        </div>

        {/* 스마트 밸런스 관리 섹션 */}
        <Card className="bg-gray-900 border-gray-700">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Target className="h-5 w-5 text-purple-400" />
              스마트 밸런스 관리
            </CardTitle>
            <CardDescription>모든 부품의 우선순위를 업데이트합니다</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <Button
                onClick={handlePriorityUpdate}
                disabled={priorityUpdating}
                className="bg-purple-600 hover:bg-purple-700 text-white"
              >
                {priorityUpdating ? (
                  <>
                    <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                    스마트 밸런스 업데이트 중...
                  </>
                ) : (
                  <>
                    <Target className="h-4 w-4 mr-2" />
                    전체 스마트 밸런스 업데이트
                  </>
                )}
              </Button>

              {priorityResult && (
                <div
                  className={`p-4 rounded-lg border ${
                    priorityResult.success
                      ? "bg-green-900/20 border-green-500 text-green-400"
                      : "bg-red-900/20 border-red-500 text-red-400"
                  }`}
                >
                  <div className="font-semibold mb-2">{priorityResult.success ? "성공" : "실패"}</div>
                  <div className="text-sm">{priorityResult.message}</div>
                  {priorityResult.success && (
                    <div className="text-xs mt-2 text-gray-400">업데이트된 부품: {priorityResult.updatedCount}개</div>
                  )}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* AI 기술 트렌드 정렬 섹션 */}
        <Card className="bg-gray-900 border-gray-700">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-blue-400" />
              AI 기술 트렌드 정렬
            </CardTitle>
            <CardDescription>카테고리별 AI 트렌드 점수를 분석하고 업데이트합니다</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex gap-3 items-center">
                <select
                  value={aiCategory}
                  onChange={(e) => setAiCategory(e.target.value)}
                  className="p-2 bg-gray-800 border border-gray-700 rounded text-white text-sm flex-1 max-w-xs"
                >
                  <option value="">카테고리 선택</option>
                  {componentTypes.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
                <Button
                  onClick={handleAITrendSort}
                  disabled={aiTrendSorting || !aiCategory}
                  className="bg-blue-600 hover:bg-blue-700 text-white"
                >
                  {aiTrendSorting ? (
                    <><RefreshCw className="h-4 w-4 mr-2 animate-spin" />AI 분석 중...</>
                  ) : (
                    <><Sparkles className="h-4 w-4 mr-2" />AI 트렌드 정렬 실행</>
                  )}
                </Button>
              </div>
              {aiTrendResult && (
                <div className={`p-4 rounded-lg border text-sm ${
                  aiTrendResult.success
                    ? "bg-blue-900/20 border-blue-500 text-blue-300"
                    : "bg-red-900/20 border-red-500 text-red-400"
                }`}>
                  <div className="font-semibold mb-1">{aiTrendResult.success ? "완료" : "실패"}</div>
                  <div>{aiTrendResult.message}</div>
                  {aiTrendResult.success && aiTrendResult.updated !== undefined && (
                    <div className="text-xs mt-1 text-gray-400">업데이트된 부품: {aiTrendResult.updated}개</div>
                  )}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* 부품 추가 섹션 */}
        <Card className="bg-gray-900 border-gray-700">
          <CardHeader>
            <CardTitle>부품 추가</CardTitle>
            <CardDescription>새로운 부품을 데이터베이스에 추가합니다</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block mb-1 text-gray-300">타입:</label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value)}
                    className="w-full p-2 bg-gray-800 border border-gray-700 rounded text-white"
                    required
                  >
                    <option value="">타입 선택</option>
                    {componentTypes.map((type) => (
                      <option key={type} value={type}>
                        {type.toUpperCase()}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block mb-1 text-gray-300">ID:</label>
                  <input
                    type="text"
                    value={id}
                    onChange={(e) => setId(e.target.value)}
                    className="w-full p-2 bg-gray-800 border border-gray-700 rounded text-white"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block mb-1 text-gray-300">이름:</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full p-2 bg-gray-800 border border-gray-700 rounded text-white"
                  required
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block mb-1 text-gray-300">가격:</label>
                  <input
                    type="number"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="w-full p-2 bg-gray-800 border border-gray-700 rounded text-white"
                    required
                  />
                </div>
                <div>
                  <label className="block mb-1 text-gray-300">이미지 URL:</label>
                  <input
                    type="text"
                    value={image}
                    onChange={(e) => setImage(e.target.value)}
                    className="w-full p-2 bg-gray-800 border border-gray-700 rounded text-white"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block mb-1 text-gray-300">설명:</label>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-2 bg-gray-800 border border-gray-700 rounded text-white h-32"
                  required
                />
              </div>

              <Button type="submit" className="bg-blue-600 hover:bg-blue-700 text-white">
                부품 추가
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
