/** Server route only. Admin bypasses rules: explicitly gated, exact project and UID allowlist.
 * No service account embedded, no write methods exposed. Use dedicated read-only IAM credentials.
 * Deployment/permissions and live operation remain separate approval tasks. */
import {BUILD_SLOTS,DB_CATEGORY_BY_SLOT} from './component-categories'
import {catalogPart,readCompleteCatalog,readCompleteSlot,validDocumentId,canonicalEvidenceKey,type CatalogReader} from './recommendation-v2-catalog'
import {V2AccessError} from './recommendation-v2-service'
import {createCatalogSnapshotCache} from './recommendation-v2-catalog-cache'
import type {SurveyBuild} from './step5-survey-constraints'
const catalogCache=createCatalogSnapshotCache()
export async function openV2AdminReader(request:Request):Promise<CatalogReader>{
 if(process.env.COMPUTERZONE_V2_LIVE_READS!=='true')throw new V2AccessError('disabled')
 const projectId=process.env.COMPUTERZONE_V2_PROJECT_ID
 const allowed=(process.env.COMPUTERZONE_V2_ALLOWED_UIDS??'').split(',').map(x=>x.trim()).filter(Boolean)
 if(!projectId||projectId!==process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID||!allowed.length)throw new V2AccessError('disabled')
 const token=request.headers.get('authorization')?.match(/^Bearer ([^\s]+)$/i)?.[1]
 if(!token||token.length>8192)throw new V2AccessError('unauthenticated')
 const {getApps,initializeApp,applicationDefault}=await import('firebase-admin/app')
 const {getAuth}=await import('firebase-admin/auth')
 const {getFirestore,FieldPath}=await import('firebase-admin/firestore')
 const name='computerzone-v2-read-only',app=getApps().find(a=>a.name===name)??initializeApp({projectId,credential:applicationDefault()},name)
 if(app.options.projectId!==projectId)throw new V2AccessError('disabled')
 let uid:string
 try{uid=(await getAuth(app).verifyIdToken(token,true)).uid}catch{throw new V2AccessError('unauthenticated')}
 if(!allowed.includes(uid))throw new V2AccessError('forbidden')
 const db=getFirestore(app),items=(category:string)=>db.collection('crawled_components').doc(category).collection('items')
 const loadCatalog=()=>db.runTransaction(tx=>readCompleteCatalog(async(category,afterId,size)=>{
   const ordered=items(category).orderBy(FieldPath.documentId()),page=afterId===null?ordered.limit(size):ordered.startAfter(afterId).limit(size)
   const snap=await tx.get(page);return snap.docs.map(d=>({id:d.id,data:d.data()}))
  }),{readOnly:true})
 let searchSnapshot:Awaited<ReturnType<typeof loadCatalog>>|null=null
 const useCache=process.env.COMPUTERZONE_V2_CATALOG_CACHE==='true',cacheKey=JSON.stringify([projectId,app.name])
 return {
  ownerUid:uid,
  // Only after authentication. Per process, complete snapshot, no stale-on-error fallback.
  readCatalog:async()=>{const snapshot=useCache?await catalogCache.read(cacheKey,loadCatalog):await loadCatalog();searchSnapshot=snapshot;return snapshot},
  readSlot:slot=>db.runTransaction(tx=>readCompleteSlot(slot,async(category,afterId,size)=>{
   const ordered=items(category).orderBy(FieldPath.documentId()),page=afterId===null?ordered.limit(size):ordered.startAfter(afterId).limit(size)
   const snap=await tx.get(page);return snap.docs.map(d=>({id:d.id,data:d.data()}))
  }),{readOnly:true}),
  // Separate fresh read-only transaction after selection, never reuse the search snapshot.
  readSelected:async ids=>{const selected=await db.runTransaction(async tx=>{
   const result:SurveyBuild={}
   for(const slot of BUILD_SLOTS){const id=ids[slot];if(id===undefined)continue;if(!validDocumentId(id))throw Error('invalid canonical ID');const d=await tx.get(items(DB_CATEGORY_BY_SLOT[slot]).doc(id));const data=d.data();if(d.exists&&data)result[slot]=catalogPart(slot,{id:d.id,data})}
   return result
  },{readOnly:true})
   if(useCache&&searchSnapshot&&BUILD_SLOTS.some(slot=>{const id=ids[slot];if(id===undefined)return false;const previous=searchSnapshot?.[slot].find(p=>p.id===id),fresh=selected[slot];return !previous||!fresh||canonicalEvidenceKey(previous)!==canonicalEvidenceKey(fresh)}))catalogCache.invalidate(cacheKey)
   return selected
  }
 }
}
