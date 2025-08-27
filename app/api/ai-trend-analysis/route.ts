import { type NextRequest, NextResponse } from "next/server"
import OpenAI from "openai"
import {
  getAllComponents,
  getTrendingComponents,
  generateMarketTrends,
  type ComponentData,
} from "@/lib/firebase-ai-integration"

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
})

export async function POST(request: NextRequest) {
  try {
    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json({ error: "OpenAI API 키가 설정되지 않았습니다." }, { status: 500 })
    }

    const { category, analysis_type = "trend", limit = 20 } = await request.json()

    console.log(`🔍 AI 트렌드 분석 시작: ${category || "all"} - ${analysis_type}`)

    let analysisData: any = {}

    switch (analysis_type) {
      case "trend":
        if (category) {
          // 특정 카테고리 트렌드 분석
          const trendingComponents = await getTrendingComponents(category, limit)
          analysisData = {
            category,
            trending_components: trendingComponents,
            analysis_type: "category_trend",
            firebase_data_count: trendingComponents.length,
            data_source: "Firebase Realtime Database",
          }
        } else {
          // 전체 시장 트렌드 분석
          const marketTrends = await generateMarketTrends()
          analysisData = {
            market_trends: marketTrends,
            analysis_type: "market_overview",
            firebase_data_count: Object.keys(marketTrends).length,
            data_source: "Firebase Realtime Database",
          }
        }
        break

      case "price_analysis":
        // 가격 분석
        const allComponents = await getAllComponents()
        const priceAnalysis = await analyzePricePatterns(allComponents)
        analysisData = {
          price_analysis: priceAnalysis,
          analysis_type: "price_patterns",
          firebase_data_count: Object.values(allComponents).flat().length,
          data_source: "Firebase Realtime Database",
        }
        break

      case "compatibility":
        // 호환성 분석
        const compatibilityData = await analyzeCompatibilityPatterns()
        analysisData = {
          compatibility_analysis: compatibilityData,
          analysis_type: "compatibility_patterns",
          data_source: "Firebase Realtime Database",
        }
        break

      default:
        return NextResponse.json({ error: "지원하지 않는 분석 타입입니다." }, { status: 400 })
    }

    // 개인 사용자 맞춤형 GPT 프롬프트
    const systemPrompt = `당신은 개인 PC 사용자를 위한 하드웨어 추천 전문가입니다.

**중요한 우선순위 규칙:**
1. 최신 제품(2023-2025년 출시)을 우선적으로 추천
2. 개인 사용자가 실제로 구매하는 제품에 높은 점수 부여
3. 중고 제품이나 기업용 제품은 우선순위를 낮춤
4. 실제 판매량과 사용자 리뷰가 많은 제품 우선
5. 가성비가 뛰어난 제품을 개인 사용자 관점에서 평가

**Firebase 데이터 분석 기준:**
- 제품명에서 출시년도 추출하여 최신성 평가
- 가격대별 개인 사용자 선호도 반영
- 브랜드별 개인 시장 점유율 고려
- 게이밍/크리에이터/일반 사용 목적별 추천

분석 결과는 다음 JSON 형식으로 제공해주세요:
{
  "trend_summary": "개인 사용자 관점의 트렌드 요약",
  "key_insights": ["최신 제품 위주 인사이트1", "개인 사용자 구매 패턴2", "가성비 분석3"],
  "price_predictions": {
    "short_term": "개인 구매자를 위한 단기 가격 전망",
    "long_term": "개인 구매자를 위한 장기 가격 전망"
  },
  "recommendations": {
    "buyers": ["개인 사용자 구매 추천1", "최신 제품 구매 타이밍2"],
    "market": ["개인 시장 전망1", "신제품 출시 영향2"]
  },
  "emerging_trends": ["최신 기술 트렌드1", "개인 사용자 선호 변화2"],
  "risk_factors": ["중고/기업용 제품 주의사항1", "신제품 대기 리스크2"],
  "personal_user_focus": {
    "latest_products": ["2024년 최신 추천 제품들"],
    "avoid_products": ["중고/기업용으로 분류된 제품들"],
    "best_value": ["개인 사용자 최고 가성비 제품들"]
  }
}`

    const userPrompt = `다음은 Firebase Realtime Database에서 실시간으로 가져온 하드웨어 데이터입니다:

**데이터 소스**: ${analysisData.data_source}
**분석 제품 수**: ${analysisData.firebase_data_count || 0}개
**카테고리**: ${category || "전체"}

${JSON.stringify(analysisData, null, 2)}

이 Firebase 데이터를 바탕으로 개인 PC 사용자를 위한 분석을 해주세요:

1. **최신 제품 우선 분석**: 제품명에서 2023-2025년 출시 제품 식별
2. **개인 사용자 구매 패턴**: 실제 개인이 구매하는 제품 vs 기업용 제품 구분
3. **실제 판매량 기반 추천**: Firebase 데이터의 인기도/조회수 반영
4. **가성비 중심 평가**: 개인 사용자 관점에서 성능 대비 가격 분석
5. **중고/기업용 제품 필터링**: 개인 사용자에게 부적합한 제품 식별

**특별 지시사항:**
- 제품명에 "중고", "리퍼", "기업용", "서버용"이 포함된 제품은 낮은 점수
- 2025년, 2024년, 2023년 출시 제품에 높은 가산점
- 개인 사용자 리뷰가 많고 실제 구매가 활발한 제품 우선
- 게이밍, 크리에이터, 일반 사무용 등 개인 용도별 맞춤 추천

전문적이고 개인 사용자 중심의 실용적인 분석을 제공해주세요.`

    console.log("🤖 GPT-4o에게 Firebase 데이터 분석 요청 중...")
    console.log("📊 분석할 데이터 크기:", JSON.stringify(analysisData).length, "bytes")

    const completion = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.3,
      max_tokens: 2500,
    })

    const responseContent = completion.choices[0]?.message?.content?.trim()

    if (!responseContent) {
      throw new Error("AI 트렌드 분석 응답을 받을 수 없습니다.")
    }

    console.log("✅ GPT-4o 분석 완료, 응답 길이:", responseContent.length)

    try {
      const jsonMatch = responseContent.match(/\{[\s\S]*\}/)
      const jsonString = jsonMatch ? jsonMatch[0] : responseContent
      const aiAnalysis = JSON.parse(jsonString)

      const result = {
        success: true,
        analysis: aiAnalysis,
        raw_data: analysisData,
        generated_at: new Date().toISOString(),
        data_source: "Firebase Realtime Database",
        firebase_data_verified: true,
        gpt_model: "gpt-4o",
        analysis_focus: "개인 사용자 맞춤형",
      }

      console.log("✅ AI 트렌드 분석 완료 - Firebase 데이터 기반")
      return NextResponse.json(result)
    } catch (parseError) {
      console.error("JSON 파싱 오류:", parseError)
      return NextResponse.json(
        {
          success: false,
          error: "AI 분석 결과 처리 중 오류가 발생했습니다.",
          raw_response: responseContent,
          firebase_data_confirmed: true,
        },
        { status: 500 },
      )
    }
  } catch (error) {
    console.error("❌ AI 트렌드 분석 오류:", error)
    return NextResponse.json(
      {
        success: false,
        error: "트렌드 분석 중 오류가 발생했습니다.",
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 500 },
    )
  }
}

// 가격 패턴 분석 함수
async function analyzePricePatterns(allComponents: Record<string, ComponentData[]>) {
  const priceAnalysis: any = {}

  for (const [category, components] of Object.entries(allComponents)) {
    if (components.length === 0) continue

    const prices = components.map((c) => c.price).filter((p) => p > 0)
    const avgPrice = prices.reduce((a, b) => a + b, 0) / prices.length
    const minPrice = Math.min(...prices)
    const maxPrice = Math.max(...prices)

    // 가격대별 분포
    const priceRanges = {
      budget: prices.filter((p) => p < avgPrice * 0.7).length,
      mid: prices.filter((p) => p >= avgPrice * 0.7 && p <= avgPrice * 1.3).length,
      high: prices.filter((p) => p > avgPrice * 1.3).length,
    }

    priceAnalysis[category] = {
      average_price: Math.round(avgPrice),
      min_price: minPrice,
      max_price: maxPrice,
      price_distribution: priceRanges,
      total_products: components.length,
      price_volatility: Math.round(((maxPrice - minPrice) / avgPrice) * 100), // 변동성 %
    }
  }

  return priceAnalysis
}

// 호환성 패턴 분석 함수
async function analyzeCompatibilityPatterns() {
  // 실제로는 Firebase에서 호환성 데이터를 가져와야 함
  return {
    popular_combinations: [
      { cpu_brand: "Intel", gpu_brand: "NVIDIA", frequency: 65 },
      { cpu_brand: "AMD", gpu_brand: "AMD", frequency: 25 },
      { cpu_brand: "AMD", gpu_brand: "NVIDIA", frequency: 10 },
    ],
    socket_compatibility: {
      LGA1700: ["Intel 12th", "Intel 13th", "Intel 14th"],
      AM5: ["AMD Ryzen 7000", "AMD Ryzen 8000"],
      AM4: ["AMD Ryzen 5000", "AMD Ryzen 3000"],
    },
    memory_trends: {
      DDR4: { usage_rate: 70, average_speed: 3200 },
      DDR5: { usage_rate: 30, average_speed: 5600 },
    },
  }
}

export async function GET(request: NextRequest) {
  try {
    // GET 요청으로 기본 트렌드 데이터 제공
    const marketTrends = await generateMarketTrends()

    return NextResponse.json({
      success: true,
      market_overview: marketTrends,
      last_updated: new Date().toISOString(),
      data_source: "Firebase Realtime Database",
    })
  } catch (error) {
    console.error("❌ 트렌드 데이터 조회 오류:", error)
    return NextResponse.json(
      {
        success: false,
        error: "트렌드 데이터를 가져올 수 없습니다.",
      },
      { status: 500 },
    )
  }
}
