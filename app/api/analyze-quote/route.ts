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

    const systemPrompt = `당신은 PC 하드웨어 전문가입니다. 사용자의 PC 견적을 분석하고 전문적인 조언을 제공해주세요.

분석 기준:
1. 부품 간 호환성과 밸런스
2. 가성비와 성능 효율성
3. 용도에 맞는 구성인지 평가
4. 병목 현상 가능성
5. 업그레이드 확장성
6. 전력 소비와 발열 관리

응답 형식을 다음과 같이 JSON으로 제공해주세요:
{
  "overall_score": 85,
  "summary": "전체적인 총평 (2-3문장)",
  "strengths": ["장점1", "장점2", "장점3"],
  "weaknesses": ["단점1", "단점2"],
  "recommendations": ["개선사항1", "개선사항2"],
  "compatibility_issues": ["호환성 문제가 있다면"],
  "performance_analysis": "성능 분석 (2-3문장)",
  "value_rating": "가성비 평가 (1-2문장)"
}`

    const userPrompt = `다음 PC 견적을 분석해주세요:

총 예산: ${totalPrice.toLocaleString()}원
${purpose ? `용도: ${purpose}` : ""}
${budget ? `예산대: ${budget}` : ""}

구성 부품:
${quoteDescription}

위 견적에 대한 전문적인 분석과 조언을 제공해주세요.`

    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.7,
      max_tokens: 1500,
    })

    const responseContent = completion.choices[0]?.message?.content

    if (!responseContent) {
      throw new Error("GPT 응답을 받을 수 없습니다.")
    }

    // JSON 파싱 시도
    try {
      const analysis = JSON.parse(responseContent)
      return NextResponse.json({ success: true, analysis })
    } catch (parseError) {
      // JSON 파싱 실패 시 텍스트 응답으로 처리
      return NextResponse.json({
        success: true,
        analysis: {
          overall_score: 75,
          summary: responseContent,
          strengths: [],
          weaknesses: [],
          recommendations: [],
          compatibility_issues: [],
          performance_analysis: "",
          value_rating: "",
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
