'use client'
import {useCallback,useEffect,useRef,useState} from 'react'
import {createRequestFlight} from '@/lib/recommendation-request-flight'
import {systemRequestIntent} from './recommendation-system-intent'
import type {User} from 'firebase/auth'
import {PremiumLoading} from "@/components/premium-loading"
import {useAuth} from './AuthProvider'
import {SystemQuoteAction} from './recommendation-system-quote'
import {SystemReplacement} from './recommendation-system-replacement'
import {SystemRecommendationResult} from './recommendation-system-result'
import {parseSystemClientResponse,type SystemClientResponse} from '@/lib/recommendation-system-client-contract'
import {encodeRecommendationPlan,type RecommendationPlan} from '@/lib/recommendation-plan'
import {summarizePlan} from '@/lib/recommendation-survey-ui'
// Keep an ongoing fetch across component remounts / Fast Refresh. No completed result cache.
const browserScope=globalThis as typeof globalThis&{__czSystemRequestFlightE7?:ReturnType<typeof createRequestFlight<SystemClientResponse>>}
const requests=typeof window==='undefined'?createRequestFlight<SystemClientResponse>():browserScope.__czSystemRequestFlightE7??(browserScope.__czSystemRequestFlightE7=createRequestFlight<SystemClientResponse>())
export function RecommendationSystemLive({plan}:{plan:RecommendationPlan}){
 const {user,loading}=useAuth()
 return <SystemRequest key={`${encodeRecommendationPlan(plan)}:${user?.uid??'anonymous'}`} plan={plan} user={user} authLoading={loading}/>
}
function SystemRequest({plan,user,authLoading}:{plan:RecommendationPlan;user:User|null;authLoading:boolean}){
 const [result,setResult]=useState<SystemClientResponse|null>(null),[busy,setBusy]=useState(false),[selected,setSelected]=useState<'base'|'improved'>('base'),current=useRef<object|null>(null),paused=useRef(false)
 useEffect(()=>()=>{current.current=null},[])
 function cancel(){paused.current=true;current.current=null;setBusy(false)}
 const requestKey=JSON.stringify([user?.uid,encodeRecommendationPlan(plan)])
 const submit=useCallback(async()=>{
  if(!user||authLoading||current.current)return
  paused.current=false;systemRequestIntent.take(encodeRecommendationPlan(plan))
  const subscription={};current.current=subscription;setResult(null);setSelected('base');setBusy(true)
  try{
   const value=await requests.run(requestKey,async()=>{
    const token=await user.getIdToken()
    const response=await fetch('/api/recommendation/v2/system',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify({plan}),cache:'no-store'})
    const parsed=parseSystemClientResponse(await response.json(),plan)
    if(!parsed||response.ok===(parsed.kind==='error'))throw Error('invalid response')
    return parsed
   })
   if(current.current===subscription)setResult(value)
  }catch{if(current.current===subscription)setResult({kind:'error',code:'request-failed',message:'통합 추천 응답을 검증하지 못했습니다. 다시 요청해 주세요.'})}
  finally{if(current.current===subscription){current.current=null;setBusy(false)}}
 },[plan,user,authLoading,requestKey])
 // Strict Mode / Fast Refresh can detach a subscriber, but never cancel its ongoing POST.
 useEffect(()=>{
  if(!user||authLoading||paused.current)return
  const timer=setTimeout(()=>{if(!current.current&&(requests.get(requestKey)||systemRequestIntent.take(encodeRecommendationPlan(plan))))void submit()},0)
  return ()=>clearTimeout(timer)
 },[plan,user,authLoading,requestKey,submit])
 const s=summarizePlan(plan)
 if(authLoading)return <PremiumLoading message="로그인 상태 확인 중…"/>
 if(busy)return <PremiumLoading message="상품 규격 확인 및 견적 탐색 중…"><button type="button" className="mt-4 underline text-slate-300" onClick={cancel}>응답 기다리기 취소</button><p className="mt-2 text-xs text-slate-400">대기만 종료하며 이미 시작된 서버 작업은 계속될 수 있습니다.</p></PremiumLoading>
 return <div className="space-y-5"><section className="rounded-2xl border border-slate-700 bg-slate-800 p-6 text-slate-100 space-y-4"><div className="flex flex-wrap justify-between gap-2"><div><p className="text-sm text-violet-300">비공개 통합 추천</p><h2 className="text-xl font-bold">{s.labels.purpose} · {s.labels.workload}</h2></div><strong>{plan.maxBudget.toLocaleString('ko-KR')}원 이하</strong></div><p role={result?.kind==='error'?'alert':'status'} className="text-sm text-slate-300">{authLoading?'로그인 상태 확인 중':!user?'로그인 후 추천을 요청할 수 있습니다.':busy?'상품 규격 확인 및 복수의 견적 탐색 중입니다.':result?.kind==='error'||result?.kind==='empty'?result.message:result?.kind==='system-selected'?'선택 상품의 원본 대조를 완료했습니다.':'설문 조건을 확인하고 추천을 요청하세요. 요청 시 실제 상품 DB를 읽습니다.'}</p>{result?.kind==='empty'&&result.status==='benchmark-not-ready'&&<p className="text-sm text-amber-300">성능 자료 부족으로 견적을 생성하지 못했습니다. 예산 부족 또는 조립 불가 판정이 아닙니다.</p>}<div className="flex gap-3"><button type="button" disabled={busy||authLoading||!user} onClick={submit} className="rounded-lg bg-violet-700 px-4 py-2 disabled:opacity-50">{busy?'추천 처리 중…':result?'다시 추천':'통합 추천 요청'}</button>{busy&&<button type="button" className="underline" onClick={cancel}>응답 기다리기 취소</button>}</div>{busy&&<p className="text-xs text-slate-400">응답 대기만 중단합니다. 다시 추천하면 진행 중인 동일 요청에 연결하며 새 DB 조회를 시작하지 않습니다.</p>}</section>{result?.kind==='system-selected'&&<SystemRecommendationResult result={result} selected={selected} onSelect={setSelected} details={(!result.meta.hybridPolicy||plan.allocation.mode==='custom')&&user&&result.tickets&&(selected==='improved'?result.tickets.improved:result.tickets.base)?<SystemReplacement key={selected==='improved'?result.tickets.improved!:result.tickets.base} plan={plan} user={user} original={selected==='improved'&&result.improved?result.improved:result.base} originalVerifiedAt={result.verifiedAt} initialTicket={(selected==='improved'?result.tickets.improved:result.tickets.base)!} title={selected==='improved'?'개선 추천 B':'기본 추천 A′'}/>:undefined} quoteAction={user&&!result.tickets?<SystemQuoteAction value={selected==='improved'&&result.improved?result.improved:result.base} uid={user.uid} verifiedAt={result.verifiedAt}/>:undefined}/>}</div>
}
