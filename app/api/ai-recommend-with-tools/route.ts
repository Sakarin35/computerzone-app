import { powerForBuild, readCpuPower, readGpuPower, describeCoolingBasis } from "@/lib/system-power"
import type { BuildSlot } from "@/lib/component-categories"
import { readRecommendationEvidence } from "@/lib/recommendation-spec-evidence"
import { type NextRequest, NextResponse } from "next/server"
import OpenAI from "openai"
import { pcBuildingTools } from "@/lib/ai-tools"
import { verifyBuildAgainstDb } from "@/lib/server-build-verifier"
import { nonCandidateSlots } from "@/lib/step4-auto-recommendation-policy"
import { budgetLimit } from "@/lib/recommendation-build-validator"
import { executeToolCall, getSelectedComponents, clearSelectedComponents } from "@/lib/ai-tool-functions"
import {
  findCpuBenchmark,
  findGpuBenchmark,
  findMemoryBenchmark,
  ssdBenchmarks,
} from "@/lib/benchmark-data"

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
})

// 표준 분석 리포트 형식으로 분석 요청 처리
async function handleAnalysisRequest(requestData: any) {
  const { purpose, budget } = requestData
  const submittedComponents = requestData.components || []
  const supplied = Object.fromEntries(submittedComponents.map((part: any) => [String(part.category).toLowerCase(),part]))
  const checked = await verifyBuildAgainstDb({
    components:supplied, budget:String(budget || ""),
    ramMin:Number(requestData.ramMin || 0), ssdMin:Number(requestData.ssdMin || 0),
    allowIntegratedGpu:purpose === "office",
  })
  if (checked.status === "fail" || checked.dbStatus !== "pass") return NextResponse.json({
    success:false,error:"AI 분석 입력 견적에 확인된 DB·호환성 문제가 있습니다.",verification:checked,
  },{status:422})
  const components = Object.entries(checked.canonicalComponents).map(([category,part])=>({category,...part}))

  // 1. 벤치마크 데이터 수집
  const benchmarkResults: Record<string, any> = {}

  for (const comp of components) {
    const category = comp.category.toLowerCase()
    const name = comp.name || ""

    if (category === "cpu") {
      const benchmark = findCpuBenchmark(name)
      const tdp = readCpuPower(comp)
      benchmarkResults.cpu = {
        name,
        benchmark: benchmark ? { cpuMark: benchmark.cpuMark, value: benchmark.value } : null,
        tdp,
      }
    } else if (category === "vga" || category === "gpu") {
      const benchmark = findGpuBenchmark(name)
      const tbp = readGpuPower(comp)
      benchmarkResults.gpu = {
        name,
        benchmark: benchmark ? { g3dMark: benchmark.g3dMark, value: benchmark.value } : null,
        tbp,
      }
    } else if (category === "memory" || category === "ram") {
      const specs = comp.specs || ""
      const benchmark = findMemoryBenchmark(specs)
      benchmarkResults.memory = {
        name,
        benchmark: benchmark ? { transferSpeed: benchmark.transferSpeed } : null,
      }
    } else if (category === "ssd" || category === "storage") {
      // SSD 이름에서 벤치마크 찾기
      const normalizedName = name.toLowerCase()
      let ssdBenchmark = null
      for (const [key, value] of Object.entries(ssdBenchmarks)) {
        if (normalizedName.includes(key) || key.includes(normalizedName.split(" ").slice(0, 3).join(" "))) {
          ssdBenchmark = value
          break
        }
      }
      benchmarkResults.ssd = {
        name,
        benchmark: ssdBenchmark ? { diskRating: ssdBenchmark.diskRating, value: ssdBenchmark.value } : null,
      }
    }
  }

  // 2. 전력 계산
  const powerCalc = powerForBuild(checked.canonicalComponents)

  // 3. 쿨러 추천
  const coolerRec = describeCoolingBasis(checked.canonicalComponents.cpu)

  // 4. 호환성 체크를 위한 정보 추출
  const mbComponent = components.find((c: any) => c.category.toLowerCase() === "mb" || c.category.toLowerCase() === "mainboard")
  const cpuComponent = components.find((c: any) => c.category.toLowerCase() === "cpu")
  const memComponent = components.find((c: any) => c.category.toLowerCase() === "memory" || c.category.toLowerCase() === "ram")

  // 5. GPT에게 표준 분석 리포트 요청
  const systemPrompt = `당신은 PC 하드웨어 전문가입니다. 제공된 벤치마크 데이터와 호환성 정보를 바탕으로 '표준 분석 리포트' 형식으로 답변하세요.

## 정확성 제한
- 제공된 데이터에 없는 모델명, 가격, 사양, 호환성 결과는 생성하지 마세요.
- 종합 100점 점수나 임의 병목 비율을 계산하지 마세요.
- 호환성 판정은 별도 규칙 검사 결과를 우선하고, AI는 근거가 있는 설명만 제시하세요.

## 표준 분석 리포트 형식

반드시 다음 JSON 형식으로만 응답하세요:
{
  "summary": "전체 빌드 요약 (2-3문장, 용도 적합성과 성능 수준 평가)",
  "componentAnalysis": [
    {
      "category": "cpu",
      "name": "부품명",
      "benchmarkScore": "CPU Mark 점수 또는 N/A",
      "reasoning": "선택 이유 (벤치마크 기반)"
    },
    {
      "category": "vga",
      "name": "부품명",
      "benchmarkScore": "G3D Mark 점수 또는 N/A",
      "reasoning": "선택 이유 (게이밍 성능 기준)"
    },
    {
      "category": "memory",
      "name": "부품명",
      "benchmarkScore": "전송 속도 또는 N/A",
      "reasoning": "선택 이유"
    },
    {
      "category": "ssd",
      "name": "부품명",
      "benchmarkScore": "Disk Rating 또는 N/A",
      "reasoning": "선택 이유"
    }
  ],
  "compatibility": {
    "status": "pass" 또는 "warning" 또는 "fail",
    "details": "호환성 검증 상세 (소켓, 칩셋, 메모리 타입 확인)"
  },
  "powerRecommendation": {
    "totalPower": 숫자 또는 null,
    "recommendedPsu": 숫자 또는 null,
    "calculation": "계산식"
  },
  "coolerRecommendation": {
    "type": "쿨러 타입",
    "examples": ["추천 제품1", "추천 제품2"],
    "reason": "추천 이유"
  },
  "advice": "종합 조언 (업그레이드 방향, 주의사항 등)"
}

## 호환성 체크 규칙
- Intel 12/13/14세대 CPU: LGA1700 소켓, 600/700 시리즈 칩셋
- Intel 10/11세대 CPU: LGA1200 소켓, 400/500 시리즈 칩셋
- AMD Ryzen 7000/9000 시리즈: AM5 소켓, DDR5 메모리 필수
- AMD Ryzen 5000 이하: AM4 소켓, DDR4 메모리

## 전력 및 냉각
- 프로그램이 제공한 전력 계산 결과와 출처만 설명합니다. 추정치 또는 미확인 값을 확정 최대 전력으로 표현하지 않습니다.
- 냉각 성능은 별도 확인이 필요합니다. 임의의 쿨러 모델이나 방열 보장 수치를 생성하지 않습니다.`

  const userPrompt = `다음 PC 빌드를 분석하고 표준 분석 리포트를 작성하세요:

## 빌드 정보
- 용도: ${purpose}
- 예산: ${budget}

## 선택된 부품
${components.map((c: any) => `- ${c.category}: ${c.name} (${c.price?.toLocaleString()}원)`).join("\n")}

## DB 규격 및 출처
${JSON.stringify(components.map(c=>readRecommendationEvidence(c.category as BuildSlot,c)))}

## 수집된 벤치마크 데이터
${JSON.stringify(benchmarkResults, null, 2)}

## 전력 계산 결과
${JSON.stringify(powerCalc, null, 2)}

## 쿨러 추천
${JSON.stringify(coolerRec, null, 2)}

## 호환성 체크 대상
- CPU: ${cpuComponent?.name || "N/A"}
- 메인보드: ${mbComponent?.name || "N/A"} (스펙: ${mbComponent?.specs || "N/A"})
- 메모리: ${memComponent?.name || "N/A"} (스펙: ${memComponent?.specs || "N/A"})

위 정보를 바탕으로 표준 분석 리포트 JSON을 작성하세요. 반드시 JSON만 출력하세요.`

  try {
    const completion = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.2,
      response_format: { type: "json_object" },
    })

    const responseText = completion.choices[0].message.content || ""
    let analysis

    try {
      analysis = JSON.parse(responseText)
    } catch {
      // JSON 파싱 실패시 기본 응답
      analysis = {
        summary: responseText,
        componentAnalysis: components.map((c: any) => ({
          category: c.category,
          name: c.name,
          benchmarkScore: "N/A",
          reasoning: "분석 데이터 없음",
        })),
        compatibility: { status: "warning", details: "호환성 검증을 완료하지 못했습니다." },
        powerRecommendation: powerCalc,
        coolerRecommendation: coolerRec,
        advice: "추가 분석이 필요합니다.",
      }
    }

    if (analysis.compatibility) {
      analysis.compatibility = { status: "warning", details: "AI 설명은 물리 호환성 검증 결과가 아닙니다. 별도 규격 검증 결과를 확인하세요." }
    }

    const trustedNames = new Map(components.map((part:any) => [part.category.toLowerCase(),part.name]))
    if (Array.isArray(analysis.componentAnalysis)) {
      analysis.componentAnalysis = analysis.componentAnalysis
        .filter((part:any)=>trustedNames.has(String(part.category||"").toLowerCase()))
        .map((part:any)=>({ ...part,name:trustedNames.get(String(part.category).toLowerCase()) }))
    } else {
      analysis.componentAnalysis = []
    }

    // 벤치마크 점수를 직접 채워넣기
    if (analysis.componentAnalysis) {
      for (const comp of analysis.componentAnalysis) {
        const cat = comp.category.toLowerCase()
        if (cat === "cpu" && benchmarkResults.cpu?.benchmark) {
          comp.benchmarkScore = `CPU Mark: ${benchmarkResults.cpu.benchmark.cpuMark.toLocaleString()}점`
        } else if ((cat === "vga" || cat === "gpu") && benchmarkResults.gpu?.benchmark) {
          comp.benchmarkScore = `G3D Mark: ${benchmarkResults.gpu.benchmark.g3dMark.toLocaleString()}점`
        } else if (cat === "memory" && benchmarkResults.memory?.benchmark) {
          comp.benchmarkScore = `${benchmarkResults.memory.benchmark.transferSpeed.toLocaleString()} MB/s`
        } else if (cat === "ssd" && benchmarkResults.ssd?.benchmark) {
          comp.benchmarkScore = `Disk Rating: ${benchmarkResults.ssd.benchmark.diskRating.toLocaleString()}점`
        }
      }
    }

    // 전력 및 쿨러 정보 보장
    analysis.powerRecommendation = powerCalc
    analysis.coolerRecommendation = coolerRec

    return NextResponse.json({
      success: true,
      analysis,
      verification: checked,
      benchmarkData: benchmarkResults,
      functionCalls: 0,
    })
  } catch (error) {
    console.error("AI 분석 오류:",error)
    return NextResponse.json({success:false,error:"AI 분석을 완료하지 못했습니다. 기존 부품 검증 결과만 사용할 수 있습니다."},{status:503})
  }
}

// AI가 전문가 템플릿을 참고하여 함수 호출로 부품을 선택하는 핸들러
async function handleAISelectionRequest(requestData: any) {
  const { purpose, budget, brand, performance, design, size } = requestData

  // 선택 초기화
  clearSelectedComponents()

  // 설문 범위를 숫자 상한으로 변환한다. mid-c 등을 임의 150만원으로 오해하지 않는다.
  const bound = budgetLimit(String(budget || ""))
  let budgetValue = Number.isFinite(bound) ? bound : 3000000
  if (!Number.isFinite(bound) && typeof budget === "number" && budget > 0) budgetValue = budget
  if (!Number.isFinite(bound) && typeof budget === "string" && /^(?:\d{6,9})$/.test(budget)) budgetValue = Number(budget)

  // 예산 배분 (유연한 가이드 - AI가 조정 가능)
  const budgetAllocation = {
    cpu: { min: Math.max(50000, budgetValue * 0.10), max: budgetValue * 0.30 },
    vga: { min: Math.max(100000, budgetValue * 0.20), max: budgetValue * 0.45 },
    mb: { min: Math.max(50000, budgetValue * 0.05), max: budgetValue * 0.20 },
    memory: { min: Math.max(30000, budgetValue * 0.04), max: budgetValue * 0.15 },
    ssd: { min: Math.max(40000, budgetValue * 0.04), max: budgetValue * 0.15 },
    power: { min: Math.max(30000, budgetValue * 0.04), max: budgetValue * 0.12 },
    case: { min: Math.max(20000, budgetValue * 0.02), max: budgetValue * 0.10 },
    cooler: { min: Math.max(15000, budgetValue * 0.01), max: budgetValue * 0.08 },
  }

  console.log("[v0] AI 선택 요청:", { purpose, budgetValue, budgetAllocation })

  const systemPrompt = `당신은 PC 하드웨어 전문가입니다. 사용자의 요구사항에 맞는 최적의 PC를 구성해야 합니다.

## 필수 작업 순서 (절대 변경 불가)
1. **CPU 선택**: search_components로 CPU를 검색하고, 벤치마크와 용도를 고려하여 select_component로 선택
2. **소켓 파악**: 선택한 CPU의 socket 정보를 확인 (search_components 응답의 socket 필드)
3. **메인보드 선택**: 반드시 socket 파라미터를 사용하여 호환되는 메인보드만 검색 후 선택
4. **나머지 부품**: VGA, 메모리, SSD, 파워, 케이스, 쿨러 순서대로 검색 및 선택
5. **최종 요약**: 모든 부품 선택 완료 후 종합 평가

## 호환성 검증 규칙 (절대 준수)
### CPU-메인보드 소켓 호환
- Intel Core 12/13/14세대 (12400, 13600K, 14900K 등): **LGA1700** 소켓 필수
  → 메인보드: LGA1700 소켓 명시 제품 사용(B660/Z690/B760/Z790 등). 최종 DB 재검증 필수
- Intel Core 10/11세대 (10400, 11900K 등): **LGA1200** 소켓 필수
  → 메인보드: B560, Z590, H510 칩셋만 호환
- AMD Ryzen 7000/9000 시리즈: **AM5** 소켓 필수
  → 메인보드: AM5 소켓 명시 제품 사용(A620/B650/X670/X870/B850 등). 최종 DB 재검증 필수
- AMD Ryzen 5000 이하 (5600X, 5800X3D 등): **AM4** 소켓 필수
  → 메인보드: AM4 소켓 명시 제품 사용(A520/B450/B550/X570 등). 최종 DB 재검증 필수

### 메모리 호환
- LGA1700, AM5 메인보드 → DDR5 메모리 (DDR4 지원 일부 모델 제외)
- LGA1200, AM4 메인보드 → DDR4 메모리

## 선택 기준
1. **벤치마크 우선**: benchmarkScore가 있는 부품을 최우선으로 선택
2. **용도 최적화**: gaming → GPU 성능, creative → CPU/메모리, office → 가성비
3. **호환성 필수**: 소켓, 메모리 타입, 전력 등 모든 호환성 사전 검증
4. **예산 준수**: 각 부품의 예산 범위를 최대한 준수

## 절대 금지 사항
❌ CPU와 메인보드 소켓이 다른 조합 선택
❌ socket 파라미터 없이 메인보드 검색
❌ 벤치마크 데이터가 없는 부품을 우선 선택
❌ 예산을 크게 초과하는 부품 선택`

  const userPrompt = `다음 조건으로 PC를 구성해주세요:

- 용도: ${purpose}
- 총 예산: ${budgetValue.toLocaleString()}원
- 브랜드 선호: ${brand || "상관없음"}
- 성능 우선순위: ${performance || "균형"}
- 디자인 선호: ${design || "상관없음"}
- 크기 선호: ${size || "상관없음"}

예산 배분 가이드:
- CPU: ${Math.round(budgetAllocation.cpu.min).toLocaleString()}원 ~ ${Math.round(budgetAllocation.cpu.max).toLocaleString()}원
- VGA: ${Math.round(budgetAllocation.vga.min).toLocaleString()}원 ~ ${Math.round(budgetAllocation.vga.max).toLocaleString()}원
- 메인보드: ${Math.round(budgetAllocation.mb.min).toLocaleString()}원 ~ ${Math.round(budgetAllocation.mb.max).toLocaleString()}원
- 메모리: ${Math.round(budgetAllocation.memory.min).toLocaleString()}원 ~ ${Math.round(budgetAllocation.memory.max).toLocaleString()}원
- SSD: ${Math.round(budgetAllocation.ssd.min).toLocaleString()}원 ~ ${Math.round(budgetAllocation.ssd.max).toLocaleString()}원

search_components 함수로 각 카테고리별 부품을 검색하고, select_component 함수로 최적의 부품을 선택해주세요.
CPU를 먼저 선택한 후, 해당 CPU 소켓에 맞는 메인보드를 검색하세요.`

  const messages: any[] = [
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ]

  let iterations = 0
  let finalResponse = null
  const toolCallLog: any[] = []

  // AI가 부품을 선택할 때까지 반복 (최대 25번 - 부품 8개 x 검색+선택+검증)
  while (iterations < 25) {
    const completion = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: messages,
      tools: pcBuildingTools,
      tool_choice: "auto",
      temperature: 0.2,
    })

    const choice = completion.choices[0]
    const message = choice.message

    if (!message.tool_calls || message.tool_calls.length === 0) {
      finalResponse = message.content
      break
    }

    messages.push(message)

    for (const toolCall of message.tool_calls) {
      const functionName = toolCall.function.name
      const functionArgs = JSON.parse(toolCall.function.arguments)
      const functionResult = await executeToolCall(functionName, functionArgs)

      toolCallLog.push({
        function: functionName,
        args: functionArgs,
        result: functionResult
      })

      messages.push({
        role: "tool",
        tool_call_id: toolCall.id,
        content: JSON.stringify(functionResult),
      })
    }

    iterations++
  }

  // Firestore 원본으로 선택 결과를 재조회한 뒤에만 최종 견적을 반환한다.
  const selectedParts = getSelectedComponents()
  const checked = await verifyBuildAgainstDb({
    components:selectedParts as any, budget:String(budget||""),
    size:String(size||""), allowIntegratedGpu:purpose === "office",
  })
  const disallowedSlots = nonCandidateSlots(checked.canonicalComponents)
  if (checked.status === "fail" || checked.dbStatus !== "pass" || disallowedSlots.length > 0) {
    return NextResponse.json({
      success:false,
      error:disallowedSlots.length > 0
        ? `자동 추천 적격성 미확인 또는 제외 부품: ${disallowedSlots.join(", ")}`
        : "AI가 선택한 부품에서 확정된 DB·규격 문제가 발견됐습니다.",
      verification:checked,
    },{status:422})
  }
  const powerEstimate = powerForBuild(checked.canonicalComponents)
  if (powerEstimate.selectionStatus === 'below-policy') return NextResponse.json({
    success:false,error:'선택 PSU가 공통 전력 선정 기준에 미달합니다. 부품 재선택이 필요합니다.',verification:checked,powerEstimate,
  },{status:422})
  const totalPrice = checked.price.total
  const verifiedComponents = Object.fromEntries(
    Object.entries(checked.canonicalComponents).map(([category,part])=>[
      category,{...part,reason:selectedParts[category]?.reason || "DB 기준 후보 구성"},
    ]),
  )
  return NextResponse.json({
    success:true,
    recommendation:{
      build_name:`${purpose} 맞춤 PC`,total_price:totalPrice,
      components:verifiedComponents,ai_summary:finalResponse,powerEstimate,
    },
    verification:checked,
    metadata:{
      function_calls_count:iterations,
      budget_target:Number.isFinite(bound)?bound:null,
      budget_used_percent:Number.isFinite(bound)?Math.round(totalPrice/bound*100):null,
    },
  })
}

export async function POST(request: NextRequest) {
  if(process.env.NODE_ENV==='development'&&process.env.COMPUTERZONE_SHARED_CATALOG==='true'){
    try{const {openV2AdminReader}=await import('@/lib/recommendation-v2-admin-reader');const {withSharedProductRequest}=await import('@/lib/shared-product-request.server');return await withSharedProductRequest(await openV2AdminReader(request),()=>handleRequest(request))}
    catch(e){const {v2AccessFailure}=await import('@/lib/recommendation-v2-service');const result=v2AccessFailure(e);return NextResponse.json(result.body,{status:result.status})}
  }
  return handleRequest(request)
}
async function handleRequest(request: NextRequest) {
  try {
    if (!process.env.OPENAI_API_KEY) {
      return NextResponse.json({ error: "OpenAI API 키가 설정되지 않았습니다." }, { status: 500 })
    }

    const requestData = await request.json()

    // 분석 요청인 경우 (이미 선택된 부품 분석)
    if (requestData.requestType === "analysis" && requestData.components) {
      return await handleAnalysisRequest(requestData)
    }

    // AI 부품 선택 요청인 경우 (함수 호출 방식)
    if (requestData.requestType === "ai_selection") {
      return await handleAISelectionRequest(requestData)
    }

    // 기존 호환 - budget_range 또는 budget 사용
    const budget = requestData.budget_range || requestData.budget
    if (!requestData.purpose || !budget) {
      return NextResponse.json({ error: "필수 정보가 누락되었습니다. (purpose, budget 필요)" }, { status: 400 })
    }

    // AI 부품 선택 방식으로 리다이렉트
    return await handleAISelectionRequest({ ...requestData, budget })
  } catch (error) {
    console.error("AI 추천 오류:", error)
    return NextResponse.json(
      {
        success: false,
        error: "AI 추천 중 오류가 발생했습니다.",
        details: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    )
  }
}
