'use client'
import {useEffect,useRef,useState} from 'react'
import type {User} from 'firebase/auth'
import {useAuth} from './AuthProvider'
import {SystemRecommendationResult} from './recommendation-system-result'
import {parseSystemClientResponse,type SystemClientResponse} from '@/lib/recommendation-system-client-contract'
import {encodeRecommendationPlan,type RecommendationPlan} from '@/lib/recommendation-plan'
import {summarizePlan} from '@/lib/recommendation-survey-ui'
export function RecommendationSystemLive({plan}:{plan:RecommendationPlan}){
 const {user,loading}=useAuth()
 return <SystemRequest key={`${encodeRecommendationPlan(plan)}:${user?.uid??'anonymous'}`} plan={plan} user={user} authLoading={loading}/>
}
function SystemRequest({plan,user,authLoading}:{plan:RecommendationPlan;user:User|null;authLoading:boolean}){
 const [result,setResult]=useState<SystemClientResponse|null>(null),[busy,setBusy]=useState(false),[selected,setSelected]=useState<'base'|'improved'>('base'),current=useRef<AbortController|null>(null)
 useEffect(()=>()=>{current.current?.abort();current.current=null},[])
 function cancel(){current.current?.abort();current.current=null;setBusy(false)}
 async function submit(){
  if(!user||authLoading||current.current)return
  const controller=new AbortController();current.current=controller;setResult(null);setSelected('base');setBusy(true)
  try{
   const token=await user.getIdToken();if(controller.signal.aborted)return
   const response=await fetch('/api/recommendation/v2/system',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify({plan}),cache:'no-store',signal:controller.signal})
   const value=parseSystemClientResponse(await response.json(),plan)
   if(current.current!==controller||controller.signal.aborted)return
   if(!value||response.ok===(value.kind==='error'))throw Error('invalid response')
   setResult(value)
  }catch{if(current.current===controller&&!controller.signal.aborted)setResult({kind:'error',code:'request-failed',message:'통합 추천 응답을 검증하지 못했습니다. 다시 요청해 주세요.'})}
  finally{if(current.current===controller){current.current=null;setBusy(false)}}
 }
 const s=summarizePlan(plan)
 return <div className="space-y-5"><section className="rounded-2xl border border-slate-700 bg-slate-800 p-6 text-slate-100 space-y-4"><div className="flex flex-wrap justify-between gap-2"><div><p className="text-sm text-violet-300">비공개 통합 추천 · D9 연구 정책</p><h2 className="text-xl font-bold">{s.labels.purpose} · {s.labels.workload}</h2></div><strong>{plan.maxBudget.toLocaleString('ko-KR')}원 이하</strong></div><p role={result?.kind==='error'?'alert':'status'} className="text-sm text-slate-300">{authLoading?'로그인 상태 확인 중':!user?'로그인 후 추천을 요청할 수 있습니다.':busy?'상품 규격 확인 및 복수의 견적 탐색 중입니다.':result?.kind==='error'||result?.kind==='empty'?result.message:result?.kind==='system-selected'?'선택 상품의 원본 대조를 완료했습니다.':'설문 조건을 확인하고 추천을 요청하세요. 요청 시 실제 상품 DB를 읽습니다.'}</p>{result?.kind==='empty'&&result.status==='benchmark-not-ready'&&<p className="text-sm text-amber-300">성능 자료 부족으로 견적을 생성하지 못했습니다. 예산 부족 또는 조립 불가 판정이 아닙니다.</p>}<div className="flex gap-3"><button type="button" disabled={busy||authLoading||!user} onClick={submit} className="rounded-lg bg-violet-700 px-4 py-2 disabled:opacity-50">{busy?'추천 처리 중…':result?'다시 추천':'통합 추천 요청'}</button>{busy&&<button type="button" className="underline" onClick={cancel}>응답 기다리기 취소</button>}</div>{busy&&<p className="text-xs text-slate-400">취소는 브라우저 응답 대기를 중단하며 이미 시작된 서버 탐색을 종료한다고 보장하지 않습니다.</p>}</section>{result?.kind==='system-selected'&&<SystemRecommendationResult result={result} selected={selected} onSelect={setSelected}/>}</div>
}
