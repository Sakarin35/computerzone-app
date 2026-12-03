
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

export const SPECS_SCHEMA_VERSION = 1

export interface StructuredSpecs
  extends ExtractedSpecs {
  // CPU
  coreCount?: number
  threadCount?: number
  hasIntegratedGpu?: boolean

  // 메인보드
  memorySlots?: number
  maxMemoryGb?: number
  m2Slots?: number

  // RAM
  moduleCount?: number
  speedMtS?: number

  // GPU
  vramGb?: number
  chipsetBrand?: "NVIDIA" | "AMD" | "Intel"
  gpuModel?: string
  gpuThicknessSlots?: number
  powerConnectors?: string[]

  // SSD 제조사 표기 속도
  advertisedReadMBps?: number
  advertisedWriteMBps?: number

  // 쿨러
  coolerType?: "air" | "liquid"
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
