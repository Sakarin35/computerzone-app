"use client"

import { useEffect, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import QuoteTemplate from "@/components/quote-template"
import html2canvas from "html2canvas"
import { doc, getDoc } from "firebase/firestore"
import { db, auth } from "@/lib/firebase"
import type { Timestamp } from "firebase/firestore"
import { useAuthState } from "react-firebase-hooks/auth"

// 사용자별 키 생성 함수
function getCustomQuoteDataKey(userId?: string): string {
  return userId ? `customQuoteData_${userId}` : "customQuoteData_guest"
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

export default function PrintQuote() {
  const searchParams = useSearchParams()
  const quoteRef = useRef<HTMLDivElement>(null)
  const [quoteImage, setQuoteImage] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [user] = useAuthState(auth)
  const [quoteData, setQuoteData] = useState<any>(null)
  const [createdAt, setCreatedAt] = useState<Date | null>(null)
  const [quoteDetails, setQuoteDetails] = useState<any>(null)

  // 견적 데이터 로드
  useEffect(() => {
    const loadQuoteData = () => {
      // URL 파라미터에서 데이터 확인
      const urlData = safeParseQuoteData(searchParams.get("data"))
      if (urlData) {
        console.log("📄 [견적서] URL 파라미터에서 견적 데이터 로드:", urlData)
        setQuoteData(urlData)
        setIsLoading(false)
        return
      }

      // source가 custom인 경우 사용자별 sessionStorage에서 데이터 로드
      const source = searchParams.get("source")
      if (source === "custom") {
        const userId = user?.uid
        const customDataKey = getCustomQuoteDataKey(userId)
        const customData = sessionStorage.getItem(customDataKey)

        if (customData) {
          try {
            const parsedData = JSON.parse(customData)
            console.log(`📄 [견적서] 커스텀 데이터 로드 [${userId || "guest"}]:`, parsedData)

            // 커스텀 데이터를 견적서 형식으로 변환
            const items = Object.entries(parsedData).map(([category, item]: [string, any]) => ({
              category,
              name: item.name,
              quantity: 1,
              price: item.price,
            }))

            const totalPrice = items.reduce((sum, item) => sum + item.price, 0)

            const formattedQuoteData = {
              quoteName: "커스텀 PC 견적서",
              items,
              totalPrice,
              userName: user?.displayName || user?.email || "비회원 고객님",
              userEmail: user?.email,
              createdAt: new Date().toISOString(),
            }

            console.log("📄 [견적서] 변환된 견적 데이터:", formattedQuoteData)
            setQuoteData(formattedQuoteData)
          } catch (error) {
            console.error("커스텀 견적 데이터 파싱 오류:", error)
          }
        } else {
          console.log(`⚠️ [견적서] 커스텀 견적 데이터를 찾을 수 없습니다 [${userId || "guest"}]`)
        }
      }

      setIsLoading(false)
    }

    loadQuoteData()
  }, [searchParams, user?.uid])

  // Firebase에서 견적 정보 가져오기
  useEffect(() => {
    const fetchQuoteDetails = async () => {
      if (quoteData?.quoteId) {
        try {
          // 이미 quoteData에 필요한 정보가 있으면 Firebase 호출 건너뛰기
          if (quoteData.items && quoteData.quoteName && quoteData.totalPrice) {
            console.log("Using quote data from URL parameters")
            return
          }

          console.log("Fetching quote details from Firebase")
          const quoteDoc = await getDoc(doc(db, "quotes", quoteData.quoteId))
          if (quoteDoc.exists()) {
            const data = quoteDoc.data()
            setQuoteDetails(data)
            // Firestore Timestamp를 JavaScript Date로 변환
            if (data.createdAt) {
              const timestamp = data.createdAt as Timestamp
              setCreatedAt(timestamp.toDate())
            }
          }
        } catch (error) {
          console.error("Error fetching quote details:", error)
        }
      }
    }

    if (!isLoading && quoteData) {
      fetchQuoteDetails()
    }
  }, [quoteData, isLoading])

  // 견적서를 이미지로 변환
  useEffect(() => {
    if (!isLoading && quoteRef.current && quoteData) {
      const captureQuote = async () => {
        try {
          const canvas = await html2canvas(quoteRef.current, {
            scale: 2,
            backgroundColor: "#ffffff",
            logging: false,
            useCORS: true,
            // 여백 없이 견적서만 캡처하기 위한 설정
            windowWidth: quoteRef.current.scrollWidth,
            windowHeight: quoteRef.current.scrollHeight,
          })
          setQuoteImage(canvas.toDataURL("image/png"))
        } catch (error) {
          console.error("Error capturing quote:", error)
        }
      }

      captureQuote()
    }
  }, [isLoading, quoteData])

  const handleSaveImage = () => {
    if (!quoteImage) return
    try {
      const downloadLink = document.createElement("a")
      downloadLink.href = quoteImage
      downloadLink.download = `${quoteData?.quoteName || "PC견적서"}.png`
      document.body.appendChild(downloadLink)
      downloadLink.click()
      document.body.removeChild(downloadLink)
    } catch (error) {
      console.error("Error saving quote as image:", error)
      alert("견적서 이미지 저장에 실패했습니다.")
    }
  }

  const handlePrint = () => {
    window.print()
  }

  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">견적서 정보를 불러오는 중...</p>
        </div>
      </div>
    )
  }

  if (!quoteData) {
    return (
      <div className="flex justify-center items-center h-screen">
        <div className="text-center">
          <p className="text-gray-600 text-lg">견적 데이터를 찾을 수 없습니다.</p>
          <p className="text-gray-400 text-sm mt-2">견적을 다시 생성해주세요.</p>
        </div>
      </div>
    )
  }

  return (
    <>
      <div className="print-only">
        <style jsx global>{`
          @media print {
            body { margin: 0; padding: 0; }
            .no-print { display: none !important; }
            .print-only { display: block !important; }
          }
          .print-only { display: none; }
          
          /* 네비게이션 바 숨기기 */
          nav, header, footer, .navbar {
            display: none !important;
          }
        `}</style>
      </div>

      <div className="flex flex-col items-center p-4 max-w-4xl mx-auto">
        <div
          className="no-print flex justify-between w-full mb-4 fixed top-4 right-4 z-50"
          style={{ maxWidth: "200px", right: "1rem" }}
        >
          <button onClick={handlePrint} className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 mr-2">
            인쇄하기
          </button>
          <button onClick={handleSaveImage} className="px-4 py-2 bg-green-600 text-white rounded hover:bg-green-700">
            이미지로 저장
          </button>
        </div>

        {/* 실제 견적서 (직접 표시) */}
        <div ref={quoteRef} className="bg-white shadow-md w-full mt-16">
          <QuoteTemplate
            quoteId={quoteData.quoteId}
            quoteName={quoteData.quoteName}
            items={quoteData.items}
            totalPrice={quoteData.totalPrice}
            userName={quoteData.userName || user?.displayName || user?.email || "비회원 고객님"}
            userEmail={quoteData.userEmail || user?.email}
            createdAt={createdAt || (quoteData.createdAt ? new Date(quoteData.createdAt) : new Date())}
            isSaved={false}
          />
        </div>
      </div>
    </>
  )
}
