import { type NextRequest, NextResponse } from "next/server"
import { updateCategoryAIScores } from "@/lib/ai-trend-manager"

export async function POST(request: NextRequest) {
  if(process.env.NODE_ENV==='development'&&process.env.COMPUTERZONE_SHARED_CATALOG==='true'){
    try{const {openV2AdminReader}=await import('@/lib/recommendation-v2-admin-reader');await openV2AdminReader(request);const {sharedProductCache,sharedCatalogScope}=await import('@/lib/shared-product-cache.server');return await sharedProductCache().duringMutation(sharedCatalogScope(process.env.COMPUTERZONE_V2_PROJECT_ID!),()=>handleRequest(request))}
    catch(e){const {v2AccessFailure}=await import('@/lib/recommendation-v2-service');const result=v2AccessFailure(e);return NextResponse.json(result.body,{status:result.status})}
  }
  return handleRequest(request)
}
async function handleRequest(request: NextRequest) {
  try {
    const body = await request.json()
    const { category } = body

    if (!category) {
      return NextResponse.json({ success: false, message: "카테고리가 필요합니다" }, { status: 400 })
    }

    console.log(`[v0] AI 트렌드 업데이트 시작: ${category}`)

    const result = await updateCategoryAIScores(category)

    if (result.success) {
      return NextResponse.json({
        success: true,
        updated: result.updatedCount,
        message: `${category} 카테고리 업데이트 완료: ${result.updatedCount}개`,
      })
    } else {
      return NextResponse.json({ success: false, message: result.message }, { status: 500 })
    }
  } catch (error: any) {
    console.error("[v0] AI 트렌드 업데이트 오류:", error)
    return NextResponse.json({ success: false, message: error.message }, { status: 500 })
  }
}
