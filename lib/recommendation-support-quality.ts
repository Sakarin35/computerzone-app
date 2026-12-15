/** D6 local research selection constraints. Reject means policy exclusion, not a measured physical fault. */
import {resolveEffectiveSpecs} from './component-specs-schema'
import {extractQualitySpecs} from './component-quality-specs'
import {identifyBenchmarkModel} from './benchmark-model-identity'
import {readCpuPower,readGpuPower,readPsuRating,POWER_POLICY} from './system-power'
import {assessCoolingSelection} from './recommendation-support-policy'
import type {SurveyCandidate,SurveyBuild} from './step5-survey-constraints'
import type {BuildSlot} from './component-categories'
export const SUPPORT_QUALITY_VERSION='step7d6-support-quality-v1' as const
export const AM4_SOURCE='https://www.amd.com/en/products/processors/chipsets/am4.html'
export const QUALITY_COOLING_RATING_REQUIRED_ABOVE_W=95
export type QualityCheck={id:string;slots:BuildSlot[];status:'reject'|'unverified'|'meets-policy';detail:string}
const positive=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>0
const integer=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0
const safeUrl=(v:unknown)=>{try{return typeof v==='string'&&new URL(v).protocol==='https:'&&!new URL(v).username&&!new URL(v).password}catch{return false}}
// AMD's general platform chart, not a complete per-board BIOS list. Only explicit negative cells used.
function am4Excluded(key:string,chip:string){
 const r=key.match(/^cpu:amd:ryzen-[3579]-(?:pro-)?([12345])\d{3}(x3d|xt|gt|ge|x|g|f|t|pro)?$/)
 const athlon=/^cpu:amd:athlon-\d{3,4}g[e]?$/.test(key)
 if(athlon)return ['X570','B550','A520','B450','X370','B350'].includes(chip)
 if(!r)return false
 const n=Number(r[1]),apu=['g','ge','gt'].includes(r[2]??'')
 if(['A520','B550'].includes(chip))return n===1||n===2||n===3&&apu
 if(chip==='X570')return n===1||n===2&&apu
 if(chip==='A320')return n===3&&!apu
 return false
}
/** Per-search cache assumes immutable catalog rows during one search. No global cached state. */
export function createSupportQualityChecker(){
 const cpuCache=new WeakMap<SurveyCandidate,{key:string|null;power:ReturnType<typeof readCpuPower>}>(),gpuCache=new WeakMap<SurveyCandidate,ReturnType<typeof readGpuPower>>(),psuCache=new WeakMap<SurveyCandidate,{watts:number|null;rail:number|null;conflict:boolean}>()
 const cpuInfo=(p:SurveyCandidate)=>{let x=cpuCache.get(p);if(!x){const id=identifyBenchmarkModel('cpu',p);x={key:id.ok?id.identity.key:null,power:readCpuPower(p)};cpuCache.set(p,x)}return x}
 const gpuInfo=(p:SurveyCandidate)=>{let x=gpuCache.get(p);if(!x){x=readGpuPower(p);gpuCache.set(p,x)}return x}
 const psuInfo=(p:SurveyCandidate)=>{let x=psuCache.get(p);if(!x){
  const s=resolveEffectiveSpecs(p),watts=readPsuRating(p).value,raw=extractQualitySpecs('power',p.specs??'')
  // Only single-rail current may be multiplied by 12. Never sum multi-rail current ratings.
  const derived=s.psu12vRailMode==='single'&&positive(s.psu12vAmps)?Math.round(s.psu12vAmps*120)/10:null
  const rail=positive(s.psu12vRatedW)?s.psu12vRatedW:derived
  const railKeys=['psu12vRatedW','psu12vAmps','psu12vAvailabilityPct','psu12vRailMode'] as const
  const inconsistentFields=railKeys.some(key=>{const a=s[key],b=raw.fields[key];if(a===undefined)return false;if(key==='psu12vRailMode')return !['single','multi'].includes(String(a))||b!==undefined&&a!==b;return !positive(a)||key==='psu12vAvailabilityPct'&&a>100||typeof b==='number'&&Math.abs(a-b)>(key==='psu12vAmps'?0.1:1)})
  const conflict=inconsistentFields||raw.conflicts.some(k=>['psu12vRatedW','psu12vAmps','psu12vAvailabilityPct','psu12vRailMode'].includes(k))||rail!==null&&watts!==null&&(rail>watts||positive(s.psu12vAvailabilityPct)&&Math.abs(rail/watts*100-s.psu12vAvailabilityPct)>1)||derived!==null&&rail!==null&&Math.abs(rail-derived)>1
  x={watts,rail:conflict?null:rail,conflict};psuCache.set(p,x)
 }return x}
 return (parts:SurveyBuild,branch:'integrated'|'discrete',complete=false):QualityCheck[]=>{
  const checks:QualityCheck[]=[],add=(id:string,slots:BuildSlot[],status:QualityCheck['status'],detail:string)=>checks.push({id,slots,status,detail})
  const c=parts.cpu?cpuInfo(parts.cpu):null,g=parts.vga?gpuInfo(parts.vga):null
  const b=parts.mb?resolveEffectiveSpecs(parts.mb):null,k=parts.cooler?resolveEffectiveSpecs(parts.cooler):null,box=parts.case?resolveEffectiveSpecs(parts.case):null,v=parts.vga?resolveEffectiveSpecs(parts.vga):null
  if(c&&b&&parts.cpu){
   const chip=typeof b.motherboardChipset==='string'?b.motherboardChipset.toUpperCase():null,rawSocket=resolveEffectiveSpecs(parts.cpu).socket,cs=typeof rawSocket==='string'?rawSocket.toUpperCase().replace(/\s/g,''):null
   const reviewed=parts.mb?.specsOverrides?.mbReviewedCpuSupport
   const matches=Array.isArray(reviewed)?reviewed.filter(r=>r&&typeof r.supported==='boolean'&&r.cpuModelKey===c.key&&r.cpuListingId===parts.cpu!.id&&typeof r.reviewedBy==='string'&&r.reviewedBy.trim()&&typeof r.note==='string'&&r.note.trim()&&safeUrl(r.sourceUrl)):[]
   const exact=matches.length===1?matches[0]:null
   const unsupported=cs==='AM4'&&!!chip&&!!c.key&&am4Excluded(c.key,chip)
   add('d6-cpu-chipset',['cpu','mb'],exact?.supported===false||unsupported&&exact?.supported!==true?'reject':exact?.supported===true?'meets-policy':'unverified',unsupported?'AMD 일반 호환표 비지원; 정확한 보드 예외 근거 없으면 제외':exact?'검토된 정확한 CPU 지원 기록':'개별 보드 BIOS/CPU 지원 미확인')
   const w=c.power.watts,limit=exact?.continuousCpuPowerW
   add('d6-board-power',['cpu','mb'],positive(limit)&&w!==null?w>limit?'reject':c.power.field==='cpuMaxPowerW'?'meets-policy':'unverified':'unverified',`CPU 전력 참고 ${w??'미확인'}W / 검토된 보드 지속 공급 한계 ${positive(limit)?limit:'미확인'}W; 페이즈를 W로 환산하지 않음`)
  }
  if(parts.cooler&&k){
   if(/\bASRock\s+DeskMini\s+A300\s+X300\s+X600\b/i.test(parts.cooler.name))add('d6-barebone-specific-cooler',['cooler'],'reject','DeskMini 전용 표기 제품은 일반 데스크톱 연구 범위에서 제외')
   if(c&&parts.cpu){const cooling=assessCoolingSelection(parts.cpu,parts.cooler),w=c.power.watts
    const needsRating=w!==null&&w>QUALITY_COOLING_RATING_REQUIRED_ABOVE_W
    const reject=!cooling.canSelect||needsRating&&cooling.rating.value===null&&!cooling.reviewedRecommendation
    add('d6-cooling-evidence',['cpu','cooler'],reject?'reject':cooling.status==='meets-nominal-policy'||cooling.status==='reviewed-recommendation'?'meets-policy':'unverified',`CPU 전력 참고 ${w??'미확인'}W / 쿨러 표기 ${cooling.rating.value??'미확인'}W; 95W 초과는 명시 방열 정격 또는 검토된 권장 필요; 실측 아님`)
   }
  }
  if(parts.power){const p=psuInfo(parts.power)
   add('d6-psu-12v-consistency',['power'],p.conflict?'reject':p.rail===null?'unverified':'meets-policy',p.conflict?'+12V 출력 관련 표기 또는 구조화 규격에 상충·잘못된 값이 있어 추천 정책상 제외; 실제 출력 부족을 확정한 것은 아님':p.rail===null?'+12V 출력 근거 미확인; 실제 출력 부족 여부는 판단 보류':`+12V 명시/계산 출력 ${p.rail}W; 표기 일관성 검사 충족`)
   if(complete&&c){const w=c.power.watts,gpu=branch==='integrated'?0:g?.watts??null,need=w===null||gpu===null?null:(w+gpu)*(1+POWER_POLICY.margin)
    add('d6-psu-12v-core-floor',['cpu','power',...(branch==='discrete'?['vga' as const]:[])],p.rail!==null&&need!==null&&p.rail<need?'reject':'unverified',`CPU/GPU 참고 전력 ×1.25 ${need??'미확인'}W / +12V ${p.rail??'미확인'}W; 기타 12V 부하·순간 피크 미확인`)
   }
  }
  if(v&&box&&positive(v.gpuThicknessMm)&&integer(box.caseHorizontalSlots)){
   // Total slot count is only an optimistic upper bound for ordinary horizontal installation.
   add('d6-gpu-horizontal-envelope',['vga','case'],v.gpuThicknessMm>box.caseHorizontalSlots*20.32?'reject':'unverified','전체 수평 슬롯 폭 상한 검사; 실제 첫 슬롯 위치·간섭·수직 장착 미확인')
  }
  if(box&&k?.coolerType==='liquid')add('d6-radiator-position',['case','cooler'],'unverified',`장착 위치 표기 상단 ${box.caseRadiatorTopClassMm??'?'} / 전면 ${box.caseRadiatorFrontClassMm??'?'} / 하단 ${box.caseRadiatorBottomClassMm??'?'}mm; 팬·펌프·간섭 미확인`)
  if(complete&&box&&c){const watts=c.power.watts,gw=branch==='integrated'?0:g?.watts??null,heat=watts===null||gw===null?null:watts+gw
   add('d6-case-airflow',['case','cpu',...(branch==='discrete'?['vga' as const]:[])],heat!==null&&heat>=200&&box.caseIncludedFanCount===0?'reject':'unverified',`CPU/GPU 참고 전력 ${heat??'미확인'}W / 기본 팬 ${box.caseIncludedFanCount??'미확인'}개; 200W 이상에서 기본 팬 0개는 추가 팬 없는 현재 견적 제외; 실제 통풍 미확인`)
  }
  return checks
 }
}
