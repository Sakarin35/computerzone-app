/** Step 4-J. Safe aggregate only: no raw data, IDs or inferred eligibility stored. */
export function createCaseReport(mode){
 return {format:'computerzone-step4j-case-psu-preview-v1',mode,generatedAt:null,caseInspected:0,focus:0,
  alreadyPresent:0,newlyExtractable:0,stillMissing:0,missingSource:0,normalizationError:0,
  screenRemainsUnverified:0,screenWouldBeCandidate:0,
  notes:['읽기 전용 정규화 시뮬레이션. 신규 필드 건수는 제조사 확인 결과가 아닙니다.',
    '기존 unverified 상태는 저장소에서 그대로 유지됩니다. would-be candidate 판정도 DB에 쓰지 않습니다.',
    '케이스 파워 장착 길이(PSU clearance)와 파워 폼팩터(ATX/SFX)는 서로 다른 규격입니다.']}
}
const validRecord = d => typeof d?.name==='string'&&d.name.trim()&&typeof d?.specs==='string'&&d.specs.trim()&&Number.isFinite(d.price)&&d.price>0
export function tallyCase(report,data,normalize){
 report.caseInspected++
 if(data?.catalogScreening?.status!=='unverified'||!Array.isArray(data.catalogScreening.reasons)||!data.catalogScreening.reasons.includes('unverified:maxPsuLengthMm'))return
 report.focus++
 if(Number.isFinite(data?.specsData?.maxPsuLengthMm)&&data.specsData.maxPsuLengthMm>0){report.alreadyPresent++;return}
 if(!validRecord(data)){report.missingSource++;return}
 try{
  const out=normalize('case',{name:data.name,price:data.price,specs:data.specs,description:data.description},data.specsOverrides??{})
  const value=out.specsData?.maxPsuLengthMm
  if(typeof value==='number' && Number.isFinite(value)&&value>0){
   report.newlyExtractable++
   if(out.catalogScreening?.status==='candidate')report.screenWouldBeCandidate++
   else report.screenRemainsUnverified++
  }else report.stillMissing++
 }catch{report.normalizationError++}
}
export function finalizeCaseReport(report){report.generatedAt=new Date().toISOString();return report}
