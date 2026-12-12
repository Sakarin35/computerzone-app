/** Step 5-E-3: metric definitions and provisional workload comparison policy.
 * Not FPS prediction or a cross-benchmark weighted score. */
import {getWorkloadPolicy,type Workload} from './workload-policy'
import type {BenchmarkSlot} from './benchmark-model-identity'
export const BENCHMARK_POLICY_VERSION='step5e-benchmark-v2' as const
const cpu=(unit:'points'|'samples/min'|'milliseconds'|'mips'|'fps'='points')=>({slot:'cpu' as const,unit})
const gpu=(unit:'points'|'samples/min'|'fps'='points')=>({slot:'vga' as const,unit})
export const BENCHMARK_METRICS={
 'cpu-profile-1':cpu(),'cpu-profile-2':cpu(),'cpu-profile-4':cpu(),'cpu-profile-8':cpu(),'cpu-profile-16':cpu(),'cpu-profile-max':cpu(),
 'time-spy-cpu':cpu(),'time-spy-extreme-cpu':cpu(),'fire-strike-physics':cpu(),'fire-strike-extreme-physics':cpu(),'fire-strike-ultra-physics':cpu(),
 'time-spy-graphics':gpu(),'time-spy-extreme-graphics':gpu(),'fire-strike-graphics':gpu(),'fire-strike-extreme-graphics':gpu(),'fire-strike-ultra-graphics':gpu(),
 'steel-nomad-graphics':gpu(),'steel-nomad-light-graphics':gpu(),'speed-way-graphics':gpu(),'port-royal-graphics':gpu(),'night-raid-graphics':gpu(),'dxr-fps':gpu('fps'),
 'passmark-cpu-mark':cpu(),'passmark-single-thread':cpu(),'passmark-g3d-mark':gpu(),'passmark-g2d-mark':gpu(),
 'geekbench-single-core':cpu(),'geekbench-multi-core':cpu(),'gaming-gpu-fps-controlled':gpu('fps'),
 'blender-cpu':cpu('samples/min'),'blender-gpu':gpu('samples/min'),
 // Public system groups are proxies, not controlled individual component measurements.
 'ob-pybench-cpu':cpu('milliseconds'),'ob-7zip-compress-cpu':cpu('mips'),'ob-7zip-decompress-cpu':cpu('mips'),
 'ob-x264-fhd-cpu':cpu('fps'),'ob-x264-4k-cpu':cpu('fps'),'ob-superposition-qhd-gpu':gpu('fps'),
 'puget-photoshop-cpu-group':cpu(),'puget-photoshop-gpu-group':gpu(),
 'puget-premiere-cpu-group':cpu(),'puget-premiere-gpu-group':gpu(),
 // Controlled component comparison ONLY, never a public whole-system score assigned to one component.
 'photoshop-cpu-controlled':cpu(),'photoshop-gpu-controlled':gpu(),'premiere-cpu-controlled':cpu(),'premiere-gpu-controlled':gpu(),'viewport-gpu-controlled':gpu(),
} as const
export type MetricId=keyof typeof BENCHMARK_METRICS
export type MetricPolicy={primary:MetricId;secondary:readonly MetricId[];basis:'proxy'|'task-specific'}
const m=(primary:MetricId,secondary:MetricId[]=[],basis:MetricPolicy['basis']='proxy'):MetricPolicy=>({primary,secondary,basis})
const officeGpu=m('night-raid-graphics',['steel-nomad-light-graphics'])
const videoCpu=m('premiere-cpu-controlled',['cpu-profile-max'],'task-specific'),videoGpu=m('premiere-gpu-controlled',['time-spy-graphics'],'task-specific')
const rows:Record<Workload,Record<BenchmarkSlot,MetricPolicy>>={
 'basic-office':{cpu:m('cpu-profile-1',['cpu-profile-4']),vga:officeGpu},
 multitasking:{cpu:m('cpu-profile-16',['cpu-profile-8','cpu-profile-max']),vga:officeGpu},
 'advanced-office':{cpu:m('cpu-profile-max',['cpu-profile-1','cpu-profile-8']),vga:officeGpu},
 fhd:{cpu:m('cpu-profile-8',['cpu-profile-4','time-spy-cpu']),vga:m('fire-strike-graphics',['time-spy-graphics'])},
 competitive:{cpu:m('cpu-profile-4',['cpu-profile-2','cpu-profile-8']),vga:m('time-spy-graphics',['fire-strike-graphics'])},
 qhd:{cpu:m('cpu-profile-8',['time-spy-cpu']),vga:m('time-spy-graphics',['fire-strike-extreme-graphics','speed-way-graphics'])},
 '4k':{cpu:m('cpu-profile-8',['time-spy-extreme-cpu']),vga:m('steel-nomad-graphics',['time-spy-extreme-graphics','fire-strike-ultra-graphics','speed-way-graphics','port-royal-graphics'])},
 'photo-design':{cpu:m('photoshop-cpu-controlled',['cpu-profile-1'],'task-specific'),vga:m('photoshop-gpu-controlled',['time-spy-graphics'],'task-specific')},
 'fhd-editing':{cpu:videoCpu,vga:videoGpu},'4k-editing':{cpu:videoCpu,vga:videoGpu},
 modeling:{cpu:m('cpu-profile-1',['cpu-profile-4']),vga:m('viewport-gpu-controlled',['time-spy-graphics'],'task-specific')},
 'gpu-rendering':{cpu:m('cpu-profile-8',['cpu-profile-max']),vga:m('blender-gpu',[],'task-specific')},
 'cpu-rendering':{cpu:m('blender-cpu',[],'task-specific'),vga:m('viewport-gpu-controlled',['time-spy-graphics'],'task-specific')},
 'complex-scene':{cpu:m('cpu-profile-8',['cpu-profile-max']),vga:m('blender-gpu',['viewport-gpu-controlled'],'task-specific')},
}
export function isMetricId(v:unknown):v is MetricId{return typeof v==='string'&&Object.prototype.hasOwnProperty.call(BENCHMARK_METRICS,v)}
export function benchmarkPolicy(purpose:unknown,workload:unknown,slot:BenchmarkSlot):MetricPolicy{
 if(!getWorkloadPolicy(purpose,workload))throw Error('invalid workload')
 const p=rows[workload as Workload][slot];if(!p)throw Error('invalid benchmark slot')
 return {...p,secondary:[...p.secondary,...(slot==='cpu'?['passmark-cpu-mark','passmark-single-thread'] as const:['passmark-g3d-mark','passmark-g2d-mark'] as const)]}
}

/** Explicit dataset-version policy, not a silent fallback between incomparable sources.
 * Historical v2 remains available for reproducing offline tests. Neither profile grants data rights. */
export const NON_UL_POLICY_VERSION='step7d-non-ul-v1' as const
export const LOCAL_RESEARCH_DATASET='cz-local-research-v1-20261212' as const
export const isLocalResearchDataset=(version:string)=>version===LOCAL_RESEARCH_DATASET
export function nonUlProfile(datasetVersion:string):'passmark'|'geekbench'|'local-research'|null{
 if(isLocalResearchDataset(datasetVersion))return 'local-research'
 if(/^cz-non-ul-passmark-v1-[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(datasetVersion))return 'passmark'
 if(/^cz-non-ul-geekbench-v1-[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(datasetVersion))return 'geekbench'
 return null
}
export function benchmarkPolicyForDataset(purpose:unknown,workload:unknown,slot:BenchmarkSlot,datasetVersion:string):MetricPolicy{
 const profile=nonUlProfile(datasetVersion)
 if(!profile)return benchmarkPolicy(purpose,workload,slot)
 if(!getWorkloadPolicy(purpose,workload))throw Error('invalid workload')
 if(slot!=='cpu'&&slot!=='vga')throw Error('invalid benchmark slot')
 if(profile==='local-research'){
  if(slot==='cpu'){
   if(workload==='cpu-rendering')return m('blender-cpu',[],'task-specific')
   if(workload==='photo-design')return m('puget-photoshop-cpu-group')
   if(workload==='fhd-editing'||workload==='4k-editing')return m('puget-premiere-cpu-group',[workload==='4k-editing'?'ob-x264-4k-cpu':'ob-x264-fhd-cpu'])
   if(workload==='multitasking'||workload==='advanced-office'||workload==='complex-scene')return m('ob-x264-fhd-cpu',['ob-7zip-compress-cpu','ob-7zip-decompress-cpu','ob-pybench-cpu'])
   return m('ob-pybench-cpu',['ob-x264-fhd-cpu'])
  }
  if(workload==='gpu-rendering'||workload==='complex-scene')return m('blender-gpu',[],'task-specific')
  if(workload==='photo-design')return m('puget-photoshop-gpu-group')
  if(workload==='fhd-editing'||workload==='4k-editing')return m('puget-premiere-gpu-group')
  // No professional viewport evidence: do not silently substitute gaming proxy.
  if(workload==='modeling')return m('viewport-gpu-controlled',[],'task-specific')
  return m('ob-superposition-qhd-gpu')
 }
 const single:MetricId=profile==='passmark'?'passmark-single-thread':'geekbench-single-core'
 const multi:MetricId=profile==='passmark'?'passmark-cpu-mark':'geekbench-multi-core'
 const graphics:MetricId=profile==='passmark'?'passmark-g3d-mark':'gaming-gpu-fps-controlled'
 if(slot==='cpu'){
  if(workload==='cpu-rendering')return m('blender-cpu',[],'task-specific')
  if(workload==='photo-design')return m('photoshop-cpu-controlled',[],'task-specific')
  if(workload==='fhd-editing'||workload==='4k-editing')return m('premiere-cpu-controlled',[],'task-specific')
  if(workload==='basic-office'||workload==='competitive'||workload==='modeling')return m(single,[multi])
  return m(multi,[single])
 }
 if(workload==='gpu-rendering'||workload==='complex-scene')return m('blender-gpu',[],'task-specific')
 if(workload==='cpu-rendering'||workload==='modeling')return m('viewport-gpu-controlled',[],'task-specific')
 if(workload==='photo-design')return m('photoshop-gpu-controlled',[],'task-specific')
 if(workload==='fhd-editing'||workload==='4k-editing')return m('premiere-gpu-controlled',[],'task-specific')
 return m(graphics,[], 'proxy')
}
