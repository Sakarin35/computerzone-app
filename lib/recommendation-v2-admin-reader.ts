/** Server route only. Admin bypasses rules: explicitly gated, exact project and UID allowlist.
 * No service account embedded, no write methods exposed. Use dedicated read-only IAM credentials.
 * Deployment/permissions and live operation remain separate approval tasks. */
import {BUILD_SLOTS,DB_CATEGORY_BY_SLOT} from './component-categories'
import {catalogPart,checkedSnapshot,catalogFailureDetails,readCompleteSlot,validDocumentId,canonicalEvidenceKey,type CatalogReader,type CatalogSnapshot} from './recommendation-v2-catalog'
import {V2AccessError} from './recommendation-v2-service'
import {createCatalogSnapshotCache} from './recommendation-v2-catalog-cache'
import type {SharedProductCatalog} from './shared-product-catalog'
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
 const shared=process.env.NODE_ENV==='development'&&process.env.COMPUTERZONE_SHARED_CATALOG==='true'
 const loadCatalog=async()=>{
  let category:string='not-started',pageNo=0,phase='transaction-start',total=0
  const started=Date.now()
  try{
   const result=await db.runTransaction(async tx=>{
    const snapshot={} as CatalogSnapshot
    const display={} as SharedProductCatalog
    for(const slot of BUILD_SLOTS){
     category=DB_CATEGORY_BY_SLOT[slot];pageNo=0;phase='category-start'
     console.info('[system catalog] category start',category)
     const displayRows:SharedProductCatalog[typeof slot]=[]
     snapshot[slot]=await readCompleteSlot(slot,async(cat,afterId,size)=>{
      pageNo++;phase='query';const before=Date.now()
      console.info('[system catalog] page start',cat,pageNo)
      const ordered=items(cat).orderBy(FieldPath.documentId()),page=afterId===null?ordered.limit(size):ordered.startAfter(afterId).limit(size)
      const snap=await tx.get(page);phase='document-conversion'
      const rows=snap.docs.map(d=>({id:d.id,data:d.data()}));total+=rows.length
      console.info('[system catalog] page done',cat,pageNo,'rows',rows.length,'ms',Date.now()-before)
      if(shared){const {displayProduct}=await import('./shared-product-catalog');displayRows.push(...rows.map(row=>displayProduct(slot,row)))}
      phase='pagination-or-projection';return rows
     })
     if(shared)display[slot]=displayRows
     console.info('[system catalog] category complete',category,'rows',snapshot[slot].length)
    }
    phase='transaction-finish';return {snapshot,display}
   },{readOnly:true})
   console.info('[system catalog] complete','rows',total,'ms',Date.now()-started)
   return result
  }catch(error){
   console.error('[system catalog] failed',JSON.stringify({category,page:pageNo,phase,rowsRead:total,elapsedMs:Date.now()-started,...catalogFailureDetails(error)}))
   throw error
  }
 }
 let searchSnapshot:CatalogSnapshot|null=null
 const useCache=process.env.COMPUTERZONE_V2_CATALOG_CACHE==='true',cacheKey=JSON.stringify([projectId,app.name])
 const loadCore=async()=>(await loadCatalog()).snapshot
 const readShared=async()=>{const {sharedProductCache,sharedCatalogScope}=await import('./shared-product-cache.server');const result=await sharedProductCache().read(sharedCatalogScope(projectId),async()=>(await loadCatalog()).display);console.info('[shared catalog]',result.source,'capturedAt',new Date(result.entry.capturedAt).toISOString());return result}
 const invalidateShared=async()=>{const {sharedProductCache,sharedCatalogScope}=await import('./shared-product-cache.server');await sharedProductCache().invalidate(sharedCatalogScope(projectId))}
 return {
  ownerUid:uid,
  invalidateCatalog:async()=>{if(shared)await invalidateShared();else if(useCache)catalogCache.invalidate(cacheKey)},
  readDisplayCatalog:shared?async()=>{const r=await readShared();return {catalog:r.entry.catalog,capturedAt:r.entry.capturedAt,expiresAt:r.entry.expiresAt,source:r.source}}:undefined,
  // Only after authentication. Per process, complete snapshot, no stale-on-error fallback.
  readCatalog:async()=>{const snapshot=shared?checkedSnapshot((await readShared()).entry.catalog):useCache?await catalogCache.read(cacheKey,loadCore):await loadCore();searchSnapshot=snapshot;return snapshot},
  readSlot:async slot=>shared?(searchSnapshot=checkedSnapshot((await readShared()).entry.catalog))[slot]:db.runTransaction(tx=>readCompleteSlot(slot,async(category,afterId,size)=>{
   const ordered=items(category).orderBy(FieldPath.documentId()),page=afterId===null?ordered.limit(size):ordered.startAfter(afterId).limit(size)
   const snap=await tx.get(page);return snap.docs.map(d=>({id:d.id,data:d.data()}))
  }),{readOnly:true}),
  // Separate fresh read-only transaction after selection, never reuse the search snapshot.
  readSelected:async ids=>{const sharedState=shared?await import('./shared-product-cache.server'):null;const scope=sharedState?.sharedCatalogScope(projectId);if(sharedState&&scope)sharedState.sharedProductCache().assertLiveAvailable(scope);const selected=await db.runTransaction(async tx=>{
   const result:SurveyBuild={}
   for(const slot of BUILD_SLOTS){const id=ids[slot];if(id===undefined)continue;if(!validDocumentId(id))throw Error('invalid canonical ID');const d=await tx.get(items(DB_CATEGORY_BY_SLOT[slot]).doc(id));const data=d.data();if(d.exists&&data)result[slot]=catalogPart(slot,{id:d.id,data})}
   return result
  },{readOnly:true}).catch(error=>{if(sharedState&&scope)sharedState.sharedProductCache().recordLiveFailure(scope,error);throw error})
   if((shared||useCache)&&searchSnapshot&&BUILD_SLOTS.some(slot=>{const id=ids[slot];if(id===undefined)return false;const previous=searchSnapshot?.[slot].find(p=>p.id===id),fresh=selected[slot];return !previous||!fresh||canonicalEvidenceKey(previous)!==canonicalEvidenceKey(fresh)})){if(shared)await invalidateShared();else catalogCache.invalidate(cacheKey)}
   return selected
  }
 }
}
