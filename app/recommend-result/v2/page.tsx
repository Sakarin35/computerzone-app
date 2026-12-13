import {RecommendationSystemLive} from '@/components/recommendation-system-live'
import {RecommendationLiveV2} from '@/components/recommendation-live-v2'
import Link from 'next/link'
import {PlanSummaryV2,RecommendationResultV2,BudgetAlternativeV2,EditPlanLink} from '@/components/recommendation-result-v2'
import {readPlanQuery} from '@/lib/recommendation-survey-ui'
import {parseRecommendationPlan} from '@/lib/recommendation-plan'
import type {ResultView,AlternativeView} from '@/lib/recommendation-result-view'
import preview from '@/data/recommendation-v2-preview.json'
export default function ResultV2Page({searchParams}:{searchParams:{plan?:string|string[];demo?:string|string[]}}){
 const p=readPlanQuery(searchParams.plan),demo=searchParams.plan===undefined&&['1','alternative','empty'].includes(typeof searchParams.demo==='string'?searchParams.demo:'')
 const systemEnabled=process.env.NODE_ENV==='development'&&process.env.COMPUTERZONE_V2_SYSTEM_RESEARCH==='true'
 const samplePlan=parseRecommendationPlan(searchParams.demo==='alternative'?preview.alternativePlan:preview.plan)
 return <main className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-white px-4 py-10"><div className="mx-auto max-w-4xl space-y-5"><header><Link href="/recommend-survey/v2" className="text-sm underline text-violet-100">신규 설문으로</Link><h1 className="text-3xl font-bold mt-3">PC 추천 결과</h1><p className="text-violet-100 mt-2">입력 조건에 따른 맞춤 추천</p></header>
 {demo?<><p className="rounded-xl border border-amber-600 bg-amber-950 p-4 text-amber-300">고정된 합성 시험 데이터입니다. 사용자 입력에 따른 실시간 추천이 아니며 상품명 외 모든 가격·성능·규격은 시험용입니다.</p><nav className="flex flex-wrap gap-3 text-violet-100 text-sm"><Link className="underline" href="?demo=1">정상 결과</Link><Link className="underline" href="?demo=alternative">예산 대안</Link><Link className="underline" href="?demo=empty">자료 부족</Link></nav>{samplePlan.ok===true&&<PlanSummaryV2 plan={samplePlan.value}/>}{searchParams.demo==='alternative'?<BudgetAlternativeV2 result={preview.alternative as unknown as AlternativeView}/>:<RecommendationResultV2 result={(searchParams.demo==='empty'?preview.empty:preview.result) as unknown as ResultView}/>}</>:p.ok===true?<>{systemEnabled?<RecommendationSystemLive plan={p.value}/>:<RecommendationLiveV2 plan={p.value}/>}<details className="rounded-xl border border-slate-700 bg-slate-800 text-slate-100 p-4"><summary className="cursor-pointer font-semibold text-violet-300">상세 설문 조건 및 배분 보기</summary><div className="mt-3"><PlanSummaryV2 plan={p.value}/></div></details><div className="flex flex-wrap items-center gap-3"><EditPlanLink plan={p.value}/></div></>:<section role="alert" className="rounded-xl border border-slate-700 bg-slate-800 text-slate-100 p-5"><p>유효한 신규 설문이 없습니다. 설문을 다시 입력해 주세요.</p><Link className="text-violet-300 underline" href="/recommend-survey/v2">설문 시작</Link></section>}
 {!demo&&<Link href="/recommend-result/v2?demo=1" className="text-violet-100 underline text-sm">별도 시험용 결과 화면 보기</Link>}
 </div></main>
}
