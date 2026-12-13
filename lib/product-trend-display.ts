/** Legacy stored score display only; no AI call, no inference from absence. */
export function storedTrendScore(score:unknown):number|null{
 return typeof score==='number'&&Number.isFinite(score)&&score>0&&score<=100?score:null
}
export function compareStoredTrend(a:{id:string;price:number;ai_trend_score?:number},b:{id:string;price:number;ai_trend_score?:number}){
 const x=storedTrendScore(a.ai_trend_score),y=storedTrendScore(b.ai_trend_score)
 if(x!==null&&y===null)return -1
 if(x===null&&y!==null)return 1
 return (y??0)-(x??0)||a.price-b.price||a.id.localeCompare(b.id)
}
