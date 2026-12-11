/** Step 5-G: conservative selection policy, not a physical or certification guarantee.
 * No external lookup or DB write. Raw product specifications are claims, not registry verification. */
import type {EvidencePart,EvidenceSource} from './recommendation-spec-evidence'
import {readRecommendationEvidence} from './recommendation-spec-evidence'
import {calculateSystemPower,readCpuPower, type PowerBuild} from './system-power'
import {identifyBenchmarkModel} from './benchmark-model-identity'
export const SUPPORT_POLICY_VERSION='step5g-support-v1' as const
export const PSU_GRADES=['standard','bronze','silver','gold','platinum','titanium'] as const
export type PsuGrade=typeof PSU_GRADES[number]
export const COOLING_REFERENCE_THRESHOLDS={basicW:150,enhancedW:200,highW:250} as const
const own=(o:object|undefined,key:string)=>!!o&&Object.prototype.hasOwnProperty.call(o,key)
const raw=(part?:EvidencePart)=>typeof part?.specs==='string'?part.specs.normalize('NFKC'):''
const gradeNames:Record<string,PsuGrade>={standard:'standard','스탠다드':'standard','스탠더드':'standard','표준':'standard',bronze:'bronze','브론즈':'bronze',silver:'silver','실버':'silver',gold:'gold','골드':'gold',platinum:'platinum','플래티넘':'platinum','플래티늄':'platinum',titanium:'titanium','티타늄':'titanium','티타니움':'titanium'}
const gradePattern=Object.keys(gradeNames).join('|')
const grade=(v:unknown):PsuGrade|null=>typeof v==='string'&&own(gradeNames,v.normalize('NFKC').trim().toLowerCase())?gradeNames[v.normalize('NFKC').trim().toLowerCase()]:null
function rawGrade(part?:EvidencePart){
 const text=raw(part),values:PsuGrade[]=[];let invalid=false
 const re=new RegExp(`80\\s*(?:plus|\\+)\\s*(?:인증\\s*)?[:：]?\\s*(?:80\\s*(?:plus|\\+)\\s*)?(${gradePattern})(?![a-z])`,'gi')
 for(const m of text.matchAll(re)){
  const tail=text.slice(m.index!+m[0].length,m.index!+m[0].length+35)
  const before=text.slice(Math.max(0,m.index!-15),m.index!)
  if(new RegExp(`^\\s*(?:동급|수준|예정|미인증|인증\\s*(?:없음|예정|준비|미확인)|[/~–-]\\s*(?:${gradePattern}))`,'i').test(tail)||/(?:미인증|가짜|비인증)\s*$/i.test(before))invalid=true
  else {const g=grade(m[1]);if(g)values.push(g)}
 }
 if(/80\s*(?:plus|\+)\s*(?:인증\s*[:：]?\s*)?(?:없음|미인증|미확인|인증\s*예정|none|no\s+certification)/i.test(text))invalid=true
 return {value:!invalid&&new Set(values).size===1?values[0]:null,invalid:invalid||new Set(values).size>1}
}
function rawThermal(part?:EvidencePart){
 const text=raw(part),values:number[]=[];let invalid=/(?:\bTDP\b|방열\s*(?:정격|용량|성능)|냉각\s*(?:정격|용량))\s*[:：]?\s*\d+(?:\.\d+)?\s*(?:W\s*)?[-~–～/]\s*\d+(?:\.\d+)?\s*W\b/i.test(text)
 // Explicit nominal cooler rating, not cooler electrical power or radiator size.
 for(const m of text.matchAll(/(?:\bTDP\b|방열\s*(?:정격|용량|성능)|냉각\s*(?:정격|용량))\s*[:：]?\s*(\d+(?:\.\d+)?)\s*W\b/gi)){
  const v=Number(m[1]),tail=text.slice(m.index!+m[0].length,m.index!+m[0].length+35)
  if(!thermal(v)||/^\s*(?:[~–-]\s*\d|\/\s*\d|이상|이하|\([^)]*(?:조건|기준|모드)[^)]*\))/.test(tail))invalid=true
  else values.push(v)
 }
 return {value:!invalid&&new Set(values).size===1?values[0]:null,invalid:invalid||new Set(values).size>1}
}
const thermal=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=1&&v<=1500
type Read<T>={value:T|null;source:EvidenceSource;conflict:boolean}
function read<T>(part:EvidencePart|undefined,key:'psuEfficiencyGrade'|'coolerRatedThermalW',parsed:{value:T|null;invalid:boolean},validate:(v:unknown)=>T|null):Read<T>{
 if(!part)return {value:null,source:'missing',conflict:false}
 if(own(part.specsOverrides,key)){const v=validate(part.specsOverrides![key]);return {value:v,source:v===null?'invalid':'specsOverrides',conflict:false}}
 if(own(part.specsData,key)){
  const v=validate(part.specsData![key]),conflict=parsed.invalid||parsed.value!==null&&v!==parsed.value
  return {value:conflict?null:v,source:conflict||v===null?'invalid':'specsData',conflict}
 }
 return {value:parsed.value,source:parsed.invalid?'invalid':parsed.value===null?'missing':'specs',conflict:parsed.invalid}
}
export function readPsuEfficiencyGrade(part?:EvidencePart){return read(part,'psuEfficiencyGrade',rawGrade(part),grade)}
export function readCoolerThermalRating(part?:EvidencePart){return read(part,'coolerRatedThermalW',rawThermal(part),v=>thermal(v)?v:null)}
// Only a manually reviewed exact CPU/cooler pair, with a source and reviewer, can supersede the nominal fallback.
function reviewedPair(cpu:EvidencePart|undefined,cooler:EvidencePart|undefined){
 if(!cpu||!cooler)return null
 const model=identifyBenchmarkModel('cpu',cpu);if(model.ok===false)return null
 const rows=cooler.specsOverrides?.coolerThermalRecommendations
 if(!Array.isArray(rows))return null
 const matching=rows.filter(r=>r&&r.cpuModelKey===model.identity.key)
 if(matching.length!==1)return null
 const r=matching[0]
 if(typeof r.reviewedBy!=='string'||!r.reviewedBy.trim()||typeof r.note!=='string'||!r.note.trim()||typeof r.sourceUrl!=='string'||!safeUrl(r.sourceUrl))return null
 return {cpuModelKey:model.identity.key,sourceUrl:r.sourceUrl,reviewedBy:r.reviewedBy,note:r.note}
}
function safeUrl(v:string){try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&!!u.hostname&&u.hostname!=='localhost'}catch{return false}}
export function assessCoolingSelection(cpu?:EvidencePart,cooler?:EvidencePart){
 const basis=readCpuPower(cpu),rating=readCoolerThermalRating(cooler),pair=reviewedPair(cpu,cooler)
 const type=cooler?readRecommendationEvidence('cooler',cooler).evidence.coolerType.value:null
 const w=basis.watts,maximumKnown=basis.field==='cpuMaxPowerW'&&w!==null
 const referenceClass=w===null?'unknown':w<=COOLING_REFERENCE_THRESHOLDS.basicW?'basic':w<=COOLING_REFERENCE_THRESHOLDS.enhancedW?'enhanced':w<=COOLING_REFERENCE_THRESHOLDS.highW?'high':'very-high'
 let status:'reviewed-recommendation'|'meets-nominal-policy'|'unverified'|'below-policy'|'insufficient-evidence'='unverified'
 let reason='CPU 최대 전력 또는 냉각 성능 근거가 부족합니다.'
 if(!cooler||type!=='air'&&type!=='liquid'){status='insufficient-evidence';reason='CPU 쿨러 종류 미확인'}
 else if(pair){status='reviewed-recommendation';reason='수동 검토된 정확한 CPU·쿨러 권장 근거 사용. 실제 온도 보장 아님.'}
 else if(w===null){status='insufficient-evidence';reason='CPU 전력 참고값 또는 검토된 정확한 권장 근거 필요'}
 else if(rating.source==='invalid'){status='insufficient-evidence';reason='방열 정격 규격 충돌 또는 오류'}
 else if(w!==null&&rating.value!==null&&rating.value<w){status='below-policy';reason='표기 방열 정격이 CPU 전력 참고값에 미달 (선정 정책, 물리적 실패 아님)'}
 else if(w!==null&&rating.value!==null&&maximumKnown){status='meets-nominal-policy';reason='표기 방열 정격이 CPU 최대 전력 표기를 충족. 실측 냉각 성능 아님.'}
 else if(w!==null&&w>COOLING_REFERENCE_THRESHOLDS.basicW&&rating.value===null){status='insufficient-evidence';reason='150W 초과 CPU 전력 참고값에 대한 방열 정격 또는 검토된 권장 근거 필요'}
 return {status,reason,type,basis,rating,reviewedRecommendation:pair,maximumKnown,referenceClass,measuredAdequacy:false as const,canSelect:status!=='below-policy'&&status!=='insufficient-evidence'}
}
export function assessSupportSelection(parts:PowerBuild,branch:'discrete'|'integrated',power=calculateSystemPower(parts,{graphicsMode:branch})){
 const efficiency=readPsuEfficiencyGrade(parts.power),cooling=assessCoolingSelection(parts.cpu,parts.cooler)
 const psuStatus=efficiency.value===null?'efficiency-evidence-missing':power.selectionStatus==='below-policy'?'below-policy':power.psuRating.value===null||power.selectionFloorW===null?'power-evidence-missing':'meets-selection-policy'
 const unknownCheckIds:string[]=[]
 if(psuStatus==='meets-selection-policy')unknownCheckIds.push('psu-certification-registry-unchecked')
 if(power.issues.length||power.selectionStatus!=='meets-estimate')unknownCheckIds.push('system-power-estimate')
 if(cooling.canSelect)unknownCheckIds.push('cooling-actual-performance-unverified')
 if(cooling.status==='unverified')unknownCheckIds.push('cooling-evidence-incomplete')
 return {version:SUPPORT_POLICY_VERSION,psu:{status:psuStatus,efficiency,registryVerified:false as const,qualityGuaranteed:false as const,ratingW:power.psuRating.value,floorW:power.selectionFloorW},cooling,unknownCheckIds,canSelect:psuStatus==='meets-selection-policy'&&cooling.canSelect}
}
