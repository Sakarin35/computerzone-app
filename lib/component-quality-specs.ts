/** Step 7-D1/D2. Additive, source-labelled quality facts. No DB writes or policy activation. */
import type {BuildCategory} from './component-normalization'
import type {StructuredSpecs} from './component-specs-schema'
export const QUALITY_PARSER_VERSION='step7d3-quality-v2'
export interface QualitySpecs {
  cpuPerformanceCores?:number; cpuEfficiencyCores?:number; cpuMemoryChannels?:number;
  cpuAdvertisedMemoryMtS?:number; cpuMaxMemoryGb?:number; cpuPcieGenerations?:number[];
  cpuPcieLaneLabel?:string; cpuHasBundledCooler?:boolean; cpuQuickSync?:boolean;
  gpuPcieGeneration?:number; gpuPcieLanes?:number; gpuThicknessMm?:number;
  gpuMemoryType?:string; gpuMemoryBusBits?:number; gpuDisplayPortCount?:number; gpuHdmiCount?:number;
  motherboardChipset?:string; vrmPhaseLabel?:string; mbGpuPcieGeneration?:number; mbGpuPcieLanes?:number;
  mbAdvertisedMemoryMtS?:number; mbMemoryChannels?:number; mbM2ProtocolsDeclared?:string[];
  mbSataPorts?:number; mbPcieX16Slots?:number; mbPcieX1Slots?:number; mbUsbAPortsDeclared?:number;
  mbRearUsb5GbpsPorts?:number; mbRearUsb2Ports?:number; mbSystemFanHeaders?:number;
  mbLanGbps?:number; mbAdvertisedM2PcieGeneration?:number; mbAdvertisedM2PcieLanes?:number;
  ramModuleForm?:string; ramVoltageV?:number; ramHeightMm?:number; ramXmp?:boolean; ramExpo?:boolean;
  ssdPcieLanes?:number; ssdNvmeVersion?:string; ssdNandType?:string; ssdHasDram?:boolean;
  ssdReadIops?:number; ssdWriteIops?:number; ssdTbwTB?:number; ssdHasHeatsink?:boolean;
  coolerFanSizeMm?:number; coolerFanCount?:number; coolerFanThicknessMm?:number;
  coolerFanAirflowCfm?:number; coolerFanPressureMmH2O?:number; coolerFanNoiseDba?:number;
  coolerFanRpm?:number; coolerHeatpipeCount?:number;
  psu12vAmps?:number; psu12vRatedW?:number; psu12vAvailabilityPct?:number; psu12vRailMode?:'single'|'multi';
  psuDeclaredEpsCount?:number; psuDeclaredPcie8Count?:number; psuDeclared12v2x6Count?:number;
  psuDeclaredSataCount?:number; psuDeclaredProtections?:string[]; psuModularity?:string;
  psuAtxVersion?:string; psuWarrantyYears?:number;
  caseIncludedFanCount?:number; caseHorizontalSlots?:number; caseBay25Count?:number;
  caseRadiatorBottomClassMm?:number; caseRadiatorTopClassMm?:number; caseRadiatorFrontClassMm?:number;
  caseFrontPanelType?:string; caseSidePanelType?:string;
}
type Key=keyof StructuredSpecs
type Rule={key:Key; re:RegExp; decode:(m:RegExpMatchArray)=>unknown}
const n=(v:string)=>Number(v.replace(/,/g,''))
const number=(key:Key,re:RegExp,lo=1,hi=100000000):Rule=>({key,re,decode:m=>{const x=n(m[1]);return Number.isFinite(x)&&x>=lo&&x<=hi?x:undefined}})
const label=(key:Key,re:RegExp,decode:(s:string)=>unknown=s=>s):Rule=>({key,re,decode:m=>decode(m[1])})
const mark=(key:Key,re:RegExp):Rule=>({key,re,decode:()=>true})
const link=(gen:Key,lanes:Key,re:RegExp):Rule[]=>[number(gen,re,1,7),{key:lanes,re,decode:m=>[1,2,4,8,16].includes(n(m[2]))?n(m[2]):undefined}]
const count=(key:Key,re:RegExp):Rule=>number(key,re,0,128)
const rules:Record<BuildCategory,Rule[]>={
 cpu:[
  number('cpuPerformanceCores',/코어\s*수\s*P(\d+)\s*\+\s*E\d+\s*코어/gi,1,256),
  number('cpuEfficiencyCores',/코어\s*수\s*P\d+\s*\+\s*E(\d+)\s*코어/gi,1,256),
  number('cpuBasePowerW',/\bPBP\s*[-–]\s*MTP\s*[:：]?\s*(\d+)\s*(?:W\s*)?[-–]\s*\d+\s*W\b/gi,1,1500),
  number('cpuMaxPowerW',/\bPBP\s*[-–]\s*MTP\s*[:：]?\s*\d+\s*(?:W\s*)?[-–]\s*(\d+)\s*W\b/gi,1,1500),
  number('cpuMaxPowerW',/\b(?:PPT|MTP)\s*[:：]?\s*(\d+)\s*W\b/gi,1,1500),
  number('cpuBasePowerW',/\bPBP\s*[:：]?\s*(\d+)\s*W\b/gi,1,1500),
  number('cpuMemoryChannels',/메모리\s*채널\s*(\d+)(?:\s*채널)?\b/gi,1,16),
  number('cpuMaxMemoryGb',/최대\s*메모리\s*크기\s*([\d,]+)\s*GB\b/gi,1,131072),
  number('cpuAdvertisedMemoryMtS',/메모리\s*클럭\s*([\d,]+)\s*(?:MHz|MT\/s)\b/gi,100,25000),
  label('cpuPcieGenerations',/PCIe\s*버전\s*PCIe\s*(\d(?:\.0)?(?:\s*,\s*(?:PCIe\s*)?\d(?:\.0)?)*)/gi,s=>[...new Set(s.match(/\d(?:\.0)?/g)!.map(Number))].sort((a,b)=>a-b)),
  label('cpuPcieLaneLabel',/최대\s*PCIe\s*레인수\s*([\d+()\s]+)레인/gi,s=>s.replace(/\s/g,'')),
  {key:'cpuHasBundledCooler',re:/쿨러\s*(?:(인텔|AMD)\s*기본쿨러\s*포함|(미포함|없음))/gi,decode:m=>!m[2]},
  mark('cpuQuickSync',/인텔\s*퀵싱크\s*○/gi)
 ],
 vga:[...link('gpuPcieGeneration','gpuPcieLanes',/인터페이스\s*PCIe\s*(\d)(?:\.0)?\s*[x×]\s*(\d+)\b/gi),
  number('gpuThicknessMm',/두께\s*(\d+(?:\.\d+)?)\s*mm\b/gi,1,200),
  label('gpuMemoryType',/메모리\s*종류\s*(GDDR\dX?|HBM\d?E?)\b/gi,s=>s.toUpperCase()),
  number('gpuMemoryBusBits',/메모리\s*버스\s*(\d+)\s*[- ]?bit\b/gi,1,8192),
  count('gpuDisplayPortCount',/DisplayPort\s*(\d+)\s*개/gi),count('gpuHdmiCount',/HDMI\s*(\d+)\s*개/gi),
  number('gpuPowerW',/(?:사용\s*전력|\bTBP\b|\bTGP\b)\s*[:：]?\s*(\d+)\s*W\b/gi,1,2000)
 ],
 mb:[label('motherboardChipset',/세부\s*칩셋\s*(?:AMD|인텔|Intel)\s*([ABHXZQW]\d{2,3}[A-Z]?)\b/gi,s=>s.toUpperCase()),
  label('vrmPhaseLabel',/전원부\s*(\d+(?:\s*\+\s*\d+)*)\s*페이즈/gi,s=>s.replace(/\s/g,'')),
  ...link('mbGpuPcieGeneration','mbGpuPcieLanes',/VGA\s*연결\s*PCIe\s*(\d)(?:\.0)?\s*[x×]\s*(\d+)\b/gi),
  number('mbAdvertisedMemoryMtS',/메모리\s*속도\s*([\d,]+)\s*(?:MHz|MT\/s)\b/gi,100,25000),
  label('mbMemoryChannels',/메모리\s*채널\s*(듀얼|싱글|쿼드|\d+)/gi,s=>({듀얼:2,싱글:1,쿼드:4}[s]??Number(s))),
  ...link('mbAdvertisedM2PcieGeneration','mbAdvertisedM2PcieLanes',/M\.2\s*(?:연결|인터페이스)\s*PCIe\s*(\d)(?:\.0)?\s*[x×]\s*(\d+)\b/gi),
  count('mbSataPorts',/SATA3\s*(\d+)\s*개/gi),count('mbPcieX16Slots',/PCIe\s*x16\s*(\d+)\s*개/gi),count('mbPcieX1Slots',/PCIe\s*x1\s*(\d+)\s*개/gi),
  count('mbUsbAPortsDeclared',/USB\s*A타입\s*(\d+)\s*개/gi),count('mbRearUsb5GbpsPorts',/USB\s*A타입\s*5Gbps\s*후면\s*(\d+)\s*개/gi),
  count('mbRearUsb2Ports',/USB2\.0\s*후면\s*(\d+)\s*개/gi),count('mbSystemFanHeaders',/시스템팬\s*4핀\s*(\d+)\s*개/gi),
  number('mbLanGbps',/유선랜\s*속도\s*(\d+(?:\.\d+)?)\s*Gbps/gi,0.1,100)
 ],
 memory:[label('ramModuleForm',/메모리\s*규격\s*(?:DIMM\s*\(\s*)?(UDIMM|RDIMM|SODIMM|SO-DIMM|CUDIMM)\b/gi,s=>s.toUpperCase().replace('-','')),
  number('ramVoltageV',/동작\s*전압\s*(\d+(?:\.\d+)?)\s*V\b/gi,0.5,3),number('ramHeightMm',/높이\s*(\d+(?:\.\d+)?)\s*mm\b/gi,1,150),
  number('memoryCasLatency',/램\s*타이밍\s*CL\s*(\d+)(?:-\d+)*/gi,1,200),mark('ramXmp',/XMP(?:\d(?:\.\d)?)?\s*○/gi),mark('ramExpo',/EXPO\s*○/gi)
 ],
 ssd:[...link('pcieGeneration','ssdPcieLanes',/인터페이스\s*PCIe\s*(\d)(?:\.0)?\s*[x×]\s*(\d+)\b/gi),
  label('ssdM2Protocol',/프로토콜\s*(NVMe|SATA)\b/gi,s=>s.toUpperCase()==='NVME'?'NVMe':'SATA'),
  label('ssdNvmeVersion',/프로토콜\s*NVMe\s*(\d+(?:\.\d+){1,2})\b/gi),
  label('ssdNandType',/메모리\s*타입\s*(TLC|QLC|MLC|SLC)\b/gi,s=>s.toUpperCase()),
  {key:'ssdHasDram',re:/RAM\s*탑재\s*DRAM\s*(탑재|미탑재|없음)/gi,decode:m=>m[1]==='탑재'},
  {key:'ssdReadIops',re:/읽기\s*IOPS\s*([\d,.]+)\s*([KM])?\b/gi,decode:m=>n(m[1])*(m[2]?.toUpperCase()==='K'?1000:m[2]?.toUpperCase()==='M'?1000000:1)},
  {key:'ssdWriteIops',re:/쓰기\s*IOPS\s*([\d,.]+)\s*([KM])?\b/gi,decode:m=>n(m[1])*(m[2]?.toUpperCase()==='K'?1000:m[2]?.toUpperCase()==='M'?1000000:1)},
  number('ssdTbwTB',/\bTBW\s*([\d,.]+)\s*TB\b/gi,1,1000000),{key:'ssdHasHeatsink',re:/NVMe\s*방열판\s*방열판\s*(미포함|포함)/gi,decode:m=>m[1]==='포함'},
  number('advertisedReadMBps',/순차\s*읽기\s*([\d,]+)\s*MB\/s\b/gi,1,50000),number('advertisedWriteMBps',/순차\s*쓰기\s*([\d,]+)\s*MB\/s\b/gi,1,50000),
  {key:'ssdM2LengthMm',re:/폼팩터\s*M\.2\s*\(?22(30|42|60|80|110)\)?/gi,decode:m=>n(m[1])}
 ],
 cooler:[number('coolerRatedThermalW',/\bTDP\s*(\d+)\s*W\b/gi,1,1500),number('coolerFanSizeMm',/팬\s*크기\s*(\d+)\s*mm\b/gi,1,500),count('coolerFanCount',/팬\s*개수\s*(\d+)\s*개/gi),number('coolerFanThicknessMm',/팬\s*두께\s*(\d+(?:\.\d+)?)\s*(?:T|mm)\b/gi,1,100),number('coolerFanAirflowCfm',/최대\s*풍량\s*(\d+(?:\.\d+)?)\s*CFM\b/gi,0.1,1000),number('coolerFanPressureMmH2O',/풍압\s*\(정압\)\s*(\d+(?:\.\d+)?)\s*mmH[₂2]O/gi,0.01,100),number('coolerFanNoiseDba',/최대\s*팬소음\s*(\d+(?:\.\d+)?)\s*dBA\b/gi,0,120),number('coolerFanRpm',/최대\s*팬속도\s*([\d,]+)\s*RPM\b/gi,1,30000),count('coolerHeatpipeCount',/히트파이프\s*(\d+)\s*개/gi)],
 power:[number('psu12vAmps',/\+12V\s*출력\s*(\d+(?:\.\d+)?)\s*A\b/gi,1,400),number('psu12vAvailabilityPct',/\+12V\s*가용률\s*(\d+(?:\.\d+)?)\s*%/gi,1,100),label('psu12vRailMode',/\+12V\s*출력방식\s*\+12V\s*(싱글레일|멀티레일)/gi,s=>s==='싱글레일'?'single':'multi'),
  count('psuDeclaredEpsCount',/보조전원\s*\(4\+4\)\s*핀\s*[x×]\s*(\d+)\b/gi),count('psuDeclaredPcie8Count',/PCIe\s*8핀\s*\(6\+2\)\s*(\d+)\s*개/gi),count('psuDeclared12v2x6Count',/PCIe\s*16핀\s*\(12\+4\)\s*12V-?2x6\s*(\d+)\s*개/gi),count('psuDeclaredSataCount',/SATA\s*(\d+)\s*개/gi),
  label('psuModularity',/케이블\s*연결\s*(풀모듈러|세미모듈러|일체형|논모듈러)/gi),label('psuAtxVersion',/ATX\s*(3\.[01])\b/gi),number('psuWarrantyYears',/A\/S\s*보증기간\s*(?:무상\s*)?(\d+)\s*년/gi,1,30)],
 case:[count('caseIncludedFanCount',/쿨링팬\s*총\s*(\d+)\s*개/gi),count('caseHorizontalSlots',/PCI\s*슬롯\s*\(수평\)\s*(\d+)\s*개/gi),count('caseBay25Count',/6\.4cm\s*베이\s*(\d+)\s*개/gi),number('caseRadiatorBottomClassMm',/라디에이터\s*\(하단\)\s*최대\s*(\d+)\s*mm/gi,80,600),number('caseRadiatorTopClassMm',/라디에이터\s*\(상단\)\s*최대\s*(\d+)\s*mm/gi,80,600),number('caseRadiatorFrontClassMm',/라디에이터\s*\(전면\)\s*최대\s*(\d+)\s*mm/gi,80,600),label('caseFrontPanelType',/전면\s*패널\s*타입\s*(강화유리|메쉬|메시|스틸|플라스틱)/gi),label('caseSidePanelType',/측면\s*패널\s*타입\s*(강화유리|메쉬|메시|스틸|플라스틱)/gi)]
}
export function qualityFieldKeys(category:BuildCategory):Key[]{return [...new Set([...rules[category].map(r=>r.key),...(category==='mb'?['mbM2ProtocolsDeclared' as const]:category==='power'?['psu12vRatedW' as const,'psuDeclaredProtections' as const]:[])])]}
export function extractQualitySpecs(category:BuildCategory,source:string){
 const fields:Partial<StructuredSpecs>={},evidence:Record<string,{excerpt:string;origin:'crawler-specs'|'derived-from-crawler-specs'}>={},conflicts:string[]=[]
 const found=new Map<Key,{value:unknown;excerpt:string}[]>()
 const raw=source.replace(/\r/g,'')
 const add=(key:Key,value:unknown,excerpt:string,origin:'crawler-specs'|'derived-from-crawler-specs'='crawler-specs')=>{(fields as Record<string,unknown>)[key]=value;evidence[key]={excerpt,origin}}
 for(const r of rules[category])for(const m of raw.matchAll(r.re)){
  const value=r.decode(m),tail=raw.slice(m.index!+m[0].length).replace(r.key==='psu12vAmps'?/^\s*-12V\s*출력/i: /$^/,'')
  // Conditional ranges are not scalar values; reject rather than take first number.
  const conditionalThermal=r.key==='coolerRatedThermalW'&&/^\s*(?:이상|이하|\([^)]*(?:조건|기준|모드)[^)]*\))/.test(tail)
  const valid=!conditionalThermal&&value!==undefined&&(typeof value!=='number'||Number.isFinite(value)&&value>=0)&&!/^\s*(?:~|～|[-–]\s*\d|\/\s*\d)/.test(tail)
  const a=found.get(r.key)??[];a.push({value:valid?value:undefined,excerpt:m[0]});found.set(r.key,a)
 }
 for(const [key,items] of found){if(items.some(x=>x.value===undefined)||new Set(items.map(x=>JSON.stringify(x.value))).size!==1){conflicts.push(key);continue}add(key,items[0].value,items.map(x=>x.excerpt).join(' / '))}
 if(category==='cpu'&&fields.cpuBasePowerW!==undefined&&fields.cpuMaxPowerW!==undefined&&fields.cpuBasePowerW>fields.cpuMaxPowerW){for(const key of ['cpuBasePowerW','cpuMaxPowerW'] as const){delete fields[key];delete evidence[key];conflicts.push(key)}}
 if(category==='ssd'&&fields.ssdM2Protocol!==undefined&&!/폼팩터\s*M\.2\b/i.test(raw)){delete fields.ssdM2Protocol;delete evidence.ssdM2Protocol;conflicts.push('ssdM2Protocol')}
 if(category==='mb'){
  const block=raw.match(/M\.2\s*연결\s*((?:(?:PCIe|NVMe|SATA)\s*○\s*)+)/i)
  if(block){const v=['NVMe','SATA'].filter(p=>new RegExp(p+'\\s*○','i').test(block[1]));if(v.length)add('mbM2ProtocolsDeclared',v,block[0])}
 }
 if(category==='power'){
  if(fields.psu12vRailMode==='single'&&fields.psu12vAmps!==undefined){
   const watts=Math.round(fields.psu12vAmps*120)/10
   const rated=[...raw.matchAll(/정격\s*출력\s*(\d+)\s*W\b/gi)].map(m=>n(m[1]))
   // Percentage is often rounded/truncated. A one percentage point tolerance is a
   // conservative consistency screen, not a measurement of PSU accuracy.
   const pct=fields.psu12vAvailabilityPct
   const ratingKnown=rated.length>0&&rated.every(v=>v===rated[0])&&rated[0]>0
   const consistent=ratingKnown&&watts<=rated[0]&&!conflicts.includes('psu12vAvailabilityPct')&&(pct===undefined||Math.abs(100*watts/rated[0]-pct)<=1)
   if(consistent)add('psu12vRatedW',watts,evidence.psu12vAmps.excerpt+' / '+evidence.psu12vRailMode.excerpt+' / 정격출력 '+rated[0]+'W'+(pct===undefined?'':' / '+evidence.psu12vAvailabilityPct.excerpt),'derived-from-crawler-specs')
   else conflicts.push('psu12vRatedW')
  }
  const block=raw.match(/보호회로\s*([\s\S]*?)(?=KC인증|적합성평가인증|$)/i)
  if(block){const flags=[...block[1].matchAll(/\((OVP|UVP|OCP|OPP|OTP(?:\/OHP)?|SCP|SIP|NLO)\)\s*○/gi)].map(m=>m[1].toUpperCase());if(flags.length)add('psuDeclaredProtections',[...new Set(flags)].sort(),block[0])}
 }
 return {fields,evidence,conflicts:[...new Set(conflicts)].sort()}
}
