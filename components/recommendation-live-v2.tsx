'use client'
import {useRouter} from 'next/navigation'
import {PremiumLoading} from './premium-loading'
import {useEffect,useRef,useState} from 'react'
import {useAuth} from './AuthProvider'
import {RecommendationResultV2,BudgetAlternativeV2,BuildDetails,PlanSummaryV2} from './recommendation-result-v2'
import {summarizePlan} from '@/lib/recommendation-survey-ui'
import {encodeRecommendationPlan,type RecommendationPlan} from '@/lib/recommendation-plan'
import {parseV2ClientResponse,parseHandoffResponse} from '@/lib/recommendation-v2-client-contract'
import type {V2Response,HandoffResponse} from '@/lib/recommendation-v2-service'
import {stashQuoteTicket} from './recommendation-v2-quote-ticket'
import type {User} from 'firebase/auth'
export function RecommendationLiveV2({plan}:{plan:RecommendationPlan}){
 const {user,loading}=useAuth()
 return <LiveRequest key={`${encodeRecommendationPlan(plan)}:${user?.uid??'anonymous'}`} plan={plan} user={user} authLoading={loading}/>
}
function LiveRequest({plan,user,authLoading}:{plan:RecommendationPlan;user:User|null;authLoading:boolean}){
 const [result,setResult]=useState<V2Response|null>(null),[loading,setLoading]=useState(false)
 const router=useRouter(),[approved,setApproved]=useState<HandoffResponse|null>(null),[actionError,setActionError]=useState(''),[approving,setApproving]=useState(false)
 const current=useRef<AbortController|null>(null)
 useEffect(()=>()=>{current.current?.abort();current.current=null},[])
 function cancel(){current.current?.abort();current.current=null;setLoading(false);setApproving(false)}
 async function submit(){
  if(current.current)return
  const controller=new AbortController();current.current=controller;setResult(null);setApproved(null);setActionError('');setLoading(true)
  try{
   const token=user?await user.getIdToken():null
   if(controller.signal.aborted)return
   const response=await fetch('/api/recommendation/v2',{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify({plan}),signal:controller.signal,cache:'no-store'})
   const raw:unknown=await response.json(),value=parseV2ClientResponse(raw,plan)
   if(current.current!==controller||controller.signal.aborted)return
   if(!value||response.ok===(value.kind==='error'))throw Error('invalid response')
   setResult(value)
  }catch{if(current.current===controller&&!controller.signal.aborted)setResult({kind:'error',code:'request-failed',message:'추천 응답을 확인하지 못했습니다. 다시 요청해 주세요.'})}
  finally{if(current.current===controller){current.current=null;setLoading(false)}}
 }
 async function approve(){
  if(current.current||!user||result?.kind!=='proposal'||!result.ticket)return
  const controller=new AbortController();current.current=controller;setApproving(true);setActionError('')
  try{
   const token=await user.getIdToken();if(controller.signal.aborted)return
   const response=await fetch('/api/recommendation/v2',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify({action:'approve-alternative',ticket:result.ticket}),signal:controller.signal,cache:'no-store'})
   const raw=await response.json();if(current.current!==controller||controller.signal.aborted)return
   const value=parseHandoffResponse(raw,'approved',plan,result.view.proposedPlan)
   if(!response.ok||!value){setActionError('대안 재검증에 실패했습니다. 다시 추천해 주세요.');return}
   setApproved(value)
  }catch{if(current.current===controller&&!controller.signal.aborted)setActionError('대안 승인 요청에 실패했습니다. 다시 추천해 주세요.')}
  finally{if(current.current===controller){current.current=null;setApproving(false)}}
 }
 function goQuote(ticket:string){if(!user||current.current)return;try{stashQuoteTicket(user.uid,ticket);router.push('/quote/v2')}catch{setActionError('견적서를 이동할 수 없습니다. 브라우저 저장소 설정을 확인해 주세요.')}}
 const summary=summarizePlan(plan)
 const missing=result?.kind==='empty'&&result.status==='benchmark-not-ready'
 if(authLoading)return <PremiumLoading message="로그인 상태 확인 중…"/>
 if(loading||approving)return <PremiumLoading message="견적 검증 중…"><button type="button" onClick={cancel} className="mt-4 underline">응답 기다리기 취소</button></PremiumLoading>
 const ready=result?.kind==='selected'||result?.kind==='proposal'
 return <div className="space-y-5"><section className="rounded-2xl border border-slate-700 bg-slate-800 text-slate-100 shadow-lg p-6 space-y-4"><div className="flex flex-wrap justify-between gap-3"><div><p className="text-sm text-slate-300">{summary.labels.purpose} · {summary.labels.workload}</p><h2 className="text-2xl font-bold">{loading?'추천 요청 처리 중':missing?'추천 데이터 준비 중':approved?'예산 대안 승인 완료':ready?'추천 요청 완료':result?.kind==='error'?'추천 요청 실패':result?.kind==='empty'?'추천 결과 없음':'추천 요청 대기'}</h2></div><div><p className="text-sm text-slate-300">최대 예산</p><strong className="text-xl">{plan.maxBudget.toLocaleString('ko-KR')}원</strong></div></div>
 <p className="text-sm text-slate-300" role={result?.kind==='error'?'alert':'status'}>{loading?'요청을 처리 중입니다.':result?.kind==='error'||result?.kind==='empty'?result.message:ready?'서버에서 선택 상품을 다시 대조했습니다. 아래 결과를 확인하세요.':'설문 입력이 완료되었습니다. 추천 요청을 눌러 자료 준비 상태를 확인하세요.'}</p>
 <ol className="grid sm:grid-cols-3 gap-2 text-sm" aria-label="추천 진행 상태"><li className="rounded-lg bg-slate-900 p-3 text-emerald-300">✓ 설문 조건 확인</li><li className="rounded-lg bg-slate-900 p-3 text-emerald-300">✓ 예산 설정 확인</li><li className="rounded-lg bg-slate-900 p-3">{loading?'… 요청 처리 중':missing?'○ 성능 자료 준비 중':ready?'✓ 결과 확인':result?'○ 결과 미생성':'○ 추천 요청 대기'}</li></ol>
 {missing&&<p className="text-sm text-slate-300">현재 실제 견적은 생성되지 않았습니다. 자료 부족은 사용자의 예산 또는 부품 조건 오류가 아닙니다.</p>}
 <div className="flex flex-wrap gap-3"><button type="button" disabled={loading||approving||authLoading} onClick={submit} className="rounded-lg bg-violet-700 text-white px-4 py-2 disabled:opacity-50">{loading?'검증 중…':result?'다시 요청':'추천 요청'}</button>{(loading||approving)&&<button type="button" onClick={cancel} className="underline">취소</button>}</div></section>
 {result&&(result.kind==='selected'||result.kind==='proposal')&&<>{actionError&&<p role="alert" className="rounded-lg bg-red-950 text-red-300 p-3">{actionError}</p>}{approved?<><section className="rounded-xl bg-slate-800 border border-slate-700 p-5 space-y-3"><h2 className="text-xl font-bold text-emerald-300">예산 변경 승인 완료</h2><p>원래 설문은 보존되며 승인된 배분으로 견적서를 확인합니다.</p><button className="rounded-lg bg-violet-700 px-4 py-2 text-white" onClick={()=>goQuote(approved.ticket)}>견적서 이동</button></section><PlanSummaryV2 plan={approved.effectivePlan}/><BuildDetails build={approved.build}/></>:result.kind==='selected'?<RecommendationResultV2 result={result.view} onQuote={result.ticket&&user?()=>goQuote(result.ticket!):undefined}/>:<BudgetAlternativeV2 result={result.view} onApprove={result.ticket&&user?approve:undefined} busy={approving}/>}<details className="rounded-xl border border-slate-700 bg-slate-800 text-slate-100 p-5 space-y-2"><summary className="cursor-pointer text-violet-300">서버 검증 상세 정보</summary><p>상품 원본 재대조: {(approved?.canonical??result.canonical).matched}/{(approved?.canonical??result.canonical).expected}</p><p>{(approved?.canonical??result.canonical).status==='pass'?'적용 검사 통과':'미확인 항목 있음'} · 실제 조립 및 구매 보장 아님</p><p className="text-sm text-slate-300">검증 시각: {new Date((approved?.canonical??result.canonical).verifiedAt).toLocaleString('ko-KR')}</p><p className="text-sm">데이터 버전 {result.meta.datasetVersion} · 탐색 노드 {result.meta.searchNodes} · AI 호출 {result.meta.providerCalls}</p>{result.kind==='selected'&&<p className="text-sm">선정 방식: {result.view.method}{result.view.fallbackReason?` (${result.view.fallbackReason})`:''}</p>}</details></>}
 </div>
}
