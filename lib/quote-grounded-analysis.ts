/** AI chooses evidence-backed observations; all displayed factual prose is rendered locally. */
import {resolveEffectiveSpecs,type FirestoreSpecsFields} from './component-specs-schema'
export const QUOTE_ANALYSIS_VERSION='step7-quote-evidence-v1' as const
export type QuoteFact={id:string;group:'strength'|'improvement'|'performance'|'advice';text:string}
type CoreFact={slot:string;seriesId:string;unit:string;score:number;samples:number;direction:string}
type Part=FirestoreSpecsFields&{name?:string;price?:number;ramPurchase?:{totalCapacityGb:number;totalModules:number}}
const positive=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x)&&x>0
const fmt=(n:number)=>n.toLocaleString('ko-KR',{maximumFractionDigits:3})
const purposes=(p:unknown)=>{const x=String(p??'');return /gaming|게이밍|게임/i.test(x)?'gaming':/office|사무/i.test(x)?'office':/creative|영상|편집|2D|사진/i.test(x)?'creative':/rendering|렌더|3D/i.test(x)?'rendering':'unspecified'}
const meaning:Record<string,string>={'blender-cpu':'CPU 렌더링 처리량','blender-gpu':'GPU 렌더링 처리량','ob-pybench-cpu':'Python 연산 처리 시간','ob-x264-fhd-cpu':'FHD x264 인코딩 처리량','ob-x264-4k-cpu':'4K x264 인코딩 처리량','ob-superposition-qhd-gpu':'Superposition QHD 합성 그래픽 처리량','puget-photoshop-gpu-group':'Photoshop GPU 모델별 집계','puget-premiere-gpu-group':'Premiere GPU 모델별 집계'}
export function makeQuoteFacts(parts:Record<string,Part>,core:readonly CoreFact[],purpose:unknown,workload:unknown,price:{total:number;budgetLimit?:number|null;withinBudget?:boolean|null}){
 const facts:QuoteFact[]=[],add=(id:string,group:QuoteFact['group'],text:string)=>facts.push({id,group,text})
 const p=purposes(purpose),w=String(workload??''),spec=(slot:string)=>resolveEffectiveSpecs(parts[slot]??{}),cpu=spec('cpu'),gpu=spec('vga'),ram=spec('memory'),ssd=spec('ssd'),board=spec('mb')
 const cap=parts.memory?.ramPurchase?.totalCapacityGb??ram.capacityGb
 if(positive(cpu.coreCount))add('cpu-cores','strength',`CPU ${fmt(cpu.coreCount)}코어${positive(cpu.threadCount)?` / ${fmt(cpu.threadCount)}스레드`:''} 구성은 병렬화되는 작업에서 활용할 수 있는 자원입니다. 실제 처리량은 작업별로 다릅니다.`)
 if(positive(gpu.vramGb))add('gpu-vram','strength',`그래픽 메모리 ${fmt(gpu.vramGb)}GB를 제공합니다. 필요한 VRAM은 게임 설정·텍스처·프로젝트 규모에 따라 달라집니다.`)
 if(positive(cap))add('ram-capacity','strength',`메모리 총 ${fmt(cap)}GB로 구성됩니다. 동시에 실행할 앱과 프로젝트 규모에 맞춰 활용할 수 있습니다.`)
 if(positive(ssd.capacityGb))add('ssd-capacity','strength',`SSD 표기 용량 ${fmt(ssd.capacityGb)}GB입니다. 운영체제와 프로그램 설치 후 실제 사용 가능한 공간은 줄어듭니다.`)
 if(positive(ssd.advertisedReadMBps)&&positive(ssd.advertisedWriteMBps))add('ssd-speed','strength',`SSD 표기 순차 읽기 ${fmt(ssd.advertisedReadMBps)} / 쓰기 ${fmt(ssd.advertisedWriteMBps)} MB/s입니다. 실제 속도는 슬롯과 작업 조건에 따라 달라집니다.`)
 if(p==='office'&&parts.vga)add('office-gpu-cost','improvement','사무 작업에 외장 GPU가 꼭 필요한지 확인하세요. 그래픽 가속이 필요하지 않다면 내장 그래픽 지원과 모니터 연결 조건을 확인한 뒤 비용을 줄일 수 있는지 비교할 수 있습니다.')
 if(positive(cap)&&((p==='creative'||p==='rendering')&&cap<32||p==='office'&&/multi|멀티/i.test(w)&&cap<32))add('ram-expand','improvement',`현재 RAM은 ${fmt(cap)}GB입니다. 큰 프로젝트 또는 동시 실행 앱에서 메모리 사용량이 높다면 용량 확대를 비교하세요. 실제 부족 여부는 작업별 사용량으로 확인해야 합니다.`)
 if(positive(ssd.capacityGb)&&(p==='creative'||p==='rendering')&&ssd.capacityGb<2000)add('ssd-expand','improvement',`현재 SSD는 ${fmt(ssd.capacityGb)}GB입니다. 원본·캐시·출력 파일을 함께 사용하는 작업이라면 추가 저장공간이 필요한지 확인하세요.`)
 if(positive(board.memorySlots)&&positive(parts.memory?.ramPurchase?.totalModules)&&board.memorySlots===parts.memory!.ramPurchase!.totalModules)add('ram-slots-full','improvement','표기 메모리 슬롯을 모두 사용하는 구성입니다. 향후 용량 확대 시 기존 모듈 교체가 필요할 수 있습니다.')
 if(p==='gaming')add('game-measure','advice','게임별 해상도·그래픽 옵션·평균 FPS 및 1% low 자료를 비교해야 목표 프레임 달성 여부를 판단할 수 있습니다.')
 else if(p==='creative'||p==='rendering')add('work-measure','advice','실제 사용하는 프로그램·프로젝트의 처리 시간과 메모리 사용량을 확인한 뒤 업그레이드 우선순위를 결정하세요.')
 else add('work-measure','advice','실제 실행 프로그램과 동시 작업량을 기준으로 CPU 및 메모리 사용률을 확인하세요.')
 add('value-compare','advice','가격 대비 성능을 판단하려면 같은 용도·예산·검증 기준의 다른 견적과 비교해야 합니다.')
 for(const [i,e] of core.entries())if(positive(e.score)&&positive(e.samples)&&meaning[e.seriesId])add(`bench-${i}`,'performance',`${meaning[e.seriesId]} (${e.seriesId}): ${fmt(e.score)} ${e.unit}, 표본 ${fmt(e.samples)}개, ${e.direction==='lower'?'낮을수록 우수':'높을수록 우수'}. 모델별 집계 대리지표이며 완성 견적의 실측 결과가 아닙니다.`)
 const summary=`${p==='unspecified'?'사용 목적 미지정':p==='gaming'?'게이밍':p==='office'?'사무':p==='creative'?'편집·창작':'3D·렌더링'} 견적의 DB 확인 금액은 ${fmt(price.total)}원입니다.${price.withinBudget===true?' 설정된 예산 범위 내입니다.':''} 아래는 확인된 규격 및 성능 근거에서 선정한 주요 검토 사항입니다.`
 return {facts,summary,value:`DB 총액 ${fmt(price.total)}원.${positive(price.budgetLimit)&&price.withinBudget===true?` 설정 예산 ${fmt(price.budgetLimit)}원 중 잔여 ${fmt(price.budgetLimit-price.total)}원.`:''} 동일 조건의 비교 견적이 없어 상대 가성비 우열은 판정하지 않습니다.`}
}
const groups=['strength','improvement','performance','advice'] as const
export function quoteEvidenceSchema(facts:readonly QuoteFact[]){
 const properties=Object.fromEntries(groups.map(g=>[g,{type:'array',items:{type:'string',enum:['none',...facts.filter(f=>f.group===g).map(f=>f.id)]}}]));return {type:'object',properties,required:[...groups],additionalProperties:false}
}
export function renderQuoteEvidence(input:ReturnType<typeof makeQuoteFacts>,raw:unknown){
 const x=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw as Record<string,unknown>:null
 const valid=!!x&&Object.keys(x).sort().join(',')===[...groups].sort().join(',')&&groups.every(g=>{const a=x[g];return Array.isArray(a)&&a.length>=1&&a.length<=3&&new Set(a).size===a.length&&(a.includes('none')?a.length===1:a.every(id=>input.facts.some(f=>f.id===id&&f.group===g)))})
 const pick=(g:QuoteFact['group'])=>valid?(x![g] as string[]).filter(id=>id!=='none').map(id=>input.facts.find(f=>f.id===id)!.text):input.facts.filter(f=>f.group===g).slice(0,2).map(f=>f.text)
 return {summary:input.summary,strengths:pick('strength'),weaknesses:pick('improvement'),recommendations:pick('advice'),performance_analysis:pick('performance').join('\n')||'해당 용도의 확인된 모델 성능 자료가 부족하거나 선택되지 않아 성능을 단정하지 않습니다.',value_rating:input.value,analysisMode:valid?'ai-evidence-selected' as const:'rule-evidence-fallback' as const,analysisPolicy:QUOTE_ANALYSIS_VERSION}
}
