import crypto from 'node:crypto'

export const CATEGORIES = ['Cpu','M.B','Memory','Vga','SSD','Power','Case','Cooler']

export function createCatalogAudit(source = 'fixture') {
  return {
    reportVersion:'step4-continuation-1', source,
    notes:'상품의 1차 추천 적격성만 검사하며 공학적 8부품 조합 PASS를 의미하지 않습니다.',
    total:0,
    byCategory:Object.fromEntries(CATEGORIES.map(category=>[category, {
      total:0,candidate:0,unverified:0,excluded:0,invalidScreening:0,
      namesMissing:0,invalidPrice:0,idDigest:null,
    }])),
  }
}

/** No names, URLs, product IDs, prices, or user information are persisted. */
export function addCatalogDoc(audit, category, doc, tracking) {
  const out=audit.byCategory[category]
  if (!out) throw Error('Unknown category in catalog audit')
  if (!doc || typeof doc.id!=='string' || !doc.id.trim()) throw Error('Missing document ID')
  const seen=tracking.seen[category]||(tracking.seen[category]=new Set())
  if (seen.has(doc.id))throw Error('Duplicate document ID in '+category)
  seen.add(doc.id)
  const hash=tracking.hash[category]||(tracking.hash[category]=crypto.createHash('sha256'))
  hash.update(Buffer.from(doc.id,'utf8'));hash.update(Buffer.from([0]))
  out.total++;audit.total++
  const data=doc.data || {}
  const status=data.catalogScreening?.status
  if (status==='candidate' || status==='unverified' || status==='excluded')out[status]++
  else out.invalidScreening++
  if(typeof data.name!=='string'||!data.name.trim())out.namesMissing++
  if(typeof data.price!=='number'||!Number.isFinite(data.price)||data.price<=0)out.invalidPrice++
}
export function finishCatalogAudit(audit,tracking) {
  for(const category of CATEGORIES){
    audit.byCategory[category].idDigest=tracking.hash[category]?.digest('hex')||null
    if(audit.byCategory[category].total===0)throw Error(`${category}: no documents; report incomplete`)
  }
  return audit
}
