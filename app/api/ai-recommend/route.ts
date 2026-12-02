import { NextResponse } from "next/server"

/**
 * 과거 실험용 엔드포인트는 AI 생성 100점 점수와 검증되지 않은 부품 출력을 사용했으므로
 * 검증된 /api/ai-recommend-with-tools 경로로 통일한다.
 * 클라이언트는 새 경로를 통해 DB ID·가격·규격 검사 후 추천을 요청해야 한다.
 */
export async function POST() {
  return NextResponse.json({
    success:false,
    error:"이전 AI 견적 API는 근거 없는 점수 및 검증되지 않은 추천을 방지하기 위해 비활성화되었습니다. /api/ai-recommend-with-tools를 사용하세요.",
    replacement:"/api/ai-recommend-with-tools",
  }, {status:410,headers:{"Cache-Control":"no-store"}})
}
