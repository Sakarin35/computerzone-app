// All fixtures are synthetic or pre-existing offline samples. No network/Firestore/OpenAI calls.
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs'), path=require('node:path'), ts=require('typescript')
const root=path.resolve(__dirname,'..')
const source=rel=>fs.readFileSync(path.join(root,rel),'utf8')
const cache=new Map()
const allowed=new Set(['system-power','power-model-data','recommendation-spec-evidence','preset-based-recommender','expert-presets','benchmark-data-updated','benchmark-data','recommendation-ranking','recommendation-build-validator','component-normalization','step4-auto-recommendation-policy','physical-compatibility','get-mb-socket','component-categories','engineering-compatibility','build-verification-presentation','build-verification-policy','build-experiment-export'])
function load(name){
 assert.ok(allowed.has(name),`unexpected module: ${name}`)
 if(cache.has(name))return cache.get(name)
 const rel=`lib/${name}.ts`, mod={exports:{}}
 const result=ts.transpileModule(source(rel),{fileName:rel,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}})
 assert.deepEqual((result.diagnostics||[]).filter(x=>x.category===ts.DiagnosticCategory.Error),[])
 new Function('module','exports','require',result.outputText)(mod,mod.exports,specifier=>{
  assert.ok(specifier.startsWith('./'),`unexpected runtime import ${specifier}`)
  return load(specifier.slice(2))
 })
 cache.set(name,mod.exports);return mod.exports
}
const {isCpuModelMatch,matchComponentsFromPreset,recommendFromPresets}=load('preset-based-recommender')
const {expertPresets}=load('expert-presets')
const {distinctIssueDescription,BUILD_ASSEMBLY_NOTICE}=load('build-verification-presentation')
const {checkEngineeringCompatibility}=load('engineering-compatibility')
const {assessBuildRequirements}=load('build-verification-policy')
const cases=[
 ['라이젠7 9800X3D','AMD 라이젠7-6세대 9800X3D (그래니트 릿지)'],
 ['라이젠5 9600X','AMD 라이젠5-6세대 9600X (그래니트 릿지)'],
 ['라이젠7 7800X3D','AMD 라이젠7-5세대 7800X3D (라파엘)'],
 ['라이젠5 7500X3D','AMD 라이젠5-5세대 7500X3D (라파엘)'],
 ['라이젠5 7500F','AMD 라이젠5-5세대 7500F (라파엘)'],
 ['i5-14600KF','인텔 코어i5-14세대 14600KF (랩터레이크 리프레시)'],
 ['울트라 5 245K','인텔 코어 울트라5 245K (애로우레이크)'],
]
for(const [wanted,actual] of cases)test(`정확한 CPU 모델 매칭: ${wanted}`,()=>assert.equal(isCpuModelMatch(wanted,actual),true))
test('모든 기존 CPU 프리셋의 자기 모델 식별 및 다른 모델 거부',()=>{
 const names=[...new Set(expertPresets.map(p=>p.cpu))]
 for(const a of names)for(const b of names)assert.equal(isCpuModelMatch(a,b),a===b,`${a} / ${b}`)
 for(const [a,b] of [['라이젠5 7500F','AMD 라이젠5 7500X3D'],['라이젠7 9800X3D','라이젠7 9800X'],['라이젠7 7800X3D','라이젠9 7800X3D'],['i5-14600KF','i5-14600K'],['울트라 5 245K','울트라 5 245KF'],['라이젠5 7500F','라이젠5 7500Fextra']])assert.equal(isCpuModelMatch(a,b),false)
})
const screening={status:'candidate',autoRecommendationCandidate:true}
function cpu(name,screen=screening,price=200000){return {id:'cpu-1',name,price,category:'Cpu',specs:'AMD CPU종류 라이젠7\n소켓 구분 AMD(소켓AM5)\n코어 수 8코어\n메모리 규격 DDR5',catalogScreening:screen}}
function logs(fn){const lines=[],old=console.log,warn=console.warn;console.log=(...args)=>lines.push(args);console.warn=(...args)=>lines.push(args);try{return {result:fn(),lines}}finally{console.log=old;console.warn=warn}}
test('실제 프리셋 경로에서 적격 AMD CPU는 이름 매칭 단계 통과, 미확인/누락/가격 미달은 차단',()=>{
 const preset=expertPresets.find(x=>x.id==='GA_MB_5'), name=cases[0][1]
 const accepted=logs(()=>matchComponentsFromPreset(preset,{Cpu:[cpu(name)]},'no-preference','mid-b','gaming'))
 assert.ok(accepted.lines.some(x=>String(x[0]).includes('CPU 매칭 성공')))
 for(const [screen,price] of [[{status:'unverified',autoRecommendationCandidate:true},200000],[{},200000],[screening,9999]]){
  const rejected=logs(()=>matchComponentsFromPreset(preset,{Cpu:[cpu(name,screen,price)]},'no-preference','mid-b','gaming'))
  assert.equal(rejected.result,null)
  const diag=rejected.lines.find(x=>x[0]==='[4단계 CPU 매칭 진단]')[1]
  assert.equal(diag.exactRaw,1);assert.equal(diag.exactModelMatches,0)
  assert.equal(diag.eligible,0)
 }
})
test('동일 경고 제목·본문 또는 빈 설명은 한 번만, 다른 설명은 유지',()=>{
 assert.equal(distinctIssueDescription('확인 필요',' 확인 필요 '),null)
 assert.equal(distinctIssueDescription('확인 필요',''),null)
 assert.equal(distinctIssueDescription('확인 필요',undefined),null)
 assert.equal(distinctIssueDescription('확인 필요','독립 케이블을 확인하세요'),'독립 케이블을 확인하세요')
 const ui=source('legacy/recommendation/recommend-result-page.tsx')
 for(const key of ['issue','warning','info'])assert.ok(ui.includes(`distinctIssueDescription(${key}.title, ${key}.description)`))
})
test('GPU 권장 PSU 충족은 해당 검사 범위의 pass일 뿐 전체 전력 검증 아님; 부족 fail, 누락 unverified',()=>{
 const vga={specsData:{gpuRecommendedPsuW:550},catalogScreening:screening}
 const power={specsData:{psuWatt:600},catalogScreening:screening}
 const rule=()=>checkEngineeringCompatibility({vga,power}).checks.find(x=>x.id==='gpu-psu-watt')
 assert.equal(rule().status,'pass');assert.match(rule().detail,/시스템 전체 최대 전력 미검증/)
 assert.match(BUILD_ASSEMBLY_NOTICE,/시스템 전체 최대 소비전력 검증을 의미하지 않습니다/)
 power.specsData.psuWatt=500;assert.equal(rule().status,'fail')
 delete vga.specsData.gpuRecommendedPsuW;assert.equal(rule().status,'unverified')
})
test('실제 예산 정책: mid-b 2243560 거부, 1960110 허용; 폴백은 원래 상한 전달',()=>{
 assert.equal(assessBuildRequirements({components:{},total:2243560,budget:'mid-b'}).status,'fail')
 assert.equal(assessBuildRequirements({components:{},total:1960110,budget:'mid-b'}).status,'pass')
 assert.equal(assessBuildRequirements({components:{},total:1960110,budget:'mid-a'}).status,'fail')
 const code=source('lib/preset-based-recommender.ts')
 assert.match(code,/matchComponentsFromPreset\(preset, firebaseData, size, fallbackBudget, purpose\)[\s\S]*?validateRecommendedBuild\(components, budget,/)
})
test('견적서 이동·재검증의 용량 조건 및 원문 specs 보존',()=>{
 const rec=source('legacy/recommendation/recommend-result-page.tsx'),quote=source('app/quote/page.tsx')
 assert.match(rec,/source=recommend[^`]*&ramMin=\$\{encodeURIComponent\(ramMin\)\}&ssdMin=\$\{encodeURIComponent\(ssdMin\)\}/)
 assert.match(rec,/specs: component!\.specs \|\| ""/)
 assert.match(quote,/specs: item\.specs \|\| ""/)
 const row=load('build-experiment-export').makeBuildExperimentRecord({verification:{status:'unverified'},parts:{},scenario:{purpose:'gaming',budget:'mid-b',ramMin:'32',ssdMin:'1024'},origin:'quote'})
 assert.equal(row.scenario.ramMin,'32');assert.equal(row.scenario.ssdMin,'1024')
})
// Execute the real page handler extracted from its TS AST. Mock React setters and fetch; test a transport that ignores abort.
function quoteHandler(context){
 const sf=ts.createSourceFile('page.tsx',source('app/quote/page.tsx'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX)
 let handler;function visit(n){if(ts.isVariableDeclaration(n)&&n.name.getText(sf)==='analyzeQuote')handler=n.initializer;ts.forEachChild(n,visit)}visit(sf)
 assert.ok(handler)
 const body=ts.transpileModule(`const analyzeQuote = ${handler.getText(sf)};`,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None}}).outputText
 return new Function(...Object.keys(context),body+'\nreturn analyzeQuote;')(...Object.values(context))
}
test('견적 변경 후 이전 분석 응답이 새 상태를 덮어쓰지 않음 (취소 무시 응답 모의)',async()=>{
 const ref={current:null},state={},pending=[]
 const make=()=>quoteHandler({user:null,systemSnapshot:null,savedOrigin:null,items:[{id:'1',category:'cpu',name:'CPU',price:10000,quantity:1,specs:'원문'}],totalPrice:10000,searchParams:new URLSearchParams('ramMin=32&ssdMin=1024'),analysisRequestRef:ref,categoryNames:{},setAnalysis:v=>state.analysis=v,setVerificationResult:v=>state.verification=v,setAnalysisError:v=>state.error=v,setIsAnalyzing:v=>state.loading=v,fetch:(_url,options)=>new Promise(resolve=>pending.push({resolve,options}))})
 const first=make()();const old=ref.current
 old.abort();ref.current=null // layout-effect cleanup on changed items
 const second=make()();assert.equal(pending[0].options.signal.aborted,true)
 assert.equal(JSON.parse(pending[1].options.body).ramMin,32)
 assert.equal(JSON.parse(pending[1].options.body).items[0].specs,'원문')
 pending[0].resolve({ok:true,json:async()=>({success:true,verification:{status:'pass'},analysis:'OLD'})});await first
 assert.equal(state.loading,true);assert.equal(state.verification,null);assert.equal(state.analysis,null)
 pending[1].resolve({ok:true,json:async()=>({success:true,verification:{status:'unverified'},analysis:'NEW'})});await second
 assert.equal(state.loading,false);assert.equal(state.analysis,'NEW');assert.equal(state.verification.status,'unverified')
 assert.match(source('app/quote/page.tsx'),/useLayoutEffect\(\(\) => \{[\s\S]*?analysisRequestRef\.current\?\.abort\(\)[\s\S]*?\}, \[items, analysisContext, user\?\.uid\]\)/)
})
test('동일 서버 응답의 검사 ID를 기준으로 전문가 분석을 만들고 미확인·충돌을 구분',()=>{
 const {getVerificationIssueView}=load('build-verification-presentation')
 const unknown={id:'gpu-case-thickness',status:'unverified',detail:'동일 원문',slots:['vga','case']}
 const result=getVerificationIssueView({status:'unverified',compatibility:{status:'unverified',checks:[unknown,unknown,{...unknown,id:'gpu-psu-connectors'}]},unverified:['동일 원문','최소 용량 미확인']})
 assert.equal(result.isCompatible,false);assert.equal(result.info.length,3)
 assert.deepEqual(result.info.map(x=>x.id),['check:gpu-case-thickness','check:gpu-psu-connectors','unknown:1'])
 const fail=getVerificationIssueView({status:'fail',compatibility:{status:'fail',checks:[{id:'cpu-mb-socket',status:'fail',detail:'소켓 불일치'}]},errors:['소켓 불일치'],dbChecks:[{match:false,category:'cpu',reason:'가격 불일치'}]})
 assert.equal(fail.issues.length,2);assert.equal(fail.isCompatible,false)
 const rec=source('legacy/recommendation/recommend-result-page.tsx')
 assert.match(rec,/verification \? getVerificationIssueView\(verification\) : null/)
 assert.doesNotMatch(rec,/fetch\("\/api\/compatibility-check"/)
 assert.match(rec,/const renewed = await verifyWithDatabase\(actualComponents\)/)
})
// 동일 mock Firestore 원본으로 실제 verify-recommendation/analyze-quote API를 실행.
function loadInjected(rel,injected){
 const output=ts.transpileModule(source(rel),{fileName:rel,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText, mod={exports:{}}
 new Function('module','exports','require',output)(mod,mod.exports,name=>{assert.ok(Object.hasOwn(injected,name),name);return injected[name]})
 return mod.exports
}
for(const budget of ['mid-d','high'])test(`동일 8개 모의 DB로 추천 → 견적서 API 판정 일치 (${budget})`,async()=>{
 const C=load('component-categories').DB_CATEGORY_BY_SLOT
 const dbData=new Map(), submitted={}
 const specs={cpu:{socket:'AM5',ddr:'DDR5',hasIntegratedGpu:false},mb:{socket:'AM5',ddr:'DDR5',formFactor:'MATX',m2Slots:2,memorySlots:4,maxMemoryGb:128},memory:{ddr:'DDR5',capacityGb:32,moduleCount:2},vga:{gpuLengthMm:275,gpuRecommendedPsuW:650},ssd:{interfaceType:'M.2 (2280)',capacityGb:1024},power:{psuWatt:750,psuFormFactor:'ATX',psuLengthMm:150},case:{supportedMotherboards:['MATX'],maxGpuLengthMm:320,maxCoolerHeightMm:170,maxPsuLengthMm:200,supportedPsuFormFactors:['ATX']},cooler:{sockets:['AM5'],coolerType:'air',coolerHeightMm:150}}
 for(const [slot,category] of Object.entries(C)){
  const p={id:`test-${slot}`,name:`fixture ${slot}`,price:budget==='mid-d'?340000:400000,specs:`fixture specs ${slot}`,specsData:specs[slot],catalogScreening:screening}
  dbData.set(`${category}/${p.id}`,p);submitted[slot]={id:p.id,name:p.name,price:p.price,specs:p.specs}
 }
 let reads=0
 const verifier=loadInjected('lib/server-build-verifier.ts',{'firebase/firestore':{doc:(_db,_root,cat,_items,id)=>({cat,id}),getDoc:async r=>{reads++;const p=dbData.get(`${r.cat}/${r.id}`);return{id:r.id,exists:()=>!!p,data:()=>p}}},'./firebase':{db:{}},'./engineering-compatibility':load('engineering-compatibility'),'./build-verification-policy':load('build-verification-policy'),'./component-categories':load('component-categories')})
 const next={NextResponse:{json:(data,options={})=>({data,status:options.status||200})}}
 const recommend=loadInjected('app/api/verify-recommendation/route.ts',{'next/server':next,'@/lib/server-build-verifier':verifier,'@/lib/step4-auto-recommendation-policy':load('step4-auto-recommendation-policy')})
 const quote=loadInjected('app/api/analyze-quote/route.ts',{'@/lib/quote-grounded-analysis':require('../scripts/step5/load-benchmark.cjs').load('quote-grounded-analysis'),'@/lib/system-power':require('../scripts/step5/load-evidence.cjs').load('system-power'),'next/server':next,'@/lib/server-build-verifier':verifier,openai:{default:class{constructor(){throw Error('No live AI permitted')}}}})
 const params={purpose:'gaming',budget,size:'no-preference',ramMin:32,ssdMin:1024}
 const a=await recommend.POST({json:async()=>({components:submitted,...params})})
 const key=process.env.OPENAI_API_KEY;delete process.env.OPENAI_API_KEY
 let b;try{b=await quote.POST({json:async()=>({items:Object.entries(submitted).map(([category,p])=>({...p,category,quantity:1})),...params})})}finally{if(key!==undefined)process.env.OPENAI_API_KEY=key}
 // 분석 API 키 미설정으로 AI는 실행하지 않지만 서버 검증은 보존된다.
 assert.equal(a.status,200);assert.equal(b.status,500);assert.equal(reads,16)
 const x=a.data,y=b.data.verification
 assert.equal(x.status,'unverified');assert.equal(x.status,y.status)
 assert.deepEqual(x.dbChecks,y.dbChecks);assert.equal(x.dbChecks.length,8)
 assert.deepEqual(x.compatibility.checks,y.compatibility.checks);assert.deepEqual(x.requirements,y.requirements)
 assert.deepEqual(x.price,y.price);assert.deepEqual(x.canonicalComponents,y.canonicalComponents)
})
