import { type NextRequest, NextResponse } from "next/server"
import { addPriorityToAllProducts, updateCategoryPriority } from "@/lib/firebase-priority-manager"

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
    const { action, category } = body

    console.log(`🎯 우선순위 업데이트 요청: ${action}, 카테고리: ${category || "전체"}`)

    if (action === "all") {
      // 모든 제품 우선순위 업데이트
      const result = await addPriorityToAllProducts()

      return NextResponse.json({
        success: result.success,
        message: result.success
          ? `전체 ${result.updatedCount}개 제품의 우선순위가 업데이트되었습니다.`
          : "우선순위 업데이트에 실패했습니다.",
        updatedCount: result.updatedCount,
        totalCount: result.totalCount,
        errors: result.errors,
      })
    } else if (action === "category" && category) {
      // 특정 카테고리 우선순위 업데이트
      const result = await updateCategoryPriority(category)

      return NextResponse.json({
        success: result.success,
        message: result.success
          ? `${category} 카테고리 ${result.updatedCount}개 제품의 우선순위가 업데이트되었습니다.`
          : `${category} 카테고리 우선순위 업데이트에 실패했습니다.`,
        updatedCount: result.updatedCount,
        errors: result.errors,
      })
    } else {
      return NextResponse.json(
        {
          success: false,
          message: "잘못된 요청입니다. action과 category를 확인해주세요.",
        },
        { status: 400 },
      )
    }
  } catch (error) {
    console.error("❌ 우선순위 업데이트 API 오류:", error)
    return NextResponse.json(
      {
        success: false,
        message: "서버 오류가 발생했습니다.",
        error: error instanceof Error ? error.message : String(error),
      },
      { status: 500 },
    )
  }
}
