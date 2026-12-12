/**
 * Step 4-F: pure, network-free helpers for importing crawler raw-crawl-v1 JSONL.
 * The crawler remains collection-only; the web repository owns normalization and DB changes.
 * No Firebase SDK imports or write APIs here.
 */
import { createHash } from 'node:crypto'

export const PROJECT_ID = 'computerzone-176e4'
export const CATEGORY_TO_SLOT = Object.freeze({ Cpu:'cpu', 'M.B':'mb', Memory:'memory', Vga:'vga', SSD:'ssd', Power:'power', Case:'case', Cooler:'cooler' })
export const CATEGORIES = Object.freeze(Object.keys(CATEGORY_TO_SLOT))
const record = value => !!value && typeof value === 'object' && !Array.isArray(value)
export const sha256 = value => createHash('sha256').update(value).digest('hex')

/** EXACTLY mirrors src/raw-crawl-store.ts in the collection-only crawler. */
export function sourceKeyFor(category, url) {
  if (!Object.hasOwn(CATEGORY_TO_SLOT,category)) throw new Error('알 수 없는 카테고리')
  if (typeof url !== 'string' || !url.trim()) throw new Error('상품 URL이 없습니다')
  const parsed = new URL(url, 'https://prod.danawa.com')
  if (!['http:', 'https:'].includes(parsed.protocol) || !/(^|\.)danawa\.com$/i.test(parsed.hostname)) {
    throw new Error('다나와 상품 URL이 아닙니다')
  }
  const pcode = parsed.searchParams.get('pcode')
  let canonical
  if (pcode && /^[0-9]+$/.test(pcode)) canonical = `danawa-pcode:${pcode}`
  else {
    parsed.hash = ''
    for (const k of [...parsed.searchParams.keys()]) if (/^(utm_|ref$|from$)/i.test(k)) parsed.searchParams.delete(k)
    parsed.searchParams.sort()
    canonical = parsed.toString()
  }
  return `${category}:${sha256(canonical)}`
}
export function pcodeOf(url) {
  if (typeof url !== 'string') return null
  try {
    const parsed = new URL(url)
    if (!/(^|\.)danawa\.com$/i.test(parsed.hostname)) return null
    const code = parsed.searchParams.get('pcode')
    return code && /^\d{4,20}$/.test(code) ? code : null
  } catch {return null}
}
export function legacyDocumentId(name) {
  if (typeof name !== 'string') throw new Error('상품명이 없습니다')
  const normalized=name.replace(/[\/.\[\]*`#]/g,'_').replace(/\s+/g,'_')
  let output=''
  for (const ch of normalized) {
    if (Buffer.byteLength(output+ch,'utf8')>1450) break
    output+=ch
  }
  if (!output || output==='.' || output==='..' || output.includes('/')) throw new Error('유효하지 않은 문서 ID')
  return output
}
export function validateRow(value, lineNumber) {
  const bad = reason => { throw new Error(`products.jsonl ${lineNumber}행: ${reason}`) }
  if (!record(value) || value.schemaVersion !== 'raw-crawl-v1' || value.source !== 'danawa') bad('지원하지 않는 JSONL 형식')
  const raw=value.raw
  if (!record(raw) || !Object.hasOwn(CATEGORY_TO_SLOT,raw.category)) bad('잘못된 부품 카테고리')
  if (typeof raw.url!=='string' || raw.url.length>3000) bad('상품 URL 오류')
  if (typeof raw.name!=='string' || !raw.name.trim() || raw.name.length>1200) bad('제품명 오류')
  if (typeof raw.specs!=='string' || !raw.specs.trim() || raw.specs.length>600000) bad('원본 규격 오류')
  if (typeof raw.price!=='number' || !Number.isSafeInteger(raw.price) || raw.price<=0 || raw.price>2_000_000_000) bad('가격 오류')
  if (raw.description!==undefined && (typeof raw.description!=='string'||raw.description.length>600000)) bad('설명 오류')
  if (raw.image!==undefined && (typeof raw.image!=='string'||raw.image.length>5000)) bad('이미지 오류')
  if (typeof value.collectedAt!=='string'|| !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d/.test(value.collectedAt) || !Number.isFinite(Date.parse(value.collectedAt))) bad('수집 시각 오류')
  let actual
  try {actual=sourceKeyFor(raw.category,raw.url)} catch(e) {bad(e.message)}
  if (value.sourceKey!==actual) bad('원본 sourceKey와 상품 카테고리·URL이 불일치')
  return {category:raw.category,sourceKey:actual,collectedAt:value.collectedAt,
    raw:{name:raw.name,price:raw.price,specs:raw.specs,description:raw.description||'',
      image:raw.image||'',url:raw.url,category:raw.category}}
}
export function addUnique(seen, row) {
  if (seen.has(row.sourceKey)) throw new Error(`중복 상품 sourceKey: ${row.sourceKey}`)
  seen.add(row.sourceKey)
}
export function buildIndexes(docsByCategory) {
  const indexes={}
  for (const cat of CATEGORIES) {
    const byId=new Map(),byPcode=new Map(),byUrl=new Map()
    for (const doc of docsByCategory[cat]||[]) {
      if (typeof doc.id!=='string' || !doc.id || byId.has(doc.id)) throw new Error(`${cat}: 문서 ID 중복/오류`)
      byId.set(doc.id,doc)
      const data=doc.data||{}
      const p=pcodeOf(data.url)
      if(p){const xs=byPcode.get(p)||[];xs.push(doc);byPcode.set(p,xs)}
      if(typeof data.url==='string'&&data.url){const xs=byUrl.get(data.url)||[];xs.push(doc);byUrl.set(data.url,xs)}
    }
    indexes[cat]={byId,byPcode,byUrl}
  }
  return indexes
}
/** Do not invent a match when legacy IDs/URLs disagree. */
export function identifyExisting(row, indexes) {
  const idx=indexes[row.category]
  if (!idx) return {status:'review',reason:'카테고리별 DB 조회 누락'}
  const code=pcodeOf(row.raw.url)
  const direct=code?(idx.byPcode.get(code)||[]):(idx.byUrl.get(row.raw.url)||[])
  if(direct.length>1)return {status:'review',reason:'동일 상품 URL/다나와 코드의 기존 DB 문서가 중복됨'}
  if(direct.length===1){
    const found=direct[0]
    if (found.data?.id && found.data.id!==found.id)return {status:'review',reason:'기존 문서 id 필드 불일치'}
    return {status:'match',doc:found,reason:'기존 제품의 다나와 코드/URL 확인'}
  }
  let legacy
  try {legacy=legacyDocumentId(row.raw.name)} catch{return {status:'review',reason:'제품명으로 기존 문서 ID 확인 불가'}}
  const sameName=idx.byId.get(legacy)
  if(sameName){
    const priorP=pcodeOf(sameName.data?.url)
    if ((priorP&&priorP!==code) || (sameName.data?.url && sameName.data.url!==row.raw.url))
      return {status:'review',reason:'제품명 문서 ID는 같지만 URL/다나와 코드가 다름'}
    if(!sameName.data?.url)return {status:'review',reason:'기존 제품에 URL이 없어 동일 상품인지 검증 불가'}
    return {status:'match',doc:sameName,reason:'기존 이름 기반 문서 ID와 URL 확인'}
  }
  if(!code) return {status:'review',reason:'다나와 상품 코드 없음: 신규 문서 자동 생성 보류'}
  const newId=`danawa_${code}`
  if(idx.byId.has(newId))return {status:'review',reason:'생성하려는 안정 문서 ID가 이미 존재'}
  return {status:'new',docId:newId,reason:'다나와 고유 코드로 신규 상품 식별'}
}
function statusOf(data){return data?.catalogScreening?.status}
/** Read-only compare. A changed eligibility/state always needs human review. */
export function compareRow(row,indexes,pipeline) {
  const found=identifyExisting(row,indexes)
  if(found.status==='review')return {action:'review',reason:found.reason,category:row.category,sourceKey:row.sourceKey}
  const slot=CATEGORY_TO_SLOT[row.category]
  let prepared
  try {prepared=pipeline.prepareCrawledPartUpdate(slot,row.raw,found.status==='match'?found.doc.data:null,row.collectedAt)}
  catch(e){return {action:'review',reason:`정규화 오류: ${e.message}`,category:row.category,sourceKey:row.sourceKey}}
  if(!prepared || prepared.action==='review')return {action:'review',reason:prepared?.reason||'정규화 결과 오류',category:row.category,sourceKey:row.sourceKey}
  const existing=found.status==='match'?found.doc.data:null
  if(existing && prepared.action==='update') {
    const previous=statusOf(existing), next=prepared.fields?.catalogScreening?.status
    if(previous && previous!==next)return {action:'review',reason:`추천 후보 상태 변경(${previous} → ${next}): 수동 검토 필요`,category:row.category,sourceKey:row.sourceKey}
    const beforeAllowed=existing.catalogScreening?.autoRecommendationCandidate
    const afterAllowed=prepared.fields?.catalogScreening?.autoRecommendationCandidate
    if(typeof beforeAllowed==='boolean' && beforeAllowed!==afterAllowed)
      return {action:'review',reason:'자동 추천 허용 플래그 변경: 수동 검토 필요',category:row.category,sourceKey:row.sourceKey}
    // Avoid replacing extra evidence / manually curated screening metadata.
    const knownEvidence=existing.specsEvidence
    if(knownEvidence && (typeof knownEvidence!=='object'||Object.values(knownEvidence).some(e=>e?.origin!=='crawler-specs'&&!(pipeline.qualityIngestion===true&&e?.origin==='derived-from-crawler-specs'))))
      return {action:'review',reason:'수동·외부 근거 데이터 보존 필요',category:row.category,sourceKey:row.sourceKey}
    if(existing.catalogScreening && Object.keys(existing.catalogScreening).some(k=>!['status','autoRecommendationCandidate','reasons'].includes(k)))
      return {action:'review',reason:'기존 후보 선별 사용자 정의 필드 보존 필요',category:row.category,sourceKey:row.sourceKey}
    if(existing.specsMeta && Object.keys(existing.specsMeta).some(k=>!['schemaVersion','parserVersion','source','extractedAt'].includes(k)))
      return {action:'review',reason:'기존 정규화 메타데이터 추가 필드 보존 필요',category:row.category,sourceKey:row.sourceKey}
  }
  const action=found.status==='new'?'would-create':prepared.action==='unchanged'?'unchanged':'would-update'
  return {action,reason:prepared.reason,category:row.category,sourceKey:row.sourceKey,
    docPath:`crawled_components/${row.category}/items/${found.status==='new'?found.docId:found.doc.id}`,
    ...(found.status==='match'?{updateTime:found.doc.updateTime||null}:{}),
    ...(prepared.action==='update'?{changedFields:['specsData','specsEvidence','catalogScreening','specsMeta']}:{}),
  }
}
export function newCounts(){return Object.fromEntries(['would-create','would-update','unchanged','review'].map(k=>[k,0]))}
