/** Node-only persistent product cache. Auth must be checked by the caller before every access. */
import {mkdir,readFile,writeFile,rename,unlink,stat} from 'node:fs/promises'
import {createHash,randomUUID} from 'node:crypto'
import path from 'node:path'
import {checkedSharedCatalog,type SharedProductCatalog} from './shared-product-catalog'
import {catalogFailureDetails} from './recommendation-v2-catalog'
export const SHARED_CACHE_TTL_MS=6*60*60*1000
const MAX_BYTES=128*1024*1024
const digest=(s:string)=>createHash('sha256').update(s).digest('hex')
type Entry={scope:string;capturedAt:number;expiresAt:number;catalog:SharedProductCatalog}
type ReadResult={entry:Entry;source:'memory'|'disk'|'firestore'|'joined'}
export function createSharedProductCache(directory:string,now=Date.now){
 const invalidating=new Map<string,Promise<void>>(),mutating=new Set<string>()
 const memory=new Map<string,Entry>(),flights=new Map<string,Promise<ReadResult>>(),epochs=new Map<string,number>(),blocked=new Map<string,number>()
 const file=(key:string)=>path.join(directory,digest(key)+'.json')
 const fresh=(e:Entry,key:string)=>e.scope===key&&Number.isSafeInteger(e.capturedAt)&&e.capturedAt<=now()&&e.expiresAt===e.capturedAt+SHARED_CACHE_TTL_MS&&now()<e.expiresAt
 async function disk(key:string):Promise<Entry|null>{try{const f=file(key);if((await stat(f)).size>MAX_BYTES)return null;const envelope=JSON.parse(await readFile(f,'utf8'));if(typeof envelope.payload!=='string'||digest(envelope.payload)!==envelope.sha256)return null;const e=JSON.parse(envelope.payload) as Entry;if(!fresh(e,key))return null;return {...e,catalog:checkedSharedCatalog(e.catalog)}}catch{return null}}
 async function save(key:string,e:Entry){const payload=JSON.stringify(e),body=JSON.stringify({sha256:digest(payload),payload});if(Buffer.byteLength(body)>MAX_BYTES)throw Error('catalog cache too large');await mkdir(directory,{recursive:true,mode:0o700});const tmp=file(key)+'.'+randomUUID()+'.tmp';try{await writeFile(tmp,body,{flag:'wx',mode:0o600});await rename(tmp,file(key))}finally{await unlink(tmp).catch(()=>{})}}
 async function invalidate(key:string){
  const existing=invalidating.get(key);if(existing)return existing
  epochs.set(key,(epochs.get(key)||0)+1);memory.delete(key)
  const task=(async()=>{const pending=flights.get(key);if(pending)await pending.catch(()=>{});memory.delete(key);await unlink(file(key)).catch(e=>{if(e.code!=='ENOENT')throw e})})()
  invalidating.set(key,task);try{await task}finally{if(invalidating.get(key)===task)invalidating.delete(key)}
 }
 async function duringMutation<T>(key:string,run:()=>Promise<T>):Promise<T>{
  if(mutating.has(key))throw Error('catalog update in progress')
  mutating.add(key);try{await invalidate(key);return await run()}finally{try{await invalidate(key)}finally{mutating.delete(key)}}
 }
 function assertLiveAvailable(key:string){if(mutating.has(key))throw Error('catalog update in progress');if(now()<(blocked.get(key)||0))throw Object.assign(Error('Quota exceeded; retry later'),{code:8})}
 function recordLiveFailure(key:string,e:unknown){if(catalogFailureDetails(e).reason==='quota-or-resource-exhausted')blocked.set(key,now()+5*60_000)}
 async function read(key:string,load:()=>Promise<SharedProductCatalog>):Promise<ReadResult>{
  if(!key)throw Error('missing catalog scope')
  if(mutating.has(key))throw Error('catalog update in progress')
  const invalidation=invalidating.get(key);if(invalidation){await invalidation;return read(key,load)}
  const hit=memory.get(key);if(hit&&fresh(hit,key))return {entry:structuredClone(hit),source:'memory'}
  const pending=flights.get(key);if(pending)return {entry:structuredClone((await pending).entry),source:'joined'}
  const epoch=epochs.get(key)||0
  const promise=(async():Promise<ReadResult>=>{
   const cached=await disk(key)
   if(cached){if((epochs.get(key)||0)!==epoch)throw Error('catalog invalidated');memory.set(key,cached);return {entry:cached,source:'disk'}}
   assertLiveAvailable(key)
   let catalog:SharedProductCatalog
   try{catalog=checkedSharedCatalog(await load())}catch(e){recordLiveFailure(key,e);throw e}
   const capturedAt=now(),entry={scope:key,capturedAt,expiresAt:capturedAt+SHARED_CACHE_TTL_MS,catalog}
   if((epochs.get(key)||0)!==epoch)throw Error('catalog invalidated')
   await save(key,entry)
   if((epochs.get(key)||0)!==epoch)throw Error('catalog invalidated')
   memory.set(key,entry);return {entry,source:'firestore'}
  })()
  flights.set(key,promise)
  try{const r=await promise;return {entry:structuredClone(r.entry),source:r.source}}finally{if(flights.get(key)===promise)flights.delete(key)}
 }
 return {read,invalidate,duringMutation,assertLiveAvailable,recordLiveFailure}
}
// Outside public tree, git-ignored. One scope per project + explicit operator generation.
const registry=globalThis as typeof globalThis & {__czSharedProductCacheV1?:ReturnType<typeof createSharedProductCache>}
export function sharedProductCache(){return registry.__czSharedProductCacheV1??(registry.__czSharedProductCacheV1=createSharedProductCache(path.resolve(process.cwd(),'.computerzone-cache','products-v1')))}
export function sharedCatalogEnabled(){return process.env.NODE_ENV==='development'&&process.env.COMPUTERZONE_SHARED_CATALOG==='true'}
export function sharedCatalogScope(project:string){return JSON.stringify(['products-v1',project,process.env.COMPUTERZONE_CATALOG_GENERATION||'initial'])}
