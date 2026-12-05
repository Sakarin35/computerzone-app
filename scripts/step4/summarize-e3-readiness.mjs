/** Offline-only reporting on Step4 E read-only preview JSON. No Firebase dependencies. */
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
export function summarizePreview(report){
 if(!report || report.format!=='computerzone-step4e-crawl-extraction-preview-v1' || typeof report.categories!=='object')
   throw new Error('4단계 E 미리보기 JSON 형식이 아닙니다.')
 const focus={
  Vga:['gpuAuxRequirements','gpuThicknessSlots'],
  Power:['psuIndependentGpuCables','psuGpuConnectorInventoryComplete'],
  'M.B':['m2SlotCapabilities','m2SlotInventoryComplete'],
  SSD:['m2ProtocolAndLength'],
  Case:['maxGpuThicknessSlots'],
 }
 const rows=[]
 for(const [category,fields] of Object.entries(focus)){
  const entry=report.categories[category]
  if(!entry || !Number.isInteger(entry.eligible)||entry.eligible<0)throw new Error(`${category} 카테고리 집계가 없습니다.`)
  for(const field of fields){
   const before=entry.readyBefore?.[field]??0
   const after=entry.readyAfter?.[field]??0
   const eligible=entry.eligible
   if(![before,after].every(v=>Number.isInteger(v)&&v>=0&&v<=eligible))throw new Error(`${category}/${field} 집계가 올바르지 않습니다.`)
   rows.push({category,field,eligible,before,after,added:after-before,missing:eligible-after,
    coverage:eligible?`${(after/eligible*100).toFixed(1)}%`:'-'} )
  }
 }
 return {total:report.inspected,updates:report.summary?.wouldUpdate??null,review:report.summary?.review??null,
   invalid:report.summary?.invalid??null,rows:rows.sort((a,b)=>b.missing-a.missing || a.category.localeCompare(b.category))}
}
function main(){
 const arg=process.argv.indexOf('--input')
 if(arg>=0 && !process.argv[arg+1])throw new Error('--input 다음에 파일명을 지정하세요.')
 const filename=path.resolve(arg<0?'reports/step4/live-crawl-enrichment-preview.json':process.argv[arg+1])
 const report=JSON.parse(fs.readFileSync(filename,'utf8'))
 const result=summarizePreview(report)
 console.log(`검사 ${result.total}건 / 업데이트 예상 ${result.updates} / REVIEW ${result.review} / 원문 부족 ${result.invalid}`)
 console.table(result.rows)
 console.log('주의: 필드 충족률은 진위 검증·실제 8부품 PASS를 보증하지 않습니다.')
 console.log('이 도구는 저장된 JSON만 읽고 외부 네트워크·DB에는 접속하지 않습니다.')
}
if(process.argv[1] && path.resolve(process.argv[1])===path.resolve(fileURLToPath(import.meta.url))){
 try{main()}catch(e){console.error('집계 실패:',e.message);process.exitCode=1}
}
