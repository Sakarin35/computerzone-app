"use client"
import {useState} from 'react'
const fallback='/product-image-unavailable.svg'
const failed=new Set<string>()
export function ProductImage({src,alt,className}:{src:string;alt:string;className?:string}){
 const [bad,setBad]=useState<string|null>(null)
 const remote=/^https?:\/\//i.test(src)
 const local=src.startsWith('/')&&!src.startsWith('//')&&src!=='/placeholder.svg'
 const shown=(local||remote&&process.env.NEXT_PUBLIC_COMPUTERZONE_HIDE_REMOTE_PRODUCT_IMAGES!=='true')&&bad!==src&&!failed.has(src)?src:fallback
 // Product thumbnails do not need Next image optimization or 3840px preloads.
 return <img src={shown} alt={alt} className={className} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={()=>{if(shown!==fallback){if(failed.size>=1000)failed.clear();failed.add(src);setBad(src)}}}/>
}
