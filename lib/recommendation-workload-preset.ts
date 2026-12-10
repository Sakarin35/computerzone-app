/** Step 5-E-1/2. Versioned, provisional policy, not measured performance or fixed product models. */
import { getWorkloadPolicy, type Purpose, type Workload } from './workload-policy'
export const PRESET_POLICY_VERSION = 'step5e-policy-v1' as const
export type MainGroup = 'cpu'|'gpu'|'ram'|'ssd'
export type Importance = Readonly<Record<MainGroup,number>>
export const BUDGET_TIER_UPPER = [800000,1000000,1500000,2000000,2500000,3000000] as const
// CPU share of the shared CPU+GPU pool: search seed only, never an individual cap.
// Seven tiers: <=80/100/150/200/250/300만원, >300만원. No extrapolation beyond last band.
type Seed = readonly [number,number,number,number,number,number,number]
type Row = {importance:Importance; order:readonly MainGroup[]; ramGB:number; ssdGB:number; cpuShare:Seed}
const row = (scores:readonly [number,number,number,number],order:readonly MainGroup[],ramGB:number,ssdGB:number,cpuShare:Seed):Row => ({importance:{cpu:scores[0],gpu:scores[1],ram:scores[2],ssd:scores[3]},order,ramGB,ssdGB,cpuShare})
const rows:Record<Workload,Row> = {
 'basic-office':row([4,0,3,3],['cpu','ram','ssd','gpu'],8,500,[70,70,70,70,70,70,70]),
 multitasking:row([4,0,5,3],['ram','cpu','ssd','gpu'],16,500,[70,70,70,70,70,70,70]),
 'advanced-office':row([5,0,4,3],['cpu','ram','ssd','gpu'],16,500,[75,75,75,75,75,75,75]),
 fhd:row([4,4,3,2],['gpu','cpu','ram','ssd'],16,1000,[50,48,45,45,45,45,45]),
 competitive:row([5,4,3,2],['cpu','gpu','ram','ssd'],16,1000,[55,55,55,55,55,55,55]),
 qhd:row([4,5,3,2],['gpu','cpu','ram','ssd'],16,1000,[40,38,35,35,32,30,30]),
 '4k':row([4,5,3,2],['gpu','cpu','ram','ssd'],16,1000,[40,35,32,30,28,25,25]),
 'photo-design':row([5,2,4,3],['cpu','ram','ssd','gpu'],16,1000,[70,70,70,70,70,70,70]),
 'fhd-editing':row([4,3,4,3],['cpu','ram','gpu','ssd'],16,1000,[55,55,55,55,55,55,55]),
 '4k-editing':row([4,4,5,4],['ram','cpu','gpu','ssd'],32,1000,[50,50,50,50,50,50,50]),
 modeling:row([5,4,4,2],['cpu','gpu','ram','ssd'],16,1000,[55,55,55,55,55,55,55]),
 'gpu-rendering':row([3,5,4,2],['gpu','ram','cpu','ssd'],16,1000,[35,30,28,25,25,25,25]),
 'cpu-rendering':row([5,2,4,2],['cpu','ram','gpu','ssd'],32,1000,[75,75,75,75,75,75,75]),
 'complex-scene':row([3,5,5,3],['ram','gpu','cpu','ssd'],32,1000,[35,35,35,35,35,35,35]),
}
/** Tier key is stable across price refreshes. Values are provisional search seeds;
 * some workloads intentionally retain the same seed across tiers. */
export function budgetTier(maxBudget:number):number {
 if(!Number.isSafeInteger(maxBudget)||maxBudget<=0) throw Error('invalid budget')
 const idx=BUDGET_TIER_UPPER.findIndex(n=>maxBudget<=n)
 return idx<0?BUDGET_TIER_UPPER.length:idx
}
export function getRecommendationPreset(purpose:Purpose,workload:Workload,maxBudget:number){
 const original=getWorkloadPolicy(purpose,workload)
 if(!original||!Object.prototype.hasOwnProperty.call(rows,workload)) throw Error('invalid workload')
 const p=rows[workload],tier=budgetTier(maxBudget)
 return {version:PRESET_POLICY_VERSION,tier,upperWon:BUDGET_TIER_UPPER[tier]??null,purpose,workload,importance:{...p.importance},searchOrder:[...p.order],baselineRamGB:p.ramGB,baselineSsdGB:p.ssdGB,cpuPoolSeedPercent:p.cpuShare[tier],graphicsPreference:original.graphicsPreference,guidance:original.guidance}
}
