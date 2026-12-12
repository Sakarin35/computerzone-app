/** D5 research: distinguish product declarations, compatible verified slots and measured performance.
 * Never infer an M.2 link from chipset or GPU slot generations. */
import {resolveEffectiveSpecs,type FirestoreSpecsFields} from './component-specs-schema'
export const SSD_RESEARCH_VERSION='step7d5-ssd-performance-v1' as const
export type SsdClass='nvme'|'sata'|'unknown'|'conflict'
const positive=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>0
const gen=(v:unknown):v is number=>typeof v==='number'&&[1,2,3,4,5].includes(v)
const lanes=(v:unknown):v is number=>typeof v==='number'&&[1,2,4,8,16].includes(v)
const value=(v:unknown)=>positive(v)?v:null
export function classifySsd(part:FirestoreSpecsFields):SsdClass{
 const s=resolveEffectiveSpecs(part),form=String(s.interfaceType??''),m2=/M\.?2\b/i.test(form),raw=part.specs??''
 const sata=/인터페이스\s*[:：]?\s*SATA(?:\s*(?:[123]|III))?(?=\s|\(|$)/i.test(raw)||/^SATA(?:[123]|III)?$/i.test(form)
 const pcie=/인터페이스\s*[:：]?\s*PCIe(?=\s|\d|$)/i.test(raw)||gen(s.pcieGeneration)
 if((sata&&pcie)||(s.ssdM2Protocol==='NVMe'&&(sata||!m2))||(s.ssdM2Protocol==='SATA'&&(pcie||!m2)))return 'conflict'
 if(m2&&s.ssdM2Protocol==='NVMe')return 'nvme'
 if(sata||(m2&&s.ssdM2Protocol==='SATA'))return 'sata'
 return 'unknown'
}
/** Decimal MB/s after PCIe encoding, before transaction/protocol overhead. */
export function pcieBandwidthMBps(g:unknown,l:unknown):number|null{
 if(!gen(g)||!lanes(l))return null
 const gt=[0,2.5,5,8,16,32][g],encoding=g<=2?8/10:128/130
 return Math.floor(gt*1000*encoding*l/8)
}
export function ssdPerformanceReference(part:FirestoreSpecsFields,board:FirestoreSpecsFields,cpu?:{id?:string}){
 const s=resolveEffectiveSpecs(part),b=resolveEffectiveSpecs(board),kind=classifySsd(part)
 const generation=gen(s.pcieGeneration)?s.pcieGeneration:null,deviceLanes=lanes(s.ssdPcieLanes)?s.ssdPcieLanes:null
 const deviceLinkMBps=kind==='nvme'?pcieBandwidthMBps(generation,deviceLanes):null
 const read=value(s.advertisedReadMBps),write=value(s.advertisedWriteMBps)
 const inventory=b.m2SlotCapabilities,valid=Array.isArray(inventory)&&inventory.length>0&&inventory.every(x=>x&&Array.isArray(x.supportedProtocols)&&x.supportedProtocols.length>0&&x.supportedProtocols.every(p=>p==='NVMe'||p==='SATA')&&Array.isArray(x.supportedLengthsMm)&&x.supportedLengthsMm.length>0&&x.supportedLengthsMm.every(positive))&&(b.m2Slots===undefined||Number.isSafeInteger(b.m2Slots)&&b.m2Slots>=inventory.length)
 const compatible=kind==='nvme'&&positive(s.ssdM2LengthMm)&&valid?inventory!.filter(x=>x.supportedProtocols.includes('NVMe')&&x.supportedLengthsMm.includes(s.ssdM2LengthMm!)):[]
 // These optional per-slot values must be verified for the selected CPU/platform;
 // generic motherboard maximums alone are not accepted as installed link evidence.
 const links=compatible.map(x=>generation!==null&&deviceLanes!==null&&typeof cpu?.id==='string'&&cpu.id.length>0&&x.verifiedPcieCpuListingId===cpu.id&&gen(x.verifiedPcieGeneration)&&lanes(x.verifiedPcieLanes)?pcieBandwidthMBps(Math.min(generation,x.verifiedPcieGeneration),Math.min(deviceLanes,x.verifiedPcieLanes)):null)
 // A verified compatible slot is an available upper bound, not a measured/selected slot.
 const known=links.filter((x):x is number=>x!==null),best=known.length?Math.max(...known):null
 const cap=(v:number|null,limit:number|null)=>v===null||limit===null?null:Math.min(v,limit)
 const boardProtocolDeclared=kind==='nvme'||kind==='sata'?Array.isArray(b.mbM2ProtocolsDeclared)&&b.mbM2ProtocolsDeclared.includes(kind==='nvme'?'NVMe':'SATA'):false
 return {kind,capacityGb:value(s.capacityGb),generation,lanes:deviceLanes,advertisedReadMBps:read,advertisedWriteMBps:write,deviceLinkMBps,deviceReadUpperMBps:cap(read,deviceLinkMBps),deviceWriteUpperMBps:cap(write,deviceLinkMBps),boardProtocolDeclared,boardM2Slots:b.m2Slots??null,verifiedCompatibleSlotCount:compatible.length,verifiedSlotLinkCount:known.length,bestVerifiedSlotLinkMBps:best,readUpperOnVerifiedSlotMBps:cap(read,best),writeUpperOnVerifiedSlotMBps:cap(write,best),actualReadMBps:null,actualWriteMBps:null,nand:s.ssdNandType??null,dram:s.ssdHasDram??null,tbwTB:value(s.ssdTbwTB),readIops:value(s.ssdReadIops),writeIops:value(s.ssdWriteIops),heatsink:s.ssdHasHeatsink??null,linkStatus:kind!=='nvme'?'not-nvme':best===null?'unverified':'verified-compatible-slot-upper-bound'}
}
