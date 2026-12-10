import { powerForBuild } from "@/lib/system-power"
import { NextResponse } from "next/server"
import OpenAI from "openai"
import { verifyBuildAgainstDb, BUILD_CATEGORIES } from "@/lib/server-build-verifier"
import type { FirebaseComponentData } from "@/lib/fetch-components"

interface QuoteItem {category:string; id?:string; name:string; price:number; quantity:number; specs?:string}
const alias: Record<string,string> = {
  cpu:"cpu", CPU:"cpu", vga:"vga", gpu:"vga", 그래픽카드:"vga",
  mb:"mb", 메인보드:"mb", memory:"memory", ram:"memory", 메모리:"memory",
  ssd:"ssd", SSD:"ssd", power:"power", 파워:"power", case:"case", 케이스:"case", cooler:"cooler", "쿨러/튜닝":"cooler",
}
export async function POST(request: Request) {
  try {
    const body = await request.json()
    const items = body.items as QuoteItem[] | undefined
    if (!Array.isArray(items) || !items.length) return NextResponse.json({success:false,error:"견적 부품 목록이 필요합니다."},{status:400})
    const parts: Record<string,FirebaseComponentData> = {}
    for (const item of items) {
      if (!item || typeof item.category !== "string" || typeof item.name !== "string" || !Number.isFinite(Number(item.price)) || !Number.isInteger(item.quantity) || item.quantity < 0)
        return NextResponse.json({success:false,error:"견적 항목의 분류·제품명·가격·수량이 올바르지 않습니다."},{status:400})
      if (item.quantity === 0) continue
      const category = Object.prototype.hasOwnProperty.call(alias, item.category) ? alias[item.category] : undefined
      if (!category || !(category in BUILD_CATEGORIES)) return NextResponse.json({success:false,error:`알 수 없는 부품 분류: ${item.category}`},{status:400})
      if (parts[category]) return NextResponse.json({success:false,error:`동일 카테고리 중복: ${category}`},{status:400})
      if (item.quantity !== 1) return NextResponse.json({success:false,error:`${category} 부품 수량을 고려한 다중 장착 분석은 지원하지 않습니다.`},{status:400})
      parts[category] = {id:item.id || "",name:item.name,price:Number(item.price),specs:item.specs||"",category}
    }
    const verification = await verifyBuildAgainstDb({
      components:parts, budget:String(body.budget || ""), size:String(body.size || ""),
      allowIntegratedGpu:body.purpose === "office",
      ramMin:Number(body.ramMin || 0), ssdMin:Number(body.ssdMin || 0),
    })
    // 확인된 충돌·DB 불일치는 차단한다. 미확인은 안전 경고를 붙여 분석을 제공한다.
    // 미확인을 실제 조립 적합성의 승인으로 해석하지 않는다.
    if (verification.status === "fail" || verification.dbStatus !== "pass") return NextResponse.json({
      success:false,
      error:verification.status === "fail"
        ? "견적의 DB 정보·부품 호환성·요구사항 중 확인된 문제가 있습니다. 아래 상세 결과를 확인하세요."
        : "호환성을 확정하기 위한 규격 정보가 부족합니다. 아래 미확인 항목을 확인하세요.",
      verification,
    },{status:422})
    if (!process.env.OPENAI_API_KEY)
      return NextResponse.json({success:false,error:"OpenAI API 키가 설정되지 않았습니다.",verification},{status:500})
    const openai = new OpenAI({apiKey:process.env.OPENAI_API_KEY})
    const partsText = Object.entries(verification.canonicalComponents)
      .map(([cat,part]) => `${cat}: ${part.name} [ID:${part.id}] / ${part.price.toLocaleString()}원 / ${part.specs || "공식 규격 정보 부족"}`).join("\n")
    const warningText = verification.unverified.join("; ") || "없음"
    const powerEstimate = powerForBuild(verification.canonicalComponents)
    const prompt = `당신은 PC 견적 분석 도우미입니다. 주어진 Firestore 부품 정보만을 근거로 사용자에게 조언하세요.
알 수 없는 성능·소음·병목·게임 FPS 수치나 임의의 100점 점수를 생성하지 마세요.
전력 수치는 프로그램의 제공값만 설명하세요. 추정치를 확정 최대 전력 또는 조립 보증으로 해석하지 마세요.
CPU/GPU의 PassMark 점수는 별도로 제공되지 않았다면 만들어내지 마세요.
물리적 호환성은 규칙 검증이 우선입니다. 정보가 부족한 항목은 '확인 필요'로만 안내하세요.
이번 분석은 실제 조립 보증이 아닙니다. 미확인 항목이 있어도 확인된 사실만 분석하고, 확정 PASS라고 주장하지 마세요.
대체 부품은 검증된 견적에 자동 적용하지 않으며, 제안하더라도 '미검증 대안, 선택 시 재검증 필요'임을 명시하세요.
아래 JSON만 출력하세요:
{
 "summary":"확인된 근거에 기초한 구성 설명",
 "strengths":["근거를 제시할 수 있는 장점"],
 "weaknesses":["확실하거나 검증이 필요한 제약"],
 "recommendations":["사용자가 선택해 재검증할 수 있는 개선 조언"],
 "compatibility_issues":["확정 오류가 아닌 미검증 규격은 확인 필요로 표현"],
 "performance_analysis":"부품 사양에 근거한 성능 특성의 제한적 설명",
 "value_rating":"금액 및 사용자 목적을 고려한 설명. 임의 점수 금지",
 "component_reviews":{}
}`
    const response = await openai.chat.completions.create({model:"gpt-4o-mini",temperature:0.2,response_format:{type:"json_object"},messages:[
      {role:"system",content:prompt},
      {role:"user",content:`목적: ${body.purpose || "미지정"} / 예산: ${body.budget || "미지정"}
검증된 DB 총액: ${verification.price.total.toLocaleString()}원
검증 상태: ${verification.status}
제조사 추가 확인이 필요한 부분: ${warningText}
공통 전력 추정 결과: ${JSON.stringify(powerEstimate)}
부품 목록:\n${partsText}`},
    ]})
    const raw = response.choices[0]?.message?.content || ""
    const parsed = JSON.parse(raw)
    if (!parsed.summary || !Array.isArray(parsed.strengths) || !Array.isArray(parsed.recommendations))
      return NextResponse.json({success:false,error:"AI 분석 결과 형식이 올바르지 않습니다.",verification},{status:502})
    // 모델이 임의로 추가한 수치 필드는 출력에서 제거한다.
    delete parsed.overall_score
    // AI가 규격 관련 미확인 사실을 축소하거나 누락하지 못하게 결정론적 항목으로 고정.
    parsed.compatibility_issues = [...verification.unverified]
    parsed.powerEstimate = powerEstimate
    parsed.assemblyDisclaimer = "공개 규격에 따른 사전 검사이며, 실제 조립 간섭·장착 조건은 별도로 확인해야 합니다."
    return NextResponse.json({success:true,analysis:{...parsed,verification},verification},{headers:{"Cache-Control":"no-store"}})
  } catch(error) {
    console.error("변경 견적 재검증/분석 실패",error)
    return NextResponse.json({success:false,error:"견적 DB 검증 또는 AI 분석을 완료하지 못했습니다."},{status:503})
  }
}
