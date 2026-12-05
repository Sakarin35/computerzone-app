import test from 'node:test'
import assert from 'node:assert/strict'
import {upsertOneCrawledProduct} from '../examples/crawler-upsert-adapter.mjs'
const crawled={name:'RTX 5070 테스트',price:400000,specs:'전원 포트 8핀 x1 / 칩셋 사양',description:'desc'}
function fakeDb(previous=null){
 const events=[]
 const db={
  collection:() => ({doc:()=>({collection:()=>({doc:()=>({docRef:true})})})}),
  runTransaction:async (cb)=>cb({
    get:async()=>({exists:!!previous,data:()=>previous}),
    create:(ref,fields)=>events.push({kind:'create',ref,fields}),
    update:(ref,fields)=>events.push({kind:'update',ref,fields}),
   }),
 }
 return {db,events}
}
test('신규 크롤링 상품은 새 원문+정규화 필드를 한 트랜잭션에 생성',async()=>{
 const {db,events}=fakeDb()
 const r=await upsertOneCrawledProduct({db,category:'Vga',productId:'vga-1',crawled})
 assert.equal(r.action,'update')
 assert.equal(events.length,1)
 assert.equal(events[0].kind,'create')
 assert.deepEqual(events[0].fields.specsData.gpuAuxConnectors,[{type:'PCIE_8',count:1}])
 assert.equal(Object.hasOwn(events[0].fields,'specsOverrides'),false)
})
test('기존 제품 재크롤링은 통째 specsData map 업데이트, 기존 overrides 제외',async()=>{
 const existing={name:'구형 제품',price:100000,specs:'전원 포트 8핀 x1 / 기타',specsOverrides:{gpuThicknessSlots:2.5},priority:10}
 const {db,events}=fakeDb(existing)
 const r=await upsertOneCrawledProduct({db,category:'Vga',productId:'vga-1',crawled})
 assert.equal(r.action,'update')
 assert.equal(events[0].kind,'update')
 assert.equal(Object.hasOwn(events[0].fields,'specsOverrides'),false)
 assert.equal(Object.hasOwn(events[0].fields,'priority'),false)
})
test('검토 필요 데이터는 크롤러 업데이트를 막음',async()=>{
 const existing={...crawled,specsData:{gpuThicknessSlots:9}}
 const {db,events}=fakeDb(existing)
 const r=await upsertOneCrawledProduct({db,category:'Vga',productId:'vga-1',crawled})
 assert.equal(r.action,'review')
 assert.equal(events.length,0)
})
test('문서 ID 경로 탈출 금지',async()=>{
 const {db}=fakeDb()
 await assert.rejects(upsertOneCrawledProduct({db,category:'Vga',productId:'x/y',crawled}))
 await assert.rejects(upsertOneCrawledProduct({db,category:'Vga',productId:'..',crawled}))
})
