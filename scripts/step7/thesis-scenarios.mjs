/** Predeclared factorial/stratified design, not sampled from favorable results. */
const make=(id,purpose,workload,maxBudget,extra={})=>({id,stratum:purpose,plan:{schemaVersion:2,purpose,workload,maxBudget,minRamGB:purpose==='office'?16:32,minSsdGB:1000,caseSize:'no-preference',cpuBrand:'any',gpuBrand:'any',graphicsMode:purpose==='office'||workload==='cpu-rendering'?'prefer-integrated':'auto',allocation:{mode:'balanced'},coolingPreference:'any',...extra}});
export function thesisScenarios(){
 const rows=[];const add=(...args)=>rows.push(make(...args));
 for(const w of ['basic-office','multitasking','advanced-office'])for(const b of [600000,800000,1000000,1400000,1800000])add(`office-${w}-${b}`,'office',w,b,{minRamGB:w==='basic-office'?8:w==='multitasking'?16:32,minSsdGB:w==='basic-office'?500:1000});
 for(const [w,budgets] of [['fhd',[1000000,1500000]],['qhd',[1500000,2200000]],['4k',[2500000,3500000]]])for(const fps of [60,120,144,165,240])for(const b of budgets)add(`gaming-${w}-${fps}-${b}`,'gaming',w,b,{gamingTargetFps:fps,graphicsMode:'discrete',minRamGB:b<1500000?16:32});
 for(const [w,budgets] of [['photo-design',[800000,1000000,1200000,1500000,1800000,2200000,2500000]],['fhd-editing',[1000000,1200000,1500000,1800000,2200000,2500000,3000000]],['4k-editing',[1500000,2000000,2500000,3000000,3500000,4000000]]])for(const b of budgets)add(`creative-${w}-${b}`,'creative',w,b,{minRamGB:w==='4k-editing'?64:w==='photo-design'?16:32,minSsdGB:w==='4k-editing'?2000:1000});
 for(const w of ['modeling','cpu-rendering','gpu-rendering','complex-scene'])for(const b of [1200000,1800000,2500000,3500000,4500000])add(`render-${w}-${b}`,'rendering',w,b,{minRamGB:w==='complex-scene'?64:32,minSsdGB:w==='complex-scene'?2000:1000,graphicsMode:w==='cpu-rendering'?'prefer-integrated':'discrete'});
 const special=(id,p,w,b,extra)=>{const row=make(`special-${id}`,p,w,b,extra);row.stratum='special';rows.push(row)};
 for(const [id,b,limits] of [['direct-fhd',1500000,{cpu:350000,gpu:650000,ram:150000,ssd:100000,others:250000}],['direct-qhd',2000000,{cpu:450000,gpu:950000,ram:180000,ssd:120000,others:300000}],['direct-4k',3000000,{cpu:650000,gpu:1450000,ram:250000,ssd:200000,others:450000}]])special(id,'gaming',id.slice(7),b,{graphicsMode:'discrete',gamingTargetFps:165,allocation:{mode:'custom',limits}});
 special('direct-office','office','basic-office',900000,{minRamGB:16,minSsdGB:500,allocation:{mode:'custom',limits:{cpu:300000,gpu:0,ram:100000,ssd:100000,others:400000}}});
 special('intel','gaming','qhd',2300000,{cpuBrand:'intel',graphicsMode:'discrete',gamingTargetFps:144});
 special('amd','gaming','qhd',2300000,{cpuBrand:'amd',graphicsMode:'discrete',gamingTargetFps:144});
 special('nvidia','creative','4k-editing',3000000,{gpuBrand:'nvidia',graphicsMode:'discrete',minRamGB:64});
 special('radeon','gaming','4k',2800000,{gpuBrand:'amd',graphicsMode:'discrete',gamingTargetFps:120});
 special('air','rendering','cpu-rendering',2200000,{coolingPreference:'air'});
 special('liquid','rendering','cpu-rendering',3000000,{coolingPreference:'liquid'});
 special('mini','office','multitasking',1400000,{caseSize:'mini-tower'});
 special('itx','gaming','qhd',2500000,{caseSize:'mini-itx',graphicsMode:'discrete',gamingTargetFps:144});
 special('full','rendering','complex-scene',4000000,{caseSize:'full-tower',minRamGB:64});
 special('low-budget','gaming','4k',400000,{graphicsMode:'discrete',gamingTargetFps:165});
 special('capacity','creative','4k-editing',3500000,{minRamGB:64,minSsdGB:4000});
 return rows;
}
export function comparisonIds(rows){const counts={office:7,gaming:14,creative:9,rendering:9,special:6};return Object.entries(counts).flatMap(([group,n])=>{const list=rows.filter(r=>r.stratum===group),count=Math.min(n,list.length);return Array.from({length:count},(_,i)=>list[Math.floor((i+.5)*list.length/count)].id)})}
