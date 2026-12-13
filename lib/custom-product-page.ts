/** Display-only pagination: never truncate the underlying selectable catalog. */
export const CUSTOM_PRODUCT_PAGE_SIZE = 24
export function customProductPage<T extends {name:string; description?:string}>(products:readonly T[],query:string,requestedPage:number){
 const q=query.trim().toLowerCase();const matching=q?products.filter(p=>p.name.toLowerCase().includes(q)||(p.description||'').toLowerCase().includes(q)):products
 const total=matching.length,pages=Math.max(1,Math.ceil(total/CUSTOM_PRODUCT_PAGE_SIZE))
 const page=Math.min(pages,Math.max(1,Number.isFinite(requestedPage)?Math.floor(requestedPage):1))
 return {items:matching.slice((page-1)*CUSTOM_PRODUCT_PAGE_SIZE,page*CUSTOM_PRODUCT_PAGE_SIZE),total,page,pages}
}
