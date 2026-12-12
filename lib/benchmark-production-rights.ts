/** UL declined collection and reuse 2026-12-11. Production-only deny gate. Synthetic tests stay offline. */

import {nonUlProfile,isLocalResearchDataset} from './recommendation-benchmark-policy'
import {parseBenchmarkDataset,type BenchmarkDataset} from './benchmark-evidence-catalog'
const deniedMetric=/^(cpu-profile-|time-spy-|fire-strike-|steel-nomad-|speed-way-|port-royal-|night-raid-|dxr-fps$)/
function deniedSource(s:string){const host=new URL(s).hostname.toLowerCase();return /(^|\.)(3dmark\.com|benchmarks\.ul\.com|futuremark\.com)$/.test(host)}
export function productionBenchmarkDataset(input:unknown,options:{allowLocalResearch?:boolean}={}):BenchmarkDataset{
 const d=parseBenchmarkDataset(input)
 if(isLocalResearchDataset(d.datasetVersion)&&options.allowLocalResearch!==true)throw Error('Local research dataset is not a public production dataset')
 if(/^blender-450-rendering-(?:quality-)?pilot-v1$/.test(d.datasetVersion)||d.series.some(s=>/offline pilot only|experimental policy/i.test(s.reuseBasis+' '+s.reviewedBy)))throw Error('Offline Blender pilot cannot be activated')
 if(d.series.some(s=>deniedMetric.test(s.metric)||deniedSource(s.sourceUrl)||/3d\s*mark|futuremark|\bul solutions\b/i.test(s.publisher))||d.observations.some(o=>deniedSource(o.sourceUrl)))throw Error('Benchmark source not approved for this project')
 if(Object.keys(d.activeSeries).length&&!nonUlProfile(d.datasetVersion))throw Error('Explicit non-UL dataset policy required')
 return d
}
