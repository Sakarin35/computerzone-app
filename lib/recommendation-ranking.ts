/**
 * 부품 DB '추천순' v1 — 판매량/인기순을 추정하지 않는 로컬 정렬.
 *
 * 1) 명백한 액세서리·중고품을 추천 후보에서 제외(목록에서는 유지)
 * 2) 부품 여부가 불확실한 항목은 '확인 필요'로 분리
 * 3) CPU/GPU: 보유 벤치마크와 현재 DB 가격을 함께 비교
 * 4) 메모리/SSD: 용량·규격과 단위 용량당 가격을 비교
 * 5) 기타 부품: 검증 가능한 정보가 부족하면 높은 품질 점수를 단정하지 않음
 *
 * 추천순은 전체 카테고리 데이터를 기준으로 계산해야 필터 변경에도 순위가 유지됩니다.
 */
import { cpuBenchmarks as updatedCpu, gpuBenchmarks as updatedGpu } from "./benchmark-data-updated"
import { cpuBenchmarks as originalCpu, gpuBenchmarks as originalGpu } from "./benchmark-data"

export interface RankableComponent {
  id: string
  name: string
  price: number
  category?: string
  specs?: string
  description?: string
}

export type RecommendationTier = "recommended" | "review" | "excluded"

export interface RecommendationResult<T extends RankableComponent> {
  component: T
  tier: RecommendationTier
  score: number
  reasons: string[]
}

type PartCategory = "cpu" | "vga" | "memory" | "ssd" | "mb" | "power" | "case" | "cooler" | "unknown"

type Candidate<T extends RankableComponent> = RecommendationResult<T> & {
  performance: number | null
  value: number | null
  capacityGb: number | null
  specQuality: number
  comparisonGroup: string
}

const cpuBenchmarks = { ...originalCpu, ...updatedCpu }
const gpuBenchmarks = { ...originalGpu, ...updatedGpu }

function normalizeCategory(category: string): PartCategory {
  const key = category.trim().toLowerCase().replace(/[.\s]/g, "")
  const names: Record<string, PartCategory> = {
    cpu: "cpu", vga: "vga", gpu: "vga", graphics: "vga",
    memory: "memory", ram: "memory", ssd: "ssd",
    mb: "mb", motherboard: "mb", power: "power", psu: "power",
    case: "case", cooler: "cooler",
  }
  return names[key] || "unknown"
}

const accessories = /변환(?:기|모듈)?|어댑터|아답터|젠더|연장(?:선|케이블|카드|어댑터)?|컨버터|라이저|지지대|브라켓|브래킷|도킹(?:스테이션)?|외장(?:형)?\s*(?:케이스|하드)|(?:adapter|converter|riser|extension\s*(?:cable|card)|bracket|mounting\s*kit|enclosure|docking\s*station)/i
const usedOrDamaged = /(?:중고|리퍼(?:비시)?|재생품|고장|불량|정크|전시품|refurbished|refurb|used\s*(?:item|product)?|for\s*parts)/i

const productSignals: Record<Exclude<PartCategory, "unknown">, RegExp> = {
  cpu: /라이젠|ryzen|인텔\s*코어|intel\s*core|core\s*(?:ultra|i[3579])|코어\s*(?:울트라|i[3579])|threadripper|athlon|xeon|펜티엄|celeron/i,
  vga: /(?:rtx|gtx|rx)\s*[- ]?\s*\d{3,4}|지포스|geforce|라데온|radeon|intel\s*arc|인텔\s*아크|arc\s*[ab]\d{3}/i,
  memory: /ddr[345]|(?:데스크탑|데스크톱|pc용)\s*메모리|(?:dimm|udimm)\b|\bram\b|(?:pc[345]-\d{4,5})/i,
  ssd: /\bssd\b|\bnvme\b|m\.?2\s*(?:ssd|nvme)|솔리드\s*스테이트/i,
  mb: /메인보드|motherboard|\b(?:[abzxh]\d{3,4})(?:[-\s]|\b)|(?:lga\s*\d{4}|am[345])\s*(?:메인보드|보드)/i,
  power: /파워서플라이|\bpsu\b|\b\d{3,4}\s*w(?:att)?\b|80\s*plus|atx\s*3\.[01]/i,
  case: /pc\s*케이스|컴퓨터\s*케이스|\bpc\s*case\b|\bchassis\b|미들\s*타워|빅\s*타워|미니\s*타워|\bmid\s*tower\b|\bfull\s*tower\b/i,
  cooler: /cpu\s*(?:쿨러|cooler)|수랭|공랭|liquid\s*cool|air\s*cool|\bmasterliquid\b|\bfreezer\b|\bnh-d\d+\b|\bak\d{3}\b/i,
}

const categorySpecificAccessory: Partial<Record<PartCategory, RegExp>> = {
  cpu: /쿨러|cooler|팬\b|fan\b|소켓\s*(?:커버|보호)|히트싱크/i,
  vga: /그래픽카드\s*(?:거치대|쿨러|수리)|gpu\s*(?:cooler|fan)|채굴용\s*(?:보드|라이저)/i,
  memory: /(?:so[- ]?dimm|노트북|서버\s*메모리|registered\s*ecc|\bsd\s*card\b|메모리\s*카드|리더기)/i,
  ssd: /usb|외장|hdd|하드디스크|\bmsata\b|컨트롤러|sata\s*(?:변환|케이블)/i,
  mb: /아두이노|arduino|라즈베리|raspberry|모듈|module|확장\s*(?:보드|카드)|\bttl\b|\brs\s*485\b/i,
  power: /케이블|연장선|커넥터|전원\s*어댑터|멀티탭|변환/i,
  case: /케이스\s*(?:팬|필터|받침|브라켓)|\bcase\s*fan\b|(?:pcie|pci\s*express)\s*(?:확장|연장)/i,
  cooler: /(?:케이스|시스템)\s*팬|\bcase\s*fan\b|\bthermal\s*paste\b|써멀\s*(?:구리스|페이스트)|팬\s*(?:허브|컨트롤러)/i,
}

function modelFromCpu(name: string): number | null {
  const lower = name.toLowerCase().replace(/\s+/g, " ")
  // '라이젠7-5세대 7800X3D'처럼 제조사/세대 표기가 다르더라도 정확한 모델 토큰으로 매칭
  const tokens: string[] =
  lower.match(/\b\d{3,5}(?:x3d|ks|kf|xt|gt|x|g|f|k|t)?\b/g) ?? []

tokens.sort((a, b) => b.length - a.length)
  for (const token of tokens) {
    const found = Object.entries(cpuBenchmarks).find(([key]) =>
      new RegExp(`(?:^|[^a-z0-9])${token}(?![a-z0-9])`, "i").test(key),
    )
    if (found) return found[1].cpuMark
  }
  return null
}

function gpuModel(text: string): string | null {
  const arc = text.toLowerCase().match(/\b(?:intel\s*)?arc\s*([ab]\d{3})\b/i)
  if (arc) return `arc:${arc[1]}::`
  const match = text.toLowerCase().match(/\b(rtx|gtx|rx)\s*[- ]?\s*(\d{3,4})(?:\s*(ti|super|xtx|xt))?(?:\s*(\d{1,2})\s*gb)?/i)
  if (!match) return null
  return [match[1], match[2], match[3] || "", match[4] || ""].join(":")
}

function modelFromGpu(name: string): number | null {
  const model = gpuModel(name)
  if (!model) return null
  const exact = Object.entries(gpuBenchmarks).find(([key]) => gpuModel(key) === model)
  if (exact) return exact[1].g3dMark
  // VRAM이 DB 제품명에 없으면 동일 칩셋의 벤치마크만 허용
  const [vendor, number, variant, memory] = model.split(":")
  const possible = Object.entries(gpuBenchmarks).filter(([key]) => {
    const [v, n, s, m] = (gpuModel(key) || "").split(":")
    return v === vendor && n === number && s === variant && (!memory || !m)
  })
  // 명시된 VRAM과 다른 모델을 매칭하지 않으며, VRAM 미표기 데이터는 단일 모델일 때만 사용.
  if (possible.length !== 1) return null
  return possible[0][1].g3dMark
}

function capacityInGb(name: string): number | null {
  // 제품명에 있는 최초의 용량을 사용. SSD의 'PCIe 4.0'이나 RAM의 'DDR5'는 용량으로 인식하지 않음.
  const match = name.match(/(?:^|[^\d])([1-9]\d?(?:\.\d+)?)\s*(tb|gb)(?!ps)/i)
  if (!match) return null
  const value = Number(match[1]) * (match[2].toLowerCase() === "tb" ? 1024 : 1)
  return Number.isFinite(value) && value > 0 ? value : null
}

function memoryGroup(name: string): string {
  return name.match(/ddr[345]/i)?.[0].toUpperCase() || "unknown"
}

function ssdGroup(name: string): string {
  return /nvme|m\.?2/i.test(name) ? "nvme" : /sata/i.test(name) ? "sata" : "unknown"
}

function quantile(value: number | null, values: number[]): number {
  if (value === null || !Number.isFinite(value) || values.length < 2) return 0.5
  const less = values.filter((other) => other < value).length
  const equal = values.filter((other) => other === value).length
  return (less + equal / 2) / values.length
}

function assess<T extends RankableComponent>(component: T, category: PartCategory): Candidate<T> {
  const name = component.name || ""
  const specs = component.specs || ""
  const description = component.description || ""
  const price = Number(component.price)
  const reasons: string[] = []
  let tier: RecommendationTier = "recommended"
  let performance: number | null = null
  let value: number | null = null
  let capacityGb: number | null = null
  let comparisonGroup: string = category
  let specQuality = 0

  if (!name.trim() || !Number.isFinite(price) || price <= 0) {
    tier = "excluded"
    reasons.push("제품명 또는 유효한 가격 없음")
  } else if (usedOrDamaged.test(name)) {
    tier = "excluded"
    reasons.push("중고·리퍼·불량 등 일반 신품 추천에서 제외")
  } else if (accessories.test(name) || (categorySpecificAccessory[category]?.test(name) ?? false)) {
    tier = "excluded"
    reasons.push("핵심 PC 부품이 아닌 주변기기·부속품")
  } else if (category === "unknown") {
    tier = "review"
    reasons.push("분류 정보 확인 필요")
  } else if (!productSignals[category].test(name)) {
    tier = "review"
    reasons.push(productSignals[category].test(specs) ? "제품명에서 부품 유형 확인 필요" : "제품 유형 확인 필요")
  }

  // 설명의 길이는 품질 점수가 아님. 핵심 규격이 확인되는 정도만 소폭 반영.
  if (specs.trim().length > 15) specQuality += 0.5
  if (description.trim().length > 25) specQuality += 0.25
  if (component.category) specQuality += 0.25

  if (tier !== "excluded" && category === "cpu") {
    performance = modelFromCpu(name)
    if (performance !== null) {
      value = performance / price
      reasons.push("CPU 벤치마크·현재 가격 비교")
    } else {
      tier = "review"
      reasons.push("CPU 성능 데이터 매칭 필요")
    }
  }
  if (tier !== "excluded" && category === "vga") {
    performance = modelFromGpu(name)
    if (performance !== null) {
      value = performance / price
      reasons.push("GPU 벤치마크·현재 가격 비교")
    } else {
      tier = "review"
      reasons.push("GPU 성능 데이터 매칭 필요")
    }
  }
  if (tier !== "excluded" && (category === "memory" || category === "ssd")) {
    capacityGb = capacityInGb(name) ?? capacityInGb(specs)
    comparisonGroup = `${category}:${category === "memory" ? memoryGroup(name) : ssdGroup(name)}`
    if (capacityGb !== null) {
      value = capacityGb / price
      reasons.push(`${category === "memory" ? "메모리" : "SSD"} 용량 대비 가격 비교`)
    } else {
      tier = "review"
      reasons.push("용량 정보 확인 필요")
    }
  }
  if (tier !== "excluded" && category === "power") {
    const watts = name.match(/\b(\d{3,4})\s*w(?:att)?\b/i)
    if (watts) {
      performance = Number(watts[1])
      value = performance / price
      reasons.push("표기된 정격 출력·가격 비교 (품질 인증 아님)")
    } else {
      tier = "review"
      reasons.push("정격 출력 확인 필요")
    }
  }
  if (tier !== "excluded" && ["mb", "case", "cooler"].includes(category)) {
    reasons.push("제품 유형 및 가격·정보 완성도 기준")
  }

  return { component, tier, score: 0, reasons, performance, value, capacityGb, specQuality, comparisonGroup }
}

/** 추천 후보를 앞에 배치하지만, 제외된 상품도 검색/조회/담기는 가능하도록 목록에 남깁니다. */
export function rankComponentsForRecommendation<T extends RankableComponent>(
  components: readonly T[], category: string,
): RecommendationResult<T>[] {
  const partCategory = normalizeCategory(category)
  const candidates = components.map((component) => assess(component, partCategory))
  const eligible = candidates.filter((candidate) => candidate.tier === "recommended")

  for (const candidate of candidates) {
    if (candidate.tier === "excluded") continue
    const peers = eligible.filter((peer) => peer.comparisonGroup === candidate.comparisonGroup)
    const performances = peers.map((peer) => peer.performance).filter((v): v is number => v !== null)
    const values = peers.map((peer) => peer.value).filter((v): v is number => v !== null)

    if (["cpu", "vga"].includes(partCategory)) {
      // 단순 고성능순이나 최저가순이 아니라 성능·원화당 성능을 함께 평가.
      const performancePercentile = quantile(candidate.performance, performances)
      const valuePercentile = quantile(candidate.value, values)
      // 조화평균: 최저가 저성능 제품과 초고가 고성능 제품의 극단적인 편향을 완화.
      const balanced = 2 * (performancePercentile + 0.15) * (valuePercentile + 0.15)
        / (performancePercentile + valuePercentile + 0.30) / 1.15
      candidate.score = 100 * (0.92 * balanced + 0.08 * candidate.specQuality)
    } else if (["memory", "ssd"].includes(partCategory)) {
      const capacity = candidate.capacityGb || 0
      const utility = partCategory === "memory"
        ? (capacity >= 16 && capacity <= 32 ? 1 : capacity >= 64 ? 0.72 : 0.35)
        : (capacity >= 1024 && capacity <= 2048 ? 1 : capacity >= 512 ? 0.72 : 0.3)
      candidate.score = 100 * (0.55 * quantile(candidate.value, values)
        + 0.35 * utility + 0.10 * candidate.specQuality)
    } else if (partCategory === "power") {
      // 출력만으로 PSU의 품질을 단정하지 않음.
      const usefulPower = candidate.performance !== null && candidate.performance >= 550 && candidate.performance <= 1000 ? 1 : 0.5
      candidate.score = 100 * (0.35 * quantile(candidate.value, values)
        + 0.35 * usefulPower + 0.30 * candidate.specQuality)
    } else {
      // 메인보드·케이스·쿨러는 신뢰할 품질 지표가 부족하므로 과도한 차등 점수를 부여하지 않음.
      const prices = peers.map((peer) => peer.component.price).filter((p) => p > 0)
      candidate.score = 100 * (0.35 * (1 - quantile(candidate.component.price, prices))
        + 0.65 * candidate.specQuality)
    }
    candidate.score = Math.round(candidate.score * 10) / 10
  }

  const tierOrder: Record<RecommendationTier, number> = { recommended: 0, review: 1, excluded: 2 }
  candidates.sort((a, b) => {
    const tierDiff = tierOrder[a.tier] - tierOrder[b.tier]
    if (tierDiff !== 0) return tierDiff
    const scoreDiff = b.score - a.score
    if (scoreDiff !== 0) return scoreDiff
    // 점수 동률 시 항상 같은 순서가 되도록 고정 타이브레이커 적용.
    return a.component.name.localeCompare(b.component.name, "ko") || a.component.id.localeCompare(b.component.id)
  })
  return candidates.map(({ component, tier, score, reasons }) => ({ component, tier, score, reasons }))
}
