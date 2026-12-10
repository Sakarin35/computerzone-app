/** Step 5-E-1: pure integer budget calculations. No DB or LLM. */
import { BUILD_SLOTS,type BuildSlot } from './component-categories'
export const BUDGET_GROUPS=['cpu','gpu','ram','ssd','others'] as const
export type BudgetGroup=typeof BUDGET_GROUPS[number]
export type GroupBudget=Record<BudgetGroup,number>
export type Allocation={mode:'balanced'}|{mode:'custom';limits:GroupBudget}
export const SLOT_GROUP:Record<BuildSlot,BudgetGroup>={cpu:'cpu',vga:'gpu',memory:'ram',ssd:'ssd',mb:'others',power:'others',case:'others',cooler:'others'}
const own=(o:object,k:string)=>Object.prototype.hasOwnProperty.call(o,k)
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
export const isWon=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0
export function sumWon(values:readonly number[]):number {
 if(values.some(v=>!isWon(v))) throw Error('invalid won value')
 const result=values.reduce((a,b)=>a+b,0)
 if(!Number.isSafeInteger(result)) throw Error('unsafe won total')
 return result
}
export function validateGroupBudget(input:unknown,total:number):GroupBudget|null {
 if(!isWon(total)||total===0||!obj(input)||Object.keys(input).length!==5||BUDGET_GROUPS.some(k=>!own(input,k)||!isWon(input[k]))) return null
 const result=Object.fromEntries(BUDGET_GROUPS.map(k=>[k,input[k]])) as GroupBudget
 try {return sumWon(Object.values(result))===total?result:null} catch {return null}
}
export function parseAllocation(input:unknown,total:number):Allocation|null {
 if(!obj(input)||!own(input,'mode'))return null
 if(input.mode==='balanced'&&Object.keys(input).length===1)return {mode:'balanced'}
 if(input.mode!=='custom'||Object.keys(input).length!==2||!own(input,'limits'))return null
 const limits=validateGroupBudget(input.limits,total)
 if(!limits||(['cpu','ram','ssd','others'] as const).some(k=>limits[k]===0))return null
 return {mode:'custom',limits}
}
/** Exact proportional redistribution using largest remainder and stable group order.
 * May produce zero for intermediate UI edits; submission validates separately. */
export function redistributeBudget(limits:GroupBudget,total:number,group:BudgetGroup,newWon:number):GroupBudget {
 if(!validateGroupBudget(limits,total)||!BUDGET_GROUPS.includes(group)||!isWon(newWon)||newWon>total) throw Error('invalid slider edit')
 const keys=BUDGET_GROUPS.filter(k=>k!==group), remainder=BigInt(total-newWon)
 const sum=sumWon(keys.map(k=>limits[k]))
 const divisor=BigInt(sum||keys.length)
 const entries=keys.map((k,i)=>{const numerator=remainder*BigInt(sum?limits[k]:1);return {k,i,n:Number(numerator/divisor),r:numerator%divisor}})
 let left=total-newWon-sumWon(entries.map(e=>e.n))
 const sorted=[...entries].sort((a,b)=>a.r===b.r?a.i-b.i:a.r>b.r?-1:1)
 for(let i=0;i<left;i++)sorted[i].n++
 return Object.fromEntries(BUDGET_GROUPS.map(k=>[k,k===group?newWon:entries.find(e=>e.k===k)!.n])) as GroupBudget
}
export function calculateBudgetUsage(parts:Partial<Record<BuildSlot,{price:number}>>,total:number,allocation:Allocation){
 if(!isWon(total)||total===0||!parseAllocation(allocation,total))throw Error('invalid allocation')
 if(Object.keys(parts).some(k=>!BUILD_SLOTS.includes(k as BuildSlot)))throw Error('unknown slot')
 const used:GroupBudget={cpu:0,gpu:0,ram:0,ssd:0,others:0}
 for(const slot of BUILD_SLOTS){const p=parts[slot];if(p){if(!isWon(p.price)||p.price===0)throw Error('invalid price');const group=SLOT_GROUP[slot];used[group]=sumWon([used[group],p.price])}}
 const spent=sumWon(Object.values(used)), remaining=total-spent
 const groups=allocation.mode==='custom'?BUDGET_GROUPS.map(group=>({group,limit:allocation.limits[group],used:used[group],remaining:allocation.limits[group]-used[group],overBy:Math.max(0,used[group]-allocation.limits[group])})):[]
 return {used,spent,remaining,overBy:Math.max(0,-remaining),groups,withinBudget:remaining>=0&&groups.every(g=>g.overBy===0)}
}
/** Pool seed after ALL support parts for a concrete CPU/GPU combination have been costed.
 * Never reserves a fixed 150/250k etc. No assertion that the seed itself is feasible. */
export function calculateCorePool(total:number,supportCost:number,cpuSharePercent:number,integrated:boolean){
 if(!isWon(total)||total===0||!isWon(supportCost)||!Number.isInteger(cpuSharePercent)||cpuSharePercent<0||cpuSharePercent>100)throw Error('invalid core pool')
 const available=Math.max(0,total-supportCost)
 const cpuSeed=integrated?available:Number(BigInt(available)*BigInt(cpuSharePercent)/BigInt(100))
 return {available,cpuSeed,gpuSeed:available-cpuSeed,supportCost,supportOverBy:Math.max(0,supportCost-total)}
}
