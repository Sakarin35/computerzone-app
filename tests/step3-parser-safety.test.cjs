/**
 * Firestore/외부 통신 없음. 실제 감사보고서에서 확인한 표기의 회귀 테스트.
 * node tests/step3-parser-safety.test.cjs
 */
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
function load(rel) {
  const src = fs.readFileSync(path.resolve(__dirname,'../lib',rel),'utf8')
  const code = ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText
  const mod={exports:{}}
  new Function('module','exports','require',code)(mod,mod.exports,require)
  return mod.exports
}
const {normalizeComponent}=load('component-normalization.ts')
const {assessAutoRecommendationCandidate}=load('step3-candidate-screening.ts')
let passed=0
function check(n,cat,name,raw,expect) {
 const out=normalizeComponent(cat,{name,specs:raw})
 const checks=expect(out)
 assert.notEqual(checks,false,n+': '+JSON.stringify(out))
 passed++;console.log('PASS',n)
 return out
}
check('SSD 컨버터 엄격 제외','ssd','라이트컴 COMS SW519 M.2 to SATA 컨버터',
'제품분류 내장형SSD 상세분류 변환 컨버터 폼팩터 M.2 (2280)',r=>r.eligibility.eligible===false && r.eligibility.type==='ssd-accessory')
check('SATA3 명시적으로 추출','ssd','ADATA Ultimate SU650',
'제품분류 내장형SSD 폼팩터 6.4cm(2.5형) 인터페이스 SATA3 (6Gb/s) 용량 240GB',
 r=>r.specs.interfaceType==='SATA' && r.specs.capacityGb===240)
check('2.5형만으로 SATA 추정 금지','ssd','2.5 SSD 미상',
'제품분류 내장형SSD 폼팩터 6.4cm(2.5형) 용량 500GB',r=>r.specs.interfaceType===undefined)
check('AMD 헥사(6) 코어','cpu','AMD Ryzen 1600',
'AMD CPU종류 라이젠 소켓 구분 AMD(소켓AM4) 코어 수 헥사(6) 코어 스레드 수 12스레드 메모리 규격 DDR4',
 r=>r.specs.coreCount===6 && r.specs.threadCount===12)
check('AMD 옥타(8)와 AM3+ 소켓 보존','cpu','AMD FX8300',
'AMD CPU종류 FX 소켓 구분 AMD(소켓AM3+) 코어 수 옥타(8) 코어 메모리 규격 DDR3',
 r=>r.specs.coreCount===8 && r.specs.socket==='AM3+')
check('CPU AM3와 AM3+ 구별','cpu','AMD FX',
'AMD CPU종류 FX 소켓 구분 AMD(소켓AM3) 코어 수 8코어 메모리 규격 DDR3',r=>r.specs.socket==='AM3')
check('Intel P6+E8/12+8 분리 합산','cpu','Intel Core i5',
'인텔 CPU종류 코어i5 소켓 구분 인텔(소켓1700) 코어 수 P6+E8코어 스레드 수 12+8스레드 메모리 규격 DDR5',
 r=>r.specs.coreCount===14 && r.specs.threadCount===20)
check('CPU 2C+4c 코어','cpu','AMD Ryzen 8500G',
'AMD CPU종류 라이젠 소켓 구분 AMD(소켓AM5) 코어 수 2C+4c코어 스레드 수 12스레드 메모리 규격 DDR5',r=>r.specs.coreCount===6)
check('CPU 듀얼 코어','cpu','Intel G1840',
'인텔 CPU종류 셀러론 소켓 구분 인텔(소켓1150) 코어 수 듀얼 코어 스레드 수 2스레드 메모리 규격 DDR3',r=>r.specs.coreCount===2)
check('CPU P4 단독 코어','cpu','Intel i3',
'인텔 CPU종류 코어i3 소켓 구분 인텔(소켓1700) 코어 수 P4코어 스레드 수 8스레드 메모리 규격 DDR5',r=>r.specs.coreCount===4)
check('메인보드 일반-ATX 추출','mb','ASRock H77 Pro4',
'제품 분류 인텔 CPU용 CPU 소켓 인텔(소켓1155) 메모리 종류 DDR3 폼팩터 일반-ATX (30.5 x 24.4cm)',r=>r.specs.formFactor==='ATX')
check('메인보드 embedded 제외','mb','ASUS Tinker Edge R',
'제품 분류 임베디드 폼팩터 Pico-iTX 메모리 종류 LPDDR4',r=>!r.eligibility.eligible)
check('CPU 내장형 메인보드 제외','mb','ASRock N100M',
'제품 분류 인텔 CPU용 CPU 소켓 인텔(CPU내장) 메모리 종류 DDR4 폼팩터 M-ATX',r=>!r.eligibility.eligible)
check('케이스 VGA 길이 최대 추출','case','3RSYS J210',
'제품 분류 ATX 케이스 지원보드규격 ATX ○ M-ATX ○ M-ITX ○ VGA 길이 최대 350mm CPU쿨러 높이 최대 157mm 케이스 크기 미들타워',
 r=>r.specs.maxGpuLengthMm===350 && r.specs.maxCoolerHeightMm===157)
check('케이스 VGA 범위 숫자 추정 금지','case','1stPlayer SP5',
'제품 분류 M-ATX 케이스 지원보드규격 M-ATX ○ M-ITX ○ VGA 길이 295~320mm CPU쿨러 높이 140mm 케이스 크기 미니타워',
 r=>r.specs.maxGpuLengthMm===undefined)
const cond={name:'1stPlayer SP5',specs:'제품 분류 M-ATX 케이스 지원보드규격 M-ATX ○ M-ITX ○ VGA 길이 295~320mm CPU쿨러 높이 140mm 케이스 크기 미니타워 파워 장착 길이 140mm 지원파워규격 표준-ATX'}
let status=assessAutoRecommendationCandidate('case',cond,normalizeComponent('case',cond))
assert.equal(status.status,'unverified');assert.ok(status.reasons.includes('unverified:conditional-dimension-range'));passed++;console.log('PASS 케이스 범위 후보 제외')
const adapter={name:'SSD 변환 컨버터',specs:'제품분류 내장형SSD 상세분류 변환 컨버터 폼팩터 M.2 (2280)'}
status=assessAutoRecommendationCandidate('ssd',adapter,normalizeComponent('ssd',adapter))
assert.equal(status.status,'excluded');passed++;console.log('PASS 주변기기 후보 제외')
const unverified={name:'SATA SSD',specs:'제품분류 내장형SSD 용량 500GB'}
status=assessAutoRecommendationCandidate('ssd',unverified,normalizeComponent('ssd',unverified))
assert.equal(status.status,'unverified');assert.ok(status.reasons.includes('unverified:interfaceType'));passed++;console.log('PASS 인터페이스 미확인 후보 제외')
const ssd={name:'SATA SSD',specs:'제품분류 내장형SSD 용량 500GB 인터페이스 SATA3 (6Gb/s)'}
status=assessAutoRecommendationCandidate('ssd',ssd,normalizeComponent('ssd',ssd))
assert.equal(status.status,'candidate');passed++;console.log('PASS 명시적 인터페이스 1차 후보')
console.log(`PASS: 3단계 정확성·보수적 후보 선별 테스트 ${passed}개`)
