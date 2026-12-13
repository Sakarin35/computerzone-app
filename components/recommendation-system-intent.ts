/** One explicit survey submission authorizes one client-side recommendation request.
 * Memory only: no auto-read on reload, copied URL, or history navigation. */
export function createSystemRequestIntent(now:()=>number=Date.now){
 let pending:{key:string;expires:number}|null=null
 return {
  arm(key:string){pending={key,expires:now()+120000}},
  take(key:string){
   if(!pending)return false
   if(pending.expires<=now()){pending=null;return false}
   if(pending.key!==key)return false
   pending=null;return true
  },
 }
}
export const systemRequestIntent=createSystemRequestIntent()
