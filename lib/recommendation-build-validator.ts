/** 추천 견적 안전성 검증: 누락/분류/예산/주요 규격의 명백한 충돌을 제한한다. */
import type { FirebaseComponentData } from "./fetch-components"
import { getCpuSocket } from "./benchmark-data-updated"
import { getMbSocket } from "./get-mb-socket"
import { rankComponentsForRecommendation } from "./recommendation-ranking"
import { isCpuCoolerProduct } from "./cpu-cooler-eligibility"

export const REQUIRED_BUILD_PARTS = ["cpu", "mb", "memory", "ssd", "power", "case", "cooler"] as const
export function budgetLimit(key: string): number {
  return ({ "mid-low": 1000000, "mid-a": 1500000, "mid-b": 2000000,
    "mid-c": 2500000, "mid-d": 3000000, high: Infinity,
    "budget-1": 1000000, "budget-2": 1500000, "budget-3": 2000000,
    "budget-4": 2500000, "budget-5": 3000000, "budget-6": Infinity,
    low: 1000000, mid: 2000000, "mid-high": 3000000, premium: Infinity
  } as Record<string, number>)[key] ?? Infinity
}
function compact(text: string) { return text.toLowerCase().replace(/\s+/g, "") }
function combined(c: FirebaseComponentData) { return `${c.name} ${c.specs || ""}`.toLowerCase() }
function getDdr(text: string): string | null {
  return text.match(/ddr\s*([345])/i)?.[1] || null
}
function cpuSocketFromProduct(name: string): string {
  const normalized = compact(name)
  if (/ultra|울트라/.test(normalized)) return "LGA1851"
  const amd = normalized.match(/(?:ryzen|라이젠)[3579].*?(\d{4})(?:x3d|x|g|f|t)?/)
  if (amd) {
    const n = Number(amd[1]);
    if (n >= 7000 && n < 10000) return "AM5"
    if (n >= 3000 && n < 6000) return "AM4"
  }
  return getCpuSocket(name)
}
function integratedGpuAvailable(name: string): boolean {
  const nameLower = compact(name)
  if (/(?:intel|인텔|core|코어|울트라|ultra)/.test(nameLower)) {
    // F/KF 모델은 일반적으로 내장 그래픽이 없다.
    return !/\d{3,5}(?:kf|f)\b/.test(nameLower)
  }
  const amd = nameLower.match(/(?:ryzen|라이젠)[3579].*?(\d{4})([a-z0-9]*)/)
  if (!amd) return false
  const model = Number(amd[1])
  return /g/.test(amd[2]) || (!/f/.test(amd[2]) && model >= 7000 && model < 10000)
}
export interface BuildValidation { ok: boolean; total: number; reasons: string[] }
export function validateRecommendedBuild(
  parts: Record<string, FirebaseComponentData>, budget: string, allowIntegratedGpu = false,
  requestedSize = "",
): BuildValidation {
  const reasons: string[] = []
  for (const key of REQUIRED_BUILD_PARTS) if (!parts[key]) reasons.push(`${key} 부품 누락`)
  if (!parts.vga && !(allowIntegratedGpu && parts.cpu && integratedGpuAvailable(parts.cpu.name))) {
    reasons.push("그래픽카드 누락 또는 내장 그래픽 확인 불가")
  }
  let total = 0
  const categoryMap: Record<string, string> = {
    cpu: "Cpu", vga: "Vga", mb: "M.B", memory: "Memory", ssd: "SSD",
    power: "Power", case: "Case", cooler: "Cooler"
  }
  for (const [key, part] of Object.entries(parts)) {
    if (!part || !part.id || !part.name || !Number.isFinite(part.price) || part.price <= 0) {
      reasons.push(`${key} 제품 데이터/가격이 유효하지 않음`)
      continue
    }
    total += part.price
    const classification = rankComponentsForRecommendation([part], categoryMap[key] || key)[0]
    if (classification?.tier === "excluded") reasons.push(`${key} 핵심 부품이 아닌 상품: ${part.name}`)
  }
  if (total > budgetLimit(budget)) reasons.push(`예산 초과: ${total.toLocaleString()}원`)
  if (parts.cpu && parts.mb) {
    const cpuSocket = cpuSocketFromProduct(parts.cpu.name)
    const mbSocket = getMbSocket(parts.mb.name, parts.mb.specs, parts.mb.description)
    if (cpuSocket === "Unknown" || mbSocket === "Unknown") reasons.push("CPU/메인보드 소켓 판별 불가")
    else if (cpuSocket !== mbSocket) reasons.push(`CPU/메인보드 소켓 불일치: ${cpuSocket} / ${mbSocket}`)
  }
  if (parts.mb && parts.memory) {
    // 설명의 'DDR4/DDR5 지원' 같은 호환표가 아닌 실제 부품 표기를 우선한다.
    const mbDdr = getDdr(combined(parts.mb))
    const ramDdr = getDdr(combined(parts.memory))
    if (mbDdr && ramDdr && mbDdr !== ramDdr) reasons.push(`메모리 규격 불일치: DDR${mbDdr} / DDR${ramDdr}`)
    if (!ramDdr) reasons.push("RAM DDR 규격 판별 불가")
  }
  if (parts.power) {
    const psuText = combined(parts.power)
    const watts = psuText.match(/(?:^|[^\d])(\d{3,4})\s*w\b/i)
    if (!watts) reasons.push("파워 정격 출력 확인 불가")
    // 실제 부품 TDP를 완전히 알고 있는 것은 아니므로 보수적 추정이며 최종 제조사 확인이 필요하다.
    else {
      const cpu = compact(parts.cpu?.name || "")
      const gpu = compact(parts.vga?.name || "")
      const cpuW = /14900|13900|9950|9900/.test(cpu) ? 250 :
        /i9|9800|7950|7900/.test(cpu) ? 170 :
        /i7|라이젠7|ryzen7|7800|7700|7500/.test(cpu) ? 120 : 65
      const gpuW = /5090|4090/.test(gpu) ? 450 :
        /5080|5070|4080|4070/.test(gpu) ? 320 :
        /5060|3090|3080|3070/.test(gpu) ? 250 :
        /4060|3060/.test(gpu) ? 170 : parts.vga ? 150 : 0
      const requiredW = Math.ceil((cpuW + gpuW + 150) * 1.2 / 50) * 50
      if (Number(watts[1]) < requiredW) reasons.push(`파워 권장 출력 미달: ${watts[1]}W < ${requiredW}W`)
    }
  }
  // 설문에서 Mini-ITX를 지정한 경우 M-ATX/ATX 보드를 성공 견적으로 보여주지 않는다.
  if (requestedSize.toLowerCase() === "mini-itx" && parts.mb) {
    const boardName = parts.mb.name.toLowerCase()
    if (!/(?:mini[- ]?itx|mini\s*itx|\bitx\b|[- ]i(?:\s|$))/i.test(boardName)) {
      reasons.push(`Mini-ITX 요청과 메인보드 규격 불일치 또는 규격 확인 불가: ${parts.mb.name}`)
    }
  }
  if (parts.mb && parts.case) {
    const mbText = compact(combined(parts.mb))
    const caseText = compact(combined(parts.case))
    const fullAtx = /\batx\b/.test(combined(parts.mb)) && !/m-atx|matx|micro-atx|mini-itx/i.test(mbText)
    if (fullAtx && /(mini-itx전용|itx전용|m-atx전용|matx전용|micro-atx전용)/i.test(caseText)) {
      reasons.push("ATX 메인보드와 전용 소형 케이스 규격 불일치")
    }
  }
  if (parts.vga && parts.case) {
    const gpuText = combined(parts.vga)
    const caseText = combined(parts.case)
    const length = gpuText.match(/(?:가로\s*\(?길이\)?|카드\s*길이|vga\s*길이|gpu\s*length)\s*[:：]?\s*(\d{3}(?:\.\d+)?)\s*mm/i)
    const clearance = caseText.match(/(?:gpu|vga|그래픽카드)\s*(?:최대\s*)?(?:장착\s*)?(?:가능\s*)?(?:길이|공간)\s*[:：]?\s*(\d{3}(?:\.\d+)?)\s*mm/i)
    if (length && clearance && Number(length[1]) > Number(clearance[1])) {
      reasons.push(`GPU 장착 길이 초과: ${length[1]}mm > ${clearance[1]}mm`)
    }
  }
  if (parts.cooler && !isCpuCoolerProduct(parts.cooler.name)) {
    reasons.push(`CPU 냉각장치가 아닌 제품: ${parts.cooler.name}`)
  }
  if (parts.cooler && parts.cpu) {
    const coolerText = combined(parts.cooler)
    const cpuSocket = cpuSocketFromProduct(parts.cpu.name).toLowerCase()
    const known = /am[45]|lga\s*(?:1151|1200|1700|1851)/i.test(coolerText)
    if (!known) reasons.push("CPU 쿨러 지원 소켓 정보 부족")
    else if (!compact(coolerText).includes(cpuSocket)) reasons.push("CPU 쿨러 소켓 불일치")
  }
  return { ok: reasons.length === 0, total, reasons }
}
