import Link from 'next/link'
import {PlanSummaryV2,RecommendationResultV2,BudgetAlternativeV2,EditPlanLink} from '@/components/recommendation-result-v2'
import {readPlanQuery} from '@/lib/recommendation-survey-ui'
import {parseRecommendationPlan} from '@/lib/recommendation-plan'
import type {ResultView,AlternativeView} from '@/lib/recommendation-result-view'
import preview from '@/data/recommendation-v2-preview.json'
export default function ResultV2Page({searchParams}:{searchParams:{plan?:string|string[];demo?:string|string[]}}){
 const p=readPlanQuery(searchParams.plan),demo=searchParams.plan===undefined&&['1','alternative','empty'].includes(typeof searchParams.demo==='string'?searchParams.demo:'')
 const samplePlan=parseRecommendationPlan(searchParams.demo==='alternative'?preview.alternativePlan:preview.plan)
 return <main className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 text-slate-100 px-4 py-10"><div className="mx-auto max-w-4xl space-y-5"><header><Link href="/recommend-survey/v2" className="text-sm underline text-blue-300">신규 설문으로</Link><h1 className="text-3xl font-bold mt-3">PC 추천 결과 미리보기</h1><p className="text-slate-300 mt-2">5-H 화면 검토용 · 실제 추천 API 미연결</p></header>
 {demo?<><p className="rounded-xl border border-amber-600 bg-amber-950/60 p-4 text-amber-200">고정된 합성 시험 데이터입니다. 사용자 입력에 따른 실시간 추천이 아니며 상품명 외 모든 가격·성능·규격은 시험용입니다.</p><nav className="flex flex-wrap gap-3 text-blue-300 text-sm"><Link className="underline" href="?demo=1">정상 결과</Link><Link className="underline" href="?demo=alternative">예산 대안</Link><Link className="underline" href="?demo=empty">자료 부족</Link></nav>{samplePlan.ok===true&&<PlanSummaryV2 plan={samplePlan.value}/>}{searchParams.demo==='alternative'?<BudgetAlternativeV2 result={preview.alternative as unknown as AlternativeView}/>:<RecommendationResultV2 result={(searchParams.demo==='empty'?preview.empty:preview.result) as unknown as ResultView}/>}</>:p.ok===true?<><PlanSummaryV2 plan={p.value}/><section className="rounded-2xl border border-slate-700 bg-slate-800/70 p-6 space-y-3"><h2 className="text-xl font-semibold">입력 조건 검증 완료</h2><p>신규 추천 API 연결 및 실제 벤치마크 확보 전입니다. 아직 실제 견적을 생성하지 않습니다.</p><p className="text-sm text-slate-300">이 상태를 예산 부족이나 조립 불가로 판단하지 않습니다.</p></section><EditPlanLink plan={p.value}/></>:<section role="alert" className="rounded-xl border border-slate-700 p-5"><p>유효한 신규 설문이 없습니다. 설문을 다시 입력해 주세요.</p><Link className="text-blue-300 underline" href="/recommend-survey/v2">설문 시작</Link></section>}
 {!demo&&<Link href="/recommend-result/v2?demo=1" className="text-blue-300 underline text-sm">별도 시험용 결과 화면 보기</Link>}
 </div></main>
}
