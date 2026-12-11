/** Opt-in process-local catalog cache. Never caches authorization or selected-product rechecks. */
import {BUILD_SLOTS} from './component-categories'
import {checkedSnapshot,type CatalogSnapshot} from './recommendation-v2-catalog'
export const CATALOG_CACHE_TTL_MS=60_000
export function createCatalogSnapshotCache({ttlMs=CATALOG_CACHE_TTL_MS,now=Date.now}:{ttlMs?:number;now?:()=>number}={}){
 if(!Number.isSafeInteger(ttlMs)||ttlMs<1||ttlMs>300_000)throw Error('invalid catalog cache TTL')
 let stored:{key:string;snapshot:CatalogSnapshot;expires:number}|null=null
 let flight:{key:string;promise:Promise<CatalogSnapshot>}|null=null
 let generation=0
 function invalidate(key:string){if(stored?.key===key)stored=null;if(flight?.key===key){flight=null;generation++}}
 async function read(key:string,load:()=>Promise<CatalogSnapshot>):Promise<CatalogSnapshot>{
  if(!key)throw Error('missing cache scope')
  if(stored?.key===key&&now()<stored.expires)return structuredClone(stored.snapshot)
  if(flight?.key===key)return structuredClone(await flight.promise)
  // Single scope and single in-flight refresh. Never mix credentials/projects.
  if(flight)throw Error('catalog cache scope busy')
  stored=null;const current=++generation
  const promise=Promise.resolve().then(load).then(raw=>{
   const snapshot=checkedSnapshot(raw);if(BUILD_SLOTS.some(s=>!snapshot[s].length))throw Error('empty catalog category')
   if(generation===current)stored={key,snapshot,expires:now()+ttlMs}
   return snapshot
  }).finally(()=>{if(generation===current)flight=null})
  flight={key,promise};return structuredClone(await promise)
 }
 return {read,invalidate}
}
