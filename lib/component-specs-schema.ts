
/**
 * lib/component-specs-schema.ts
 *
 * Firestore 구조화 제품 규격의 공통 타입.
 *
 * specs          : 기존 원본 문자열
 * specsData      : 자동 추출한 구조화 규격
 * specsOverrides : 수동 확인 및 정정 규격
 * specsMeta      : 자동 추출 관리 정보
 */

import type {
  ExtractedSpecs,
} from "./component-normalization"

import type { QualitySpecs } from "./component-quality-specs"

export const SPECS_SCHEMA_VERSION = 1

/**
 * 명시적으로 확인된 독립 케이블/포트 단위의 GPU 보조전원 수량.
 * 어댑터, Y 분기, 12VHPWR ↔ 12V-2x6 상호 호환을 추정하지 않는다.
 * 불확실한 제조사 사양이나 원문 문자열을 자동 변환해서 넣지 않는다.
 */
export type GpuPowerConnectorKind = "PCIE_6" | "PCIE_8" | "12VHPWR" | "12V_2X6"
export interface GpuPowerConnectorCount {
  type: GpuPowerConnectorKind
  count: number
}

/** 개별 M.2 슬롯의 제조사에서 확인한 프로토콜과 물리적 길이 지원. */
export interface M2SlotCapability {
  supportedProtocols: Array<"NVMe" | "SATA">
  supportedLengthsMm: number[]
  /** Explicitly verified for this slot with the selected CPU/platform; never inferred. */
  verifiedPcieGeneration?: number
  verifiedPcieLanes?: number
  verifiedPcieCpuListingId?: string
}

export interface StructuredSpecs
  extends ExtractedSpecs, QualitySpecs {
  // CPU
  coreCount?: number
  threadCount?: number
  hasIntegratedGpu?: boolean
  // Step 5-D: optional explicit product-level fields. Existing schema v1 remains compatible.
  cpuBasePowerW?: number
  cpuMaxPowerW?: number
  cpuBaseClockGHz?: number
  cpuBoostClockGHz?: number
  cpuL2CacheMB?: number
  cpuL3CacheMB?: number
  /** Explicit whole-product electrical maximum draw (not cooler thermal rating or PSU output). */
  maxElectricalPowerW?: number
  memoryCasLatency?: number

  // 메인보드
  /** Exact manually reviewed board/CPU support and optional sustained package-power ceiling; never inferred from phases. */
  mbReviewedCpuSupport?: {cpuModelKey:string;cpuListingId:string;supported:boolean;continuousCpuPowerW?:number;sourceUrl:string;reviewedBy:string;note:string}[]
  memorySlots?: number
  maxMemoryGb?: number
  m2Slots?: number
  /** 규격을 명확히 확인한 M.2 슬롯 정보. 단순 슬롯 수에서 추정하지 않음. */
  m2SlotCapabilities?: M2SlotCapability[]
  /** true면 모든 M.2 슬롯을 기술했다고 제조사 규격으로 확인된 상태. */
  m2SlotInventoryComplete?: boolean

  // RAM
  moduleCount?: number
  speedMtS?: number

  // GPU
  vramGb?: number
  chipsetBrand?: "NVIDIA" | "AMD" | "Intel"
  gpuModel?: string
  gpuThicknessSlots?: number
  powerConnectors?: string[] // 기존 원문; 자동 검증 근거로 사용하지 않음
  gpuRequiresAuxPower?: boolean
  gpuAuxConnectors?: GpuPowerConnectorCount[]

  // PSU: 독립 케이블/포트 기준 확인된 GPU 보조전원 공급 수량
  psuGpuConnectors?: GpuPowerConnectorCount[]
  /** Declared 80 PLUS grade, not independently verified certification. */
  psuEfficiencyGrade?: "standard" | "bronze" | "silver" | "gold" | "platinum" | "titanium"
  /** 모든 독립 GPU 보조전원 케이블 종류/개수를 완전히 확인했을 때만 true. */
  psuGpuConnectorInventoryComplete?: boolean

  // 케이스: 실제 GPU 장착 위치에서 허용하는 두께(슬롯 폭 기준)
  maxGpuThicknessSlots?: number

  // SSD: 규격 원문/폼팩터만으로 NVMe/SATA를 추정하지 않음
  ssdM2Protocol?: "NVMe" | "SATA"
  ssdM2LengthMm?: number

  // SSD 제조사 표기 속도
  advertisedReadMBps?: number
  advertisedWriteMBps?: number

  // 쿨러
  coolerType?: "air" | "liquid"
  /** Nominal manufacturer thermal rating, not electrical draw or measured cooling. */
  coolerRatedThermalW?: number
  /** Optional exact CPU/cooler recommendation, accepted only from reviewed overrides. */
  coolerThermalRecommendations?: {cpuModelKey:string;sourceUrl:string;reviewedBy:string;note:string}[]
  radiatorThicknessMm?: number
}

export interface SpecsMetadata {
  schemaVersion: number
  parserVersion?: string
  source?: "original-specs" | "import"
  extractedAt?: string
}

export interface FirestoreSpecsFields {
  specs?: string
  specsData?: Partial<StructuredSpecs>
  specsOverrides?: Partial<StructuredSpecs>
  specsMeta?: SpecsMetadata
}

/**
 * DB에서 수동 정정한 규격을 최우선으로 적용한다.
 *
 * 현재는 같은 필드에 대한 얕은 병합을 사용한다.
 * 배열 필드는 전체 배열을 교체하는 방식이다.
 *
 * 규격 자체의 값 검증과 DB 저장은
 * 후속 데이터 정규화/마이그레이션 단계에서 구현한다.
 */
export function resolveEffectiveSpecs(
  fields: FirestoreSpecsFields,
): Partial<StructuredSpecs> {
  return {
    ...(fields.specsData ?? {}),
    ...(fields.specsOverrides ?? {}),
  }
}
