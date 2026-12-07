/** Step 4-I. Bounded, local-only source-context sampling for parser improvement.
 * NO database changes, recommendation status changes, or spec inference.
 */
import {createHash} from 'node:crypto'
import {CATEGORIES} from './live-pass-audit-core.mjs'
import {classifyRawSignal} from './unverified-source-signals-core.mjs'

export const FOCUS_REASONS = Object.freeze([
  'unverified:maxPsuLengthMm',
  'unverified:supportedPsuFormFactors',
  'unverified:conditional-dimension-range',
  'unverified:maxGpuLengthMm',
  'unverified:powerConnectors',
  'unverified:psuLengthMm',
  'unverified:radiatorLengthMm',
  'unverified:radiatorThicknessMm',
])
const CATEGORY_FOR_REASON = Object.freeze({
  'unverified:maxPsuLengthMm':'Case',
  'unverified:supportedPsuFormFactors':'Case',
  'unverified:conditional-dimension-range':'Case',
  'unverified:maxGpuLengthMm':'Case',
  'unverified:powerConnectors':'Vga',
  'unverified:psuLengthMm':'Power',
  'unverified:radiatorLengthMm':'Cooler',
  'unverified:radiatorThicknessMm':'Cooler',
})
// Anchors highlight text to manually inspect; they are NOT parsers or proof of specs.
const ANCHORS = Object.freeze({
  'unverified:maxPsuLengthMm':/(?:파워(?:서플라이)?|PSU|전원\s*공급\s*장치)(?:\s*(?:장착|설치|지원|최대|허용|공간|길이))?/i,
  'unverified:supportedPsuFormFactors':/(?:지원\s*(?:파워|PSU)|(?:파워|PSU)\s*(?:지원|규격|폼\s*팩터|타입|호환))/i,
  'unverified:conditional-dimension-range':/(?:VGA\s*길이|CPU\s*쿨러\s*높이|파워\s*장착\s*길이).{0,30}?\d+(?:[.,]\d+)?\s*[~～−–-]\s*\d+/i,
  'unverified:maxGpuLengthMm':/(?:VGA|GPU|그래픽\s*카드).{0,26}?(?:길이|장착|공간|크기)/i,
  'unverified:powerConnectors':/(?:보조\s*전원|12VHPWR|12V[- ]?2x6|(?:6|8|16)\s*핀)/i,
  'unverified:psuLengthMm':/(?:깊이|제품\s*길이|길이|크기)/i,
  'unverified:radiatorLengthMm':/(?:라디에이터|라지에이터|radiator)/i,
  'unverified:radiatorThicknessMm':/(?:라디에이터|라지에이터|radiator)/i,
})
// Lower-confidence exploratory anchors specifically for cases missed by H's detection rules.
// Their presence does NOT change noRecognizedClue into a confirmed signal.
const EXPLORATORY_ANCHORS = Object.freeze({
  'unverified:maxPsuLengthMm':/(?:파워|PSU|깊이|mm|㎜)/i,
  'unverified:supportedPsuFormFactors':/(?:파워|PSU|ATX|SFX|TFX|mATX)/i,
  'unverified:conditional-dimension-range':/(?:조건|탈거|장착|[~～−–])/i,
  'unverified:maxGpuLengthMm':/(?:VGA|GPU|그래픽|mm|㎜)/i,
  'unverified:powerConnectors':/(?:전원|핀|pin|12V|PCIe|커넥터)/i,
  'unverified:psuLengthMm':/(?:mm|㎜|깊이|길이|크기|치수)/i,
  'unverified:radiatorLengthMm':/(?:라지에이터|라디에이터|radiator|수냉|수랭|일체형|\d{2,3}\s*[x×*]\s*\d{2,3})/i,
  'unverified:radiatorThicknessMm':/(?:라지에이터|라디에이터|radiator|수냉|수랭|일체형|\d{2,3}\s*[x×*]\s*\d{2,3})/i,
})
const SIGNALS=['explicitClue','relatedClue','descriptionOnlyClue','noRecognizedClue','sourceEmpty','unsupportedReason']
const safeVal=s=>typeof s==='string'?s.slice(0,150000):''
export function scrubText(source, name=''){
  let value=safeVal(source)
  // Only redact, never derive or print any identifier from the Firestore document.
  if(name && typeof name==='string')value=value.split(name).join('[제품명]')
  return value
    .replace(/https?:\/\/[^\s<>"']+/gi,'[URL]')
    .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g,'[EMAIL]')
    .replace(/\b(?:AIza[\w-]{20,}|sk-[\w-]{16,})\b/g,'[KEY]')
    .replace(/\b\d{7,}\b/g,'[LONG_NUMBER]')
    .replace(/\b(?:\d{2,3}-\d{3,4}-\d{4})\b/g,'[PHONE]')
    .replace(/[\r\n\t]+/g,' ')
    .replace(/\s{2,}/g,' ')
    .trim()
}
export function extractClueContext(reason,data,signal,{side=86}={}){
  if(!ANCHORS[reason] || !['explicitClue','relatedClue','descriptionOnlyClue','noRecognizedClue'].includes(signal)) return null
  const exploratory=signal==='noRecognizedClue'
  const anchor=exploratory?EXPLORATORY_ANCHORS[reason]:ANCHORS[reason]
  if(!anchor)return null
  const rawSpec=safeVal(data?.specs)
  const rawDescription=safeVal(data?.description)
  let field=signal==='descriptionOnlyClue'?'description':'specs'
  let txt=field==='specs'?rawSpec:rawDescription
  // Redact before locating or returning excerpts, so URLs/keys cannot cross clipping boundaries.
  txt=scrubText(txt,data?.name)
  let match=anchor.exec(txt)
  if(!match && field==='specs' && rawDescription){
    field='description';txt=scrubText(rawDescription,data?.name);match=anchor.exec(txt)
  }
  if(!match)return null
  const at=match.index
  const start=Math.max(0,at-side)
  const end=Math.min(txt.length,at+match[0].length+side)
  const excerpt=(start>0?'…':'')+txt.slice(start,end)+(end<txt.length?'…':'')
  return {sourceField:field,exploratory,excerpt}
}
function rank(category,reason,signal,excerpt){return createHash('sha256').update(`${category}|${reason}|${signal}|${excerpt}`).digest('hex')}
export function createSampleAudit({mode='fixture',sampleLimit=4,reasons=FOCUS_REASONS}={}){
 if(!['fixture','sample','full'].includes(mode))throw Error('지원하지 않는 모드')
 if(!Number.isSafeInteger(sampleLimit)||sampleLimit<1||sampleLimit>8)throw Error('표본 상한은 1~8')
 if(!Array.isArray(reasons)||!reasons.length||new Set(reasons).size!==reasons.length||reasons.some(x=>!CATEGORY_FOR_REASON[x])) throw Error('허용되지 않거나 중복된 미확인 사유')
 return {format:'computerzone-step4i-source-context-samples-v1',mode,generatedAt:null,inspected:0,unverified:0,sampleLimit,
  reasons:Object.fromEntries(reasons.map(reason=>[reason,{category:CATEGORY_FOR_REASON[reason],total:0,signals:Object.fromEntries(SIGNALS.map(s=>[s,0])),samples:Object.fromEntries(['explicitClue','relatedClue','descriptionOnlyClue','noRecognizedClue'].map(s=>[s,[]]))}])),
  notes:['보고서는 원문 일부를 로컬에만 보관합니다.', '표본은 규격의 진위 또는 자동 저장 가능 여부를 입증하지 않습니다.', '원문 단서 없음은 제조사 규격 정보가 없음을 의미하지 않습니다.', '원문 발췌에 공개된 제품 정보가 남아 있을 수 있으므로 공유 전 내용을 확인해야 합니다.', 'Firestore 읽기만 수행하며 제품 정보와 catalogScreening을 수정하지 않습니다.']}
}
export function addSampleDocument(report,category,data){
 if(!CATEGORIES.includes(category))throw Error('잘못된 카테고리')
 report.inspected++
 if(data?.catalogScreening?.status!=='unverified')return
 report.unverified++
 const originalReasons=data?.catalogScreening?.reasons
 if(!Array.isArray(originalReasons))return
 for(const reason of new Set(originalReasons)){
  const entry=report.reasons[reason]
  if(!entry || entry.category!==category)continue
  const signal=classifyRawSignal(reason.slice('unverified:'.length),data)
  entry.total++
  entry.signals[signal]++
  if(!entry.samples[signal])continue
  const clue=extractClueContext(reason,data,signal)
  if(!clue)continue
  const hash=rank(category,reason,signal,clue.excerpt)
  const list=entry.samples[signal]
  // The text-derived hash is used only to diversify bounded samples; IDs and names are never inputs.
  if(list.some(x=>x.excerpt===clue.excerpt))continue
  list.push({...clue,_rank:hash})
  list.sort((a,b)=>a._rank.localeCompare(b._rank))
  if(list.length>report.sampleLimit)list.length=report.sampleLimit
 }
}
export function finalizeSampleAudit(report){
 report.generatedAt=new Date().toISOString()
 for(const row of Object.values(report.reasons))for(const group of Object.values(row.samples))for(const sample of group)delete sample._rank
 return report
}
export function sampleSummary(report){
 return Object.entries(report.reasons).map(([reason,x])=>({reason,count:x.total,explicit:x.signals.explicitClue,related:x.signals.relatedClue,
   notDetected:x.signals.noRecognizedClue,samples:Object.values(x.samples).reduce((n,a)=>n+a.length,0)}))
}
