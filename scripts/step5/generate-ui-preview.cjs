/** Offline preview generator. Synthetic test data only, no Firebase or provider. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {load}=require('./load-benchmark.cjs');
const {identifyBenchmarkModel:identify}=load('benchmark-model-identity');
const {createBenchmarkCatalog}=load('benchmark-evidence-catalog');
const {BENCHMARK_METRICS}=load('recommendation-benchmark-policy');
const {selectRecommendationBuild}=load('recommendation-ai-selection');
const {searchRecommendationBudgetAlternative}=load('recommendation-build-search');
const {projectRecommendationResult,projectBudgetAlternative}=load('recommendation-result-view');
const screen={status:'candidate',autoRecommendationCandidate:true};
const p=(id,category,name,price,specsData,specs='')=>({id,category,name,price,specsData,specs,catalogScreening:{...screen}});
const c=(id,name,price,socket='AM5',brand='AMD',igpu=true)=>p(id,'Cpu',name,price,{cpuBrand:brand,socket,ddr:'DDR5',hasIntegratedGpu:igpu},'CPU 종류 데스크탑용');
const g=(id,label,price,brand='NVIDIA',vram=12,length=250,name=label+' '+vram+'GB',specs='')=>p(id,'Vga',name,price,{chipsetBrand:brand,gpuModel:label,vramGb:vram,gpuLengthMm:length,gpuThicknessSlots:2,gpuRecommendedPsuW:550,gpuRequiresAuxPower:true,gpuAuxConnectors:[{type:'PCIE_8',count:1}]},specs||`칩셋 제조사 ${brand}`);
const base=()=>({cpu:[c('cpu1','AMD Ryzen 5 7600',200000),c('cpu2','AMD Ryzen 7 7700',280000),c('intel','Intel Core i5 14400',250000,'LGA1700','Intel')],vga:[g('a1','RTX 5070',780000),g('a2','RTX 5070',750000,'NVIDIA',12,320),g('b','RX 9070',700000,'AMD',16),g('c','RTX 5060 Ti',550000,'NVIDIA',16),g('d','RX 9060 XT',460000,'AMD',16),g('e','RTX 5060',340000,'NVIDIA',8),g('f','RTX 5050',260000,'NVIDIA',8)],
mb:[p('mb','M.B','B650 board',110000,{socket:'AM5',ddr:'DDR5',formFactor:'MATX',memorySlots:4,maxMemoryGb:128,m2Slots:1,m2SlotCapabilities:[{supportedProtocols:['NVMe'],supportedLengthsMm:[80]}],m2SlotInventoryComplete:true},'CPU 소켓 AM5\n폼팩터 M-ATX')],
memory:[p('ram','Memory','DDR5 16GB',60000,{ddr:'DDR5',capacityGb:16,moduleCount:2},'사용 장치 데스크탑용\n제품 분류 DDR5')],ssd:[p('ssd','SSD','SSD 1TB',70000,{capacityGb:1024,interfaceType:'M.2',ssdM2Protocol:'NVMe',ssdM2LengthMm:80},'제품 분류 내장형 SSD\n인터페이스 M.2 (NVMe)')],
power:[p('power','Power','ATX 650W Bronze',70000,{psuWatt:650,psuEfficiencyGrade:'bronze',psuFormFactor:'ATX',psuLengthMm:140,psuGpuConnectors:[{type:'PCIE_8',count:1}],psuGpuConnectorInventoryComplete:true},'제품 분류 ATX 파워')],case:[p('case','Case','Mid tower',50000,{caseSize:'미들타워',supportedMotherboards:['MATX','ITX'],maxGpuLengthMm:300,maxGpuThicknessSlots:3,maxCoolerHeightMm:160,maxPsuLengthMm:160,supportedPsuFormFactors:['ATX']},'제품 분류 PC케이스\n케이스 크기 미들타워')],cooler:[p('cooler','Cooler','Air CPU cooler',30000,{coolerType:'air',coolerRatedThermalW:300,sockets:['AM5'],coolerHeightMm:150},'제품 종류 CPU 쿨러')]});
const plan={schemaVersion:2,purpose:'gaming',workload:'qhd',maxBudget:1500000,minRamGB:16,minSsdGB:1000,caseSize:'mid-tower',cpuBrand:'any',gpuBrand:'any',graphicsMode:'discrete',allocation:{mode:'custom',limits:{cpu:300000,gpu:800000,ram:100000,ssd:100000,others:200000}},coolingPreference:'any'};
// actual support price is 260k (others), adjust default to fit: total 1.6M
const manual={...plan,maxBudget:1600000,allocation:{mode:'custom',limits:{...plan.allocation.limits,others:300000}}};
const balanced={...manual,allocation:{mode:'balanced'}};
const series=(metric)=>({id:metric,metric,publisher:'OFFLINE FIXTURE',sourceUrl:'https://example.invalid/test',testVersion:'v1',configuration:'fixture',cohort:'fixture',statistic:'median',unit:BENCHMARK_METRICS[metric].unit,scope:'component',method:'public-component-aggregate',collectedAt:'2026-12-10T00:00:00.000Z',reuseBasis:'synthetic only',reviewedBy:'fixture'});
const key=(slot,part)=>{const r=identify(slot,part);assert.equal(r.ok,true,JSON.stringify(r));return r.identity.key};
const scores={cpu1:100,cpu2:150,intel:130,a1:250,a2:250,b:300,c:200,d:180,e:160,f:140};
function dataset(parts=base(),override={}){const seriesList=['cpu-profile-8','time-spy-graphics','passmark-cpu-mark','passmark-g3d-mark'].map(series),seen=new Set(),observations=[];
 for(const slot of ['cpu','vga'])for(const x of parts[slot]){const r=identify(slot,x);if(!r.ok)continue;const k=r.identity.key;const metric=slot==='cpu'?'cpu-profile-8':'time-spy-graphics';if(seen.has(k))continue;seen.add(k);const score=override[x.id]??scores[x.id];if(score===undefined)continue;observations.push({seriesId:metric,modelKey:k,score,sampleCount:20,sourceUrl:'https://example.invalid/test'},{seriesId:slot==='cpu'?'passmark-cpu-mark':'passmark-g3d-mark',modelKey:k,score:1000-score,sampleCount:20,sourceUrl:'https://example.invalid/test'})}
 return {schemaVersion:1,datasetVersion:'fixture-v4',kind:'fixture',series:seriesList,activeSeries:Object.fromEntries(seriesList.map(s=>[s.metric,s.id])),observations};}
const cat=(d)=>createBenchmarkCatalog(d,{allowFixture:true});

async function generate(){
 const a=base();for(const p of a.cpu)p.specsData.cpuMaxPowerW=100;for(const p of a.vga)p.specsData.gpuPowerW=200;
 const d=cat(dataset(a));const result=projectRecommendationResult(await selectRecommendationBuild(a,manual,d,{allowFixture:true}),{allowFixturePreview:true});
 assert.equal(result.kind,'selected');assert.equal(result.fixture,true);
 const narrow={...manual,allocation:{mode:'custom',limits:{cpu:300000,gpu:900000,ram:100000,ssd:100000,others:200000}}};
 // Actual support others are 260k; the same total can be reallocated.
 const alternative=projectBudgetAlternative(searchRecommendationBudgetAlternative(a,narrow,d,{allowFixture:true}),{allowFixturePreview:true});
 assert.equal(alternative.kind,'proposal');assert.equal(alternative.additionalBudget,0);
 const empty=projectRecommendationResult(await selectRecommendationBuild(a,manual,cat({...dataset(a),observations:[]}),{allowFixture:true}),{allowFixturePreview:true});assert.equal(empty.kind,'empty');
 return {plan:manual,alternativePlan:narrow,result,alternative,empty};
}
module.exports={generate,base,dataset,manual,balanced};
if(require.main===module)generate().then(x=>fs.writeFileSync(path.join(__dirname,'../../data/recommendation-v2-preview.json'),JSON.stringify(x,null,2)+'\n')).catch(e=>{console.error(e);process.exitCode=1});
