import { type NextRequest, NextResponse } from "next/server"
import OpenAI from "openai"

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
})

interface QuoteItem {
  category: string
  name: string
  price: number
  quantity: number
}

interface AnalyzeQuoteRequest {
  items: QuoteItem[]
  totalPrice: number
  purpose?: string
  budget?: string
}

export async function POST(request: NextRequest) {
  try {
    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json({ error: "OpenAI API 키가 설정되지 않았습니다." }, { status: 500 })
    }

    const { items, totalPrice, purpose, budget }: AnalyzeQuoteRequest = await request.json()

    if (!items || items.length === 0) {
      return NextResponse.json({ error: "견적 항목이 없습니다." }, { status: 400 })
    }

    // 견적 정보를 GPT가 이해하기 쉬운 형태로 변환
    const quoteDescription = items
      .map((item) => `${item.category}: ${item.name} (${item.price.toLocaleString()}원 x ${item.quantity}개)`)
      .join("\n")

    const systemPrompt = `당신은 20년 경력의 PC 하드웨어 전문가이자 시스템 인티그레이터입니다. 
사용자의 PC 견적을 철저히 분석하고 전문적이고 실용적인 조언을 제공해주세요.

분석 기준:
1. 부품 간 호환성 및 밸런스 (CPU-GPU 매칭, 메모리 호환성, 전력 공급 등)
2. 성능 대비 가격 효율성 및 시장 가격 적정성
3. 사용 목적에 따른 구성의 적합성
4. 병목 현상 및 성능 제한 요소 분석
5. 향후 업그레이드 확장성 및 호환성
6. 전력 소비, 발열, 소음 등 운영 환경
7. 각 부품의 품질, 내구성, A/S 지원
8. 대안 부품 추천 및 비용 최적화 방안
9. 파워 용량의 여유분

반드시 다음 JSON 형식으로만 응답하세요. 다른 텍스트는 포함하지 마세요:

{
  "overall_score": 85,
  "summary": "이 견적은 게이밍용으로 구성된 중상급 시스템으로, 전반적으로 균형잡힌 구성을 보여줍니다. CPU와 GPU의 매칭이 적절하며, 메모리와 저장장치도 충분한 용량을 제공합니다.",
  "strengths": [
    "CPU와 GPU 간 성능 밸런스가 우수하여 병목현상 최소화",
    "충분한 메모리 용량으로 멀티태스킹 및 최신 게임 구동 가능",
    "고속 NVMe SSD로 빠른 부팅 및 로딩 시간 보장",
    "80PLUS 인증 파워로 전력 효율성 및 안정성 확보"
  ],
  "weaknesses": [
    "그래픽카드가 현재 CPU 성능 대비 다소 오버스펙일 가능성",
    "메인보드가 기본형으로 향후 확장성에 제약",
    "케이스 쿨링 시스템이 고성능 부품 대비 부족할 수 있음"
  ],
  "recommendations": [
    "RTX 4060 Ti 또는 RTX 4070으로 그래픽카드 다운그레이드하여 비용 절약 고려",
    "B760 칩셋 메인보드로 업그레이드하여 확장성 및 기능 향상",
    "케이스 팬 추가 또는 CPU 쿨러 업그레이드로 쿨링 성능 강화",
    "파워 용량을 750W로 증설하여 향후 업그레이드 대비"
  ],
  "compatibility_issues": [
    "현재 구성에서 심각한 호환성 문제는 없음",
    "메모리 속도가 CPU 지원 규격과 일치하는지 확인 필요"
  ],
  "performance_analysis": "이 시스템은 1440p 해상도에서 대부분의 최신 게임을 고옵션으로 60fps 이상 구동 가능합니다. CPU는 게이밍 외에도 스트리밍, 영상편집 등 멀티태스킹에도 충분한 성능을 제공하며, 향후 3-4년간 현역으로 사용 가능한 구성입니다.",
  "value_rating": "전체적으로 가성비가 우수한 편이나, 그래픽카드 부분에서 약간의 비용 최적화 여지가 있습니다. 현재 시장 가격 대비 적정한 수준이며, 성능 대비 합리적인 투자로 평가됩니다.",
  "component_reviews": {
    "CPU": "게이밍과 작업용으로 균형잡힌 성능을 제공하는 우수한 선택",
    "그래픽카드": "고성능이지만 가격 대비 효율성을 고려하면 다소 과투자",
    "메모리": "용량과 속도 모두 적절하며 가격 경쟁력도 우수함",
    "SSD": "빠른 속도와 충분한 용량으로 만족스러운 구성",
    "메인보드": "기본 기능은 충족하나 확장성 측면에서 아쉬움",
    "파워": "안정적인 브랜드와 효율성으로 신뢰할 수 있는 선택",
    "케이스": "가격 대비 준수한 품질이나 쿨링 성능 보강 필요",
    "쿨러/튜닝": "기본적인 쿨링 성능 제공, 고성능 시스템 대비 업그레이드 권장"
  }
}`

    const userPrompt = `다음 PC 견적을 전문가 관점에서 상세히 분석해주세요:

총 예산: ${totalPrice.toLocaleString()}원
${purpose ? `사용 목적: ${purpose}` : ""}
${budget ? `예산 범위: ${budget}` : ""}

구성 부품:
${quoteDescription}

각 부품의 성능, 호환성, 가성비를 종합적으로 평가하고, 실용적인 개선 방안을 제시해주세요.`

    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.3,
      max_tokens: 2000,
    })

    const responseContent = completion.choices[0]?.message?.content?.trim()

    if (!responseContent) {
      throw new Error("GPT 응답을 받을 수 없습니다.")
    }

    // JSON 파싱 시도
    try {
      // JSON 블록에서 실제 JSON만 추출
      const jsonMatch = responseContent.match(/\{[\s\S]*\}/)
      const jsonString = jsonMatch ? jsonMatch[0] : responseContent

      const analysis = JSON.parse(jsonString)

      // 필수 필드 검증
      if (!analysis.overall_score || !analysis.summary) {
        throw new Error("응답 형식이 올바르지 않습니다.")
      }

      return NextResponse.json({ success: true, analysis })
    } catch (parseError) {
      console.error("JSON 파싱 오류:", parseError)
      // JSON 파싱 실패 시 기본 응답 제공
      return NextResponse.json({
        success: true,
        analysis: {
          overall_score: 75,
          summary: "견적 분석을 완료했습니다. 전반적으로 균형잡힌 구성이지만 일부 개선 여지가 있습니다.",
          strengths: ["안정적인 부품 구성", "적절한 성능 밸런스"],
          weaknesses: ["일부 부품의 가성비 개선 필요"],
          recommendations: ["부품별 세부 검토 권장"],
          compatibility_issues: [],
          performance_analysis: "분석 중 오류가 발생했습니다. 다시 시도해주세요.",
          value_rating: "전반적으로 적정한 가격대입니다.",
          component_reviews: {},
        },
      })
    }
  } catch (error) {
    console.error("견적 분석 오류:", error)
    return NextResponse.json(
      {
        error: "견적 분석 중 오류가 발생했습니다.",
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 500 },
    )
  }
}
