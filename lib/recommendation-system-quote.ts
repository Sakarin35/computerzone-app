/** E7: private browser handoff of selected listing rows, never benchmark data or verification authority. */
import {BUILD_SLOTS,type BuildSlot} from './component-categories'
import {validDocumentId} from './recommendation-v2-catalog'
import type {SystemResult} from './recommendation-system-client-contract'
export type SystemQuoteItem={id:string;category:BuildSlot;name:string;quantity:number;price:number;image:string;specs:string}
export type QuoteAnalysisContext={purpose:string;workload:string;ramMin:number;ssdMin:number}
export function parseQuoteAnalysisContext(value:unknown):QuoteAnalysisContext|null{
 if(!value||typeof value!=='object')return null
 const x=value as QuoteAnalysisContext
 if(typeof x.purpose!=='string'||!x.purpose.trim()||x.purpose.length>100||typeof x.workload!=='string'||x.workload.length>100||!Number.isSafeInteger(x.ramMin)||x.ramMin<0||x.ramMin>4096||!Number.isSafeInteger(x.ssdMin)||x.ssdMin<0||x.ssdMin>100000)return null
 return {purpose:x.purpose,workload:x.workload,ramMin:x.ramMin,ssdMin:x.ssdMin}
}
export type SystemQuoteSnapshot={version:1;verifiedAt:string;maxBudget:number;totalPrice:number;graphics:'integrated'|'discrete';items:SystemQuoteItem[];purchaseReady:false;analysisContext?:QuoteAnalysisContext}
const int=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>0
export function parseSystemQuoteSnapshot(raw:unknown):SystemQuoteSnapshot|null{
 if(!raw||typeof raw!=='object')return null
 const x=raw as SystemQuoteSnapshot
 if(x.version!==1||x.purchaseReady!==false||typeof x.verifiedAt!=='string'||!Number.isFinite(Date.parse(x.verifiedAt))||!int(x.maxBudget)||!int(x.totalPrice)||x.totalPrice>x.maxBudget||!['discrete','integrated'].includes(x.graphics)||!Array.isArray(x.items))return null
 const required=BUILD_SLOTS.filter(s=>x.graphics==='discrete'||s!=='vga')
 if(x.items.length!==required.length||!required.every(s=>x.items.filter(i=>i&&i.category===s).length===1)||!x.items.every(i=>validDocumentId(i.id)&&typeof i.name==='string'&&i.name.trim()&&int(i.price)&&int(i.quantity)&&(i.category==='memory'?[1,2,4].includes(i.quantity):i.quantity===1))||x.items.reduce((sum,i)=>sum+i.price*i.quantity,0)!==x.totalPrice)return null
 const context=parseQuoteAnalysisContext(x.analysisContext)
 // Whitelist projection: no extra fields, user data, benchmark scores, tickets or raw evidence.
 return {version:1,verifiedAt:x.verifiedAt,maxBudget:x.maxBudget,totalPrice:x.totalPrice,graphics:x.graphics,purchaseReady:false,...(context?{analysisContext:context}:{}),items:x.items.map(i=>({id:i.id,category:i.category,name:i.name,quantity:i.quantity,price:i.price,image:'/placeholder.svg',specs:''}))}
}
export function makeSystemQuoteSnapshot(value:SystemResult,verifiedAt:string):SystemQuoteSnapshot{
 const b=value.build
 if(b.parts.some(p=>p.price!==p.unitPrice*p.quantity)||b.parts.find(p=>p.slot==='memory')?.quantity!==value.ram.quantity)throw Error('invalid quantity')
 const snapshot=parseSystemQuoteSnapshot({version:1,verifiedAt,maxBudget:b.maxBudget,totalPrice:b.total,graphics:b.graphics,purchaseReady:false,analysisContext:{purpose:b.plan.labels.purpose,workload:b.plan.labels.workload??"",ramMin:b.plan.policy.minRamGB,ssdMin:b.plan.policy.minSsdGB},items:b.parts.map(p=>({id:p.listingId,category:p.slot,name:p.name,price:p.unitPrice,quantity:p.quantity}))})
 if(!snapshot)throw Error('invalid quote snapshot');return snapshot
}
export const SYSTEM_QUOTE_TTL_MS=60*60*1000
export const validQuoteNonce=(nonce:unknown):nonce is string=>typeof nonce==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(nonce)
export const systemQuoteKey=(uid:string,nonce:string)=>`cz-system-quote-v1:${uid}:${nonce}`
export function readSystemQuoteHandoff(raw:string|null,uid:string,now=Date.now()){
 try{if(!raw||!uid)return null;const v=JSON.parse(raw);if(v.uid!==uid||!Number.isFinite(v.timestamp)||v.timestamp>now||now-v.timestamp>SYSTEM_QUOTE_TTL_MS)return null;return parseSystemQuoteSnapshot(v.snapshot)}catch{return null}
}
