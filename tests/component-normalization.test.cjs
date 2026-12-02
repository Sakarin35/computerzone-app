/* Run: NODE_PATH=$(npm root -g) node tests/component-normalization.test.cjs (or npm ci then node ...) */
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
let ts;try{ts=require('typescript')}catch{ts=require('/opt/nvm/versions/node/v22.16.0/lib/node_modules/typescript')}
const code=fs.readFileSync(path.resolve(__dirname,'../lib/component-normalization.ts'),'utf8');
const js=ts.transpileModule(code,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const mod={exports:{}};new Function('module','exports','require',js)(mod,mod.exports,require);
const {normalizeComponent}=mod.exports;
const samples=require('./fixtures/firestore-sample-specs.json');
const cats={'Case':'case','Cooler':'cooler','Cpu':'cpu','M.B':'mb','Memory':'memory','Power':'power','SSD':'ssd','Vga':'vga'};
const counts={};const passes=[];
for(const item of samples){const r=normalizeComponent(cats[item.category],item);counts[item.category]=(counts[item.category]||0)+1;passes.push({cat:item.category,type:r.eligibility.type,ok:r.eligibility.eligible,specs:r.specs});}
assert.equal(samples.length,24);
assert.deepEqual(samples.filter(x=>x.category==='Cooler').map(x=>normalizeComponent('cooler',x).eligibility.eligible),[true,false,false]);
assert.deepEqual(samples.filter(x=>x.category==='Power').map(x=>normalizeComponent('power',x).eligibility.eligible),[false,true,true]);
assert.deepEqual(samples.filter(x=>x.category==='Case').map(x=>normalizeComponent('case',x).eligibility.eligible),[true,false,true]);
const cases=samples.filter(x=>x.category==='Case');
assert.deepEqual(normalizeComponent('case',cases[0]).specs.supportedMotherboards,['ATX','MATX','ITX']);
assert.deepEqual(normalizeComponent('case',cases[2]).specs.supportedMotherboards,['EATX','ATX','MATX','ITX']);
assert.equal(normalizeComponent('case',cases[0]).specs.maxGpuLengthMm,420);
const mb=samples.filter(x=>x.category==='M.B');
assert.deepEqual(mb.map(x=>normalizeComponent('mb',x).specs.formFactor),['ITX','MATX','MATX']);
assert.deepEqual(mb.map(x=>normalizeComponent('mb',x).specs.socket),['AM4','LGA1151V2','AM5']);
const power=samples.filter(x=>x.category==='Power');
assert.deepEqual(power.map(x=>normalizeComponent('power',x).specs.psuWatt),[undefined,600,1700]);
assert.deepEqual(power.map(x=>normalizeComponent('power',x).specs.psuLengthMm),[undefined,140,200]);
const gpu=samples.filter(x=>x.category==='Vga');
assert.deepEqual(gpu.map(x=>normalizeComponent('vga',x).specs.gpuLengthMm),[280,246,251]);
const cooler=samples.filter(x=>x.category==='Cooler');
assert.ok(normalizeComponent('cooler',cooler[0]).specs.sockets.includes('AM4'));
const extras=[
 ['cooler','Thermalright AIO',`냉각 방식 수랭\n인텔 소켓\nLGA1851 ○ LGA1700 ○\nAMD 소켓\nAM5 ○ AM4 ○\n라디에이터 3열 라디에이터 길이 403mm 라디에이터 두께 27mm\n구성품 써멀컴파운드 ○`,'cpu-liquid-cooler',true],
 ['cooler','앱코 RAM 쿨러','제품 종류 RAM 쿨러 LED 라이트 ○','ram-cooler',false],
 ['cooler','3RSYS RAM 쿨러','제품 종류 RAM 쿨러 색상 화이트 A/S기간 1년','ram-cooler',false],
 ['cooler','발키리 써멀구리스','제품 종류 써멀컴파운드(그리스) 써멀유형 주사기형','thermal-material',false],
 ['cooler','3RSYS M.2 방열판','M.2 호환규격\nM.2 2280 ○\nM.2 방열판 타입\n양면 ○','m2-heatsink',false],
 ['case','ANIX 미니타워',`제품 분류 ATX 케이스\n지원보드규격\nM-ATX ○ M-ITX ○\nVGA 길이 320mm CPU쿨러 높이 140mm\n케이스 크기 미니타워 파워포함여부 파워미포함\n지원파워규격 표준-ATX`,'pc-case',true],
 ['case','AONE 라이저 케이블','제품 분류 액세서리 제품 상세 분류 라이저 케이블','case-accessory',false],
];
for(const [category,name,specs,type,ok] of extras){const r=normalizeComponent(category,{name,specs});assert.equal(r.eligibility.type,type,`${name}: ${JSON.stringify(r)}`);assert.equal(r.eligibility.eligible,ok,name)}
const aio=normalizeComponent('cooler',{name:extras[0][1],specs:extras[0][2]});assert.equal(aio.specs.radiatorClassMm,360);assert.equal(aio.specs.radiatorLengthMm,403);
const mini=normalizeComponent('case',{name:extras[5][1],specs:extras[5][2]});assert.deepEqual(mini.specs.supportedMotherboards,['MATX','ITX']);assert.equal(mini.specs.maxCoolerHeightMm,140);
console.log('PASS: 24 real raw Firestore sample specs + 7 user exceptions');console.log(JSON.stringify(passes,null,2));
