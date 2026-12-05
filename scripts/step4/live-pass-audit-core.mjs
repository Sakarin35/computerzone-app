/**
 * Computerzone Step 4-D, pure read-only audit aggregation.
 * This module has NO Firebase dependency and NO database mutations.
 */
export const PROJECT_ID = 'computerzone-176e4'
export const CATEGORIES = ['Cpu', 'M.B', 'Memory', 'Vga', 'SSD', 'Power', 'Case', 'Cooler']
const CONNECTORS = new Set(['PCIE_6', 'PCIE_8', '12VHPWR', '12V_2X6'])
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const pos = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0
const validText = (v) => typeof v === 'string' && v.trim().length > 0
const strList = (v) => Array.isArray(v) && v.length > 0 && v.every(validText)
const numberList = (v) => Array.isArray(v) && v.length > 0 && v.every(pos)
const connectorList = (v) => Array.isArray(v) && v.length > 0 &&
  v.every(x => isObj(x) && CONNECTORS.has(x.type) && Number.isSafeInteger(x.count) && x.count > 0) &&
  new Set(v.map(x => x.type)).size === v.length
const m2Slots = (v) => Array.isArray(v) && v.length > 0 &&
  v.every(x => isObj(x) && strList(x.supportedProtocols) &&
    x.supportedProtocols.every(p => p === 'NVMe' || p === 'SATA') && numberList(x.supportedLengthsMm))
const auxKnown = (s) =>
  (s.gpuRequiresAuxPower === false &&
    (s.gpuAuxConnectors == null || (Array.isArray(s.gpuAuxConnectors) && s.gpuAuxConnectors.length === 0)) &&
    !(Array.isArray(s.powerConnectors) && s.powerConnectors.length > 0)) ||
  (s.gpuRequiresAuxPower === true && connectorList(s.gpuAuxConnectors))
const ssdM2Known = (s) => typeof s.interfaceType === 'string' && /M\.?2/i.test(s.interfaceType) &&
  ['NVMe','SATA'].includes(s.ssdM2Protocol) && pos(s.ssdM2LengthMm)

// These checks follow the engine's explicit structured-spec requirements. Readiness != compatibility.
export const REQUIRED_CHECKS = Object.freeze({
  Cpu: {
    socket: s => validText(s.socket), ddr: s => validText(s.ddr),
  },
  'M.B': {
    socket: s => validText(s.socket), ddr: s => validText(s.ddr),
    formFactor: s => validText(s.formFactor), memorySlots: s => pos(s.memorySlots),
    maxMemoryGb: s => pos(s.maxMemoryGb),
    m2SlotCapabilities: s => m2Slots(s.m2SlotCapabilities) &&
      (typeof s.m2Slots !== 'number' || (s.m2Slots >= s.m2SlotCapabilities.length && s.m2Slots > 0)),
    m2SlotInventoryComplete: s => s.m2SlotInventoryComplete === true,
  },
  Memory: {
    ddr: s => validText(s.ddr), moduleCount: s => pos(s.moduleCount),
    capacityGb: s => pos(s.capacityGb),
  },
  Vga: {
    gpuLengthMm: s => pos(s.gpuLengthMm), gpuThicknessSlots: s => pos(s.gpuThicknessSlots),
    gpuRecommendedPsuW: s => pos(s.gpuRecommendedPsuW), gpuAuxRequirements: auxKnown,
  },
  SSD: {
    interfaceType: s => validText(s.interfaceType), m2ProtocolAndLength: ssdM2Known,
  },
  Power: {
    psuWatt: s => pos(s.psuWatt), psuFormFactor: s => validText(s.psuFormFactor),
    psuLengthMm: s => pos(s.psuLengthMm), psuIndependentGpuCables: s => connectorList(s.psuGpuConnectors),
    psuGpuConnectorInventoryComplete: s => s.psuGpuConnectorInventoryComplete === true,
  },
  Case: {
    supportedMotherboards: s => strList(s.supportedMotherboards),
    maxGpuLengthMm: s => pos(s.maxGpuLengthMm),
    maxGpuThicknessSlots: s => pos(s.maxGpuThicknessSlots),
    supportedPsuFormFactors: s => strList(s.supportedPsuFormFactors),
    maxPsuLengthMm: s => pos(s.maxPsuLengthMm),
    maxCoolerHeightMm: s => pos(s.maxCoolerHeightMm),
  },
  Cooler: {
    sockets: s => strList(s.sockets), coolerType: s => ['air','liquid'].includes(s.coolerType),
    coolerHeightIfAir: s => s.coolerType === 'air' && pos(s.coolerHeightMm),
  },
})

export function createReport({source, mode, samplePerCategory}) {
  return {
    format: 'computerzone-step4-live-pass-audit-v1',
    projectId: PROJECT_ID,
    source, mode, samplePerCategory: mode === 'sample' ? samplePerCategory : null,
    generatedAt: null, inspectedDocuments: 0,
    categories: Object.fromEntries(CATEGORIES.map(category => [category, {
      inspected: 0, statuses: {candidate:0, unverified:0, excluded:0, missing:0, invalid:0},
      recommendationEligible: 0, candidateWithoutAutoFlag: 0,
      fields: Object.fromEntries(Object.keys(REQUIRED_CHECKS[category]).map(key => [key, {ready:0, missing:0}])),
    }])),
    bottlenecks: [],
    notes: [
      'Firestore 데이터에 대한 필드 준비도 점검입니다. 8부품의 실제 호환성 PASS를 입증하지 않습니다.',
      'candidate 자체가 PASS를 뜻하지 않습니다. autoRecommendationCandidate=true도 필요합니다.',
      '표본 모드는 문서 ID 순으로 앞부분만 검사하며 통계적 대표 표본이 아닙니다.',
      '값의 존재/형식을 검사하며 제조사 정보의 진실성이나 부품 간 조합은 확인하지 않습니다.',
      '출력에는 제품명, 제품 ID, 사용자 정보 또는 API 키가 포함되지 않습니다.',
      '프로그램은 Firestore 조회만 수행하고 DB 쓰기/삭제 코드를 포함하지 않습니다.',
    ],
  }
}

export function addDocument(report, category, data) {
  if (!CATEGORIES.includes(category)) throw new Error(`지원하지 않는 카테고리: ${category}`)
  const stats = report.categories[category]
  stats.inspected++
  report.inspectedDocuments++
  if (!isObj(data)) { stats.statuses.invalid++; return }
  const status = data.catalogScreening?.status
  if (['candidate','unverified','excluded'].includes(status)) stats.statuses[status]++
  else stats.statuses.missing++
  if (status !== 'candidate') return
  if (data.catalogScreening?.autoRecommendationCandidate !== true) {
    stats.candidateWithoutAutoFlag++
    return
  }
  stats.recommendationEligible++
  const s = {
    ...(isObj(data.specsData) ? data.specsData : {}),
    ...(isObj(data.specsOverrides) ? data.specsOverrides : {}),
  }
  for (const [name, check] of Object.entries(REQUIRED_CHECKS[category])) {
    stats.fields[name][check(s) ? 'ready' : 'missing']++
  }
}

export function finalizeReport(report) {
  report.generatedAt = new Date().toISOString()
  report.bottlenecks = Object.entries(report.categories).flatMap(([category, stats]) =>
    Object.entries(stats.fields).map(([field, v]) => ({
      category, field, eligible: stats.recommendationEligible,
      ready: v.ready, missing: v.missing,
      coveragePercent: stats.recommendationEligible ? Number((v.ready / stats.recommendationEligible * 100).toFixed(1)) : null,
    })),
  ).sort((a,b) => b.missing-a.missing || a.category.localeCompare(b.category) || a.field.localeCompare(b.field))
  return report
}
