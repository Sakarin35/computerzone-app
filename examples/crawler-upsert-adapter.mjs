/**
 * Example adapter for an EXISTING crawler's Firestore persistence step.
 * Not scheduled/deployed. The crawler must call this after collecting fresh raw specs.
 * Call only on a TRUSTED backend with authenticated Firebase Admin Firestore instance.
 *
 * Atomicity: raw fields and derived specs are updated in ONE Firestore transaction.
 * Non-overwrite: specsOverrides, popularity, priority, and arbitrary fields untouched.
 * Stale auto fields: transaction.update(replace whole 'specsData' map), not set({merge:true}).
 */
import {loadCrawlerPipeline} from '../scripts/step4/load-crawler-normalizer.mjs'

const categories={Cpu:'cpu','M.B':'mb',Memory:'memory',Vga:'vga',SSD:'ssd',Power:'power',Case:'case',Cooler:'cooler'}
const pipeline=loadCrawlerPipeline()
// Expanded quality normalization is now the default; authorized writer only.
import {createQualityCrawlerPipeline} from '../scripts/step4/quality-crawler-pipeline.mjs'

export async function upsertOneCrawledProduct({db, category, productId, crawled, quality=true, extractedAt=new Date().toISOString()}) {
  if (!Object.hasOwn(categories,category)) throw new Error('지원하지 않는 Firestore 카테고리')
  if (typeof productId!=='string' || !productId.trim() || productId==='.' || productId==='..' || /[/\\]/.test(productId))
    throw new Error('Firestore 문서 ID가 유효하지 않음')
  const ref=db.collection('crawled_components').doc(category).collection('items').doc(productId)
  return db.runTransaction(async tx=>{
    const snap=await tx.get(ref)
    const existing=snap.exists ? snap.data() : null
    const prepared=(quality?createQualityCrawlerPipeline(pipeline):pipeline).prepareCrawledPartUpdate(categories[category],crawled,existing,extractedAt)
    if(prepared.action!=='update')return {action:prepared.action,reason:prepared.reason}
    const update={
      name:crawled.name,
      price:crawled.price,
      specs:crawled.specs,
      description:crawled.description ?? '',
      // Each of these are whole-map updates: absent stale auto fields are removed.
      specsData:prepared.fields.specsData,
      catalogScreening:prepared.fields.catalogScreening,
      specsMeta:prepared.fields.specsMeta,
      specsEvidence:prepared.fields.specsEvidence,
    }
    // Existing docs: .update updates the full map at each top-level field path.
    // New docs: .create; other crawler fields such as image should be included
    // by a separate verified allowlist in the actual crawler integration.
    if(snap.exists)tx.update(ref,update)
    else tx.create(ref,update)
    return {action:'update',reason:prepared.reason}
  })
}
