'use client'
import Link from 'next/link'
import {PremiumLoading} from '@/components/premium-loading'
import {useEffect,useRef,useState} from 'react'
import {useAuth} from '@/components/AuthProvider'
import {BuildDetails,PlanSummaryV2,EditPlanLink} from '@/components/recommendation-result-v2'
import {readQuoteTicket,stashQuoteTicket} from '@/components/recommendation-v2-quote-ticket'
import {parseHandoffResponse,parseReplacementResponse} from '@/lib/recommendation-v2-client-contract'
import type {HandoffResponse,ReplacementResponse} from '@/lib/recommendation-v2-service'
import type {User} from 'firebase/auth'
import type {BuildSlot} from '@/lib/component-categories'
export default function QuoteV2Page(){const {user,loading}=useAuth();if(loading)return <PremiumLoading message="로그인 상태 확인 중…"/>;return <main className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-slate-100 px-4 py-10"><div className="mx-auto max-w-4xl space-y-5"><h1 className="text-3xl font-bold">추천 견적서</h1>{loading?<p>로그인 상태 확인 중</p>:user?<QuoteContent key={user.uid} user={user}/>:<p>로그인 후 추천 견적을 다시 요청해 주세요.</p>}<Link href="/recommend-survey/v2" className="text-violet-300 underline">신규 설문으로</Link></div></main>}
function QuoteContent({user}:{user:User}){
 const [result,setResult]=useState<HandoffResponse|null>(null),[message,setMessage]=useState('견적 확인을 누르면 상품 원본과 적용 조건을 다시 검증합니다.'),[loading,setLoading]=useState(false)
 const [alternatives,setAlternatives]=useState<ReplacementResponse|null>(null)
 const current=useRef<AbortController|null>(null)
 useEffect(()=>()=>{current.current?.abort();current.current=null},[])
 async function check(){
  if(current.current)return
  const c=new AbortController();current.current=c;setResult(null);setAlternatives(null);setLoading(true)
  try{
   const ticket=readQuoteTicket(user.uid);if(!ticket){setMessage('전달된 견적이 없습니다. 다시 추천해 주세요.');return}
   const token=await user.getIdToken();if(c.signal.aborted)return
   const r=await fetch('/api/recommendation/v2',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify({action:'quote',ticket}),signal:c.signal,cache:'no-store'})
   const raw=await r.json();if(current.current!==c||c.signal.aborted)return
   const value=parseHandoffResponse(raw,'quote')
   if(!r.ok||!value||value.ticket!==ticket){setMessage('견적이 만료되었거나 상품 원본이 변경되었습니다. 다시 추천해 주세요.');return}
   setResult(value);setMessage('상품 원본과 적용 조건을 다시 검증했습니다.')
  }catch{if(current.current===c&&!c.signal.aborted)setMessage('견적 확인에 실패했습니다. 다시 요청해 주세요.')}
  finally{if(current.current===c){current.current=null;setLoading(false)}}
 }
 async function replace(slot:BuildSlot,choice?:string){
  if(current.current||!result)return
  const previous=result,c=new AbortController();current.current=c;setLoading(true);setAlternatives(null)
  try{
   const token=await user.getIdToken();if(c.signal.aborted)return
   const r=await fetch('/api/recommendation/v2',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify(choice?{action:'apply-replacement',ticket:previous.ticket,choice}:{action:'list-replacements',ticket:previous.ticket,slot}),signal:c.signal,cache:'no-store'})
   const raw=await r.json();if(current.current!==c||c.signal.aborted)return
   if(!r.ok){setMessage(typeof raw?.message==='string'?raw.message:'부품 변경 요청에 실패했습니다.');if(r.status===409)setResult(null);return}
   if(!choice){const v=parseReplacementResponse(raw,previous,slot);if(!v)throw Error('invalid replacement response');setAlternatives(v);setMessage(v.options.length?'교체할 부품을 직접 선택하세요. 다른 부품은 유지됩니다.':'현재 조건에서 대체 부품을 찾지 못했습니다.');return}
   const v=parseHandoffResponse(raw,'replaced',previous.originalPlan,previous.effectivePlan)
   if(!v||v.ticket===previous.ticket||v.build.graphics!==previous.build.graphics||previous.build.parts.some(p=>p.slot!==slot&&!v.build.parts.some(n=>n.slot===p.slot&&n.name===p.name&&n.price===p.price)))throw Error('invalid replacement')
   stashQuoteTicket(user.uid,v.ticket);setResult(v);setMessage('선택한 부품만 변경하고 전체 견적을 다시 검증했습니다.')
  }catch{if(current.current===c&&!c.signal.aborted){setMessage('부품 변경 결과를 확인하지 못했습니다. 견적을 다시 확인해 주세요.');setResult(null)}}
  finally{if(current.current===c){current.current=null;setLoading(false)}}
 }
 if(loading)return <PremiumLoading message="견적 재검증 중…"/>
 return <><section className="rounded-xl border border-slate-700 bg-slate-800 p-5 space-y-3"><p role="status">{loading?'견적 재검증 중…':message}</p><button type="button" className="rounded-lg bg-violet-700 px-4 py-2 disabled:opacity-50" disabled={loading} onClick={check}>{result?'다시 검증':'견적 확인'}</button><p className="text-sm text-slate-300">부품 변경은 한 번에 한 종류만 가능합니다. 저장·공유는 아직 활성화하지 않았습니다. 실제 조립 및 구매를 보장하지 않습니다.</p></section>{result&&<><BuildDetails build={result.build}/><section className="rounded-xl border border-slate-700 bg-slate-800 p-5 space-y-3"><h2 className="text-xl font-bold">대체 부품 찾기</h2><p className="text-sm text-slate-300">선택한 부품 외의 구성 및 예산 조건은 그대로 유지합니다. 성능 향상이나 실제 조립을 보장하지 않습니다.</p><div className="flex flex-wrap gap-2">{result.build.parts.map(p=><button key={p.slot} disabled={loading} type="button" onClick={()=>replace(p.slot)} className="rounded-md border border-slate-600 px-3 py-2 hover:border-violet-400 disabled:opacity-50">{p.label} 변경</button>)}</div>{alternatives&&<div className="space-y-2"><p className="text-sm text-slate-300">교체 상한 {alternatives.cap.toLocaleString('ko-KR')}원 · 조회 {alternatives.scanned}개 · 전체 구성 검사 {alternatives.checked}개{!alternatives.exhaustive?' · 최대 5개 표시':''}</p>{alternatives.options.map(o=>{const part=o.build.parts.find(p=>p.slot===alternatives.slot)!;const delta=o.build.total-result.build.total;return <div key={o.choice} className="rounded-lg border border-slate-600 p-3 flex flex-wrap items-center justify-between gap-3"><div><p className="font-medium">{part.name}</p><p className="text-sm">{part.price.toLocaleString('ko-KR')}원 · 전체 {o.build.total.toLocaleString('ko-KR')}원 ({delta>0?'+':''}{delta.toLocaleString('ko-KR')}원)</p><p className="text-xs text-slate-300">{o.build.unknownCheckIds.length?'구매 전 확인 항목 있음':'기록된 검사 범위 충족'} · 적용 시 원본 재대조</p></div><button type="button" disabled={loading} className="rounded-md bg-violet-700 px-3 py-2 disabled:opacity-50" onClick={()=>replace(alternatives.slot,o.choice)}>이 부품으로 변경</button></div>})}<button type="button" onClick={()=>setAlternatives(null)} className="text-sm text-violet-300 underline">대체 후보 닫기</button></div>}</section><PlanSummaryV2 plan={result.effectivePlan}/><details className="rounded-xl bg-slate-800 border border-slate-700 p-4"><summary className="cursor-pointer text-violet-300">원래 설문 조건 보기</summary><PlanSummaryV2 plan={result.originalPlan}/></details><p className="text-sm text-slate-300">상품 원본 대조 {result.canonical.matched}/{result.canonical.expected} · {new Date(result.canonical.verifiedAt).toLocaleString('ko-KR')}</p><EditPlanLink plan={result.effectivePlan}/></>}</>
}
