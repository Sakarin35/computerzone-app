"use client"

import type React from "react"
import { useState, useEffect } from "react"
import { db } from "../../lib/firebase"
import { doc, updateDoc, arrayUnion, getDoc } from "firebase/firestore"
import { componentOrder } from "../data/components"
import { Button } from "@/components/ui/button"
import { RefreshCw, Target } from "lucide-react"

export default function AdminPage() {
  const [type, setType] = useState("")
  const [id, setId] = useState("")
  const [name, setName] = useState("")
  const [price, setPrice] = useState("")
  const [image, setImage] = useState("")
  const [description, setDescription] = useState("")
  const [componentTypes, setComponentTypes] = useState<string[]>([])

  // 우선순위 업데이트 상태
  const [priorityUpdating, setPriorityUpdating] = useState(false)
  const [priorityResult, setPriorityResult] = useState<any>(null)

  // 컴포넌트 타입 목록 가져오기
  useEffect(() => {
    const fetchComponentTypes = async () => {
      try {
        const metadataDoc = await getDoc(doc(db, "metadata", "componentOrder"))
        if (metadataDoc.exists()) {
          setComponentTypes(metadataDoc.data().order)
        } else {
          // Firebase에 데이터가 없으면 로컬 데이터 사용
          setComponentTypes([...componentOrder])
        }
      } catch (error) {
        console.error("Error fetching component types:", error)
        setComponentTypes([...componentOrder])
      }
    }

    fetchComponentTypes()
  }, [])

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

  // 우선순위 업데이트 핸들러
  const handlePriorityUpdate = async () => {
    setPriorityUpdating(true)
    setPriorityResult(null)

    try {
      const response = await fetch("/api/update-priority", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "all" }),
      })

      const result = await response.json()
      setPriorityResult(result)

      if (result.success) {
        alert(`전체 ${result.updatedCount}개 부품의 우선순위가 업데이트되었습니다!`)
      } else {
        alert("우선순위 업데이트에 실패했습니다: " + result.message)
      }
    } catch (error) {
      console.error("우선순위 업데이트 오류:", error)
      alert("우선순위 업데이트 중 오류가 발생했습니다")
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
      <div className="container mx-auto p-4 space-y-8">
        <h1 className="text-2xl font-bold mb-4">관리자 패널</h1>

        {/* 우선순위 관리 섹션 */}
        <div className="bg-gray-900 p-6 rounded-lg border border-gray-700">
          <h2 className="text-xl font-bold text-white mb-4 flex items-center">
            <Target className="h-5 w-5 mr-2 text-purple-400" />
            우선순위 관리
          </h2>

          <div className="space-y-4">
            <p className="text-gray-300">모든 부품의 우선순위를 업데이트합니다.</p>

            <Button
              onClick={handlePriorityUpdate}
              disabled={priorityUpdating}
              className="bg-purple-600 hover:bg-purple-700 text-white"
            >
              {priorityUpdating ? (
                <>
                  <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                  우선순위 업데이트 중...
                </>
              ) : (
                <>
                  <Target className="h-4 w-4 mr-2" />
                  전체 우선순위 업데이트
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
                <div className="font-semibold mb-2">{priorityResult.success ? "✅ 성공" : "❌ 실패"}</div>
                <div className="text-sm">{priorityResult.message}</div>
                {priorityResult.success && (
                  <div className="text-xs mt-2 text-gray-400">업데이트된 부품: {priorityResult.updatedCount}개</div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* 부품 추가 섹션 */}
        <div className="bg-gray-900 p-6 rounded-lg border border-gray-700">
          <h2 className="text-xl font-bold text-white mb-4">부품 추가</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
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
        </div>
      </div>
    </div>
  )
}
