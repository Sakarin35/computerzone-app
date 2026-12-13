const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const {load}=require('../scripts/step5/load-benchmark.cjs');
const {catalogFailureDetails,readCompleteSlot}=load('recommendation-v2-catalog');
test('diagnostic identifies SDK codes without leaking arbitrary message data',()=>{
 assert.deepEqual(catalogFailureDetails(Object.assign(Error('7 PERMISSION_DENIED: secret-token'),{code:7})),{code:'7:PERMISSION_DENIED',reason:'permission-denied'});
 assert.deepEqual(catalogFailureDetails(Object.assign(Error('4 DEADLINE_EXCEEDED: private-path'),{code:4})),{code:'4:DEADLINE_EXCEEDED',reason:'deadline-or-timeout'});
 assert.deepEqual(catalogFailureDetails(Error('arbitrary secret')), {code:'unknown',reason:'unclassified'});
});
test('bad raw field still fails closed with category and row, without exposing field content',async()=>{
 await assert.rejects(()=>readCompleteSlot('cpu',async()=>[{id:'private-id',data:{specs:null}}]),e=>{assert.equal(e.message,'catalog projection Cpu row 1: invalid text evidence: specs');return true});
 await assert.rejects(()=>readCompleteSlot('memory',async()=>[{id:'private-id',data:{specsData:{x:new Date()}}}]),/catalog projection Memory row 1: non-JSON catalog evidence: specsData/);
});
// Exercise the actual Admin reader with mocked SDK modules. No network modules loaded.
async function rig(fail){
 const calls=[],logs=[],errors=[],env={COMPUTERZONE_V2_LIVE_READS:'true',COMPUTERZONE_V2_PROJECT_ID:'fixture',NEXT_PUBLIC_FIREBASE_PROJECT_ID:'fixture',COMPUTERZONE_V2_ALLOWED_UIDS:'owner'};
 const app={name:'computerzone-v2-read-only',options:{projectId:'fixture'}};
 const sdk={'firebase-admin/app':{getApps:()=>[app],initializeApp:()=>{throw Error('not needed')},applicationDefault:()=>({})},'firebase-admin/auth':{getAuth:()=>({verifyIdToken:async()=>({uid:'owner'})})},'firebase-admin/firestore':{FieldPath:{documentId:()=> 'id'},getFirestore:()=>db}};
 const db={collection:()=>({doc:category=>({collection:()=>({orderBy:()=>{let cursor=null;const q={category,startAfter:id=>{cursor=id;return q},limit:n=>({...q,cursor,n})};return q}})})}),runTransaction:async(fn,opt)=>{assert.deepEqual(opt,{readOnly:true});return fn({get:async q=>{calls.push(q.category);if(fail&&q.category==='M.B')throw Object.assign(Error('7 PERMISSION_DENIED: private'),{code:7});return {docs:[{id:'private-id',data:()=>({name:'fixture',price:10000})}]}}})}};
 const file=path.join(__dirname,'../lib/recommendation-v2-admin-reader.ts'),out=ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,mod={exports:{}};
 new Function('module','exports','require','process','console',out)(mod,mod.exports,n=>n.startsWith('./')?load(n.slice(2)):sdk[n],{env},{info:(...x)=>logs.push(x),error:(...x)=>errors.push(x)});
 const reader=await mod.exports.openV2AdminReader(new Request('http://localhost',{headers:{authorization:'Bearer fixture'}}));return {reader,calls,logs,errors};
}
test('live adapter reads all eight categories in one read-only transaction and reports progress',async()=>{const r=await rig(false),data=await r.reader.readCatalog();assert.equal(Object.keys(data).length,8);assert.equal(r.calls.length,8);assert.equal(r.errors.length,0);assert(r.logs.some(x=>x[0]==='[system catalog] complete'));});
test('live adapter reports exact failed category/page and never returns partial results',async()=>{const r=await rig(true);await assert.rejects(()=>r.reader.readCatalog(),/PERMISSION_DENIED/);assert.deepEqual(r.calls,['Cpu','M.B']);const error=JSON.parse(r.errors[0][1]);assert.equal(error.category,'M.B');assert.equal(error.page,1);assert.equal(error.phase,'query');assert.equal(error.rowsRead,1);assert.equal(error.code,'7:PERMISSION_DENIED');assert(!JSON.stringify(r.errors).includes('private'));});
