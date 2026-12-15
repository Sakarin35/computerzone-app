/** Pure TS loader for offline audit and tests. Never loads Firebase, OpenAI or config. */
const fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve(__dirname,'../..'),cache=new Map();
const allowed=new Set(['quote-grounded-analysis','recommendation-system-quote','recommendation-hybrid','recommendation-system-replacement','recommendation-request-flight','recommendation-system-search','recommendation-quality-overlay','crawler-spec-enrichment','recommendation-system-api','recommendation-system-client-contract','component-categories','component-normalization','component-specs-schema','component-quality-specs','recommendation-ram-configuration','recommendation-ssd-performance','step4-auto-recommendation-policy','recommendation-spec-evidence','system-power','power-model-data','benchmark-data','compatibility-checker','benchmark-data-updated','benchmark-model-identity','recommendation-benchmark-policy','benchmark-evidence-catalog','recommendation-benchmark-eligibility','recommendation-candidate-search','recommendation-build-search','recommendation-ai-selection','recommendation-support-policy','recommendation-support-quality','recommendation-system-utility','recommendation-system-calibration','recommendation-survey-ui','recommendation-result-view','recommendation-plan','recommendation-budget','recommendation-plan-constraints','recommendation-workload-preset','step5-survey-constraints','recommendation-requirements','workload-policy','engineering-compatibility','step4-complete-pagination','recommendation-v2-catalog','recommendation-v2-catalog-cache','recommendation-v2-service','recommendation-v2-client-contract','benchmark-production-rights','recommendation-v2-handoff','recommendation-replacement']);
function load(name){
 if(!allowed.has(name))throw Error('Unsupported offline module: '+name);
 if(cache.has(name))return cache.get(name).exports;
 const filename=path.join(root,'lib',name+'.ts'),mod={exports:{}};cache.set(name,mod);
 const out=ts.transpileModule(fs.readFileSync(filename,'utf8'),{fileName:filename,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 if((out.diagnostics||[]).some(d=>d.category===ts.DiagnosticCategory.Error))throw Error('TS syntax error: '+name);
 new Function('module','exports','require',out.outputText)(mod,mod.exports,s=>{if(s.startsWith('./'))return load(s.slice(2));if(s.startsWith('@/lib/'))return load(s.slice(6));throw Error('External module blocked: '+s)});
 return mod.exports;
}
module.exports={load};
