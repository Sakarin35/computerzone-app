import { NextResponse } from "next/server"
import { verifyBuildAgainstDb } from "@/lib/server-build-verifier"
export async function POST(request: Request) {
  try {
    const data = await request.json()
    if (!data.components || typeof data.components !== "object")
      return NextResponse.json({error:"검증할 부품 목록이 없습니다."},{status:400})
    const result = await verifyBuildAgainstDb({
      components:data.components, budget:String(data.budget || ""), size:String(data.size || ""),
      ramMin:Number(data.ramMin || 0), ssdMin:Number(data.ssdMin || 0),
      allowIntegratedGpu:data.purpose === "office",
    })
    return NextResponse.json(result,{headers:{"Cache-Control":"no-store"}})
  } catch (error) {
    console.error("DB 최종 검증 실패",error)
    return NextResponse.json({status:"unverified",error:"Firestore 문서 대조를 완료하지 못했습니다."},{status:503})
  }
}
