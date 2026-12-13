/** Share only an ongoing request with an identical key. No result cache. */
export function createRequestFlight<T>() {
 const pending=new Map<string,Promise<T>>()
 return {
  get(key:string){return pending.get(key)},
  run(key:string,start:()=>Promise<T>):Promise<T>{
   const existing=pending.get(key);if(existing)return existing
   const promise=Promise.resolve().then(start)
   pending.set(key,promise)
   const release=()=>{if(pending.get(key)===promise)pending.delete(key)}
   void promise.then(release,release)
   return promise
  }
 }
}
