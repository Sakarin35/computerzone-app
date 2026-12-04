/**
 * STEP 4-A: existing Next.js project integration helper.
 * Defaults to read-only preview. --apply --confirm YES_INTEGRATE_STEP4 required.
 * Uses exact anchors: newer/unknown code => STOP, no partial writes.
 * Local source backup only; no Firebase read/write/delete.
 */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

const root = process.cwd()
const files = [
  'lib/fetch-components.ts',
  'lib/server-build-verifier.ts',
  'app/api/compatibility-check/route.ts',
  'app/recommend-result/page.tsx',
  'app/api/ai-recommend-with-tools/route.ts',
  'app/api/analyze-quote/route.ts',
]
if (!fs.existsSync(path.join(root,'lib/engineering-compatibility.ts')) ||
    !fs.existsSync(path.join(root,'package.json'))) {
  throw new Error('프로젝트 루트에서 실행해야 하며 새 lib/engineering-compatibility.ts 파일이 있어야 합니다.')
}
const patch = (filename, original) => {
  let body = original
  const replaceOnce = (oldText, newText, description) => {
    const occurrences = body.split(oldText).length - 1
    if (occurrences !== 1) throw new Error(`${filename}: ${description} 앵커 ${occurrences}개 (정확히 1개 필요). 아무 파일도 변경하지 않습니다.`)
    body = body.replace(oldText,newText)
  }
  if (filename === 'lib/fetch-components.ts') {
    replaceOnce('  createdAt?: any\n',
      `  createdAt?: any\n  catalogScreening?: { status?: 'candidate' | 'unverified' | 'excluded'; autoRecommendationCandidate?: boolean; reasons?: string[] }\n`, '제품 필드 타입')
    replaceOnce('    ai_trend_score: data.ai_trend_score || 0,',
      `    catalogScreening: asPlainRecord(data.catalogScreening) as FirebaseComponentData['catalogScreening'],\n\n    ai_trend_score: data.ai_trend_score || 0,`, 'Firestore 리스트 매핑')
  }
  if (filename === 'lib/server-build-verifier.ts') {
    replaceOnce('import {\n  checkPhysicalCompatibility,\n} from "./physical-compatibility"',
      `import {\n  checkPhysicalCompatibility,\n} from "./physical-compatibility"\nimport { checkEngineeringCompatibility } from './engineering-compatibility'`, '신규 검증기 import')
    replaceOnce('    const actual: FirebaseComponentData = {',
      '    const actual: FirebaseComponentData = {', '실제 DB 표준화 위치') // marker check only
    replaceOnce('          specsMeta: asPlainRecord(\n            data.specsMeta,\n          ) as FirebaseComponentData["specsMeta"],',
      `          specsMeta: asPlainRecord(\n            data.specsMeta,\n          ) as FirebaseComponentData["specsMeta"],\n          catalogScreening: asPlainRecord(data.catalogScreening) as FirebaseComponentData['catalogScreening'],`, 'DB 원본 문서 선별 필드')
    replaceOnce('  const issues: string[] = [\n    ...strict.reasons,\n  ]',
      `  const engineering = checkEngineeringCompatibility(canonical, {\n    allowIntegratedGpu, requestedSize: size,\n  })\n\n  const issues: string[] = [\n    ...strict.reasons,\n    ...engineering.errors,\n  ]`, 'fail 검증 병합')
    replaceOnce('  const unverified: string[] = [\n    ...strict.unverified,\n  ]',
      `  const unverified: string[] = [\n    ...strict.unverified,\n    ...engineering.unverified,\n  ]`, '미확인 검증 병합')
    replaceOnce('    confirmed: physical.confirmed,',
      `    confirmed: [...new Set([...physical.confirmed, ...engineering.confirmed])],`, '검증 항목 보존')
    // 미제출 specs 문자열은 서버의 실제 DB 문서를 읽은 다음이므로 추가 미확인 사유로 처리하지 않음.
    replaceOnce(`  if (\n    dbChecks.some(\n      (check) =>\n        check.specsMatch === null &&\n        check.match,\n    )\n  ) {\n    unverified.push(\n      "일부 부품의 사양 문자열은 입력값과 대조하지 못함(원본 DB 사양 사용)",\n    )\n  }\n\n`, '', 'DB 원본 대조 후 불필요한 입력 문자열 미확인 제거')
  }
  if (filename === 'app/api/compatibility-check/route.ts') {
    replaceOnce('isCompatible:result.status !== "fail"', 'isCompatible:result.status === "pass"', 'API 미확인 시 성공 표시 방지')
  }
  if (filename === 'app/recommend-result/page.tsx') {
    replaceOnce('if (data.status === "fail") {', 'if (data.status !== "pass") {', '최종 추천 단계 pass-only')
    replaceOnce('isCompatible: verified.status !== "fail"', 'isCompatible: verified.status === "pass"', 'API 장애 fallback 안전 판정')
    replaceOnce('호환성 문제 발견</>',
      `{verification?.status === "unverified" ? "호환성 검증 불가" : "호환성 문제 발견"}</>`, 'UI 미확인/실패 구별')
  }
  if (filename === 'app/api/ai-recommend-with-tools/route.ts') {
    const match='if (checked.status === "fail")'
    const count=body.split(match).length-1
    if(count!==2) throw new Error(`${filename}: AI 검증 앵커 ${count}개 (2개 필요)`)
    body=body.replaceAll(match,'if (checked.status !== "pass")')
  }
  if (filename === 'app/api/analyze-quote/route.ts') {
    // 이 API는 조립 검증 미확인 견적을 AI가 확정된 것처럼 분석하지 않게 함.
    replaceOnce('if (verification.status === "fail")', 'if (verification.status !== "pass")', 'AI 견적 검증 pass-only')
  }
  return body
}
const planned = []
for (const filename of files) {
  const p=path.join(root,filename)
  if (!fs.existsSync(p)) throw new Error(`파일 없음: ${filename}`)
  const before=fs.readFileSync(p,'utf8')
  if (before.includes('checkEngineeringCompatibility') ||
      (filename==='lib/fetch-components.ts' && before.includes('catalogScreening?:'))) {
    throw new Error(`이미 4단계 패치가 일부 포함된 것으로 보입니다: ${filename}. 두 번 실행하지 마세요.`)
  }
  // Normalize only in memory for exact-anchor matching. Preserve the file's
  // original newline convention on disk, including for rollback and SHA-256.
  const usesCRLF = before.includes('\r\n')
  const normalized = before.replace(/\r\n/g, '\n')
  const patched = patch(filename,normalized)
  const after = usesCRLF ? patched.replace(/\n/g, '\r\n') : patched
  if(after===before) throw new Error(`수정 없음: ${filename}`)
  planned.push({filename,p,before,after,
    beforeHash:crypto.createHash('sha256').update(before).digest('hex')})
}
const apply=process.argv.includes('--apply')
const confirmIndex=process.argv.indexOf('--confirm')
if(!apply){
  console.log('4단계 통합 사전 검사 통과. 이 실행에서는 파일을 변경하지 않았습니다.')
  planned.forEach(x=>console.log(`  수정 예정: ${x.filename}`))
  console.log('적용하려면: node scripts/step4/integrate-step4.mjs --apply --confirm YES_INTEGRATE_STEP4')
} else {
  if(confirmIndex<0 || process.argv[confirmIndex+1] !== 'YES_INTEGRATE_STEP4')
    throw new Error('명시적인 코드 변경 확인 문자열이 필요합니다.')
  const stamp=new Date().toISOString().replace(/[:.]/g,'-')
  const backup=path.join(root,'reports','step4',`source-backup-${stamp}`)
  for (const entry of planned) {
    const dest=path.join(backup,entry.filename)
    fs.mkdirSync(path.dirname(dest),{recursive:true})
    fs.writeFileSync(dest,entry.before,{flag:'wx'})
  }
  const written=[]
  try {
    for(const entry of planned){
      if(crypto.createHash('sha256').update(fs.readFileSync(entry.p)).digest('hex')!==entry.beforeHash)
        throw new Error(`검사 이후 파일이 변경됐습니다: ${entry.filename}`)
      fs.writeFileSync(entry.p,entry.after)
      written.push(entry)
    }
  } catch (error) {
    for (const entry of written.reverse()) fs.writeFileSync(entry.p,entry.before)
    throw error
  }
  console.log('4단계 코드 통합 완료. 실제 Firestore 읽기/쓰기/삭제 0회.')
  console.log('원본 코드 백업:',backup)
  console.log('다음: npx tsc --noEmit / npm run build')
}
