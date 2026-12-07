/** Step 4-H: READ-ONLY heuristic inventory of source clues behind existing unverified reasons.
 * A clue is NEVER proof of a component specification, nor authorization to change screening.
 * Outputs only aggregate categories/reasons; no product names, raw specs, URLs or IDs.
 */
import { CATEGORIES } from './live-pass-audit-core.mjs'

const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v)
const VALID_REASON = /^unverified:([A-Za-z][A-Za-z0-9_.-]{0,79})$/
const VALID_SIGNAL = ['explicitClue','relatedClue','descriptionOnlyClue','noRecognizedClue','unsupportedReason','sourceEmpty']
const CAT_REASON = {
  Case:['maxPsuLengthMm','supportedPsuFormFactors','conditional-dimension-range','maxGpuLengthMm','maxCoolerHeightMm','caseSize','supportedMotherboards'],
  Vga:['powerConnectors','gpuPowerBasis','gpuLengthMm','vramGb','chipsetBrand'],
  Cooler:['radiatorLengthMm','radiatorThicknessMm','coolerHeightMm','radiatorClassMm'],
  'M.B':['ddr','formFactor'], Power:['psuLengthMm','psuWatt','psuFormFactor'],
  Cpu:['ddr'], SSD:['interfaceType'], Memory:['ddr'],
}
const bounded = x => typeof x === 'string' ? x.slice(0, 150000) : ''
const rx = source => new RegExp(source,'i')
const decimal = String.raw`\d+(?:[.,]\d+)?`
const mm = String.raw`\s*(?:mm|㎜|밀리미터)`
const spec = {
  maxPsuLengthMm: [
    rx(String.raw`(?:파워|PSU|전원\s*공급\s*장치)(?:\s*(?:서플라이|장착|설치|지원|최대|허용|공간|길이)){0,4}\s*(?:길이|깊이|공간|제한|한계|최대)\s*[:：]?\s*(?:최대|약|~|≤)?\s*${decimal}${mm}`),
    rx(String.raw`(?:파워|PSU)(?:\s*(?:서플라이|장착|설치|지원|최대|허용|공간|길이)){0,4}`),
  ],
  supportedPsuFormFactors: [
    rx(String.raw`(?:지원\s*(?:파워|PSU)\s*(?:규격|타입|폼\s*팩터)|(?:파워|PSU)\s*(?:지원\s*)?(?:규격|폼\s*팩터|타입))\s*[:：]?\s*(?:표준\s*[-–]?\s*)?(?:ATX|SFX(?:-L)?|TFX|FLEX(?:-ATX)?|M-?ATX)`),
    rx(String.raw`(?:지원\s*(?:파워|PSU)|(?:파워|PSU)\s*(?:규격|폼\s*팩터|타입|호환))`),
  ],
  'conditional-dimension-range': [
    rx(String.raw`(?:VGA\s*길이|CPU\s*쿨러\s*높이|파워\s*장착\s*길이)\s*${decimal}\s*[~～−–-]\s*${decimal}${mm}`),
    rx(String.raw`(?:조건|탈거|장착\s*시|미장착|간섭|가변|최대\s*길이)`),
  ],
  maxGpuLengthMm: [rx(String.raw`(?:VGA|GPU|그래픽\s*카드)\s*(?:최대\s*)?(?:장착\s*)?(?:길이|제한|공간)\s*[:：]?\s*(?:최대\s*)?${decimal}${mm}`),rx(String.raw`(?:VGA|GPU|그래픽\s*카드).{0,26}(?:길이|장착|공간|크기)`)],
  maxCoolerHeightMm: [rx(String.raw`(?:CPU\s*)?쿨러\s*(?:최대\s*)?(?:장착\s*)?높이\s*[:：]?\s*(?:최대\s*)?${decimal}${mm}`),rx(String.raw`(?:쿨러\s*높이|쿨러\s*장착)`)],
  caseSize: [rx(String.raw`케이스\s*(?:크기|분류|종류)\s*[:：]?\s*(?:미들타워|미니타워|빅타워|슬림|ITX|랙마운트)`),rx(String.raw`(?:미들타워|미니타워|빅타워|슬림\s*케이스|랙마운트)`)],
  supportedMotherboards: [rx(String.raw`지원\s*(?:보드|메인보드)\s*규격.{0,60}(?:ATX|ITX)`),rx(String.raw`(?:지원\s*보드\s*규격|지원\s*메인보드|메인보드\s*호환)`)],
  powerConnectors: [rx(String.raw`(?:보조\s*전원|전원\s*포트|전원\s*커넥터)\s*[:：]?\s*(?:PCIe\s*)?(?:6\s*\+\s*2|6\s*핀|8\s*핀|12VHPWR|12V[- ]?2x6|16\s*핀|없음|불필요|미사용)`),rx(String.raw`(?:보조\s*전원|12VHPWR|12V[- ]?2x6|(?:6|8|16)\s*핀)`)],
  gpuPowerBasis: [rx(String.raw`(?:사용\s*전력|TBP|TGP|소비\s*전력|권장\s*(?:파워|PSU|정격\s*파워))\s*(?:용량\s*)?(?:정격\s*파워\s*)?[:：]?\s*${decimal}\s*W\b`),rx(String.raw`(?:사용\s*전력|권장\s*파워|TGP|TBP|소비\s*전력)`)],
  gpuLengthMm: [rx(String.raw`(?:가로\s*\(\s*길이\s*\)|그래픽\s*카드\s*길이|제품\s*길이)\s*[:：]?\s*${decimal}${mm}`),rx(String.raw`(?:가로\s*\(\s*길이|그래픽\s*카드\s*길이|제품\s*길이)`)],
  vramGb: [rx(String.raw`(?:메모리\s*용량|VRAM|비디오\s*메모리)\s*[:：]?\s*${decimal}\s*GB\b`),rx(String.raw`(?:VRAM|메모리\s*용량|비디오\s*메모리)`)],
  chipsetBrand: [rx(String.raw`(?:NVIDIA|AMD|Intel)\s*(?:칩셋|GPU)`),rx(String.raw`(?:NVIDIA|AMD|Intel|지포스|라데온)`)],
  radiatorLengthMm: [rx(String.raw`라디에이터\s*(?:본체\s*)?(?:길이|크기|사이즈)\s*[:：]?\s*${decimal}(?:\s*[x×*]\s*${decimal}){0,2}${mm}`),rx(String.raw`라디에이터.{0,28}(?:길이|크기|사이즈|\d{3}\s*[x×*])`)],
  radiatorThicknessMm: [rx(String.raw`라디에이터\s*(?:본체\s*)?(?:두께|높이)\s*[:：]?\s*${decimal}${mm}`),rx(String.raw`라디에이터.{0,28}(?:두께|\d{3}\s*[x×*])`)],
  coolerHeightMm: [rx(String.raw`(?:쿨러\s*)?높이\s*[:：]?\s*${decimal}${mm}`),rx(String.raw`(?:쿨러\s*높이|높이)`)],
  radiatorClassMm: [rx(String.raw`라디에이터\s*(?:\d\s*열|120|140|240|280|360|420)\s*(?:mm)?`),rx(String.raw`라디에이터`)],
  formFactor: [rx(String.raw`(?:폼\s*팩터|보드\s*규격|메인보드\s*(?:크기|규격))\s*[:：]?\s*(?:E-?ATX|M-?ATX|ATX|ITX|Micro-ATX|Mini-ITX)`),rx(String.raw`(?:폼\s*팩터|보드\s*규격|메인보드\s*크기|M-?ATX|Mini-ITX)`)],
  ddr: [rx(String.raw`(?:DDR[345]|LPDDR[45])(?:\s|\b|[-–])`),rx(String.raw`(?:DDR|메모리\s*(?:종류|타입|규격))`)],
  psuLengthMm: [rx(String.raw`(?:깊이|길이)\s*[:：]?\s*${decimal}${mm}`),rx(String.raw`(?:깊이|제품\s*길이|크기)`)],
  psuWatt: [rx(String.raw`(?:정격\s*출력|정격\s*용량)\s*[:：]?\s*${decimal}\s*W\b`),rx(String.raw`(?:정격\s*출력|정격\s*용량|출력\s*용량)`)],
  psuFormFactor: [rx(String.raw`(?:제품\s*분류|폼\s*팩터|파워\s*규격)\s*[:：]?\s*(?:ATX|SFX|SFX-L|TFX|Flex-?ATX)`),rx(String.raw`(?:폼\s*팩터|제품\s*분류|ATX\s*파워|SFX\s*파워)`)],
  interfaceType: [rx(String.raw`(?:인터페이스|폼\s*팩터)\s*[:：]?\s*(?:SATA(?:\d|III)?|PCIe|NVMe|M\.2|2\.5\s*인치)`),rx(String.raw`(?:인터페이스|폼\s*팩터|SATA|PCIe|NVMe|M\.2)`)],
}
const plus = (target,key) => {target[key]=(target[key]||0)+1}
const fresh=()=>Object.fromEntries(VALID_SIGNAL.map(k=>[k,0]))
const priorityOrder=['explicitClue','relatedClue','descriptionOnlyClue','noRecognizedClue','unsupportedReason','sourceEmpty']
function judgeIn(text, reason) {
  const patterns=spec[reason]
  if(!patterns) return 'unsupportedReason'
  if(patterns[0].test(text))return 'explicitClue'
  if(patterns[1].test(text))return 'relatedClue'
  return 'noRecognizedClue'
}
export function classifyRawSignal(reason, data) {
  if(!spec[reason]) return 'unsupportedReason'
  const primary=bounded(data?.specs).trim()
  const fallback=bounded(data?.description).trim()
  const chosen=primary || fallback
  if(!chosen)return 'sourceEmpty'
  const main=judgeIn(chosen,reason)
  if(main!=='noRecognizedClue') return main
  if(primary && fallback && fallback !== primary &&
     ['explicitClue','relatedClue'].includes(judgeIn(fallback,reason)))return 'descriptionOnlyClue'
  return 'noRecognizedClue'
}
export function createSignalAudit({mode='fixture',source='fixture',samplePerCategory=null}={}){
 if(!['fixture','sample','full'].includes(mode))throw Error('잘못된 모드')
 return {format:'computerzone-step4h-raw-signal-inventory-v1',mode,source,samplePerCategory:mode==='sample'?samplePerCategory:null,
   generatedAt:null,inspected:0,unverified:0,unsupportedStatus:0,
   signalTotal:fresh(),categoryStats:Object.fromEntries(CATEGORIES.map(k=>[k,{inspected:0,unverified:0,signals:fresh()}])),
   reasons:{},reasonRanking:[],
   notes:['원문 패턴 탐지 결과는 규격의 정확성이나 제조사 확인을 뜻하지 않습니다.',
     '명시적 단서(explicitClue)는 관련 형식의 텍스트를 발견했다는 뜻만이며 새 파서 수정 전 제품 단위 검토가 필요합니다.',
     '단서 없음(noRecognizedClue)은 파서가 찾는 패턴이 없다는 뜻이며 실제 제조사 사양이 없다는 뜻이 아닙니다.',
     '원문 specs 우선, description은 specs에서 단서를 못 찾았을 때만 보조 확인합니다.',
     '동일 제품에 여러 미확인 사유가 존재할 수 있으므로 신호 개수 합은 제품 수를 초과할 수 있습니다.',
     '제품 ID/이름/URL/규격 원문은 보고서에 저장하지 않습니다. Firestore 읽기 전용입니다.']}
}
export function addSignalDocument(report,category,data){
 if(!CATEGORIES.includes(category))throw Error('지원하지 않는 카테고리')
 report.inspected++;report.categoryStats[category].inspected++
 if(data?.catalogScreening?.status!=='unverified'){
   if(!['candidate','excluded'].includes(data?.catalogScreening?.status))report.unsupportedStatus++
   return
 }
 report.unverified++;report.categoryStats[category].unverified++
 const reasons=data.catalogScreening?.reasons
 if(!Array.isArray(reasons))return
 for(const rawReason of new Set(reasons)){
   const match=typeof rawReason==='string'?rawReason.match(VALID_REASON):null
   if(!match)continue
   const reason=match[1]
   if(!CAT_REASON[category]?.includes(reason)) continue
   const signal=classifyRawSignal(reason,data)
   if(!report.reasons[rawReason])report.reasons[rawReason]={category,count:0,signals:fresh()}
   report.reasons[rawReason].count++
   plus(report.reasons[rawReason].signals,signal)
   plus(report.signalTotal,signal)
   plus(report.categoryStats[category].signals,signal)
 }
}
export function finalizeSignalAudit(report){
 report.generatedAt=new Date().toISOString()
 report.reasonRanking=Object.entries(report.reasons).map(([reason,v])=>({reason,category:v.category,count:v.count,...v.signals}))
   .sort((a,b)=>b.count-a.count||a.reason.localeCompare(b.reason))
 return report
}
export function toSignalMarkdown(report){
 const fmt=n=>(n||0).toLocaleString('ko-KR')
 const rank=report.reasonRanking.map(x=>`| \`${x.reason}\` | ${fmt(x.count)} | ${fmt(x.explicitClue)} | ${fmt(x.relatedClue)} | ${fmt(x.descriptionOnlyClue)} | ${fmt(x.noRecognizedClue)} |`).join('\n')
 const cats=Object.entries(report.categoryStats).map(([k,x])=>`| ${k} | ${fmt(x.inspected)} | ${fmt(x.unverified)} | ${fmt(x.signals.explicitClue)} | ${fmt(x.signals.relatedClue)} |`).join('\n')
 return `# 4단계 H: 미확인 규격 원문의 단서 탐지 (읽기 전용)\n\n`+
   `- 생성 UTC: ${report.generatedAt}\n- 데이터 원천: ${report.source}, 모드: ${report.mode}\n`+
   `- 조회 문서: ${fmt(report.inspected)}개, 미확인 제품: ${fmt(report.unverified)}개\n\n`+
   `## 카테고리별 통계\n\n| 카테고리 | 조회 | 미확인 | 명시적 형식 단서 수 | 관련 키워드 단서 수 |\n|---|---:|---:|---:|---:|\n${cats}\n\n`+
   `## 이유별 원문 패턴\n\n| 기존 사유 | 미확인 원인 건수 | 명시적 형식 | 관련 키워드 | description에만 있음 | 패턴 탐지 안 됨 |\n|---|---:|---:|---:|---:|---:|\n${rank||'| - | 0 | 0 | 0 | 0 | 0 |'}\n\n`+
   `## 해석 및 한계\n\n- 이 결과는 **기존 필드값의 정확도나 수리 호환성 PASS**가 아닙니다.\n`+
   `- 명시적 형식 단서가 발견되어도 문맥·조건·모델 정보 확인 없이 자동 추출/DB 반영하면 안 됩니다.\n`+
   `- 키워드나 단서가 없다고 제품에 해당 규격이 없다는 사실이 증명되지 않습니다.\n`+
   `- 기존 G 감사와 다르게 원문의 단서 유무를 분석하지만 실제 파서 업데이트나 상태 변경을 수행하지 않습니다.\n`+
   `- 사유별 건수는 중복되므로 합계와 미확인 제품 수를 혼동하면 안 됩니다.\n`+
   `- Firestore는 읽기만 했으며 생성/수정/삭제 기능은 없습니다.\n`
}
