/** Local verified backup or anonymized bundled fixture only. No Firestore calls. */
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import {createRequire} from 'node:module'
import {readAndVerifyManifest,latestBackupDirectory,CATEGORY_TO_SLOT,CATEGORIES} from '../step3/common.mjs'
import {decodeValue} from '../step3/firestore-codec.mjs'
const {load}=createRequire(import.meta.url)('./load-benchmark.cjs')
const {identifyBenchmarkModel,benchmarkScopeExclusion,BENCHMARK_MODEL_IDENTITY_VERSION}=load('benchmark-model-identity'),{createBenchmarkCatalog}=load('benchmark-evidence-catalog'),{benchmarkPolicy,BENCHMARK_POLICY_VERSION}=load('recommendation-benchmark-policy'),{PURPOSES,listWorkloads}=load('workload-policy'),{isAutoRecommendationCandidate}=load('step4-auto-recommendation-policy')
const {isExplicitNonNewProduct}=load('recommendation-plan-constraints')
const args=process.argv.slice(2);if(args.includes('--help')){console.log('node scripts/step5/audit-benchmark-evidence.mjs [--backup <existing directory> | --fixture] [--dataset <reviewed JSON>] [--output <new JSON path>]');process.exit(0)}
let backup=null,fixture=false,output=null,dataset='data/benchmarks/benchmark-dataset.empty.json'
for(let i=0;i<args.length;i++){const a=args[i];if(a==='--fixture')fixture=true;else if(['--backup','--dataset','--output'].includes(a)){const v=args[++i];if(!v||v.startsWith('--'))throw Error('Missing value '+a);if(a==='--backup')backup=v;else if(a==='--output')output=v;else dataset=v}else throw Error('Unknown option '+a)}
if(fixture&&backup)throw Error('Choose one input')
const catalog=createBenchmarkCatalog(JSON.parse(fs.readFileSync(dataset,'utf8')))
const work=Object.keys(PURPOSES).flatMap(p=>listWorkloads(p).map(w=>({purpose:p,workload:w.id})))
const counts=()=>({total:0,candidate:0,screeningMissing:0,explicitNonNew:0,candidateExplicitNonNew:0,scopeExcluded:0,scopeReasons:{},scopeIncluded:0,scopeIncludedIdentified:0,candidateScopeExcluded:0,candidateScopeIncludedIdentified:0,identified:0,candidateIdentified:0,reasons:{},candidateReasons:{},workloads:Object.fromEntries(work.map(w=>[w.workload,{metric:null,activeSeries:null,covered:0,candidateCovered:0}]))})
const report={format:'computerzone-step5e3-audit-v1',scope:fixture?'anonymized fixture only':'historical local backup, not live DB',source:null,datasetVersion:catalog.datasetVersion,benchmarkPolicyVersion:BENCHMARK_POLICY_VERSION,modelIdentityVersion:BENCHMARK_MODEL_IDENTITY_VERSION,seriesCount:catalog.seriesCount,observationCount:catalog.observationCount,totalDocuments:0,core:{cpu:counts(),vga:counts()}}
const perCategory=Object.fromEntries(CATEGORIES.map(c=>[c,0])),models={cpu:new Set(),vga:new Set()};const bump=(o,k)=>o[k]=(o[k]||0)+1
for(const slot of ['cpu','vga'])for(const w of work){const metric=benchmarkPolicy(w.purpose,w.workload,slot).primary;report.core[slot].workloads[w.workload].metric=metric;report.core[slot].workloads[w.workload].activeSeries=catalog.activeSeries[metric]??null}
function add(category,data){const slot=CATEGORY_TO_SLOT[category];if(!slot)throw Error('unexpected category');report.totalDocuments++;perCategory[category]++;if(slot!=='cpu'&&slot!=='vga')return
 const c=report.core[slot],candidate=isAutoRecommendationCandidate(data);c.total++;if(candidate)c.candidate++;if(!data.catalogScreening)c.screeningMissing++
 const nonNew=isExplicitNonNewProduct(data.name);if(nonNew){c.explicitNonNew++;if(candidate)c.candidateExplicitNonNew++}
 const scope=benchmarkScopeExclusion(slot,data);if(scope){c.scopeExcluded++;bump(c.scopeReasons,scope);if(candidate)c.candidateScopeExcluded++}else c.scopeIncluded++
 const r=identifyBenchmarkModel(slot,data);if(!r.ok){bump(c.reasons,r.reason);if(candidate)bump(c.candidateReasons,r.reason);return}
 c.identified++;if(candidate)c.candidateIdentified++;models[slot].add(r.identity.key);if(!scope){c.scopeIncludedIdentified++;if(candidate)c.candidateScopeIncludedIdentified++}
 for(const w of work){const s=c.workloads[w.workload];if(!scope&&catalog.lookup(r.identity,s.metric)){s.covered++;if(candidate&&!nonNew)s.candidateCovered++}}
}
if(fixture){report.source='tests/fixtures/firestore-sample-specs.json';for(const p of JSON.parse(fs.readFileSync(report.source,'utf8')))add(p.category,p)}else{
 const dir=path.resolve(backup||await latestBackupDirectory());const {manifest,filePath}=await readAndVerifyManifest(dir);report.source={sha256:manifest.sha256,completedAt:manifest.completedAt};const seen=new Set()
 for await(const line of readline.createInterface({input:fs.createReadStream(filePath),crlfDelay:Infinity})){if(!line.trim())continue;const r=JSON.parse(line);if(!CATEGORY_TO_SLOT[r.category]||typeof r.productId!=='string'||r.path!==`crawled_components/${r.category}/items/${r.productId}`||seen.has(r.path))throw Error('invalid or duplicate record');seen.add(r.path);add(r.category,decodeValue(r.data))}
 if(report.totalDocuments!==manifest.totalDocuments||CATEGORIES.some(c=>perCategory[c]!==manifest.categories[c].documents))throw Error('backup count mismatch')
}
for(const slot of ['cpu','vga']){report.core[slot].distinctModels=models[slot].size;report.core[slot].modelKeys=[...models[slot]].sort()}
console.log(JSON.stringify(report,null,2));if(output)fs.writeFileSync(path.resolve(output),JSON.stringify(report,null,2)+'\n',{flag:'wx'})
