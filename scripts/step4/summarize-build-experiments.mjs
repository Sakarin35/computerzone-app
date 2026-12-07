#!/usr/bin/env node
/**
 * step4-m1 브라우저에서 직접 내보낸 '실제 호출 결과' JSON을 집계.
 * Firestore, API, 네트워크 사용 없음. demo/test data는 real로 오인해 넣지 말 것.
 */
import fs from 'node:fs'
import path from 'node:path'
const args=process.argv.slice(2)
const get=(flag)=>{const at=args.indexOf(flag); return at<0 ? null : args[at+1]}
if (!get('--input') || !get('--output') || args.includes('--help')) {
 console.error('사용법: node scripts/step4/summarize-build-experiments.mjs --input <실험JSON파일 또는 전용폴더> --output <요약.json>')
 process.exit(2)
}
const src=path.resolve(get('--input'))
const target=path.resolve(get('--output'))
if (!fs.existsSync(src)) {
 console.error(`실험 기록 입력 경로가 없습니다: ${src}`)
 console.error('추천 결과/직접 견적 화면에서 "논문 실험용 검증 기록 JSON 저장"을 클릭한 후, 내려받은 step4-m1-experiment-*.json 파일을 이 경로의 폴더에 모으세요.')
 console.error('폴더만 비어 있게 생성해도 실험 표본이 생기지는 않습니다.')
 process.exit(2)
}
const stat=fs.statSync(src)
if (!stat.isDirectory() && !stat.isFile()) {console.error('실험 기록 입력 경로는 일반 파일 또는 폴더여야 합니다.');process.exit(2)}
const paths=stat.isDirectory() ? fs.readdirSync(src).filter(x=>/^step4-m1-experiment-(recommend-result|quote)-.*\.json$/i.test(x)).sort().map(x=>path.join(src,x)) : [src]
if (!paths.length) {console.error('입력 폴더에 실험 기록 JSON이 없습니다. 브라우저 다운로드 폴더에서 step4-m1-experiment-*.json 파일을 복사하세요.');process.exit(2)}
if (paths.includes(target)) {console.error('출력 경로는 입력 실험 기록 JSON과 달라야 합니다. 원본 보호를 위해 중단합니다.');process.exit(2)}
const ruleMap=new Map()
const summaries=[]
const statuses={pass:0,unverified:0,fail:0}
let totalPassed=0,totalUnknown=0,totalFailed=0,totalDB=0
for (const file of paths) {
 const data=JSON.parse(fs.readFileSync(file,'utf8'))
 if (data.recordVersion!=='step4-m1-1' || data.evidenceType!=='공개규격_기반_견적_사전검사' || data.assemblyTestPerformed!==false ||
     !['recommend-result','quote'].includes(data.origin) || !Array.isArray(data.components) || !data.result ||
     !['pass','unverified','fail'].includes(data.result.status) || !Array.isArray(data.result.checks))
  throw new Error(`${path.basename(file)}: M1 실험 기록 형식이 아닙니다.`)
 if (data.components.length<1 || data.components.length>8) throw new Error(`${path.basename(file)}: 부품 수 오류`)
 const counts={pass:0,unverified:0,fail:0}
 const seen=new Set()
 for(const check of data.result.checks){
  if(!check || typeof check.id!=='string' || !['pass','unverified','fail'].includes(check.status) || seen.has(check.id))
   throw new Error(`${path.basename(file)}: 검사 항목 오류/중복`)
  seen.add(check.id); counts[check.status]++
  const item=ruleMap.get(check.id)||{ruleId:check.id,pass:0,unverified:0,fail:0}
  item[check.status]++;ruleMap.set(check.id,item)
 }
 if (!data.result.counts || data.result.counts.passed!==counts.pass || data.result.counts.unverified!==counts.unverified || data.result.counts.failed!==counts.fail)
  throw new Error(`${path.basename(file)}: 검사 건수 일치하지 않음`)
 if (data.result.status==='pass' && (counts.fail || counts.unverified || data.result.dbStatus==='fail' || data.result.requirementsStatus==='fail' || data.result.counts.dbMismatch))
  throw new Error(`${path.basename(file)}: PASS 선언과 미확인/오류 상태 불일치`)
 if (data.result.status==='unverified' && (counts.fail || data.result.dbStatus==='fail' || data.result.requirementsStatus==='fail' || data.result.counts.dbMismatch))
  throw new Error(`${path.basename(file)}: 미확인 판정에 확정 오류 존재`)
 statuses[data.result.status]++
 totalPassed+=counts.pass;totalUnknown+=counts.unverified;totalFailed+=counts.fail;totalDB+=data.result.counts.dbMismatch||0
 summaries.push({case:path.basename(file),origin:data.origin,purpose:String(data.scenario?.purpose||''),budget:String(data.scenario?.budget||''),
   componentCount:data.components.length,status:data.result.status,checkCounts:counts,
   dbMismatches:data.result.counts.dbMismatch||0,requirementsStatus:data.result.requirementsStatus||null,verifiedAt:data.verifiedAt||null})
}
const report={
 title:'4단계 M1 공개 규격 기반 추천 견적 실험 집계',
 generatedAt:new Date().toISOString(),source:'브라우저에서 내보낸 API 검증 결과 JSON',
 disclaimer:'실제 조립 검증이 아니며, 호환성 정확도·성공률을 측정한 실험이 아님. 표본 선정 방식, 예산/용도, 데이터 시점, 반복 실행 조건을 논문에 별도 명시해야 함.',
 recordCount:paths.length,statusCounts:statuses,
 checksTotal:{passed:totalPassed,unverified:totalUnknown,failed:totalFailed,dbMismatches:totalDB},
 byRule:[...ruleMap.values()].sort((a,b)=>a.ruleId.localeCompare(b.ruleId)),
 cases:summaries,
}
fs.mkdirSync(path.dirname(target),{recursive:true})
fs.writeFileSync(target,JSON.stringify(report,null,2)+'\n','utf8')
console.log(`실험 기록 ${paths.length}건 집계 완료. PASS ${statuses.pass}, 미확인 ${statuses.unverified}, FAIL ${statuses.fail}.`)
console.log(`저장: ${target}`)
console.log('주의: 실제 조립 성공률 또는 정확도를 의미하지 않습니다.')
