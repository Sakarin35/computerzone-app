/** Browser access to the common server cache. Never fall back to Firestore after endpoint failure. */
import {auth} from './firebase'
import {checkedSharedCatalog,displayByCategory} from './shared-product-catalog'
import {cacheMonitor} from './cache-monitor'
import {performanceTracker} from './performance-tracker'
import type {FirebaseComponentData} from './fetch-components'
let memory:{uid:string;expires:number;data:Record<string,FirebaseComponentData[]>}|null=null
let generation=0
export function clearSharedBrowserProducts(){memory=null;generation++;flight=null}
let flight:{uid:string;promise:Promise<Record<string,FirebaseComponentData[]>>}|null=null
export async function readSharedProducts():Promise<Record<string,FirebaseComponentData[]>>{
 const start=cacheMonitor.startRequest(),track=performanceTracker.startTracking('sharedProductCatalog')
 let level:1|2|3|null=null
 try{return await loadSharedProducts(source=>{level=source})}finally{if(level!==null)cacheMonitor.recordHit(level);cacheMonitor.endRequest(start);try{cacheMonitor.saveStats()}catch{};performanceTracker.endTracking(track,level,level!==null)}
}
async function loadSharedProducts(onSource:(level:1|2|3)=>void):Promise<Record<string,FirebaseComponentData[]>>{
 await auth.authStateReady()
 const user=auth.currentUser;if(!user){memory=null;throw Error('로그인 후 부품 정보를 조회해 주세요.')}
 const uid=user.uid
 if(memory?.uid===uid&&Date.now()<memory.expires){onSource(1);return structuredClone(memory.data)}
 if(flight?.uid===uid){const data=await flight.promise;if(auth.currentUser?.uid!==uid)throw Error('계정 변경');onSource(1);return structuredClone(data)}
 const current=generation
 const promise=(async()=>{
  const token=await user.getIdToken();const response=await fetch('/api/product-catalog',{headers:{Authorization:`Bearer ${token}`},cache:'no-store'})
  const raw=await response.json();if(!response.ok)throw Error(typeof raw?.message==='string'?raw.message:'공통 상품 조회 실패')
  if(auth.currentUser?.uid!==uid||generation!==current)throw Error('계정 또는 캐시 변경')
  if(!Number.isSafeInteger(raw.capturedAt)||!Number.isSafeInteger(raw.expiresAt)||raw.expiresAt<=raw.capturedAt)throw Error('잘못된 캐시 메타데이터')
  console.info('[shared catalog client]',raw.source,'capturedAt',new Date(raw.capturedAt).toISOString())
  const data=displayByCategory(checkedSharedCatalog(raw.catalog))
  onSource(raw.source==='firestore'?3:raw.source==='disk'?2:1)
  memory={uid,expires:Math.min(Date.now()+30_000,raw.expiresAt),data};return data
 })()
 flight={uid,promise}
 try{return structuredClone(await promise)}finally{if(flight?.promise===promise)flight=null}
}
