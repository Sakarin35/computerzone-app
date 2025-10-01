import { type NextRequest, NextResponse } from "next/server"
import OpenAI from "openai"
import { aiPartsManager, type AIRecommendationRequest } from "@/lib/ai-parts-manager"
import { generateMarketTrends } from "@/lib/firebase-ai-integration"

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
})

export async function POST(request: NextRequest) {
  try {
    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json({ error: "OpenAI API 키가 설정되지 않았습니다." }, { status: 500 })
    }

    const requestData: AIRecommendationRequest & { additionalRequirements?: string } = await request.json()

    if (!requestData.purpose || !requestData.budget_range) {
      return NextResponse.json({ error: "필수 정보가 누락되었습니다." }, { status: 400 })
    }

    console.log("🤖 AI 추천 요청:", requestData)

    // 1. AI 부품 매니저로 최적 빌드 생성
    const optimizedBuild = await aiPartsManager.generateOptimizedBuild(requestData)
    console.log("✅ AI 최적 빌드 생성 완료:", optimizedBuild.build_name)

    // 2. 시장 트렌드 데이터 가져오기
    const marketTrends = await generateMarketTrends()

    // 3. 트렌딩 부품 리스트 생성 (모든 카테고리에서 상위 제품 추출)
    const trendingComponents: Array<{ name: string; category: string; price: number }> = []

    if (marketTrends.market_insights && typeof marketTrends.market_insights === "object") {
      Object.entries(marketTrends.market_insights).forEach(([category, data]) => {
        if (data && typeof data === "object" && "sample_products" in data) {
          const sampleProducts = (data as any).sample_products || []
          sampleProducts.slice(0, 2).forEach((product: any) => {
            trendingComponents.push({
              name: product.name || "알 수 없음",
              category: category,
              price: product.price || 0,
            })
          })
        }
      })
    }

    // 4. GPT에게 빌드 분석 및 설명 요청
    const systemPrompt = `당신은 PC 하드웨어 전문가입니다. 
AI가 생성한 PC 빌드를 분석하고 사용자에게 전문적인 설명을 제공해주세요.

현재 시장 트렌드:
${JSON.stringify(marketTrends.market_insights, null, 2)}

트렌딩 부품들:
${
  trendingComponents.length > 0
    ? trendingComponents
        .slice(0, 10)
        .map((c) => `- ${c.name} (${c.category}): ${c.price.toLocaleString()}원`)
        .join("\n")
    : "트렌드 데이터를 수집 중입니다."
}

다음 JSON 형식으로만 응답하세요:
{
  "recommended_build": {
    "name": "빌드 이름",
    "description": "빌드에 대한 상세 설명",
    "total_price": 총가격,
    "components": {
      "cpu": {"id": "id", "name": "부품명", "price": 가격, "reason": "선택 이유"},
      "vga": {"id": "id", "name": "부품명", "price": 가격, "reason": "선택 이유"},
      "memory": {"id": "id", "name": "부품명", "price": 가격, "reason": "선택 이유"},
      "ssd": {"id": "id", "name": "부품명", "price": 가격, "reason": "선택 이유"},
      "mb": {"id": "id", "name": "부품명", "price": 가격, "reason": "선택 이유"},
      "power": {"id": "id", "name": "부품명", "price": 가격, "reason": "선택 이유"},
      "case": {"id": "id", "name": "부품명", "price": 가격, "reason": "선택 이유"},
      "cooler": {"id": "id", "name": "부품명", "price": 가격, "reason": "선택 이유"}
    }
  },
  "analysis": {
    "overall_score": 점수,
    "performance_rating": "성능 평가",
    "value_rating": "가성비 평가", 
    "strengths": ["장점1", "장점2", "장점3"],
    "considerations": ["고려사항1", "고려사항2"],
    "upgrade_path": ["업그레이드 방향1", "업그레이드 방향2"],
    "market_position": "시장에서의 위치 분석",
    "future_proof": "미래 대응성 평가"
  }
}`

    const userPrompt = `AI가 생성한 PC 빌드를 분석해주세요:

빌드명: ${optimizedBuild.build_name}
총 가격: ${optimizedBuild.total_price.toLocaleString()}원
성능 점수: ${optimizedBuild.performance_score}/100
가성비 점수: ${optimizedBuild.value_score}/100
호환성 점수: ${optimizedBuild.compatibility_score}/100

선택된 부품들:
${Object.entries(optimizedBuild.components)
  .map(
    ([category, data]) =>
      `${category}: ${data.component.name} - ${data.component.price.toLocaleString()}원 (${data.selection_reason})`,
  )
  .join("\n")}

사용자 요구사항:
- 용도: ${requestData.purpose}
- 예산: ${requestData.budget_range}
- 브랜드 선호: ${requestData.brand_preference || "없음"}
- 성능 우선순위: ${requestData.performance_priority || "없음"}
- 추가 요구사항: ${requestData.additionalRequirements || "없음"}

이 빌드에 대한 전문적인 분석과 설명을 제공해주세요. 
현재 시장 트렌드와 비교하여 이 구성의 장단점, 가성비, 향후 업그레이드 방향 등을 포함해주세요.`

    const completion = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.3,
      max_tokens: 3000,
    })

    const responseContent = completion.choices[0]?.message?.content?.trim()

    if (!responseContent) {
      throw new Error("AI 분석 응답을 받을 수 없습니다.")
    }

    try {
      const jsonMatch = responseContent.match(/\{[\s\S]*\}/)
      const jsonString = jsonMatch ? jsonMatch[0] : responseContent

      const aiAnalysis = JSON.parse(jsonString)

      // AI 분석 결과와 실제 빌드 데이터 결합
      const finalRecommendation = {
        recommended_build: {
          name: optimizedBuild.build_name,
          description: aiAnalysis.recommended_build?.description || `${requestData.purpose} 용도에 최적화된 PC 구성`,
          total_price: optimizedBuild.total_price,
          components: Object.fromEntries(
            Object.entries(optimizedBuild.components).map(([category, data]) => [
              category,
              {
                id: data.component.id,
                name: data.component.name,
                price: data.component.price,
                reason: data.selection_reason,
              },
            ]),
          ),
        },
        analysis: {
          overall_score: optimizedBuild.performance_score,
          performance_rating:
            aiAnalysis.analysis?.performance_rating || `${optimizedBuild.performance_score}점의 우수한 성능`,
          value_rating: aiAnalysis.analysis?.value_rating || `${optimizedBuild.value_score}점의 뛰어난 가성비`,
          strengths: aiAnalysis.analysis?.strengths || [
            "최신 트렌드를 반영한 부품 구성",
            "예산 대비 최적화된 성능",
            "안정적인 호환성",
          ],
          considerations: aiAnalysis.analysis?.considerations || [
            "정기적인 드라이버 업데이트 권장",
            "적절한 쿨링 환경 유지 필요",
          ],
          upgrade_path: aiAnalysis.analysis?.upgrade_path || ["메모리 용량 확장 가능", "저장장치 추가 확장 가능"],
          market_position: aiAnalysis.analysis?.market_position || "현재 시장에서 경쟁력 있는 구성",
          future_proof: aiAnalysis.analysis?.future_proof || "향후 2-3년간 안정적 사용 가능",
        },
        build_metadata: {
          generated_by: "AI Parts Manager",
          performance_score: optimizedBuild.performance_score,
          value_score: optimizedBuild.value_score,
          compatibility_score: optimizedBuild.compatibility_score,
          market_trends_applied: true,
          generation_timestamp: new Date().toISOString(),
        },
      }

      console.log("✅ AI 추천 완료:", finalRecommendation.recommended_build.name)

      return NextResponse.json({
        success: true,
        recommendation: finalRecommendation,
        market_insights: marketTrends.market_insights,
      })
    } catch (parseError) {
      console.error("JSON 파싱 오류:", parseError)

      // 파싱 실패 시 기본 빌드 정보 반환
      const fallbackRecommendation = {
        recommended_build: {
          name: optimizedBuild.build_name,
          description: `${requestData.purpose} 용도에 최적화된 AI 추천 PC`,
          total_price: optimizedBuild.total_price,
          components: Object.fromEntries(
            Object.entries(optimizedBuild.components).map(([category, data]) => [
              category,
              {
                id: data.component.id,
                name: data.component.name,
                price: data.component.price,
                reason: data.selection_reason,
              },
            ]),
          ),
        },
        analysis: {
          overall_score: optimizedBuild.performance_score,
          performance_rating: `${optimizedBuild.performance_score}점의 우수한 성능`,
          value_rating: `${optimizedBuild.value_score}점의 뛰어난 가성비`,
          strengths: ["AI가 분석한 최적 부품 구성", "실시간 시장 데이터 기반 선택", "예산 대비 최고 성능 구현"],
          considerations: ["정기적인 시스템 점검 권장", "적절한 사용 환경 유지"],
          upgrade_path: ["향후 필요에 따른 부품 업그레이드 가능", "확장성을 고려한 구성"],
        },
      }

      return NextResponse.json({
        success: true,
        recommendation: fallbackRecommendation,
        note: "AI 분석은 기본 형태로 제공됩니다.",
      })
    }
  } catch (error) {
    console.error("❌ AI 추천 오류:", error)
    return NextResponse.json(
      {
        success: false,
        error: "AI 추천 중 오류가 발생했습니다.",
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 500 },
    )
  }
}
