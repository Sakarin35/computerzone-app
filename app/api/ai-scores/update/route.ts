import OpenAI from "openai"

const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })

export async function POST(req: Request) {
  const { components } = await req.json()

  const partsText = Object.entries(components)
    .map(([key, val]: any) =>
      `${key}: ${val.name}${val.specs ? " / 스펙: " + val.specs : ""}${val.description ? " / 설명: " + val.description : ""}`
    )
    .join("\n")

  try {
    const completion = await client.chat.completions.create({
      model: "gpt-4o-mini",
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `당신은 PC 부품 호환성 전문가입니다. 반드시 아래 JSON 형식으로만 응답하세요:
{
  "isCompatible": true 또는 false,
  "score": 0~100 사이 숫자,
  "issues": [
    {
      "level": "critical" 또는 "warning" 또는 "info",
      "category": "문제 카테고리",
      "title": "문제 제목",
      "description": "문제 설명",
      "affected": ["부품명1", "부품명2"]
    }
  ],
  "warnings": [
    {
      "category": "경고 카테고리",
      "title": "경고 제목",
      "description": "경고 설명"
    }
  ],
  "summary": "전체 호환성 요약 2~3문장"
}`,
        },
        {
          role: "user",
          content: `아래 PC 부품 조합의 호환성을 검토해주세요.

[부품 목록]
${partsText}

[검토 항목]
1. 케이스 폼팩터: 메인보드가 케이스에 들어가는지 (ATX/mATX/ITX). 미드타워/타워형 케이스는 ATX 수용 가능합니다.
2. CPU 소켓: CPU와 메인보드 소켓 일치 여부 (AM4/AM5/LGA1700/LGA1851 등)
3. RAM 규격: DDR4/DDR5 여부와 메인보드 지원 여부
4. 파워 용량: CPU+GPU TDP 합산 대비 파워 충분 여부
5. 쿨러: TDP 범위 내인지

[판단 규칙]
- 확실히 호환되는 경우는 절대 issues에 넣지 마세요.
- 이름만으로 폼팩터를 확인할 수 없으면 케이스 호환 체크를 건너뛰세요.
- score: critical 없으면 85~100, warning만 있으면 70~84, critical 있으면 60 이하`,
        },
      ],
    })

    const raw = completion.choices[0]?.message?.content || "{}"
    const result = JSON.parse(raw)

    return Response.json({
      isCompatible: result.isCompatible ?? true,
      score: result.score ?? 85,
      issues: result.issues ?? [],
      warnings: result.warnings ?? [],
      summary: result.summary ?? "",
    })
  } catch (error) {
    console.error("[v0] 호환성 API 오류:", error)
    return Response.json({ error: "호환성 분석 실패" }, { status: 500 })
  }
}