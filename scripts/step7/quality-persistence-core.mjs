/** Add-only quality migration, derived from a verified Step3 backup. No SDK. */
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {encodeValue,decodeValue} from '../step3/firestore-codec.mjs';
const {load}=createRequire(import.meta.url)('../step5/load-benchmark.cjs');
const {BUILD_SLOTS,DB_CATEGORY_BY_SLOT}=load('component-categories');
const {catalogPart,canonicalEvidenceKey:canonical,validDocumentId}=load('recommendation-v2-catalog');
const {qualityOverlay}=load('recommendation-quality-overlay');
const {extractQualitySpecs,QUALITY_PARSER_VERSION}=load('component-quality-specs');
export const VERSION='step7e-quality-persistence-v1:'+QUALITY_PARSER_VERSION;
const own=(v,k)=>v!=null&&Object.hasOwn(v,k);
const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===null||Object.getPrototypeOf(v)===Object.prototype);
const sha=v=>createHash('sha256').update(canonical(v)).digest('hex');
const guarded=['name','specs','description','specsData','specsOverrides','specsEvidence','specsMeta','catalogScreening'];
// Price, popularity and unrelated fields are deliberately outside the write and guard.
const fingerprint=d=>sha(Object.fromEntries(guarded.filter(k=>own(d,k)).map(k=>[k,encodeValue(d[k])])));
const eq=(a,b)=>canonical(a)===canonical(b);
export function prepareQualityRow(slot,id,data){
 assert(BUILD_SLOTS.includes(slot)&&validDocumentId(id),'Invalid document identity');
 const listingHash=sha([slot,id]);
 const review=issues=>({action:'review',listingHash,issues});
 if(!record(data)||['specsData','specsOverrides','specsEvidence','specsMeta','catalogScreening'].some(k=>own(data,k)&&!record(data[k])))return review(['invalid-structured-map']);
 try{
  const part=catalogPart(slot,{id,data});
  const next=qualityOverlay(slot,part);
  if(!next.part)return review(next.issues.map(x=>x.field));
  const values=Object.fromEntries(Object.entries(next.part.specsData??{}).filter(([k])=>!own(data.specsData,k)));
  if(!Object.keys(values).length)return {action:'unchanged',listingHash};
  const q=extractQualitySpecs(slot,part.specs),evidence={};
  for(const [k,v] of Object.entries(values)){
   assert(/^[A-Za-z][A-Za-z0-9]*$/.test(k)&&!own(data.specsOverrides,k)&&own(q.fields,k)&&eq(v,q.fields[k])&&q.evidence[k],'Unsafe addition');
   if(own(data.specsEvidence,k)){if(!eq(data.specsEvidence[k],q.evidence[k]))return review(['existing-evidence:'+k]);}
   else evidence[k]=q.evidence[k];
  }
  const after={...data,specsData:{...data.specsData,...values}};
  if(Object.keys(evidence).length)after.specsEvidence={...data.specsEvidence,...evidence};
  return {action:'additive',slot,id,listingHash,values,evidence,beforeHash:fingerprint(data),afterHash:fingerprint(after),hadData:own(data,'specsData'),hadEvidence:own(data,'specsEvidence')};
 }catch{return review(['unsafe-or-invalid-source']);}
}
export function buildQualityPlan(records,manifest){
 assert(manifest.projectId==='computerzone-176e4'&&manifest.complete===true,'Unverified backup');
 const categories=Object.fromEntries(BUILD_SLOTS.map(s=>[s,{total:0,additive:0,review:0,unchanged:0,values:0,evidence:0}]));
 const rows=[],held=[],seen=new Set();
 for(const r of records){
  const slot=BUILD_SLOTS.find(s=>DB_CATEGORY_BY_SLOT[s]===r.category);
  assert(slot&&validDocumentId(r.productId)&&r.path===`crawled_components/${r.category}/items/${r.productId}`&&!seen.has(r.path),'Invalid/duplicate backup path');seen.add(r.path);
  const data=decodeValue(r.data);const row=prepareQualityRow(slot,r.productId,data),s=categories[slot];s.total++;s[row.action]++;
  if(row.action==='additive'){rows.push(row);s.values+=Object.keys(row.values).length;s.evidence+=Object.keys(row.evidence).length;}
  if(row.action==='review')held.push({slot,listingHash:row.listingHash,issues:row.issues});
 }
 for(const s of BUILD_SLOTS)assert.equal(categories[s].total,manifest.categories[DB_CATEGORY_BY_SLOT[s]].documents,'Backup category count mismatch');
 assert.equal(seen.size,manifest.totalDocuments,'Backup count mismatch');assert(seen.size>0&&seen.size<=12000,'Backup size outside safety bound');
 rows.sort((a,b)=>a.slot.localeCompare(b.slot)||a.id.localeCompare(b.id,'en')||(a.id<b.id?-1:a.id>b.id?1:0));
 const summary=Object.fromEntries(['total','additive','review','unchanged','values','evidence'].map(k=>[k,Object.values(categories).reduce((n,x)=>n+x[k],0)]));
 const digest=sha({version:VERSION,backupSha:manifest.sha256,rows,held,summary});
 return {rows,report:{format:VERSION,backupSha:manifest.sha256,planSha:digest,categories,summary,held}};
}
export const rowPath=r=>`crawled_components/${DB_CATEGORY_BY_SLOT[r.slot]}/items/${r.id}`;
export function classifyQualityRow(row,data){
 if(!data)return 'missing';
 try{const h=fingerprint(data);return h===row.beforeHash?'original':h===row.afterHash?'applied':'mismatch';}catch{return 'mismatch';}
}
export function pilotRows(rows){return BUILD_SLOTS.flatMap(s=>rows.find(r=>r.slot===s)??[]);}
export function mutationPairs(row,direction,fieldPath,deleteValue){
 const pairs=[];
 if(direction==='apply'){
  for(const [k,v] of Object.entries(row.values))pairs.push(fieldPath('specsData',k),v);
  for(const [k,v] of Object.entries(row.evidence))pairs.push(fieldPath('specsEvidence',k),v);
 }else{
  assert.equal(direction,'rollback');
  for(const [map,values,had] of [['specsData',row.values,row.hadData],['specsEvidence',row.evidence,row.hadEvidence]]){
   if(!Object.keys(values).length)continue;
   if(!had)pairs.push(fieldPath(map),deleteValue());
   else for(const k of Object.keys(values))pairs.push(fieldPath(map,k),deleteValue());
  }
 }
 return pairs;
}
export async function mutateQualityRow(db,row,direction,fieldPath,deleteValue){
 const ref=db.doc(rowPath(row));
 return db.runTransaction(async tx=>{
  const snap=await tx.get(ref),status=classifyQualityRow(row,snap.exists?snap.data():null);
  const target=direction==='apply'?'applied':'original',start=direction==='apply'?'original':'applied';
  if(status===target)return 'already';
  assert.equal(status,start,'Live specs changed; refusing mutation '+row.listingHash);
  const args=mutationPairs(row,direction,fieldPath,deleteValue);
  assert(args.length>0,'Empty mutation');tx.update(ref,...args);return 'written';
 });
}
