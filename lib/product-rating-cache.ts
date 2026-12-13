/** Derived per-part ratings only. No user IDs/emails/comments or raw rating docs are persisted. */
type Scores=Record<string,number>
let generation=0
let saved:{uid:string;expires:number;scores:Scores}|null=null
let pending:{uid:string;promise:Promise<Scores>}|null=null
export function invalidateProductRatingScores(){generation++;saved=null;pending=null}
export async function readProductRatingScores(uid:string,load:()=>Promise<Scores>):Promise<Scores>{
 if(!uid)throw Error('login required')
 if(saved?.uid===uid&&Date.now()<saved.expires)return {...saved.scores}
 if(pending?.uid===uid)return {...await pending.promise}
 const current=generation
 const promise=Promise.resolve().then(load).then(scores=>{if(current!==generation)throw Error('ratings changed');saved={uid,expires:Date.now()+300_000,scores:{...scores}};return scores})
 pending={uid,promise};try{return {...await promise}}finally{if(pending?.promise===promise)pending=null}
}
