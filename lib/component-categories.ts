
/**
 * lib/component-categories.ts
 *
 * 추천 시스템 내부 슬롯과 실제 Firestore 문서 ID를
 * 단일 위치에서 관리한다.
 */

export const DB_CATEGORY_BY_SLOT = {
  cpu: "Cpu",
  mb: "M.B",
  memory: "Memory",
  vga: "Vga",
  ssd: "SSD",
  power: "Power",
  case: "Case",
  cooler: "Cooler",
} as const

export type BuildSlot =
  keyof typeof DB_CATEGORY_BY_SLOT

export const BUILD_SLOTS = Object.keys(
  DB_CATEGORY_BY_SLOT,
) as BuildSlot[]

export const DB_CATEGORY_IDS: string[] =
  BUILD_SLOTS.map(
    (slot) => DB_CATEGORY_BY_SLOT[slot],
  )

const SLOT_ALIASES: Record<string, BuildSlot> = {
  gpu: "vga",
  ram: "memory",
  mainboard: "mb",
  motherboard: "mb",
  storage: "ssd",
  "그래픽카드": "vga",
  "메인보드": "mb",
  "메모리": "memory",
  "파워": "power",
  "케이스": "case",
  "쿨러": "cooler",
}

/**
 * 입력된 카테고리명을 내부 슬롯으로 통일한다.
 *
 * "CPU"      -> "cpu"
 * "Cpu"      -> "cpu"
 * "VGA"      -> "vga"
 * "M.B"      -> "mb"
 * "메인보드" -> "mb"
 * "GPU"      -> "vga"
 */
export function normalizeBuildSlot(
  value: string,
): BuildSlot | null {
  const key = value.trim().toLowerCase()

  if (
    Object.prototype.hasOwnProperty.call(
      DB_CATEGORY_BY_SLOT,
      key,
    )
  ) {
    return key as BuildSlot
  }

  if (
    Object.prototype.hasOwnProperty.call(
      SLOT_ALIASES,
      key,
    )
  ) {
    return SLOT_ALIASES[key]
  }

  return (
    BUILD_SLOTS.find(
      (slot) =>
        DB_CATEGORY_BY_SLOT[slot]
          .toLowerCase() === key,
    ) ?? null
  )
}

/**
 * 내부 슬롯, 표시명 또는 Firestore ID를
 * 실제 Firestore 카테고리 문서 ID로 변환한다.
 */
export function getDbCategoryId(
  value: string,
): string | null {
  const slot = normalizeBuildSlot(value)

  return slot
    ? DB_CATEGORY_BY_SLOT[slot]
    : null
}

/**
 * 유효한 내부 부품 슬롯인지 검사한다.
 */
export function isBuildSlot(
  value: string,
): value is BuildSlot {
  return Object.prototype.hasOwnProperty.call(
    DB_CATEGORY_BY_SLOT,
    value,
  )
}
