'use client'
import {useEffect,useRef,useState} from 'react'
import type {User} from 'firebase/auth'
import type {BuildSlot} from '@/lib/component-categories'
import type {RecommendationPlan} from '@/lib/recommendation-plan'
import {parseReplacementResponse,compareSystemResults,type SystemResult,type ReplacementResponse} from '@/lib/recommendation-system-client-contract'
import {SystemQuoteAction} from './recommendation-system-quote'
import {SystemBuildDetails} from './recommendation-system-result'
import {SLOT_LABELS} from '@/lib/recommendation-result-view'
const money=(n:number)=>`${n.toLocaleString('ko-KR')}원`
export function SystemReplacement({plan,user,original,initialTicket,title,originalVerifiedAt}:{plan:RecommendationPlan;user:User;original:SystemResult;initialTicket:string;title:string;originalVerifiedAt:string}){
 const [current,setCurrent]=useState(original),[ticket,setTicket]=useState(initialTicket),[options,setOptions]=useState<Extract<ReplacementResponse,{kind:'replacement-options'}>|null>(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[modified,setModified]=useState(false),[activeSlot,setActiveSlot]=useState<BuildSlot|null>(null),[verifiedAt,setVerifiedAt]=useState(''),pending=useRef<AbortController|null>(null)
 useEffect(()=>()=>{pending.current?.abort();pending.current=null},[])
 function cancel(){pending.current?.abort();pending.current=null;setBusy(false);setOptions(null);setMessage('응답 대기를 취소했습니다. 현재 견적은 유지됩니다.')}
 async function request(slot:BuildSlot,option?:string){
  if(pending.current)return
  setActiveSlot(slot)
  const controller=new AbortController();pending.current=controller;setBusy(true);setMessage('전체 견적 및 상품 원본을 확인 중입니다.');if(!option)setOptions(null)
  try{
   const token=await user.getIdToken();if(controller.signal.aborted)return
   const response=await fetch('/api/recommendation/v2/system',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify(option?{action:'replace-apply',ticket,option}:{action:'replace-list',ticket,slot}),cache:'no-store',signal:controller.signal})
   const value=parseReplacementResponse(await response.json(),plan,current,slot)
   if(pending.current!==controller||controller.signal.aborted)return
   if(!value||response.ok===(value.kind==='error'))throw Error('invalid response')
   if(value.kind==='error'){setMessage(value.message);setOptions(null);return}
   if(option&&value.kind==='replacement-applied'){setCurrent(value.result);setTicket(value.ticket);setModified(true);setVerifiedAt(value.verifiedAt);setOptions(null);setMessage('선택한 부품만 변경했습니다. 전체 견적을 다시 확인했습니다.');return}
   if(!option&&value.kind==='replacement-options'){setOptions(value);setMessage(value.options.length?'교체 후보를 확인하고 직접 선택하세요. 승인 전 현재 견적은 변경되지 않습니다.':'현재 잠금 부품·예산·성능 보존·규격 조건을 충족하는 단일 교체 후보가 없습니다. 전체 시장의 조립 불가 판정은 아닙니다.');return}
   throw Error('unexpected action')
  }catch{if(pending.current===controller&&!controller.signal.aborted){setOptions(null);setMessage('교체 응답을 확인하지 못했습니다. 현재 견적은 유지됩니다.')}}finally{if(pending.current===controller){pending.current=null;setBusy(false)}}
 }
 const content=<div className="border-t border-slate-200 pt-3 space-y-3">
  <p role="status" className="text-sm text-slate-700">{message}</p>
  {busy&&<button type="button" onClick={cancel} className="underline text-violet-800">응답 대기 취소</button>}
  {options?.options.map(o=>{
   const row=o.result.build.parts.find(p=>p.slot===options.slot)!,delta=compareSystemResults(current,o.result)
   return <article key={o.ticket} className="rounded-lg border border-slate-200 bg-slate-50 text-slate-900 p-4 space-y-2">
    <h3 className="font-bold">{SLOT_LABELS[options.slot]} · {row.name}</h3>
    <p>{money(row.unitPrice)} × {row.quantity}개 = {money(row.price)}</p>
    <p>변경 후 전체 {money(o.result.build.total)} ({delta.priceDelta>0?'+':''}{money(delta.priceDelta)}) · 남은 예산 {money(o.result.build.remaining)}</p>
    <p>RAM {o.result.ram.totalCapacityGb}GB / {o.result.ram.totalModules}모듈 · SSD {o.result.ssd.capacityGb}GB</p>
    {delta.benchmarks.filter(({from,to})=>from.slot===options.slot||from.score!==to.score).map(({from,to})=><p key={from.slot} className="text-sm">{SLOT_LABELS[from.slot]}: {from.score} → {to.score} {to.unit} (동일 시리즈, 실측 게임 성능 아님)</p>)}
    <details><summary>변경 후 전체 검증 및 미확인</summary><SystemBuildDetails value={o.result} title="교체 후보"/></details>
    <button type="button" disabled={busy} className="rounded bg-violet-700 text-white px-3 py-2 disabled:opacity-50" onClick={()=>request(options.slot,o.ticket)}>이 부품으로 교체 승인</button>
   </article>
  })}
 </div>
 return <div className="space-y-4">
  <section className="rounded-2xl border border-slate-700 bg-slate-800 text-slate-100 p-4 space-y-2">
   <p className="text-sm">부품 교체는 한 번에 한 종류만 가능합니다. 다른 부품, 기존 예산 및 성능 보존 조건은 유지되며, 반드시 성능 개선을 의미하지는 않습니다.</p>
   <p className="text-xs text-slate-300">교체 후보 조회와 승인 시 실제 상품을 확인합니다. A′/B 전환 또는 새로고침 시 수정안은 초기화됩니다.</p>
   {modified&&<><p className="font-semibold">사용자 수정 견적 · 최종 재검증 {new Date(verifiedAt).toLocaleString('ko-KR')}</p><button type="button" disabled={busy} className="underline" onClick={()=>{setCurrent(original);setTicket(initialTicket);setOptions(null);setModified(false);setActiveSlot(null);setMessage('')}}>초기 견적으로 돌아가기</button></>}
  </section>
  <SystemQuoteAction value={current} uid={user.uid} verifiedAt={modified?verifiedAt:originalVerifiedAt} disabled={busy}/>
  <SystemBuildDetails value={current} title={modified?'사용자 수정 견적':title} replacement={{slot:activeSlot,busy,onSelect:slot=>void request(slot),content}}/>
 </div>
}
