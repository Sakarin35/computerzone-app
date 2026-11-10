const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
let ts; try { ts = require('typescript') } catch { ts = require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript') }
const root = __dirname;
const cache = new Map();
function loadTS(filename) {
  filename = path.resolve(root, filename);
  if (cache.has(filename)) return cache.get(filename).exports;
  const source = fs.readFileSync(filename, 'utf8');
  const js = ts.transpileModule(source, {fileName: filename,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
  const module = {exports:{}}; cache.set(filename,module);
  const base = path.dirname(filename);
  const localRequire = name => name.startsWith('.') ? loadTS(path.resolve(base,name)+'.ts') : require(name);
  const run = new Function('module','exports','require',js);
  run(module,module.exports,localRequire);
  return module.exports;
}
const {validateRecommendedBuild} = loadTS('./lib/recommendation-build-validator.ts');
const {getCpuSocket} = loadTS('./lib/benchmark-data-updated.ts');
const {getMbSocket} = loadTS('./lib/get-mb-socket.ts');
const c=(id,name,price,specs='')=>({id,name,price,specs});
const valid={
 cpu:c('cpu','AMD 라이젠5 7600',230000),
 vga:c('gpu','MSI 지포스 RTX 5060 8GB',450000),
 mb:c('mb','ASUS B650M 메인보드 DDR5 AM5',160000),
 memory:c('ram','삼성 DDR5-5600 16GB 데스크탑 메모리',85000),
 ssd:c('ssd','SK하이닉스 NVMe SSD 1TB',115000),
 power:c('power','마이크로닉스 파워서플라이 650W 80PLUS BRONZE',80000),
 case:c('case','미들타워 PC 케이스 ATX',60000),
 cooler:c('cooler','CPU 공랭 쿨러 AM5 120mm',38000)
};
let n=0;
function check(name,fn){try{fn();console.log('PASS',name);n++}catch(err){console.error('FAIL',name,err);process.exitCode=1}}
check('라이젠 5800X3D = AM4',()=>assert.equal(getCpuSocket('AMD 라이젠7 5800X3D'),'AM4'));
check('라이젠 7800X3D = AM5',()=>assert.equal(getCpuSocket('AMD 라이젠7 7800X3D'),'AM5'));
check('인텔 14세대 표기 = LGA1700',()=>assert.equal(getCpuSocket('인텔 코어i5-14세대 14600KF'),'LGA1700'));
check('인텔 Core Ultra = LGA1851',()=>assert.equal(getCpuSocket('인텔 코어 울트라 7 265K'),'LGA1851'));
check('B850 소켓 = AM5',()=>assert.equal(getMbSocket('ASUS B850M GAMING 메인보드'),'AM5'));
check('Z890 소켓 = LGA1851',()=>assert.equal(getMbSocket('ASUS Z890 GAMING 메인보드'),'LGA1851'));
check('정상 8부품 견적 통과',()=>assert.equal(validateRecommendedBuild(valid,'mid-b').ok,true));
check('예산 초과 거부',()=>assert.equal(validateRecommendedBuild(valid,'mid-low').ok,false));
check('메인보드 누락 거부',()=>{const bad={...valid};delete bad.mb;assert.equal(validateRecommendedBuild(bad,'mid-b').ok,false)});
check('CPU/MB 소켓 불일치 거부',()=>{const bad={...valid,mb:c('mb2','ASUS Z790 메인보드 DDR5 LGA1700',160000)};assert.equal(validateRecommendedBuild(bad,'mid-b').ok,false)});
check('DDR4/DDR5 불일치 거부',()=>{const bad={...valid,memory:c('ram2','삼성 DDR4-3200 16GB 데스크탑 메모리',65000)};assert.equal(validateRecommendedBuild(bad,'mid-b').ok,false)});
check('어댑터 SSD 거부',()=>{const bad={...valid,ssd:c('ssd2','USB-SATA SSD 어댑터 1TB',50000)};assert.equal(validateRecommendedBuild(bad,'mid-b').ok,false)});
check('그래픽카드 누락 거부',()=>{const bad={...valid};delete bad.vga;assert.equal(validateRecommendedBuild(bad,'mid-b').ok,false)});
check('전력 규격 미확인 파워 거부',()=>{const bad={...valid,power:c('p2','파워서플라이 스페셜 모델',50000)};assert.equal(validateRecommendedBuild(bad,'mid-b').ok,false)});
check('써멀패드는 쿨러로 인정되지 않음',()=>{const bad={...valid,cooler:c('tpad','Thermalright ODYSSEY THERMAL PAD 85x45',26000,'CPU LGA1700 쿨러 지원')}; const v=validateRecommendedBuild(bad,'mid-b');assert.equal(v.ok,false);assert.match(v.reasons.join(' '),/CPU 냉각장치가 아닌 제품/)});
check('써멀그리스는 쿨러로 인정되지 않음',()=>{const bad={...valid,cooler:c('paste','Arctic MX-6 Thermal Paste CPU',19000,'AM5 지원')};assert.equal(validateRecommendedBuild(bad,'mid-b').ok,false)});
check('케이스 팬 단품은 쿨러로 인정되지 않음',()=>{const bad={...valid,cooler:c('fan','120mm RGB 케이스 팬 CPU 쿨러 냉각용',19000,'AM5 지원')};assert.equal(validateRecommendedBuild(bad,'mid-b').ok,false)});
check('실제 공랭 쿨러는 허용',()=>assert.equal(validateRecommendedBuild(valid,'mid-b').ok,true));
check('소켓 정보 없는 쿨러는 확인 필요',()=>{const bad={...valid,cooler:c('unknown','DEEPCOOL AG400 CPU 공랭쿨러',38000)};assert.equal(validateRecommendedBuild(bad,'mid-b').ok,false)});
check('Mini-ITX 설문에 M-ATX 메인보드 거부',()=>{const mismatch={...valid,mb:c('mb-matx','COLORFUL BATTLE-AX B760M-K V20 D5 STCOM',130000,'LGA1700 DDR5'),cpu:c('i5','인텔 코어i5-14세대 14600KF',300000),cooler:c('cool','DEEPCOOL AG400 CPU 공랭쿨러 LGA1700',40000)};const result=validateRecommendedBuild(mismatch,'mid-c',false,'mini-itx');assert.equal(result.ok,false);assert.match(result.reasons.join(' '),/Mini-ITX/)});
console.log(`${n} tests passed`);
