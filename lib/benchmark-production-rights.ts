/** UL declined collection and reuse 2026-12-11. Production-only deny gate. Synthetic tests stay offline. */
import {parseBenchmarkDataset,type BenchmarkDataset} from './benchmark-evidence-catalog'
const deniedMetric=/^(cpu-profile-|time-spy-|fire-strike-|steel-nomad-|speed-way-|port-royal-|night-raid-|dxr-fps$)/
function deniedSource(s:string){const host=new URL(s).hostname.toLowerCase();return /(^|\.)(3dmark\.com|benchmarks\.ul\.com|futuremark\.com)$/.test(host)}
export function productionBenchmarkDataset(input:unknown):BenchmarkDataset{
 const d=parseBenchmarkDataset(input)
 if(d.series.some(s=>deniedMetric.test(s.metric)||deniedSource(s.sourceUrl)||/3d\s*mark|futuremark|\bul solutions\b/i.test(s.publisher))||d.observations.some(o=>deniedSource(o.sourceUrl)))throw Error('Benchmark source not approved for this project')
 return d
}
