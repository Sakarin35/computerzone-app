import {readFileSync,realpathSync,statSync} from 'node:fs'
import {createHash} from 'node:crypto'
import path from 'node:path'
import {productionBenchmarkDataset} from './benchmark-production-rights'
import {createBenchmarkCatalog,type BenchmarkCatalog} from './benchmark-evidence-catalog'
import {identifyBenchmarkModel} from './benchmark-model-identity'
import {readRecommendationEvidence} from './recommendation-spec-evidence'
import {createSupportQualityChecker} from './recommendation-support-quality'
import type {SurveyBuild} from './step5-survey-constraints'
const sha='0b9dcf01825256b51b54b2c985cf785a3187f29208f1df40860f89058bce6834'
function load(){
 const file=process.env.COMPUTERZONE_V2_BENCHMARK_FILE
 if(!file||!path.isAbsolute(file))throw Error('external file required')
 const resolved=realpathSync(file),root=realpathSync(process.cwd()),rel=path.relative(root,resolved),st=statSync(resolved)
 if(!rel||(!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel))||!st.isFile()||st.size>16*1024*1024)throw Error('invalid dataset')
 const bytes=readFileSync(resolved);if(createHash('sha256').update(bytes).digest('hex')!==sha)throw Error('dataset hash mismatch')
 return createBenchmarkCatalog(productionBenchmarkDataset(JSON.parse(bytes.toString('utf8')),{allowLocalResearch:true}))
}
export function quoteCoreEvidence(parts:SurveyBuild,catalog:BenchmarkCatalog){
 return (['cpu','vga'] as const).flatMap(slot=>{const p=parts[slot];if(!p)return [];const identity=identifyBenchmarkModel(slot,p);if(!identity.ok)return []
  return (Object.keys(catalog.activeSeries) as (keyof typeof catalog.activeSeries)[]).flatMap(metric=>{const e=catalog.lookup(identity.identity,metric);if(!e||slot==='cpu'&&readRecommendationEvidence('cpu',p).evidence.threadCount.value!==e.observation.expectedThreads)return []
   return [{slot,modelKey:e.modelKey,seriesId:e.series.id,metric:e.series.metric,unit:e.series.unit,score:e.observation.score,samples:e.observation.sampleCount,source:e.observation.sourceUrl,direction:e.series.unit==='milliseconds'?'lower':'higher'}]
  })
 })
}
export async function quoteResearchEvidence(parts:SurveyBuild,_purpose:unknown){
 const support=createSupportQualityChecker()(parts,parts.vga?'discrete':'integrated',true)
 // No benchmark disclosure unless the existing explicit local-study flags are present.
 const approved=process.env.COMPUTERZONE_V2_SYSTEM_RESEARCH==='true'&&process.env.COMPUTERZONE_V2_BENCHMARK_PROFILE==='local-research-v1'&&process.env.COMPUTERZONE_HYBRID_AI_APPROVED==='true'&&process.env.COMPUTERZONE_HYBRID_AI_DATA_APPROVED==='true'
 let core:ReturnType<typeof quoteCoreEvidence>=[],datasetVersion:string|null=null
 if(approved){try{const catalog=load();core=quoteCoreEvidence(parts,catalog);datasetVersion=catalog.datasetVersion}catch{/* no invented data */}}
 return {support,core,datasetVersion,limitation:'모델별 대리지표이며 완성 견적 실측·병목률·목표 FPS가 아님. 자료 미확인은 적합 판정이 아님.'}
}
