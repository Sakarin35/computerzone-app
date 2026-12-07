/** Step 4-G: aggregate Firestore catalogScreening reasons, without product identities or DB writes. */
import {CATEGORIES} from './live-pass-audit-core.mjs'

const SLOTS = Object.freeze({Cpu:'cpu','M.B':'mb',Memory:'memory',Vga:'vga',SSD:'ssd',Power:'power',Case:'case',Cooler:'cooler'})
const VALID_STATUSES = ['candidate','unverified','excluded']
const CLASSIFICATIONS = ['potentiallyResolved','partiallyResolved','stillUnverified','recomputedExcluded','sourceMissing','parserError','reasonMissing']
const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const cleanReason = reason => typeof reason === 'string' && /^(?:unverified|product-type):[a-zA-Z][a-zA-Z0-9_.-]{0,79}$/.test(reason)
  ? reason : 'other:nonstandard-reason'
const inc = (obj,key,n=1) => {obj[key] = (obj[key]||0)+n}
const ordered = counts => Object.entries(counts).map(([reason,count])=>({reason,count})).sort((a,b)=>b.count-a.count||a.reason.localeCompare(b.reason))
const freshStatuses = () => ({candidate:0,unverified:0,excluded:0,missingOrUnknown:0})
const freshClassifications = () => Object.fromEntries(CLASSIFICATIONS.map(key=>[key,0]))

export function createReasonAudit({mode='fixture',samplePerCategory=null,source='fixture'}={}) {
  if(!['fixture','sample','full'].includes(mode)) throw Error('지원하지 않는 감사 모드')
  return {
    format:'computerzone-step4g-unverified-reasons-audit-v1',source,mode,
    samplePerCategory:mode==='sample'?samplePerCategory:null,
    generatedAt:null,inspected:0,
    statuses:freshStatuses(),unverifiedCount:0,
    classifications:freshClassifications(),reasons:{},
    categories:Object.fromEntries(CATEGORIES.map(cat=>[cat,{
      inspected:0,statuses:freshStatuses(),classifications:freshClassifications(),reasons:{},
    }])),
    reasonRanking:[],categoryRanking:[],
    notes:[
      '현재 저장된 catalogScreening의 상태와 이유를 집계합니다. candidate는 실제 견적 호환성 PASS가 아닙니다.',
      '새 파서로 해결될 가능성은 원문 재파싱 결과의 비교이며 DB 업데이트 승인이나 검증된 사실이 아닙니다.',
      '현 파서가 추출하지 못한 항목은 원문 누락과 파서 미지원 중 무엇인지 자동으로 단정할 수 없습니다.',
      'excluded 제품을 자동으로 candidate로 승격시키지 않습니다.',
      '품목명, 제품 ID, 상세 원문, 상품 URL, 사용자 정보 및 인증정보는 출력하지 않습니다.',
      'Firestore 데이터는 읽기만 하며 생성/갱신/삭제 기능이 없습니다.',
    ],
  }
}

export function addReasonDocument(report,category,data,normalize) {
  if(!CATEGORIES.includes(category)) throw Error(`지원하지 않는 카테고리: ${category}`)
  const summary = report.categories[category]
  report.inspected++;summary.inspected++
  const screen = isRecord(data?.catalogScreening) ? data.catalogScreening : {}
  const status = VALID_STATUSES.includes(screen.status) ? screen.status : 'missingOrUnknown'
  inc(report.statuses,status);inc(summary.statuses,status)
  if(status!=='unverified') return
  report.unverifiedCount++
  const reasons = Array.isArray(screen.reasons) ? screen.reasons.filter(v=>typeof v==='string') : []
  const unique = [...new Set(reasons.map(cleanReason))]
  for(const reason of unique){inc(report.reasons,reason);inc(summary.reasons,reason)}
  let classification
  if(!reasons.length) classification='reasonMissing'
  else if(typeof data.name!=='string'||!data.name.trim()||typeof data.specs!=='string'||!data.specs.trim()||
    typeof data.price!=='number'||!Number.isFinite(data.price)||data.price<=0) classification='sourceMissing'
  else {
    try {
      const overrides=isRecord(data.specsOverrides)?data.specsOverrides:{}
      const updated=normalize(SLOTS[category],{name:data.name,price:data.price,specs:data.specs,description:data.description},overrides)
      const nextStatus=updated?.catalogScreening?.status
      const nextReasons=updated?.catalogScreening?.reasons
      if(!VALID_STATUSES.includes(nextStatus)||!Array.isArray(nextReasons)) classification='parserError'
      else if(nextStatus==='excluded') classification='recomputedExcluded'
      else if(nextStatus==='candidate') classification='potentiallyResolved'
      else {
        const nextSet = new Set(nextReasons.map(cleanReason))
        classification=unique.some(v=>!nextSet.has(v))?'partiallyResolved':'stillUnverified'
      }
    } catch {classification='parserError'}
  }
  inc(report.classifications,classification);inc(summary.classifications,classification)
}

export function finalizeReasonAudit(report){
  report.generatedAt = new Date().toISOString()
  report.reasonRanking=ordered(report.reasons)
  report.categoryRanking=Object.entries(report.categories).map(([category,stats])=>({
    category,inspected:stats.inspected,unverified:stats.statuses.unverified,
    topReasons:ordered(stats.reasons).slice(0,8),
    classifications:stats.classifications,
  })).sort((a,b)=>b.unverified-a.unverified)
  return report
}

export function toMarkdown(report){
 const fmt=n=>Number(n||0).toLocaleString('ko-KR')
 const rows = report.categoryRanking.map(x=>`| ${x.category} | ${fmt(x.inspected)} | ${fmt(x.unverified)} | ${x.topReasons[0]?.reason||'-'} |`).join('\n')
 const reasons = report.reasonRanking.map(x=>`| \`${x.reason.replaceAll('|','\\|')}\` | ${fmt(x.count)} |`).join('\n')
 const c=report.classifications
 return `# 4단계 G: 미확인 규격 원인 분석 보고서\n\n- 집계 시각(UTC): ${report.generatedAt}\n- 모드: ${report.mode} (데이터 원천: ${report.source})\n- 분석 문서: ${fmt(report.inspected)}건\n- 후보(candidate): ${fmt(report.statuses.candidate)}건, 미확인(unverified): ${fmt(report.statuses.unverified)}건, 제외(excluded): ${fmt(report.statuses.excluded)}건\n\n## 카테고리별 상태\n\n| 카테고리 | 조회 | 미확인 | 최다 사유 |\n|---|---:|---:|---|\n${rows}\n\n## 미확인 사유 빈도\n\n| 사유 | 문서 건수 |\n|---|---:|\n${reasons||'| - | 0 |'}\n\n## 새 파서와 비교한 분류\n\n- 기존 원문 재파싱 시 후보로 바뀔 **가능성**: ${fmt(c.potentiallyResolved)}건\n- 기존 사유 일부가 해소될 **가능성**: ${fmt(c.partiallyResolved)}건\n- 현 파서로 여전히 미확인: ${fmt(c.stillUnverified)}건\n- 재파싱 시 제외 판정으로 바뀌어 검토 필요: ${fmt(c.recomputedExcluded)}건\n- 유효한 원문 부족: ${fmt(c.sourceMissing)}건\n- 파서 오류 또는 결과 불량: ${fmt(c.parserError)}건\n- 저장된 미확인 이유 누락: ${fmt(c.reasonMissing)}건\n\n## 논문 작성 시 주의사항\n\n1. 이 수치는 **현재 저장된 catalogScreening 필드**의 분포이며, 추천 견적의 호환성 PASS 비율이 아닙니다.\n2. 동일 제품에 여러 미확인 사유가 존재할 수 있어 사유별 건수 합계는 미확인 제품 수보다 클 수 있습니다.\n3. 원문 재파싱 개선 가능성은 실제 DB 반영을 수행하지 않은 예측치입니다.\n4. 현재 파서가 못 읽는 필드는 원문에 데이터가 없는지, 파서가 누락했는지 추가 검토해야 합니다.\n5. 제조사와 원문 대조 및 실제 견적 검증 없이 성능·정확도 개선을 확정하지 않습니다.\n6. 이 도구는 Firestore 쓰기/삭제를 하지 않았습니다.\n`
}
