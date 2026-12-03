/**
 * Step 3: 실제 191건 검토에서 확인된 SKU 표기 회귀 테스트.
 * node tests/step3-classification-regression.test.cjs
 * Firestore에 접속하지 않으며 사용자 데이터는 변경하지 않습니다.
 */
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const source = fs.readFileSync(path.join(__dirname, '../lib/component-normalization.ts'), 'utf8')
const transpiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 }, reportDiagnostics:true })
assert.ok(!(transpiled.diagnostics || []).some(x=>x.category===ts.DiagnosticCategory.Error), 'TypeScript 변환 오류')
const mod = {exports:{}}
new Function('module','exports', transpiled.outputText)(mod,mod.exports)
const { normalizeComponent:n }=mod.exports
let count=0
function check(name, category, input, expectedType, expected = {}) {
  const actual=n(category,{name, specs: input})
  assert.equal(actual.eligibility.eligible, expectedType, `${name}: ${JSON.stringify(actual.eligibility)}`)
  for (const [k,v] of Object.entries(expected)) assert.deepEqual(actual.specs[k],v,`${name}: ${k}: ${JSON.stringify(actual.specs)}`)
  console.log(`PASS ${++count}: ${name}`)
}
// 파워: 데스크톱용 규격은 실제 제품분류를 우선하고, 전력 정보 없는 경우도 추정하지 않는다.
check('CORSAIR SF750 ATX3.1','power','제품 분류 M-ATX(SFX) 파워 정격출력 750W 깊이 100mm',true,{psuFormFactor:'SFX',psuWatt:750,psuLengthMm:100})
check('리안리 SP1000','power','제품 분류 M-ATX(SFX) 파워 정격출력 1000W',true,{psuFormFactor:'SFX',psuWatt:1000})
check('TFX 정격출력 미기재','power','제품 분류 TFX 파워 케이블연결 케이블일체형',true,{psuFormFactor:'TFX',psuWatt:undefined})
check('Flex-ATX 정격출력 미기재','power','제품 분류 Flex-ATX 파워 80PLUS인증 80 PLUS 브론즈',true,{psuFormFactor:'FLEX',psuWatt:undefined})
check('ATX 정격출력 미기재','power','제품 분류 ATX 파워 케이블연결 일체형',true,{psuFormFactor:'ATX',psuWatt:undefined})
check('서버용 파워는 제외','power','제품 분류 서버용 파워 정격출력 700W',false)
check('DC to DC는 제외','power','제품 분류 DC to DC 정격출력 120W',false)
check('UPS 제외','power','제품 분류 UPS 정격출력 1000W',false)
// 케이스: 제품분류가 미니ITX여도 케이스이며, 정확한 보드 지원은 원문에 있어야 한다.
check('Fractal Design Terra','case','제품 분류 미니ITX VGA 길이 322mm 케이스 크기 미니ITX(리틀밸리) 파워 장착 길이 130mm',true,{caseSize:'미니ITX(리틀밸리)', supportedMotherboards:[]})
check('DEEPCOOL CH170 PLUS','case','제품 분류 미니ITX VGA 길이 342mm 케이스 크기 미니ITX(리틀밸리) 지원파워규격 M-ATX(SFX)',true,{caseSize:'미니ITX(리틀밸리)',supportedPsuFormFactors:['SFX'], supportedMotherboards:[]})
check('Razer mini ITX with boards','case','제품 분류 미니ITX 지원보드규격 M-ITX ○ VGA 길이 320mm 케이스 크기 미니ITX(리틀밸리)',true,{supportedMotherboards:['ITX']})
check('리안리 DK07 데스크케이스','case','지원보드규격 E-ATX ○ ATX ○ M-ATX ○ M-ITX ○ VGA 길이 383mm 파워 장착 길이 220mm',true,{supportedMotherboards:['EATX','ATX','MATX','ITX']})
check('일반 ATX 케이스 유지','case','제품 분류 ATX 케이스 VGA 길이 420mm 케이스 크기 미들타워 지원파워규격 표준-ATX',true,{caseSize:'미들타워',supportedPsuFormFactors:['ATX']})
check('케이스 라이저 제외','case','제품 분류 액세서리 제품 상세 분류 라이저 케이블',false)
// 2단계 안정성 회귀. 다른 카테고리 적격 여부·GPU 커넥터를 유지한다.
check('Arduino 부속품','mb','제품 분류 임베디드',false)
check('eGPU BOX','vga','그래픽카드 구성 그래픽카드 미포함 가로(길이) 357mm',false)
check('써멀패드','cooler','제품 종류 써멀패드',false)
check('RTX 5090','vga','칩셋 제조사 NVIDIA 전원 포트 16핀(12V2x6) x1 가로(길이) 246mm',true,{powerConnectors:['16핀(12V2x6) x1']})
console.log(`PASS: Step 3 적격성·추출 회귀 테스트 ${count}개`)
