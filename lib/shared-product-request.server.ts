import {AsyncLocalStorage} from 'node:async_hooks'
import {displayByCategory} from './shared-product-catalog'
import type {FirebaseComponentData} from './fetch-components'
import type {CatalogReader} from './recommendation-v2-catalog'
const context=new AsyncLocalStorage<()=>Promise<Record<string,FirebaseComponentData[]>>>()
export function withSharedProductRequest<T>(reader:CatalogReader,run:()=>Promise<T>):Promise<T>{
 if(!reader.readDisplayCatalog)throw Error('shared catalog disabled')
 let flight:Promise<Record<string,FirebaseComponentData[]>>|undefined
 return context.run(()=>flight??(flight=reader.readDisplayCatalog!().then(r=>displayByCategory(r.catalog))),run)
}
export function scopedProducts(){const loader=context.getStore();if(!loader)throw Error('인증된 상품 조회 요청이 필요합니다.');return loader()}
