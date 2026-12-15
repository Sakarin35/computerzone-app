/** 오프라인 4단계 DB·호환성·요구사항 정책 통합 테스트. Firestore 네트워크 접근 없음. */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const root = path.resolve(__dirname, '..')

function compile(rel, injected) {
  const source = fs.readFileSync(path.join(root, rel), 'utf8')
  const code = ts.transpileModule(source, { fileName: rel, reportDiagnostics: true,
    compilerOptions: {target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS, jsx:ts.JsxEmit.ReactJSX} })
  assert.equal((code.diagnostics || []).filter(x => x.category === ts.DiagnosticCategory.Error).length, 0, rel)
  const module = { exports:{} }
  new Function('module','exports','require',code.outputText)(module,module.exports,name => {
    if (!Object.hasOwn(injected,name)) throw new Error(`unexpected import from ${rel}: ${name}`)
    return injected[name]
  })
  return module.exports
}

const budgetLimit = key => ({'mid-a':1500000, 'mid-b':2000000, 'mid-low':1000000})[key] ??
  (/^\d{6,9}$/.test(key) ? Number(key) : Infinity)
const policy = compile('lib/build-verification-policy.ts', {
  './recommendation-build-validator': {budgetLimit},
})
const engine = compile('lib/engineering-compatibility.ts', {})
const CATEGORIES = {cpu:'Cpu',mb:'M.B',memory:'Memory',vga:'Vga',ssd:'SSD',power:'Power',case:'Case',cooler:'Cooler'}
const specs = {
  cpu:{socket:'AM5',ddr:'DDR5',hasIntegratedGpu:false},
  mb:{socket:'AM5',ddr:'DDR5',formFactor:'MATX',m2Slots:2,memorySlots:4,maxMemoryGb:128},
  memory:{ddr:'DDR5',capacityGb:32,moduleCount:2},
  vga:{gpuLengthMm:275,gpuRecommendedPsuW:650,powerConnectors:['8pin x 2']},
  ssd:{interfaceType:'M.2 (2280)',capacityGb:1024},
  power:{psuWatt:750,psuFormFactor:'ATX',psuLengthMm:150},
  case:{supportedMotherboards:['MATX','ITX'],maxGpuLengthMm:320,maxCoolerHeightMm:170,maxPsuLengthMm:200,supportedPsuFormFactors:['ATX']},
  cooler:{sockets:['AM5'],coolerType:'air',coolerHeightMm:150},
}
function fixture() {
  const dbData = new Map()
  const submitted = {}
  for (const [slot,category] of Object.entries(CATEGORIES)) {
    const part={ id:`id-${slot}`,name:`${slot} test product`,price:10000,specs:'',
      specsData: {...specs[slot]},catalogScreening:{status:'candidate',autoRecommendationCandidate:true,reasons:[]} }
    dbData.set(`${category}/${part.id}`,part)
    submitted[slot]={id:part.id,name:part.name,price:part.price,specs:''}
  }
  return {dbData,submitted}
}
function verifier(dbData, tally) {
  return compile('lib/server-build-verifier.ts', {
    'firebase/firestore': {
      doc:(_db,root,category,items,id)=>({root,category,items,id}),
      getDoc:async ref=>{
        tally.reads++
        const data=dbData.get(`${ref.category}/${ref.id}`)
        return {id:ref.id,exists:()=>Boolean(data),data:()=>data}
      },
    },
    './firebase':{db:{}},
    './engineering-compatibility':engine,
    './build-verification-policy':policy,
    './component-categories':{ DB_CATEGORY_BY_SLOT:CATEGORIES },
  }).verifyBuildAgainstDb
}

test('미설정 예산은 미검증 경고가 아니다 (정책 판정)',()=>{
 const r=policy.assessBuildRequirements({components:{},total:0,budget:''})
 assert.equal(r.status,'pass');assert.deepEqual(r.unverified,[]);assert.equal(r.budgetLimit,null)
})
test('알려지지 않은 예산 구간은 안전하게 미확인 처리',()=>{
 const r=policy.assessBuildRequirements({components:{},total:0,budget:'mystery'})
 assert.equal(r.status,'unverified');assert.match(r.unverified.join(),/알 수 없는 예산/)
})
test('구조화된 용량 부족과 수동 정정값 우선',()=>{
 const memory={specsData:{capacityGb:16},specsOverrides:{capacityGb:32}}
 const ok=policy.assessBuildRequirements({components:{memory},total:1000,ramMin:24})
 assert.equal(ok.status,'pass')
 const fail=policy.assessBuildRequirements({components:{memory},total:1000,ramMin:64})
 assert.equal(fail.status,'fail')
})
test('모델명에 GB가 적혀 있어도 구조화 용량이 없으면 미확인',()=>{
 const r=policy.assessBuildRequirements({components:{memory:{name:'RAM 32GB'}},total:1000,ramMin:16})
 assert.equal(r.status,'unverified')
})
test('예산 초과는 호환성과 별개로 요구사항 fail',()=>{
 const r=policy.assessBuildRequirements({components:{},total:1600000,budget:'mid-a'})
 assert.equal(r.status,'fail'); assert.equal(r.withinBudget,false)
})
test('fail > unverified > pass 정책',()=>{
 assert.equal(policy.combineVerificationStatus('pass','unverified','fail'),'fail')
 assert.equal(policy.combineVerificationStatus('pass','unverified'),'unverified')
 assert.equal(policy.combineVerificationStatus('pass','pass'),'pass')
})
test('Firestore 실물 8종이 정확히 대조되지만 미확인 규격은 승인되지 않음',async()=>{
 const {dbData,submitted}=fixture(), tally={reads:0}
 const r=await verifier(dbData,tally)({components:submitted})
 assert.equal(tally.reads,8); assert.equal(r.dbStatus,'pass');assert.equal(r.dbChecks.length,8)
 assert.equal(r.compatibility.status,'unverified');assert.equal(r.status,'unverified')
 assert.deepEqual(r.requirements.unverified,[])
 assert.ok(r.compatibility.checks.some(x=>x.id==='gpu-psu-connectors'&&x.status==='unverified'))
})
test('정확히 일치하지 않는 DB 가격은 거부',async()=>{
 const {dbData,submitted}=fixture(),tally={reads:0}
 submitted.cpu.price=9000
 const r=await verifier(dbData,tally)({components:submitted})
 assert.equal(r.dbStatus,'fail');assert.equal(r.status,'fail')
 assert.equal(r.dbChecks.find(x=>x.category==='cpu').priceMatch,false)
})
test('실제 DDR 세대 충돌은 fail로 처리',async()=>{
 const {dbData,submitted}=fixture(),tally={reads:0}
 dbData.get('Memory/id-memory').specsData.ddr='DDR4'
 const r=await verifier(dbData,tally)({components:submitted})
 assert.equal(r.compatibility.status,'fail');assert.equal(r.status,'fail')
 assert.ok(r.compatibility.checks.some(x=>x.id==='mb-ram-ddr'&&x.status==='fail'))
})
test('ID 누락은 Firestore 조회 없이 해당 카테고리 거부',async()=>{
 const {dbData,submitted}=fixture(),tally={reads:0}
 submitted.cpu.id=''
 const r=await verifier(dbData,tally)({components:submitted})
 assert.equal(tally.reads,7);assert.equal(r.dbStatus,'fail');assert.equal(r.status,'fail')
 assert.match(r.dbChecks.find(x=>x.category==='cpu').reason,/문서 ID/)
})
test('추천 제외 상품은 candidate로 승격되지 않음',async()=>{
 const {dbData,submitted}=fixture(),tally={reads:0}
 dbData.get('Cooler/id-cooler').catalogScreening.status='excluded'
 const r=await verifier(dbData,tally)({components:submitted})
 assert.equal(r.compatibility.status,'fail')
 assert.ok(r.compatibility.errors.some(x=>x.includes('추천 제외 제품')))
})
test('검증기는 Firestore 쓰기/삭제 API를 사용하지 않음',()=>{
 const source=fs.readFileSync(path.join(root,'lib/server-build-verifier.ts'),'utf8')
 assert.doesNotMatch(source,/\b(?:setDoc|updateDoc|deleteDoc|addDoc|writeBatch)\s*\(/)
 assert.doesNotMatch(source,/validateRecommendedBuild\s*\(/)
})
test('직접 견적 API는 미검증 시 LLM 호출 전에 422와 상세 검증 보고서를 반환',async()=>{
 const route=compile('app/api/analyze-quote/route.ts', {'@/lib/quote-grounded-analysis':require('../scripts/step5/load-benchmark.cjs').load('quote-grounded-analysis'),'@/lib/system-power':require('../scripts/step5/load-evidence.cjs').load('system-power'),
   'next/server':{NextResponse:{json:(data,options={})=>({data,status:options.status||200})}},
   'openai':{default:class{constructor(){throw new Error('AI constructor must not run')}}},
   '@/lib/server-build-verifier':{BUILD_CATEGORIES:CATEGORIES,
     verifyBuildAgainstDb:async()=>({status:'unverified',compatibility:{status:'unverified'},requirements:{status:'pass'},errors:[],unverified:['GPU 커넥터 정보 부족'],dbChecks:[],price:{total:10000}})},
 })
 const request={json:async()=>({items:[{category:'cpu',id:'id',name:'CPU',price:10000,quantity:1}]})}
 const res=await route.POST(request)
 assert.equal(res.status,422);assert.equal(res.data.verification.status,'unverified')
})
test('호환성 API는 DB ID 불일치를 critical issue로 표시',async()=>{
 const verification={status:'fail',errors:[],unverified:['미확인'],confirmed:[],
   dbChecks:[{category:'cpu',id:'',match:false,reason:'문서 ID 누락'}]}
 const route=compile('app/api/compatibility-check/route.ts',{
   'next/server':{NextResponse:{json:(data,options={})=>({data,status:options.status||200})}},
   '@/lib/server-build-verifier':{verifyBuildAgainstDb:async()=>verification},
 })
 const response=await route.POST({json:async()=>({components:{cpu:{id:''}}})})
 assert.equal(response.status,200);assert.equal(response.data.isCompatible,false)
 assert.ok(response.data.issues.some(x=>x.title.includes('문서 ID 누락')))
})
test('호환성 API는 unverified를 pass로 표시하지 않음',async()=>{
 const route=compile('app/api/compatibility-check/route.ts',{
   'next/server':{NextResponse:{json:(data,options={})=>({data,status:options.status||200})}},
   '@/lib/server-build-verifier':{verifyBuildAgainstDb:async()=>({status:'unverified',errors:[],unverified:['SSD 지원 포트 미확인'],confirmed:[],dbChecks:[]})},
 })
 const response=await route.POST({json:async()=>({components:{cpu:{id:'123'}}})})
 assert.equal(response.data.isCompatible,false);assert.equal(response.data.verificationStatus,'unverified')
 assert.equal(response.data.info.length,1)
})
