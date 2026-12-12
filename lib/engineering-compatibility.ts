/**
 * STEP 4-A — 보수적·결정론적 PC 조합 검증.
 * - Firestore 읽기/쓰기 없음. specsData + specsOverrides + catalogScreening만 사용.
 * - 원문 문자열을 모델명/폼팩터/전력의 근거로 추론하지 않음.
 * - fail > unverified > pass. pass 외에는 자동 견적 승인 금지.
 * - 'pass'는 *여기 구현한* 검사 규칙의 통과이며, 조립/실기기 동작 보증 아님.
 */
import type {RamPurchase} from './recommendation-ram-configuration'
import type { StructuredSpecs, GpuPowerConnectorCount, GpuPowerConnectorKind } from './component-specs-schema'

export type EngineeringStatus = 'pass' | 'fail' | 'unverified'
export type EngineeringSlot = 'cpu' | 'mb' | 'memory' | 'vga' | 'ssd' | 'power' | 'case' | 'cooler'
export interface EngineeringPart {
  /** Present only on explicit D4 research purchase projections. */
  ramPurchase?: RamPurchase
  id?: string
  name?: string
  price?: number
  specsData?: Partial<StructuredSpecs>
  specsOverrides?: Partial<StructuredSpecs>
  catalogScreening?: {
    status?: string
    autoRecommendationCandidate?: boolean
    reasons?: string[]
  }
}
export interface EngineeringCheck {
  id: string
  slots: EngineeringSlot[]
  status: EngineeringStatus
  detail: string
}
export interface EngineeringVerification {
  status: EngineeringStatus
  autoRecommendable: boolean
  checks: EngineeringCheck[]
  errors: string[]
  unverified: string[]
  confirmed: string[]
}
export interface EngineeringOptions {
  allowIntegratedGpu?: boolean
  requestedSize?: string
}

const REQUIRED: EngineeringSlot[] = ['cpu', 'mb', 'memory', 'ssd', 'power', 'case', 'cooler']
const allSlots: EngineeringSlot[] = [...REQUIRED, 'vga']
const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0
const normalized = (v: string) => v.toUpperCase().replace(/[\s_-]/g, '')
const normFactor = (v: string) => {
  const n = normalized(v)
  return ['MINIITX', 'MITX', 'ITX'].includes(n) ? 'ITX' :
    ['MICROATX', 'MATX'].includes(n) ? 'MATX' :
    n === 'EATX' ? 'EATX' : n === 'ATX' ? 'ATX' : ''
}
const ddrValues = (v?: string): string[] => typeof v === 'string'
  ? [...new Set([...v.toUpperCase().matchAll(/DDR\s*[- ]?([2345])/g)].map(x => `DDR${x[1]}`))]
  : []
const socket = (v?: string) => typeof v === 'string' ? normalized(v) : ''
const hasList = (v: unknown): v is string[] => Array.isArray(v) && v.length > 0 && v.every(x => typeof x === 'string' && x.trim().length > 0)
const asFields = (p?: EngineeringPart): Partial<StructuredSpecs> => ({
  ...(p?.specsData ?? {}),
  ...(p?.specsOverrides ?? {}),
})
const compatibleSocket = (supported: string[], target: string) =>
  supported.some(s => s === target || (s === 'LGA115X' && /^LGA115[0156]$/.test(target)))

const GPU_CONNECTOR_TYPES: GpuPowerConnectorKind[] = ['PCIE_6','PCIE_8','12VHPWR','12V_2X6']
/** 정확히 기록된 개별 공급 케이블 수만 사용. 어댑터, Y 분기, 규격 교차 호환 불인정. */
function connectorMap(value: unknown): Map<GpuPowerConnectorKind, number> | null {
  if (!Array.isArray(value) || value.length === 0) return null
  const result = new Map<GpuPowerConnectorKind, number>()
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return null
    const connector = item as GpuPowerConnectorCount
    if (!GPU_CONNECTOR_TYPES.includes(connector.type) ||
        !Number.isSafeInteger(connector.count) || connector.count <= 0 ||
        result.has(connector.type)) return null
    result.set(connector.type, connector.count)
  }
  return result
}


export function checkEngineeringCompatibility(
  parts: Partial<Record<EngineeringSlot, EngineeringPart>>,
  options: EngineeringOptions = {},
): EngineeringVerification {
  const checks: EngineeringCheck[] = []
  const record = (id: string, slots: EngineeringSlot[], status: EngineeringStatus, detail: string) =>
    checks.push({id, slots, status, detail})
  const get = (slot: EngineeringSlot) => asFields(parts[slot])
  const cpu = get('cpu'), mb = get('mb'), memory = get('memory'), ssd = get('ssd')
  const gpu = get('vga'), psu = get('power'), box = get('case'), cooler = get('cooler')

  for (const slot of allSlots) {
    const part = parts[slot]
    if (!part) {
      if (slot === 'vga' && options.allowIntegratedGpu === true) {
        record('gpu-or-igpu', ['cpu', 'vga'],
          cpu.hasIntegratedGpu === true ? 'pass' : cpu.hasIntegratedGpu === false ? 'fail' : 'unverified',
          cpu.hasIntegratedGpu === true ? 'CPU 내장 그래픽 탑재 확인' : cpu.hasIntegratedGpu === false
            ? '내장 그래픽 미탑재 CPU에 외장 GPU가 없음' : 'CPU 내장 그래픽 여부 미확인')
      } else if (slot === 'vga' || REQUIRED.includes(slot)) {
        record(`required-${slot}`, [slot], 'fail', `필수 부품 누락: ${slot}`)
      }
      continue
    }
    const screen = part.catalogScreening
    if (screen?.status === 'excluded') {
      record(`screening-${slot}`, [slot], 'fail', `추천 제외 제품: ${slot} (${(screen.reasons || []).join(', ') || '제품 유형/신뢰성'})`)
    } else if (screen?.status !== 'candidate' || screen.autoRecommendationCandidate !== true) {
      record(`screening-${slot}`, [slot], 'unverified', `추천 1차 자격 미확인: ${slot} (${(screen?.reasons || []).join(', ') || '선별 상태 누락'})`)
    } else {
      record(`screening-${slot}`, [slot], 'pass', `${slot} 1차 추천 자격 확인(조합 호환성은 별도)`) 
    }
  }

  const cpuSocket = socket(cpu.socket), mbSocket = socket(mb.socket)
  if (parts.cpu && parts.mb) {
    if (!cpuSocket || !mbSocket) record('cpu-mb-socket', ['cpu','mb'], 'unverified', 'CPU/메인보드 소켓 규격 부족')
    else record('cpu-mb-socket', ['cpu','mb'], cpuSocket === mbSocket ? 'pass' : 'fail',
      `CPU ${cpuSocket} / 메인보드 ${mbSocket}`)

    const cpuDdr = ddrValues(cpu.ddr), mbDdr = ddrValues(mb.ddr)
    if (!cpuDdr.length || !mbDdr.length) record('cpu-mb-ddr', ['cpu','mb'], 'unverified', 'CPU/메인보드 DDR 지원 세대 미확인')
    else record('cpu-mb-ddr', ['cpu','mb'], cpuDdr.some(v=>mbDdr.includes(v)) ? 'pass' : 'fail',
      `CPU ${cpuDdr.join('/')} / 메인보드 ${mbDdr.join('/')}`)
  }
  if (parts.mb && parts.memory) {
    const a = ddrValues(mb.ddr), b = ddrValues(memory.ddr)
    if (!a.length || !b.length) record('mb-ram-ddr', ['mb','memory'], 'unverified', '메인보드/RAM DDR 규격 부족')
    else record('mb-ram-ddr', ['mb','memory'], b.every(v => a.includes(v)) ? 'pass' : 'fail',
      `메인보드 ${a.join('/')} / RAM ${b.join('/')}`)
    if (positive(memory.moduleCount) && positive(mb.memorySlots)) {
      record('ram-slots', ['memory','mb'], memory.moduleCount <= mb.memorySlots ? 'pass' : 'fail',
        `RAM 모듈 ${memory.moduleCount}개 / 슬롯 ${mb.memorySlots}개`)
    } else record('ram-slots', ['memory','mb'], 'unverified', 'RAM 모듈 개수/보드 메모리 슬롯 수 미확인')
    if (positive(memory.capacityGb) && positive(mb.maxMemoryGb)) {
      record('ram-capacity', ['memory','mb'], memory.capacityGb <= mb.maxMemoryGb ? 'pass' : 'fail',
        `RAM ${memory.capacityGb}GB / 보드 최대 ${mb.maxMemoryGb}GB`)
    } else record('ram-capacity', ['memory','mb'], 'unverified', 'RAM 용량/보드 최대 용량 미확인')
  }

  // D4 local quantity-aware checks. Existing one-listing verification is unchanged.
  const purchase=parts.memory?.ramPurchase
  if(purchase){
    const consistent=Number.isSafeInteger(purchase.quantity)&&[1,2,4].includes(purchase.quantity)&&purchase.unitPrice>0&&purchase.unitCapacityGb>0&&purchase.unitModules>0&&purchase.totalModules===purchase.unitModules*purchase.quantity&&[2,4].includes(purchase.totalModules)&&purchase.totalCapacityGb===purchase.unitCapacityGb*purchase.quantity&&purchase.totalPrice===purchase.unitPrice*purchase.quantity&&parts.memory?.price===purchase.totalPrice&&memory.capacityGb===purchase.totalCapacityGb&&memory.moduleCount===purchase.totalModules
    record('ram-purchase-totals',['memory'],consistent?'pass':'fail','RAM 구매 수량·가격·용량·모듈 합계 일치 검사')
    if(parts.cpu){
      const cap=cpu.cpuMaxMemoryGb
      record('ram-cpu-capacity',['cpu','memory'],positive(cap)?purchase.totalCapacityGb<=cap?'pass':'fail':'unverified','CPU 최대 메모리 용량 확인')
      record('ram-cpu-channels',['cpu','memory'],positive(cpu.cpuMemoryChannels)?cpu.cpuMemoryChannels===2?'pass':'fail':'unverified','CPU 듀얼채널 지원 확인')
      const a=ddrValues(cpu.ddr),b=ddrValues(memory.ddr)
      record('ram-cpu-ddr',['cpu','memory'],a.length&&b.length?b.every(v=>a.includes(v))?'pass':'fail':'unverified','CPU/RAM DDR 지원 확인')
    }
    if(parts.mb){
      record('ram-board-channels',['mb','memory'],positive(mb.mbMemoryChannels)?mb.mbMemoryChannels===2?'pass':'fail':'unverified','보드 듀얼채널 지원 확인')
      if(!positive(mb.memorySlots))record('ram-purchase-slots-required',['mb','memory'],'fail','수량 구성은 명시된 슬롯 수 필요')
    }
    if(!purchase.singlePackage)record('ram-separate-kit-validation',['memory'],'unverified','동일 상품 별도 구매: 함께 검증된 키트 및 실동작 확인 필요')
    if(purchase.totalModules===4)record('ram-four-module-speed',['memory'],'unverified','4개 장착 시 메모리 속도 및 안정성 확인 필요')
  }

  if (parts.mb && parts.case) {
    const form = normFactor(mb.formFactor || '')
    const supported = hasList(box.supportedMotherboards) ? box.supportedMotherboards.map(normFactor).filter(Boolean) : []
    if (!form || !supported.length) record('board-case-form', ['mb','case'], 'unverified', '보드 폼팩터/케이스 명시 지원 목록 미확인')
    else record('board-case-form', ['mb','case'], supported.includes(form) ? 'pass' : 'fail',
      `보드 ${form} / 케이스 지원 ${supported.join('/')}`)
  }
  // '상관없음'은 크기 제약이 아님. 미확인 경고를 생성해서는 안 된다.
  const requestedSize = typeof options.requestedSize === 'string' ? options.requestedSize.trim().toLowerCase() : ''
  const hasSizePreference = Boolean(requestedSize) && requestedSize !== 'no-preference' && requestedSize !== 'dont-care'
  if (hasSizePreference && parts.case) {
    const sizes: Record<string, RegExp> = {
      'mini-itx': /(?:미니\s*-?\s*ITX|mini\s*-?\s*itx)/i,
      'mid-tower': /(?:미들타워|미드타워|mid\s*-?\s*tower)/i,
      'full-tower': /(?:빅타워|풀타워|full\s*-?\s*tower)/i,
      'mini-tower': /(?:미니타워|mini\s*-?\s*tower)/i,
    }
    const desired = requestedSize
    const pattern = sizes[desired]
    if (!pattern) record('requested-size', ['case'], 'unverified', `지원되지 않는 크기 요청: ${desired}`)
    else if (!box.caseSize) record('requested-size', ['case'], 'unverified', '케이스 크기 명시 정보 부족')
    else record('requested-size', ['case'], pattern.test(box.caseSize) ? 'pass' : 'fail',
      `요청 ${desired} / 실제 케이스 ${box.caseSize}`)
    if (desired === 'mini-itx' && parts.mb && mb.formFactor) {
      record('requested-mini-itx-board', ['mb'], normFactor(mb.formFactor) === 'ITX' ? 'pass' : 'fail',
        `Mini-ITX 요청 / 보드 ${mb.formFactor}`)
    } else if (desired === 'mini-itx' && parts.mb) {
      record('requested-mini-itx-board', ['mb'], 'unverified', 'Mini-ITX 요청에 대한 보드 폼팩터 미확인')
    }
  }

  if (parts.vga && parts.case) {
    if (positive(gpu.gpuLengthMm) && positive(box.maxGpuLengthMm)) {
      record('gpu-case-length', ['vga','case'], gpu.gpuLengthMm <= box.maxGpuLengthMm ? 'pass' : 'fail',
        `GPU ${gpu.gpuLengthMm}mm / 케이스 최대 ${box.maxGpuLengthMm}mm`)
    } else record('gpu-case-length', ['vga','case'], 'unverified', 'GPU 실제 길이/케이스 장착 한계 미확인')
    // 케이스에 실제 장착 위치의 GPU 두께 허용치가 명시됐을 때만 판단.
    if (positive(gpu.gpuThicknessSlots) && positive(box.maxGpuThicknessSlots)) {
      record('gpu-case-thickness', ['vga','case'],
        gpu.gpuThicknessSlots <= box.maxGpuThicknessSlots ? 'pass' : 'fail',
        `GPU 두께 ${gpu.gpuThicknessSlots}슬롯 / 케이스 실제 허용 ${box.maxGpuThicknessSlots}슬롯`)
    } else record('gpu-case-thickness', ['vga','case'], 'unverified',
      'GPU 점유 슬롯/케이스 실제 허용 두께·슬롯 여유 정보 미확인')
  }

  if (parts.power && parts.case) {
    const psuFactor = typeof psu.psuFormFactor === 'string' ? normalized(psu.psuFormFactor).replace(/^표준/, '') : ''
    const supported = hasList(box.supportedPsuFormFactors) ? box.supportedPsuFormFactors.map(v=>normalized(v).replace(/^표준/, '')) : []
    if (!psuFactor || !supported.length) record('psu-case-form', ['power','case'], 'unverified', '파워/케이스 장착 규격 미확인')
    else record('psu-case-form', ['power','case'], supported.includes(psuFactor) ? 'pass' : 'fail',
      `PSU ${psuFactor} / 케이스 지원 ${supported.join('/')}`)
    if (positive(psu.psuLengthMm) && positive(box.maxPsuLengthMm)) {
      record('psu-case-depth', ['power','case'], psu.psuLengthMm <= box.maxPsuLengthMm ? 'pass' : 'fail',
        `PSU 길이 ${psu.psuLengthMm}mm / 케이스 한계 ${box.maxPsuLengthMm}mm`)
    } else record('psu-case-depth', ['power','case'], 'unverified', 'PSU 실제 길이/케이스 장착 깊이 미확인')
  }
  if (parts.vga && parts.power) {
    if (positive(psu.psuWatt) && positive(gpu.gpuRecommendedPsuW)) {
      record('gpu-psu-watt', ['vga','power'], psu.psuWatt >= gpu.gpuRecommendedPsuW ? 'pass' : 'fail',
        `파워 ${psu.psuWatt}W / GPU 제조사 권장 파워 ${gpu.gpuRecommendedPsuW}W (GPU 권장 정격 기준만 비교; 시스템 전체 최대 전력 미검증)`)
    } else record('gpu-psu-watt', ['vga','power'], 'unverified', '정격 파워/해당 GPU 권장 파워 기준 미확인(임의 전력 추정 금지)')
    // GPU 보조전원은 명시적 요구 여부 및 독립 PSU 공급 케이블 수가 있어야 판정.
    // 명칭이 비슷한 12VHPWR/12V-2x6이나 변환 어댑터는 임의로 동등하다고 보지 않는다.
    const requiresAux = gpu.gpuRequiresAuxPower
    const needed = connectorMap(gpu.gpuAuxConnectors)
    const available = connectorMap(psu.psuGpuConnectors)
    if (requiresAux === false && (gpu.gpuAuxConnectors == null ||
        (Array.isArray(gpu.gpuAuxConnectors) && gpu.gpuAuxConnectors.length === 0)) && !hasList(gpu.powerConnectors)) {
      record('gpu-psu-connectors', ['vga','power'], 'pass', 'GPU 추가 보조전원 불필요 명시 확인')
    } else if (requiresAux === true && needed && available) {
      const missing = [...needed.entries()].filter(([type, count]) => (available.get(type) ?? 0) < count)
      if (!missing.length) {
        record('gpu-psu-connectors', ['vga','power'], 'pass',
          `GPU 보조전원 충족: ${[...needed.entries()].map(([type,count]) => `${type} ${count}개`).join(', ')} (PSU 독립 케이블 확인)`)
      } else {
        // 12VHPWR/12V-2x6은 제조사별 실제 연결 호환성 검토가 필요하다.
        // 불완전한 케이블 재고/모호한 호환성 자료를 '확정 충돌'로 표시하지 않는다.
        const ambiguous12V = missing.some(([type]) =>
          (type === '12VHPWR' && available.has('12V_2X6')) ||
          (type === '12V_2X6' && available.has('12VHPWR')))
        const provenInsufficient = psu.psuGpuConnectorInventoryComplete === true && !ambiguous12V
        record('gpu-psu-connectors', ['vga','power'], provenInsufficient ? 'fail' : 'unverified',
          provenInsufficient
            ? `GPU 요구 보조전원 부족: ${missing.map(([type,count]) => `${type} ${count}개(제공 ${available.get(type) ?? 0}개)`).join(', ')}`
            : 'GPU 보조전원 케이블 목록 불완전 또는 12VHPWR·12V-2x6 연결 호환성 확인 필요')
      }
    } else record('gpu-psu-connectors', ['vga','power'], 'unverified',
      'GPU 보조전원 필요 여부·정확한 요구 규격·파워 독립 공급 케이블 수 미확인 또는 자료 충돌')
  } else if (!parts.vga && parts.power) {
    record('igpu-psu-headroom', ['cpu','power'], 'unverified', '내장 그래픽 구성의 시스템 전체 최대 소비전력/PSU 안전 여유량 미확인')
  }

  if (parts.cpu && parts.cooler) {
    const target = socket(cpu.socket)
    const accepted = hasList(cooler.sockets) ? cooler.sockets.map(socket) : []
    if (!target || !accepted.length) record('cpu-cooler-socket', ['cpu','cooler'], 'unverified', 'CPU 소켓/쿨러 지원 소켓 목록 미확인')
    else record('cpu-cooler-socket', ['cpu','cooler'], compatibleSocket(accepted, target) ? 'pass' : 'fail',
      `CPU ${target} / 쿨러 지원 ${accepted.join('/')}`)
  }
  if (parts.cooler && parts.case) {
    if (cooler.coolerType === 'air') {
      if (positive(cooler.coolerHeightMm) && positive(box.maxCoolerHeightMm)) {
        record('cooler-case-height', ['cooler','case'], cooler.coolerHeightMm <= box.maxCoolerHeightMm ? 'pass' : 'fail',
          `쿨러 ${cooler.coolerHeightMm}mm / 케이스 최대 ${box.maxCoolerHeightMm}mm`)
      } else record('cooler-case-height', ['cooler','case'], 'unverified', '공랭 쿨러 높이/케이스 최대 높이 미확인')
    } else if (cooler.coolerType === 'liquid') {
      const allowed = Array.isArray(box.supportedRadiatorClassesMm) ? box.supportedRadiatorClassesMm : []
      if (!positive(cooler.radiatorClassMm) || !allowed.length) {
        record('liquid-radiator-size', ['cooler','case'], 'unverified', '수랭 라디에이터 규격/케이스 장착 지원 미확인')
      } else record('liquid-radiator-size', ['cooler','case'], allowed.includes(cooler.radiatorClassMm) ? 'pass' : 'fail',
        `라디에이터 ${cooler.radiatorClassMm}mm / 지원 ${allowed.join('/')}mm`)
      record('liquid-radiator-clearance', ['cooler','case'], 'unverified', '수랭 라디에이터·팬 두께/메모리·메인보드 간섭 및 장착 위치 미확인')
    } else record('cooler-type', ['cooler'], 'unverified', 'CPU 쿨러 종류 미확인')
  }

  if (parts.ssd && parts.mb) {
    const interfaceName = typeof ssd.interfaceType === 'string' ? ssd.interfaceType.toUpperCase() : ''
    if (!interfaceName) record('ssd-mb-interface', ['ssd','mb'], 'unverified', 'SSD 연결 인터페이스 미확인')
    else if (/M\.?2/i.test(interfaceName)) {
      if (typeof mb.m2Slots === 'number' && mb.m2Slots === 0) {
        record('ssd-mb-interface', ['ssd','mb'], 'fail', '메인보드 M.2 슬롯 0개')
      } else {
        const protocol = ssd.ssdM2Protocol
        const length = ssd.ssdM2LengthMm
        const capabilities = mb.m2SlotCapabilities
        const validCapabilities = Array.isArray(capabilities) && capabilities.length > 0 &&
          capabilities.every(x => x && Array.isArray(x.supportedProtocols) && x.supportedProtocols.length > 0 &&
            x.supportedProtocols.every(p => p === 'NVMe' || p === 'SATA') &&
            Array.isArray(x.supportedLengthsMm) && x.supportedLengthsMm.length > 0 &&
            x.supportedLengthsMm.every(positive))
        const inventoryConsistent = typeof mb.m2Slots !== 'number' || !validCapabilities || capabilities!.length <= mb.m2Slots
        if ((protocol !== 'NVMe' && protocol !== 'SATA') || !positive(length) || !validCapabilities || !inventoryConsistent) {
          record('ssd-mb-interface', ['ssd','mb'], 'unverified',
            'M.2 SSD NVMe/SATA 프로토콜·물리 길이·메인보드 슬롯별 지원 규격 미확인 또는 자료 충돌')
        } else {
          const compatible = capabilities!.some(slot => slot.supportedProtocols.includes(protocol) && slot.supportedLengthsMm.includes(length))
          const complete = mb.m2SlotInventoryComplete === true &&
            (typeof mb.m2Slots !== 'number' || capabilities!.length === mb.m2Slots)
          record('ssd-mb-interface', ['ssd','mb'], compatible ? 'pass' : complete ? 'fail' : 'unverified',
            compatible ? `SSD M.2 ${protocol} ${length}mm / 보드 지원 슬롯 확인`
              : complete ? `SSD M.2 ${protocol} ${length}mm 지원 슬롯 없음 (전체 슬롯 규격 확인)`
                : `SSD M.2 ${protocol} ${length}mm 지원 슬롯 미확인 (슬롯 목록 불완전)`)
        }
      }
    } else if (/SATA/.test(interfaceName)) {
      record('ssd-mb-interface', ['ssd','mb'], 'unverified', 'SATA 포트 가용 수/배선 규격은 현재 DB에 없어 확인 필요')
    } else record('ssd-mb-interface', ['ssd','mb'], 'unverified', `지원되지 않은 SSD 인터페이스 표기: ${ssd.interfaceType}`)
  }

  const errors = [...new Set(checks.filter(c => c.status === 'fail').map(c => c.detail))]
  const unverified = [...new Set(checks.filter(c => c.status === 'unverified').map(c => c.detail))]
  const confirmed = [...new Set(checks.filter(c => c.status === 'pass').map(c => c.detail))]
  const status: EngineeringStatus = errors.length ? 'fail' : unverified.length ? 'unverified' : 'pass'
  return { status, autoRecommendable: status === 'pass', checks, errors, unverified, confirmed }
}
