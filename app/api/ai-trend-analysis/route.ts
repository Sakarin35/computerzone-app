import { type NextRequest, NextResponse } from "next/server"
import OpenAI from "openai"
import {
  getAllComponents,
  getTrendingComponents,
  generateMarketTrends,
  debugFirebaseStructure,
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

    // Firebase 구조 디버깅 (첫 번째 요청에서만)
    if (category) {
      console.log("🔧 Firebase 구조 디버깅 실행...")
      await debugFirebaseStructure()
    }

    let analysisData: any = {}
    let firebaseDataCount = 0

    switch (analysis_type) {
      case "trend":
        if (category) {
          // 특정 카테고리 트렌드 분석
          console.log(`📊 ${category} 카테고리 트렌딩 컴포넌트 분석...`)
          const trendingComponents = await getTrendingComponents(category, limit)
          firebaseDataCount = trendingComponents.length

          analysisData = {
            category,
            trending_components: trendingComponents,
            analysis_type: "category_trend",
            firebase_data_count: firebaseDataCount,
            data_source: "Firebase Firestore",
            sample_data: trendingComponents.slice(0, 3).map((c) => ({
              name: c.name,
              price: c.price,
              brand: c.brand,
              release_year: c.release_year,
            })),
          }

          console.log(`📈 ${category} 분석 데이터:`, {
            컴포넌트수: firebaseDataCount,
            샘플: analysisData.sample_data,
          })
        } else {
          // 전체 시장 트렌드 분석
          console.log("📊 전체 시장 트렌드 분석...")
          const marketTrends = await generateMarketTrends()

          // 데이터 개수 계산
          if (marketTrends.summary) {
            firebaseDataCount = marketTrends.summary.total_products || 0
          }

          analysisData = {
            market_trends: marketTrends,
            analysis_type: "market_overview",
            firebase_data_count: firebaseDataCount,
            data_source: "Firebase Firestore",
          }

          console.log("📊 전체 시장 분석 데이터:", {
            카테고리수: marketTrends.summary?.categories_analyzed || 0,
            총제품수: firebaseDataCount,
          })
        }
        break

      case "price_analysis":
        // 가격 분석
        const allComponents = await getAllComponents()
        const priceAnalysis = await analyzePricePatterns(allComponents)
        firebaseDataCount = Object.values(allComponents).flat().length

        analysisData = {
          price_analysis: priceAnalysis,
          analysis_type: "price_patterns",
          firebase_data_count: firebaseDataCount,
          data_source: "Firebase Firestore",
        }
        break

      default:
        return NextResponse.json({ error: "지원하지 않는 분석 타입입니다." }, { status: 400 })
    }

    // Firebase 데이터 검증
    if (firebaseDataCount === 0) {
      console.warn("⚠️ Firebase에서 데이터를 가져오지 못했습니다!")

      // 폴백 데이터 생성
      analysisData = {
        ...analysisData,
        fallback_mode: true,
        message: "Firebase 데이터를 가져올 수 없어 기본 분석을 제공합니다.",
        suggested_categories: ["CPU", "VGA", "Memory", "SSD", "M.B", "Power", "Case", "Cooler"],
        debug_info: {
          attempted_category: category,
          analysis_type: analysis_type,
          timestamp: new Date().toISOString(),
        },
      }
    }

    // 개선된 개인 사용자 맞춤형 GPT 프롬프트
    const systemPrompt = `당신은 개인 PC 사용자를 위한 하드웨어 추천 전문가입니다.

**중요한 우선순위 규칙:**
1. 최신 제품(2023-2024년 출시)을 우선적으로 추천
2. 개인 사용자가 실제로 구매하는 제품에 높은 점수 부여
3. 중고 제품이나 기업용 제품은 우선순위를 낮춤
4. 실제 판매량과 사용자 리뷰가 많은 제품 우선
5. 가성비가 뛰어난 제품을 개인 사용자 관점에서 평가

**Firebase 데이터 분석 상황:**
- 데이터 개수: ${firebaseDataCount}개
- 데이터 소스: Firebase Firestore
- 카테고리: ${category || "전체"}

분석 결과는 다음 JSON 형식으로 제공해주세요:
{
  "trend_summary": "개인 사용자 관점의 트렌드 요약 (Firebase 데이터 ${firebaseDataCount}개 기반)",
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
    "latest_products": ["2024년 최신 추천 제품 키워드들"],
    "avoid_products": ["중고/기업용으로 분류된 제품 키워드들"],
    "best_value": ["개인 사용자 최고 가성비 제품 키워드들"]
  },
  "firebase_data_analysis": {
    "data_quality": "${firebaseDataCount > 0 ? "양호" : "부족"}",
    "recommendations_confidence": "${firebaseDataCount > 10 ? "높음" : "낮음"}",
    "data_source_verified": true
  }
}`

    const userPrompt = `다음은 Firebase Firestore에서 실시간으로 가져온 하드웨어 데이터입니다:

**데이터 검증 정보:**
- 데이터 소스: Firebase Firestore
- 분석 제품 수: ${firebaseDataCount}개
- 카테고리: ${category || "전체"}
- 데이터 상태: ${firebaseDataCount > 0 ? "정상" : "부족"}

**실제 Firebase 데이터:**
${JSON.stringify(analysisData, null, 2)}

${
  firebaseDataCount === 0
    ? `⚠️ 주의: Firebase에서 데이터를 가져오지 못했습니다. 
일반적인 PC 하드웨어 시장 지식을 바탕으로 분석해주세요.`
    : `✅ Firebase에서 ${firebaseDataCount}개의 실제 제품 데이터를 성공적으로 가져왔습니다.`
}

이 데이터를 바탕으로 개인 PC 사용자를 위한 분석을 해주세요:

1. **Firebase 데이터 기반 분석**: 실제 제품 데이터에서 패턴 추출
2. **최신 제품 우선 분석**: 2023-2024년 출시 제품 식별
3. **개인 사용자 구매 패턴**: 실제 개인이 구매하는 제품 vs 기업용 제품 구분
4. **가성비 중심 평가**: 개인 사용자 관점에서 성능 대비 가격 분석
5. **데이터 품질 평가**: Firebase 데이터의 신뢰성과 완성도 평가

전문적이고 개인 사용자 중심의 실용적인 분석을 제공해주세요.`

    console.log("🤖 GPT-4o에게 Firebase 데이터 분석 요청 중...")
    console.log(`📊 분석할 데이터 크기: ${JSON.stringify(analysisData).length} bytes`)
    console.log(`📈 Firebase 데이터 개수: ${firebaseDataCount}개`)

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
        data_source: "Firebase Firestore",
        firebase_data_verified: firebaseDataCount > 0,
        firebase_data_count: firebaseDataCount,
        gpt_model: "gpt-4o",
        analysis_focus: "개인 사용자 맞춤형",
        debug_info: {
          category_requested: category,
          analysis_type: analysis_type,
          data_retrieval_success: firebaseDataCount > 0,
          fallback_mode: firebaseDataCount === 0,
        },
      }

      console.log("✅ AI 트렌드 분석 완료 - Firebase 데이터 기반")
      console.log(`📊 최종 결과: ${firebaseDataCount}개 제품 분석, 신뢰도: ${firebaseDataCount > 10 ? "높음" : "낮음"}`)

      return NextResponse.json(result)
    } catch (parseError) {
      console.error("JSON 파싱 오류:", parseError)
      return NextResponse.json(
        {
          success: false,
          error: "AI 분석 결과 처리 중 오류가 발생했습니다.",
          raw_response: responseContent,
          firebase_data_confirmed: firebaseDataCount > 0,
          firebase_data_count: firebaseDataCount,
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
    if (prices.length === 0) continue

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
      price_volatility: Math.round(((maxPrice - minPrice) / avgPrice) * 100),
    }
  }

  return priceAnalysis
}

export async function GET(request: NextRequest) {
  try {
    // GET 요청으로 기본 트렌드 데이터 제공
    const marketTrends = await generateMarketTrends()

    return NextResponse.json({
      success: true,
      market_overview: marketTrends,
      last_updated: new Date().toISOString(),
      data_source: "Firebase Firestore",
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
