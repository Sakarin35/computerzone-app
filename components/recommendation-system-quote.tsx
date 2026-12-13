'use client'
import {useState} from 'react'
import {useRouter} from 'next/navigation'
import {auth} from '@/lib/firebase'
import type {SystemResult} from '@/lib/recommendation-system-client-contract'
import {makeSystemQuoteSnapshot,systemQuoteKey,readSystemQuoteHandoff} from '@/lib/recommendation-system-quote'
export function SystemQuoteAction({value,uid,verifiedAt,disabled=false}:{value:SystemResult;uid:string;verifiedAt:string;disabled?:boolean}){
 const router=useRouter(),[error,setError]=useState('')
 function open(){try{if(auth.currentUser?.uid!==uid)throw Error('auth changed');const snapshot=makeSystemQuoteSnapshot(value,verifiedAt),nonce=crypto.randomUUID();const prefix=systemQuoteKey(uid,'');const previous=Object.keys(sessionStorage).filter(k=>k.startsWith(prefix));for(const k of previous)if(!readSystemQuoteHandoff(sessionStorage.getItem(k),uid))sessionStorage.removeItem(k);const live=previous.filter(k=>sessionStorage.getItem(k)!==null);for(const k of live.slice(0,Math.max(0,live.length-9)))sessionStorage.removeItem(k);sessionStorage.setItem(systemQuoteKey(uid,nonce),JSON.stringify({uid,timestamp:Date.now(),snapshot}));router.push(`/quote?source=system&handoff=${nonce}`)}catch{setError('견적서를 전달하지 못했습니다. 로그인 상태와 브라우저 저장 공간을 확인해 주세요.')}}
 return <section className="rounded-xl border border-slate-700 bg-slate-800 p-4 space-y-2"><button type="button" disabled={disabled} onClick={open} className="rounded-lg bg-violet-700 px-4 py-2 text-white disabled:opacity-50">견적서로 이동 (저장·공유·출력)</button><p className="text-sm text-slate-300">현재 선택한 견적의 상품명·단가·수량을 전달합니다. 저장은 견적서에서 직접 실행하세요. 벤치마크 및 AI 입력 원문은 전달하지 않습니다.</p>{error&&<p role="alert" className="text-amber-300">{error}</p>}</section>
}
