/** Offline aggregate audit of declared support evidence, not actual certification or build readiness. */
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import {createRequire} from 'node:module'
import {readAndVerifyManifest,latestBackupDirectory,CATEGORY_TO_SLOT,CATEGORIES} from '../step3/common.mjs'
import {decodeValue} from '../step3/firestore-codec.mjs'
const {load}=createRequire(import.meta.url)('./load-benchmark.cjs')
const {readPsuEfficiencyGrade,readCoolerThermalRating,SUPPORT_POLICY_VERSION}=load('recommendation-support-policy')
const {readCpuPower,readPsuRating}=load('system-power')
const {isAutoRecommendationCandidate}=load('step4-auto-recommendation-policy')
const {isExplicitNonNewProduct}=load('recommendation-plan-constraints')
const args=process.argv.slice(2);let backup=null,fixture=false,output=null
if(args.includes('--help')){console.log('node scripts/step5/audit-support-policy.mjs [--fixture | --backup <existing directory>] [--output <new JSON path>]');process.exit(0)}
for(let i=0;i<args.length;i++){const a=args[i];if(a==='--fixture')fixture=true;else if(a==='--backup'||a==='--output'){const v=args[++i];if(!v||v.startsWith('--'))throw Error('Missing value '+a);if(a==='--backup')backup=v;else output=v}else throw Error('Unknown option '+a)}
if(fixture&&backup)throw Error('Choose one input')
const stats=()=>({total:0,candidate:0,screeningMissing:0,explicitNonNew:0,all:{},candidateNew:{}})
const report={format:'computerzone-step5g-support-audit-v1',policyVersion:SUPPORT_POLICY_VERSION,scope:fixture?'bundled sample only':'historical local backup, not live DB',source:null,totalDocuments:0,categories:{Cpu:stats(),Power:stats(),Cooler:stats()},registryVerified:false,coolingMeasured:false}
const perCategory=Object.fromEntries(CATEGORIES.map(c=>[c,0])),bump=(o,k)=>o[k]=(o[k]||0)+1
function add(category,data){
 if(!Object.hasOwn(perCategory,category))throw Error('Unknown category')
 report.totalDocuments++;perCategory[category]++
 if(!Object.hasOwn(report.categories,category))return
 const s=report.categories[category],candidate=isAutoRecommendationCandidate(data),nonNew=isExplicitNonNewProduct(data.name)
 s.total++;if(candidate)s.candidate++;if(!data.catalogScreening)s.screeningMissing++;if(nonNew)s.explicitNonNew++
 let key
 if(category==='Power'){const g=readPsuEfficiencyGrade(data),w=readPsuRating(data);key=`grade:${g.value??g.source} / gradeSource:${g.source} / ratedW:${w.value===null?'missing':'present'}`}
 else if(category==='Cooler'){const r=readCoolerThermalRating(data);key=`thermal:${r.value===null?r.source:'present'} / source:${r.source}`}
 else{const b=readCpuPower(data);key=`power:${b.watts===null?'missing':b.field==='cpuMaxPowerW'?'explicit-max':'reference-only'} / source:${b.source}`}
 bump(s.all,key);if(candidate&&!nonNew)bump(s.candidateNew,key)
}
if(fixture){report.source='tests/fixtures/firestore-sample-specs.json';for(const p of JSON.parse(fs.readFileSync(report.source,'utf8')))add(p.category,p)}
else{
 const dir=path.resolve(backup||await latestBackupDirectory()),{manifest,filePath}=await readAndVerifyManifest(dir);report.source={sha256:manifest.sha256,completedAt:manifest.completedAt};const seen=new Set()
 for await(const line of readline.createInterface({input:fs.createReadStream(filePath),crlfDelay:Infinity})){if(!line.trim())continue;const r=JSON.parse(line);if(!Object.hasOwn(CATEGORY_TO_SLOT,r.category)||typeof r.productId!=='string'||r.path!==`crawled_components/${r.category}/items/${r.productId}`||seen.has(r.path))throw Error('Invalid or duplicate record');seen.add(r.path);add(r.category,decodeValue(r.data))}
 if(report.totalDocuments!==manifest.totalDocuments||CATEGORIES.some(c=>perCategory[c]!==manifest.categories[c].documents))throw Error('Backup count mismatch')
}
console.log(JSON.stringify(report,null,2));if(output)fs.writeFileSync(path.resolve(output),JSON.stringify(report,null,2)+'\n',{flag:'wx'})
