const assert=require('node:assert/strict');const fs=require('node:fs');const path=require('node:path');let ts;try{ts=require('typescript')}catch{ts=require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript')};const cache=new Map();function load(file){file=path.resolve(__dirname,file);if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);const js=ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;new Function('module','exports','require',js)(m,m.exports,n=>n.startsWith('.')?load(path.resolve(path.dirname(file),n)+'.ts'):require(n));return m.exports}
const {recommendFromPresets}=load('./lib/preset-based-recommender.ts');const {validateRecommendedBuild}=load('./lib/recommendation-build-validator.ts');const p=(id,name,price,specs='')=>({id,name,price,specs});const data={
 Cpu:[p('cpu1','AMD 라이젠5 7500F 라파엘',180000),p('cpu2','인텔 코어i5-13400F 정품',250000)],
 Vga:[p('vga1','MSI 지포스 RTX 5060 8GB',450000)],
 'M.B':[p('m1','ASUS PRIME B650M-A 메인보드 AM5 DDR5',150000),p('m2','ASUS PRIME Z790 메인보드 LGA1700 DDR5',200000)],
 Memory:[p('mem1','삼성 DDR5-5600 16GB 데스크탑 메모리',70000),p('mem2','삼성 DDR4-3200 16GB 데스크탑 메모리',55000)],
 SSD:[p('ssd1','삼성 990 EVO M.2 NVMe SSD 1TB 2280',110000)],
 Power:[p('pow1','마이크로닉스 Classic II 650W 80PLUS BRONZE 파워서플라이',85000)],
 Case:[p('case1','DAVEN 미들타워 PC 케이스 ATX',60000)],
 Cooler:[p('cool1','DEEPCOOL AG400 CPU 공랭쿨러 AM5',40000)]}
const got=recommendFromPresets('mid-a','gaming','no-preference',data);
assert.ok(got,'실제로 완성 견적을 생성해야 한다');const val=validateRecommendedBuild(got,'mid-a');assert.ok(val.ok,val.reasons.join(','));assert.match(got.cpu.name,/7500f/i);assert.match(got.vga.name,/5060/i);assert.match(got.mb.name,/b650/i);assert.match(got.memory.name,/ddr5/i);console.log('PASS: 실제 프리셋 → 전체 8부품 + AM5/DDR5 + 예산 검증',val.total);

const badData={...data,Cooler:[p('pad','Thermalright ODYSSEY THERMAL PAD 85x45',20000,'CPU 공랭 쿨러 AM5'),p('cool1','DEEPCOOL AG400 CPU 공랭쿨러 AM5',40000)]};
const safe=recommendFromPresets('mid-a','gaming','no-preference',badData);
assert.ok(safe,'정상 쿨러가 있으면 완성 견적은 생성돼야 함');
assert.doesNotMatch(safe.cooler.name,/thermal pad/i);
assert.match(safe.cooler.name,/ag400/i);
console.log('PASS: 써멀패드 혼합 DB에서도 실제 CPU 쿨러만 선택');
const onlyPads={...data,Cooler:[p('pad','Thermalright ODYSSEY THERMAL PAD 85x45',20000,'CPU 공랭 쿨러 AM5')]};
assert.equal(recommendFromPresets('mid-a','gaming','no-preference',onlyPads),null);
console.log('PASS: 실제 쿨러 없으면 부속품으로 견적을 완성하지 않음');
