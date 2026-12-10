/** Offline only: read existing verified backup, or bundled sample. No live Firestore reads/writes. */
import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import {createRequire} from 'node:module'
import {readAndVerifyManifest,latestBackupDirectory,CATEGORY_TO_SLOT,CATEGORIES} from '../step3/common.mjs'
import {decodeValue} from '../step3/firestore-codec.mjs'
const {load}=createRequire(import.meta.url)('./load-evidence.cjs')
const {readRecommendationEvidence}=load('recommendation-spec-evidence')
const {readCpuPower,readGpuPower,POWER_POLICY}=load('system-power')
const {isAutoRecommendationCandidate}=load('step4-auto-recommendation-policy')
const args=process.argv.slice(2)
if(args.includes('--help')){console.log('node scripts/step5/audit-power-evidence.mjs [--backup <existing directory> | --fixture] [--output <new JSON path>]');process.exit(0)}
let backup=null,fixture=false,output=null
for(let i=0;i<args.length;i++){const a=args[i];if(a==='--fixture')fixture=true;else if(a==='--backup'||a==='--output'){const v=args[++i];if(!v||v.startsWith('--'))throw Error('Missing value '+a);if(a==='--backup')backup=v;else output=v}else throw Error('Unknown option '+a)}
if(fixture&&backup)throw Error('Choose one input')
const summary={format:'computerzone-step5d-evidence-v1',policy:POWER_POLICY,source:null,scope:fixture?'bundled raw sample only':'historical local backup, not live DB',total:0,categories:{}}
for(const category of CATEGORIES)summary.categories[category]={total:0,candidate:0,screeningMissing:0,fields:{},candidateFields:{},powerBasis:{},candidatePowerBasis:{}}
const bump=(obj,key)=>obj[key]=(obj[key]||0)+1
function add(category,data){
 const slot=CATEGORY_TO_SLOT[category];if(!slot)throw Error('Unexpected category '+category)
 const stats=summary.categories[category];stats.total++;summary.total++
 const candidate=isAutoRecommendationCandidate(data);if(candidate)stats.candidate++
 if(!data.catalogScreening)stats.screeningMissing++
 const view=readRecommendationEvidence(slot,data)
 for(const [key,e] of Object.entries(view.evidence)){
   const f=stats.fields[key]??(stats.fields[key]={});bump(f,e.source)
   if(candidate){const f=stats.candidateFields[key]??(stats.candidateFields[key]={});bump(f,e.source)}
 }
 if(slot==='cpu'||slot==='vga'){
   const e=slot==='cpu'?readCpuPower(data):readGpuPower(data)
   const key=e.source+' / '+e.meaning;bump(stats.powerBasis,key);if(candidate)bump(stats.candidatePowerBasis,key)
 }
}
if(fixture){
 const file=path.resolve('tests/fixtures/firestore-sample-specs.json');summary.source=file
 for(const p of JSON.parse(fs.readFileSync(file,'utf8')))add(p.category,p)
}else{
 const dir=path.resolve(backup||await latestBackupDirectory());const {manifest,filePath}=await readAndVerifyManifest(dir)
 summary.source={backup:dir,sha256:manifest.sha256,completedAt:manifest.completedAt}
 const seen=new Set()
 for await(const line of readline.createInterface({input:fs.createReadStream(filePath),crlfDelay:Infinity})){
   if(!line.trim())continue
   const rec=JSON.parse(line)
   if(!CATEGORY_TO_SLOT[rec.category]||typeof rec.productId!=='string'||rec.path!==`crawled_components/${rec.category}/items/${rec.productId}`||seen.has(rec.path))throw Error('Invalid or duplicate backup record')
   seen.add(rec.path);add(rec.category,decodeValue(rec.data))
 }
 if(summary.total!==manifest.totalDocuments||CATEGORIES.some(c=>summary.categories[c].total!==manifest.categories[c].documents))throw Error('Backup count mismatch')
}
console.log(JSON.stringify(summary,null,2))
if(output){fs.writeFileSync(path.resolve(output),JSON.stringify(summary,null,2)+'\n',{flag:'wx'});console.error('Aggregate report saved: '+output)}
