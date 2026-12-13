import {openV2AdminReader} from '@/lib/recommendation-v2-admin-reader'
import {sharedCatalogEnabled} from '@/lib/shared-product-cache.server'
import {v2AccessFailure} from '@/lib/recommendation-v2-service'
export const runtime='nodejs'
export const dynamic='force-dynamic'
export async function GET(request:Request){
 const reply=(body:unknown,status:number)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}})
 if(!sharedCatalogEnabled())return reply({code:'disabled',message:'공통 상품 캐시 연구 모드가 비활성화되어 있습니다.'},503)
 try{const reader=await openV2AdminReader(request);if(!reader.readDisplayCatalog)throw Error('shared catalog unavailable');return reply(await reader.readDisplayCatalog(),200)}catch(e){const r=v2AccessFailure(e);return reply(r.body,r.status)}
}
