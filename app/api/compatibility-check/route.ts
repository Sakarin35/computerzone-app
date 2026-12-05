import { NextResponse } from "next/server"
import { verifyBuildAgainstDb } from "@/lib/server-build-verifier"

export async function POST(request: Request) {
  try {
    const body = await request.json()
    if (!body.components || typeof body.components !== "object")
      return NextResponse.json({error:"부품 목록이 필요합니다."},{status:400})
    const result = await verifyBuildAgainstDb({
      components:body.components, budget:String(body.budget || ""), size:String(body.size || ""),
      allowIntegratedGpu:body.purpose === "office",
      ramMin:Number(body.ramMin || 0), ssdMin:Number(body.ssdMin || 0),
    })
    const toIssue = (message: string, level:"critical"|"info") => ({
      level, category:level === "critical" ? "규격·데이터 검증" : "추가 규격 확인",
      title:message, description:message, affected:[],
    })
    const dbIssues = result.dbChecks
      .filter(check => !check.match)
      .map(check => `${check.category}: ${check.reason}`)
    return NextResponse.json({
      isCompatible:result.status === "pass", verificationStatus:result.status,
      issues:[...new Set([...result.errors, ...dbIssues])].map(m=>toIssue(m,"critical")), warnings:[],
      info:result.unverified.map(m=>toIssue(m,"info")),
      summary: result.status === "pass" ? "명시된 규격을 통과했습니다." :
        result.status === "unverified" ? "확인 가능한 조건에서 충돌은 없지만 일부 제조사 규격 확인이 필요합니다." :
        "DB 정보 또는 부품 조합에 문제가 있습니다.",
      verifiedChecks:result.confirmed, dbChecks:result.dbChecks,
    },{headers:{"Cache-Control":"no-store"}})
  } catch(error) {
    console.error("호환성 검증 실패",error)
    return NextResponse.json({error:"규격 및 Firestore 조회에 실패했습니다."},{status:503})
  }
}
