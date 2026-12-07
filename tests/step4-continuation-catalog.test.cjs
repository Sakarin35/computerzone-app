const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const ts=require('typescript')
const root=path.join(__dirname,'..')
function load(name,mocks={}) {
 const source=fs.readFileSync(path.join(root,name),'utf8')
 const result=ts.transpileModule(source,{fileName:name,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}})
 assert.deepEqual((result.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error),[],name)
 const mod={exports:{}}
 new Function('module','exports','require',result.outputText)(mod,mod.exports,(key)=>{
   assert.ok(Object.hasOwn(mocks,key),`${name} unexpected dependency ${key}`)
   return mocks[key]
 })
 return mod.exports
}
const pg=load('lib/step4-complete-pagination.ts')
const visibility=load('lib/step4-catalog-visibility.ts')
function docs(count,prefix='d') {
 return Array.from({length:count},(_,n)=>({id:`${prefix}${String(n).padStart(5,'0')}`,data:()=>({name:'mock product',price:n+1000,priority:n%7,catalogScreening:{status:'candidate'}})}))
}
const ids=['Cpu','M.B','Memory','Vga','SSD','Power','Case','Cooler']
function repo(data, failCategory=null,failAt=Infinity) {
 const counters={calls:{}}
 const firestore={
  collection:(_db,...segments)=>({id:segments[1]}),
  doc:()=>({}), getDoc:async()=>({exists:()=>false}),
  documentId:()=>({kind:'idorder'}),
  orderBy:()=>({kind:'sort'}),
  limit:n=>({kind:'limit',n}),
  startAfter:snapshot=>({kind:'after',id:snapshot.id}),
  query:(ref,...args)=>({ref,args}),
  getDocs:async q=>{
   const name=q.ref.id
   const current=counters.calls[name]||0
   counters.calls[name]=current+1
   if(name===failCategory&&current===failAt)throw Error('network failure simulated')
   const max=q.args.find(x=>x.kind==='limit')?.n||500
   const after=q.args.find(x=>x.kind==='after')?.id
   const source=data[name]||[]
   const next=after?source.findIndex(x=>x.id===after)+1:0
   if(after&&next===0)throw Error('invalid Firestore cursor')
   const out=source.slice(next,next+max)
   return {docs:out,size:out.length,empty:out.length===0}
  },
 }
 const m=load('lib/fetch-components.ts',{ './firebase':{db:{}},'firebase/firestore':firestore,'./component-categories':{DB_CATEGORY_IDS:ids,getDbCategoryId:x=>({cooler:'Cooler',cpu:'Cpu'}[x.toLowerCase()]||x)},'./step4-complete-pagination':pg})
 return {m,counters}
}
test('1,073개 실물 구조 모의 조회에서 마지막 73개가 누락되지 않음',async()=>{
 const db=Object.fromEntries(ids.map(id=>[id,id==='Cooler'?docs(1073):docs(3)]))
 const {m,counters}=repo(db)
 const all=await m.fetchComponents()
 assert.equal(all.Cooler.length,1073)
 assert.equal(all.Cooler.at(-1).id,'d01072')
 assert.equal(counters.calls.Cooler,6)
 assert.equal(Object.keys(all).length,8)
})
test('정렬은 전체 조회 후 수행해 200번째 이후 상품도 누락되지 않음',async()=>{
 const rows=docs(415)
 rows[402]={...rows[402],data:()=>({name:'first',price:1,priority:1,catalogScreening:{status:'candidate'}})}
 const {m}=repo({Cooler:rows})
 assert.equal((await m.fetchComponentsByCategory('cooler','price'))[0].id,'d00402')
 assert.equal((await m.fetchComponentsByCategory('cooler','name'))[0].id,'d00402')
})
test('중간 페이지 오류는 빈 배열·부분 목록이 아니라 예외',async()=>{
 const {m}=repo({Cooler:docs(900)},'Cooler',1)
 await assert.rejects(()=>m.fetchComponentsByCategory('cooler'),/network failure/)
})
test('8개 카테고리 중 마지막이 실패해도 7개 부분 결과 반환하지 않음',async()=>{
 const db=Object.fromEntries(ids.map(id=>[id,docs(2)]))
 const {m}=repo(db,'Cooler',0)
 await assert.rejects(()=>m.fetchComponents(),/network failure/)
})
test('중복 문서/비정상 ID/페이지 크기 오류를 조용히 통과시키지 않음',async()=>{
 await assert.rejects(()=>pg.collectOrderedPages(async()=>[{id:'a'},{id:'a'}],{pageSize:2}),/중복/)
 await assert.rejects(()=>pg.collectOrderedPages(async()=>[{id:''}],{pageSize:2}),/ID/)
 await assert.rejects(()=>pg.collectOrderedPages(async()=>docs(3),{pageSize:2}),/페이지/)
 await assert.rejects(()=>pg.collectOrderedPages(async(cursor)=>cursor ? [{id:'c'},{id:'d'}] : [{id:'a'},{id:'b'}],{pageSize:2,maxDocuments:3}),/상한/)
})
test('candidate·unverified는 표시, excluded·누락 상태는 선택 목록에서 제거',()=>{
 const list=['candidate','unverified','excluded',null].map((status,i)=>({id:String(i),catalogScreening:status?{status}:undefined}))
 assert.deepEqual(visibility.selectCatalogItems(list).map(x=>x.id),['0','1'])
 const by=visibility.selectCatalogByCategory({Cooler:list,Cpu:list})
 assert.equal(by.Cooler.length,2);assert.equal(by.Cpu.length,2)
})
test('이전 세션/URL에 저장된 제외 상품 또는 임의 가격은 정규 DB 상품으로 정정 또는 제거',()=>{
 const available={cpu:[{id:'cpu-a',name:'REAL',price:999}],case:[{id:'case-a',name:'CASE',price:100}]}
 const saved={cpu:{id:'cpu-a',name:'HACKED',price:0},case:{id:'excluded-case',name:'accessory',price:1},cooler:{id:'fake'}}
 const reconciled=visibility.reconcileSelectedCatalog(saved,available)
 assert.deepEqual(reconciled,{cpu:available.cpu[0]})
})
test('화면과 캐시의 연결 정책: 로컬 예시 대체 없음·구 캐시 키 사용 안 함',()=>{
 const custom=fs.readFileSync(path.join(root,'app/custom/page.tsx'),'utf8')
 const db=fs.readFileSync(path.join(root,'app/parts-db/page.tsx'),'utf8')
 const cache=fs.readFileSync(path.join(root,'lib/firebase-cache-enhanced.ts'),'utf8')
 assert.match(custom,/selectCatalogByCategory\(await fetchComponents\(\)\)/)
 assert.match(custom,/setCatalogLoadError\(/)
 assert.match(custom,/const canonicalComponent = componentOptions\[mappedCategory\]/)
 assert.match(custom,/const liveSelected = reconcileSelectedCatalog/)
 assert.doesNotMatch(custom,/setComponentOptions\(safeLocalData\)/)
 assert.match(db,/selectCatalogItems\(await fetchComponentsByCategory\(selectedType\)\)/)
 assert.match(cache,/step4_full_catalog_v1_all_components/)
 assert.doesNotMatch(cache,/const cacheKey = "all_components"/)
})
