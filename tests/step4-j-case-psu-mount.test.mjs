import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {loadCrawlerPipeline} from '../scripts/step4/load-crawler-normalizer.mjs'
import {tallyCase, createCaseReport} from '../scripts/step4/j-case-psu-core.mjs'

const {normalizeCrawledPart} = loadCrawlerPipeline()
const input = specs => ({name:'가상 케이스',price:100000,specs})
const parse = specs => normalizeCrawledPart('case',input(specs)).specsData.maxPsuLengthMm
const full='지원보드규격 ATX ○ M-ATX ○ M-ITX ○ VGA 길이 400mm CPU쿨러 높이 170mm 케이스 크기 미들타워 지원파워규격 표준-ATX'

test('이전에 누락된 최대 200mm, 최대 175mm를 정확히 추출',()=>{
 assert.equal(parse(`${full} [호환성] 파워 장착 길이 최대 200mm 파워 위치 하단후면`),200)
 assert.equal(parse(`${full} [호환성] 파워 장착 길이 최대 175mm 파워 위치 하단후면`),175)
})
test('기존 파서가 추출하던 180mm 형식 유지',()=>{
 assert.equal(parse(`${full} 파워 장착 길이 180mm`),180)
})
test('파워 장착 길이 단일 표기만 추출하고 다른 치수 혼동 금지',()=>{
 assert.equal(parse(`${full} [크기] 깊이(D) 507mm 파워 위치 하단후면`),undefined)
 assert.equal(parse(`${full} 지원파워규격 표준-ATX`),undefined)
 assert.equal(parse(`${full} 파워 장착 길이 최대 200cm`),undefined)
})
test('160~185mm 조건부 범위 추출 금지',()=>{
 assert.equal(parse(`${full} 파워 장착 길이 160~185mm`),undefined)
 assert.equal(parse(`${full} 파워 장착 길이 160mm~185mm`),undefined)
})
test('장착 시 변화하는 최대 길이와 복수 수치 추출 금지',()=>{
 assert.equal(parse(`${full} 파워 장착 길이 최대 200mm (HDD 장착 시 160mm)`),undefined)
 assert.equal(parse(`${full} 파워 장착 길이 최대 200mm, (HDD 장착 시 160mm)`),undefined)
 assert.equal(parse(`${full} 파워 장착 길이 최대 200mm 단, HDD 장착 시 160mm`),undefined)
 assert.equal(parse(`${full} 파워 장착 길이 최대 200mm 파워 장착 길이 160mm`),undefined)
})
test('장착 길이 비정상 수치 차단',()=>{
 assert.equal(parse(`${full} 파워 장착 길이 최대 5mm`),undefined)
 assert.equal(parse(`${full} 파워 장착 길이 최대 999mm`),undefined)
})
test('케이스 길이를 알아도 기존 PSU 폼팩터 미확인은 유지',()=>{
 const out=normalizeCrawledPart('case',input(`${full.replace(' 지원파워규격 표준-ATX','')} 파워 장착 길이 최대 200mm`))
 assert.equal(out.specsData.maxPsuLengthMm,200)
 assert.equal(out.catalogScreening.status,'unverified')
 assert.ok(out.catalogScreening.reasons.includes('unverified:supportedPsuFormFactors'))
})
test('조건부 범위는 기존 catalogScreening 보류 정책 유지',()=>{
 const out=normalizeCrawledPart('case',input(`${full} 파워 장착 길이 160~185mm`))
 assert.equal(out.specsData.maxPsuLengthMm,undefined)
 assert.equal(out.catalogScreening.status,'unverified')
 assert.ok(out.catalogScreening.reasons.includes('unverified:conditional-dimension-range'))
})
test('DB 보고서는 제품명, ID, URL, 원문 및 개인정보를 기록하지 않음',()=>{
 const rpt=createCaseReport('fixture')
 tallyCase(rpt,{name:'Sensitive example',id:'secretID',url:'https://example.test',price:100000,specs:`${full} 파워 장착 길이 최대 200mm`,catalogScreening:{status:'unverified',reasons:['unverified:maxPsuLengthMm']}} ,normalizeCrawledPart)
 assert.equal(rpt.focus,1)
 assert.equal(rpt.newlyExtractable,1)
 for(const str of ['Sensitive example','secretID','https://example.test','파워 장착 길이 최대 200mm']) assert.ok(!JSON.stringify(rpt).includes(str))
})
test('추천 후보는 분석 대상에서 제외하고 동작에 DB 쓰기 호출이 없음',()=>{
 const rpt=createCaseReport('fixture')
 tallyCase(rpt,{name:'가상 케이스',price:100000,specs:`${full} 파워 장착 길이 최대 200mm`,catalogScreening:{status:'candidate',reasons:[]}},normalizeCrawledPart)
 assert.equal(rpt.focus,0)
 assert.doesNotMatch(fs.readFileSync('scripts/step4/preview-case-psu-length.mjs','utf8'),/\b(?:setDoc|updateDoc|deleteDoc|writeBatch|runTransaction)\s*\(|\.commit\s*\(/)
})

test('전체 Firestore 조회 보호 플래그 없이는 인증 전에 중단', async()=>{
 const {spawnSync}=await import('node:child_process')
 const result=spawnSync(process.execPath,['scripts/step4/preview-case-psu-length.mjs','--full'],{encoding:'utf8'})
 assert.notEqual(result.status,0)
 assert.match(result.stderr,/FULL_SCAN/)
})
