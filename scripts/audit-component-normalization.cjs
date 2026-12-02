/**
 * READ-ONLY Firestore audit. Never writes to Firestore.
 * 실행: npm ci && node scripts/audit-component-normalization.cjs
 * Firebase Admin Application Default Credentials 또는 FIREBASE_SERVICE_ACCOUNT_JSON 환경변수 필요.
 * 파일 경로 방식의 GOOGLE_APPLICATION_CREDENTIALS 권장 (JSON 자체는 저장하지 않음).
 */
const fs=require('node:fs');
const path=require('node:path');
const ts=require('typescript');
const admin=require('firebase-admin');
const source=fs.readFileSync(path.join(__dirname,'../lib/component-normalization.ts'),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
const mod={exports:{}};new Function('module','exports','require',js)(mod,mod.exports,require);
const {normalizeComponent}=mod.exports;
if (!admin.apps.length) {
  const json=process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  admin.initializeApp(json?{credential:admin.credential.cert(JSON.parse(json))}:{credential:admin.credential.applicationDefault()});
}
const categories={Cpu:'cpu',Vga:'vga','M.B':'mb',Memory:'memory',SSD:'ssd',Power:'power',Case:'case',Cooler:'cooler'};
(async()=>{
  const db=admin.firestore();
  const report={generatedAt:new Date().toISOString(),mode:'read-only',categories:{}};
  for(const [collectionName,key] of Object.entries(categories)) {
    const docs=await db.collection('crawled_components').doc(collectionName).collection('items').get();
    const result={total:docs.size,eligible:0,excluded:0,byType:{},excludedExamples:[]};
    for(const snap of docs.docs) {
      const d=snap.data();const x=normalizeComponent(key,{name:d.name,specs:d.specs,description:d.description});
      result.byType[x.eligibility.type]=(result.byType[x.eligibility.type]||0)+1;
      if(x.eligibility.eligible)result.eligible++;
      else {result.excluded++;if(result.excludedExamples.length<30)result.excludedExamples.push({id:snap.id,name:d.name||'',type:x.eligibility.type,reason:x.eligibility.reason})}
    }
    report.categories[collectionName]=result;
    console.log(`${collectionName}: ${result.total}개 중 적격 ${result.eligible}, 제외/분류보류 ${result.excluded}`);
  }
  const out=path.resolve(process.cwd(),'component-normalization-audit.json');
  fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
  console.log('보고서:',out,'(Firestore 변경 없음)');
})().catch(e=>{console.error(e.message);process.exitCode=1});
