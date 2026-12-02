/* npm install 후 실행: node tests/physical-verification.test.cjs */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname,'..');
const modules = {};
function load(relative) {
  if (modules[relative]) return modules[relative];
  const pathname = path.join(root, relative+'.ts');
  const src=fs.readFileSync(pathname,'utf8');
  const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
  const module={exports:{}};
  modules[relative]=module.exports;
  const dependencies = {
    './get-mb-socket': 'lib/get-mb-socket',
    './benchmark-data-updated': 'lib/benchmark-data-updated',
    './cpu-cooler-eligibility':'lib/cpu-cooler-eligibility',
    './physical-compatibility':'lib/physical-compatibility',
    './recommendation-ranking':'lib/recommendation-ranking',
    './fetch-components':'lib/fetch-components',
  };
  function stubRequire(name){
    if(name==='./benchmark-data-updated') return {getCpuSocket:(n) => {
      const s=n.toLowerCase();
      if (/i5-?14600/.test(s)) return 'LGA1700';
      if (/ryzen.?7.?7800/.test(s)) return 'AM5';
      return 'Unknown';
    }};
    if(name==='./recommendation-ranking') return {rankComponentsForRecommendation: (arr) => arr.map(x=>({tier:/thermal pad/i.test(x.name)?'excluded':'standard'}))};
    if(dependencies[name]) return load(dependencies[name]);
    throw new Error('Missing test import '+name)
  }
  new Function('require','module','exports',js)(stubRequire,module,module.exports);
  modules[relative]=module.exports;
  return module.exports;
}
const {checkPhysicalCompatibility} = load('lib/physical-compatibility');
const {validateRecommendedBuild} = load('lib/recommendation-build-validator');
const {getRamCapacityGb,getSsdCapacityGb} = load('lib/requirement-capacity');
const part=(id,name,price,specs='')=>({id,name,price,specs,description:''});
const build={
  cpu:part('cpu','Intel Core i5-14600KF',280000),
  mb:part('mb','COLORFUL B760M-K D5',140000,'LGA1700 DDR5 M-ATX'),
  memory:part('ram','DDR5 32GB (16GBx2)',120000,'DDR5'),
  ssd:part('ssd','SSD 1TB',110000,'PCIe 4.0'),
  vga:part('gpu','RTX 5060 Ti',530000,'GPU length: 285mm'),
  power:part('psu','750W ATX Power',120000,'파워 길이: 160mm'),
  case:part('case','Mini case',110000,'지원 메인보드: mini-itx, m-atx; GPU 장착 길이: 340mm; CPU 쿨러 높이: 170mm; 파워 장착 길이: 200mm; 파워 규격: ATX, SFX'),
  cooler:part('cooler','DEEPCOOL AK400 CPU cooler',40000,'LGA1700, 쿨러 높이: 155mm'),
};
const base=checkPhysicalCompatibility(build);
assert.deepEqual(base.errors,[],base.errors.join('; '));
assert.equal(getRamCapacityGb(build.memory),32);
assert.equal(getSsdCapacityGb(build.ssd),1024);
const overall=validateRecommendedBuild(build,'mid-b',false,'');
assert.equal(overall.ok,true,overall.reasons.join('; '));
function expectError(changes,text){const result=checkPhysicalCompatibility({...build,...changes}); assert.ok(result.errors.some(x=>x.includes(text)),JSON.stringify(result));}
expectError({cooler:part('thermal','Thermalright ODYSSEY THERMAL PAD',15000)},'쿨러가 아닌');
expectError({vga:part('gpu','RTX 5060 Ti',530000,'GPU length: 355mm')},'GPU 장착 길이 초과');
expectError({power:part('psu','750W ATX Power',120000,'파워 길이: 230mm')},'파워서플라이 길이 초과');
expectError({mb:part('mb','ATX mainboard',150000,'LGA1700 DDR5 ATX')},'메인보드의 케이스');
expectError({mb:part('mb','AM5 board',150000,'AM5 DDR5 M-ATX')},'소켓 불일치');
expectError({memory:part('ram','DDR4 32GB',100000,'DDR4')},'DDR 규격 불일치');
const missing=checkPhysicalCompatibility({...build,vga:part('gpu','RTX 5060 Ti',530000,'VRAM 8GB')});
assert.ok(missing.unverified.some(x=>x.includes('GPU 실제 길이')));
assert.equal(missing.errors.some(x=>x.includes('GPU 장착 길이')) ,false);
assert.equal(validateRecommendedBuild(build,'mid-low').ok,false,'Budget exceeded should be rejected');
console.log('PASS: realistic physical conflicts, unknown specifications, budget & capacities');
