/** Validate untrusted HTTP response before rendering. No authority to save or purchase. */
import {BUILD_SLOTS} from './component-categories'
import {BUDGET_GROUPS,SLOT_GROUP} from './recommendation-budget'
import {parseRecommendationPlan,encodeRecommendationPlan,type RecommendationPlan} from './recommendation-plan'
import type {V2Response,HandoffResponse,ReplacementResponse} from './recommendation-v2-service'
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const str=(v:unknown):v is string=>typeof v==='string'
const list=(v:unknown):v is string[]=>Array.isArray(v)&&v.every(str)
const won=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0
const numberOrNull=(v:unknown)=>v===null||typeof v==='number'&&Number.isFinite(v)&&v>=0
export const isHandoffTicket=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)
const status=(v:unknown)=>v==='pass'||v==='unverified'
function build(v:unknown,p:RecommendationPlan){
 if(!obj(v)||v.purchaseReady!==false||v.maxBudget!==p.maxBudget||!won(v.total)||!won(v.remaining)||v.total+v.remaining!==p.maxBudget||!won(v.platformCost)||!status(v.physicalStatus)||!['discrete','integrated'].includes(String(v.graphics))||!Array.isArray(v.parts)||!Array.isArray(v.groups)||!Array.isArray(v.checks)||!list(v.extraUnverified)||!list(v.unknownCheckIds))return false
 const required=BUILD_SLOTS.filter(s=>v.graphics==='discrete'||s!=='vga')
 const parts=v.parts
 if(parts.length!==required.length||!required.every(s=>parts.filter(x=>obj(x)&&x.slot===s&&str(x.name)&&str(x.label)&&won(x.price)&&x.price>0).length===1)||parts.reduce((n,x)=>n+x.price,0)!==v.total)return false
 if(v.graphics==='integrated'&&(p.graphicsMode==='discrete'||p.gpuBrand!=='any'))return false
 if(v.groups.length!==BUDGET_GROUPS.length||!BUDGET_GROUPS.every(g=>{
  const rows=v.groups as unknown[];const found=rows.filter(x=>obj(x)&&x.key===g);if(found.length!==1||!obj(found[0]))return false
  const row=found[0],used=(v.parts as {slot:keyof typeof SLOT_GROUP;price:number}[]).filter(x=>SLOT_GROUP[x.slot]===g).reduce((n,x)=>n+x.price,0)
  const limit=p.allocation.mode==='custom'?p.allocation.limits[g]:null
  return str(row.label)&&row.used===used&&row.limit===limit&&(limit===null||used<=limit)
 }))return false
 if(!v.checks.every(x=>obj(x)&&str(x.id)&&status(x.status)&&str(x.detail)))return false
 const power=v.power,cooling=v.cooling
 return obj(power)&&numberOrNull(power.estimated)&&numberOrNull(power.recommended)&&numberOrNull(power.selected)&&(power.grade===null||str(power.grade))&&list(power.issues)&&obj(cooling)&&str(cooling.reason)&&numberOrNull(cooling.ratedW)&&numberOrNull(cooling.cpuReferenceW)
}
export function parseV2ClientResponse(raw:unknown,plan:RecommendationPlan):V2Response|null{
 if(!obj(raw))return null
 if(raw.kind==='error')return str(raw.code)&&str(raw.message)?raw as V2Response:null
 const m=raw.meta
 if(!obj(m)||m.version!=='step5i-service-v1'||!str(m.datasetVersion)||!won(m.providerCalls)||m.providerCalls>1||!won(m.searchNodes)||!won(m.catalogCount))return null
 if(raw.kind==='empty')return str(raw.status)&&str(raw.message)?raw as V2Response:null
 if(raw.kind!=='selected'&&raw.kind!=='proposal')return null
 if(raw.ticket!==undefined&&!isHandoffTicket(raw.ticket))return null
 const c=raw.canonical,v=raw.view
 if(!obj(c)||!obj(v)||v.fixture!==false||c.purchaseReady!==false||!won(c.matched)||c.matched!==c.expected||!status(c.status)||!str(c.verifiedAt)||!Number.isFinite(Date.parse(c.verifiedAt))||!obj(v.build)||!Array.isArray(v.build.parts)||c.expected!==v.build.parts.length)return null
 if(raw.kind==='selected'){
  if(v.kind!=='selected'||!build(v.build,plan)||!['deterministic','ai-selected'].includes(String(v.method))||!list(v.reasons)||!list(v.limitations)||!str(v.datasetVersion)||typeof v.exhaustive!=='boolean'||!Array.isArray(v.componentReasons)||!v.componentReasons.every(r=>obj(r)&&str(r.slot)&&str(r.name)&&str(r.label)&&str(r.reason)&&r.benchmark===null))return null
  return raw as V2Response
 }
 const parsed=parseRecommendationPlan(v.proposedPlan)
 if(parsed.ok===false)return null
 const p=parsed.value
 // Only same-total redistribution is exposed in this release. Original plan remains unchanged.
 if(v.kind!=='proposal'||v.requiresUserApproval!==true||v.minimumIncreaseProven!==false||v.originalBudget!==plan.maxBudget||v.proposedBudget!==plan.maxBudget||v.additionalBudget!==0||plan.allocation.mode!=='custom'||p.allocation.mode!=='custom'||encodeRecommendationPlan({...p,allocation:plan.allocation})!==encodeRecommendationPlan(plan)||!build(v.build,p)||!Array.isArray(v.groupChanges)||v.groupChanges.length!==5)return null
 const original=plan.allocation.limits,proposed=p.allocation.limits
 const changes=v.groupChanges
 if(!BUDGET_GROUPS.every(g=>changes.filter(x=>obj(x)&&x.group===g&&str(x.label)&&x.from===original[g]&&x.to===proposed[g]).length===1))return null
 return raw as V2Response
}

/** A handoff is a display-only server response, never a browser write authorization. */
export function parseHandoffResponse(raw:unknown,stage:'approved'|'quote'|'replaced',expectedOriginal?:RecommendationPlan,expectedEffective?:RecommendationPlan):HandoffResponse|null{
 if(!obj(raw)||raw.kind!=='handoff'||raw.stage!==stage||raw.fixture!==false||!isHandoffTicket(raw.ticket))return null
 const a=parseRecommendationPlan(raw.originalPlan),b=parseRecommendationPlan(raw.effectivePlan)
 if(a.ok===false||b.ok===false)return null
 const original=a.value,effective=b.value
 const equal=(x:RecommendationPlan,y:RecommendationPlan)=>encodeRecommendationPlan(x)===encodeRecommendationPlan(y)
 if(expectedOriginal&&!equal(original,expectedOriginal)||expectedEffective&&!equal(effective,expectedEffective))return null
 const same=equal(original,effective)
 if(!same&&(original.allocation.mode!=='custom'||effective.allocation.mode!=='custom'||!equal(original,{...effective,allocation:original.allocation})))return null
 if(stage==='approved'&&same)return null
 if(!build(raw.build,effective))return null
 const c=raw.canonical,v=raw.build
 if(!obj(c)||!obj(v)||!Array.isArray(v.parts)||c.purchaseReady!==false||!status(c.status)||c.matched!==v.parts.length||c.expected!==v.parts.length||!str(c.verifiedAt)||!Number.isFinite(Date.parse(c.verifiedAt)))return null
 return raw as HandoffResponse
}

/** Replacement options are display-only; selection is authorized only by the server. */
export function parseReplacementResponse(raw:unknown,current:HandoffResponse,slot:string):ReplacementResponse|null{
 if(!obj(raw)||raw.kind!=='replacements'||raw.fixture!==false||raw.ticket!==current.ticket||raw.slot!==slot||!current.build.parts.some(p=>p.slot===slot)||!won(raw.cap)||!won(raw.scanned)||raw.scanned>12000||!won(raw.checked)||raw.checked>raw.scanned||typeof raw.exhaustive!=='boolean'||!Array.isArray(raw.options)||raw.options.length>5)return null
 const old=current.build.parts.find(p=>p.slot===slot)!,group=SLOT_GROUP[old.slot],used=current.build.groups.find(g=>g.key===group)!
 const cap=Math.min(current.build.remaining+old.price,used.limit===null?current.build.remaining+old.price:used.limit-used.used+old.price)
 if(raw.cap!==cap)return null
 const ids=new Set<string>()
 for(const option of raw.options){
  if(!obj(option)||!isHandoffTicket(option.choice)||ids.has(option.choice)||!build(option.build,current.effectivePlan))return null
  ids.add(option.choice);const candidate=option.build as HandoffResponse['build']
  if(candidate.graphics!==current.build.graphics||candidate.parts.find(p=>p.slot===slot)!.price>raw.cap)return null
  for(const p of current.build.parts){if(p.slot===slot)continue;const next=candidate.parts.find(x=>x.slot===p.slot);if(!next||next.name!==p.name||next.price!==p.price)return null}
 }
 return raw as ReplacementResponse
}

// Reuse the existing read-only budget, required-slot and physical-check contract.
export {build as validateV2Build}
