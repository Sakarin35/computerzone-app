import { NextRequest, NextResponse } from "next/server"
import { aiTrendManager } from "@/lib/ai-trend-manager"

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { action, category } = body

    if (action === "all") {
      // 전체 카테고리 업데이트
      const result = await aiTrendManager.updateAllAIScores()
      return NextResponse.json(result)
    } else if (action === "category" && category) {
      // 특정 카테고리 업데이트
      const result = await aiTrendManager.updateCategoryAIScores(category)
      return NextResponse.json(result)
    } else {
      return NextResponse.json(
        {
          success: false,
          message: "Invalid action or missing category",
        },
        { status: 400 }
      )
    }
  } catch (error) {
    console.error("AI 점수 업데이트 API 오류:", error)
    return NextResponse.json(
      {
        success: false,
        message: `서버 오류: ${error}`,
      },
      { status: 500 }
    )
  }
}

export async function GET() {
  try {
    // 현재 AI 점수 상태 확인
    const status = await aiTrendManager.checkAIScoreStatus()
    return NextResponse.json(status)
  } catch (error) {
    console.error("AI 점수 상태 확인 API 오류:", error)
    return NextResponse.json(
      {
        success: false,
        message: `서버 오류: ${error}`,
      },
      { status: 500 }
    )
  }
}
