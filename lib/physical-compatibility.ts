/** 명시적인 제품 규격만을 근거로 한 보수적 물리 호환성 검사. */
import type { FirebaseComponentData } from "./fetch-components"
import { getMbSocket } from "./get-mb-socket"
import { getCpuSocket } from "./benchmark-data-updated"
import { normalizeComponent } from "./component-normalization"

export interface PhysicalCheck {
  errors: string[]
  unverified: string[]
  confirmed: string[]
}
const textOf = (c?: FirebaseComponentData) => `${c?.name || ""} ${c?.specs || ""} ${c?.description || ""}`.toLowerCase()
const norm = (v: string) => v.toLowerCase().replace(/[\s_-]/g, "")
const numberNear = (text: string, patterns: RegExp[]): number | null => {
  for (const pattern of patterns) {
    const match = text.match(pattern)
    if (match) return Number(match[1])
  }
  return null
}
function boardFactor(part?: FirebaseComponentData): string | null {
  return part ? normalizeComponent("mb",part).specs.formFactor || null : null
}
function caseFactors(part?: FirebaseComponentData): Set<string> | null {
  if (!part) return null
  const accepted=normalizeComponent("case",part).specs.supportedMotherboards || []
  return accepted.length ? new Set(accepted) : null
}
export function checkPhysicalCompatibility(parts: Record<string, FirebaseComponentData>, requestedSize = ""): PhysicalCheck {
  const errors: string[] = []
  const unverified: string[] = []
  const confirmed: string[] = []
  const cpu = parts.cpu, mb = parts.mb, memory = parts.memory, box = parts.case
  const gpu = parts.vga, cooler = parts.cooler, power = parts.power
  if (cpu && mb) {
    const chipSocket = normalizeComponent("cpu",cpu).specs.socket || (/(?:core\s*ultra|코어\s*울트라)/i.test(cpu.name) ? "LGA1851" : getCpuSocket(cpu.name))
    const mbSocket = normalizeComponent("mb",mb).specs.socket || getMbSocket(mb.name, mb.specs, mb.description)
    if (!chipSocket || chipSocket === "Unknown" || mbSocket === "Unknown") unverified.push("CPU 또는 메인보드 소켓 정보 부족")
    else if (chipSocket !== mbSocket) errors.push(`CPU/메인보드 소켓 불일치: ${chipSocket} / ${mbSocket}`)
    else confirmed.push(`CPU 소켓 ${chipSocket} 일치`)
  }
  if (mb && memory) {
    const detect = (s:string) => [...new Set([...s.matchAll(/ddr\s*([345])/gi)].map(m=>m[1]))]
    const ddrMb = detect(`${mb.name} ${mb.specs || ""}`), ddrMem = detect(`${memory.name} ${memory.specs || ""}`)
    if (ddrMb.length !== 1 || ddrMem.length !== 1) unverified.push("메인보드/RAM DDR 세대 확정 불가")
    else if (ddrMb[0] !== ddrMem[0]) errors.push(`DDR 규격 불일치: DDR${ddrMb[0]} / DDR${ddrMem[0]}`)
    else confirmed.push(`DDR${ddrMb[0]} 호환 확인`)
  }
  if (mb && box) {
    const board = boardFactor(mb), accepted = caseFactors(box)
    if (!board || !accepted) unverified.push("메인보드/케이스의 명시적 폼팩터 지원 정보 부족")
    else if (!accepted.has(board)) errors.push(`${board} 메인보드의 케이스 장착 규격 불일치`)
    else confirmed.push(`${board} 메인보드 케이스 지원 확인`)
    if (requestedSize === "mini-itx" && board !== "ITX") errors.push("Mini-ITX 요청을 충족하지 못하는 메인보드")
  }
  if (cooler) {
    if (!normalizeComponent("cooler",cooler).eligibility.eligible) errors.push(`CPU 쿨러가 아닌 상품: ${cooler.name}`)
    else if (cpu) {
      const socket = normalizeComponent("cpu",cpu).specs.socket || (/(?:core\s*ultra|코어\s*울트라)/i.test(cpu.name) ? "LGA1851" : getCpuSocket(cpu.name))
      const sockets=normalizeComponent("cooler",cooler).specs.sockets || []
      if (!sockets.length || !socket || socket === "Unknown") unverified.push("쿨러의 CPU 소켓 지원 규격 확인 필요")
      else if (!sockets.includes(socket.toUpperCase()) && !(socket.toUpperCase().startsWith('LGA115') && sockets.includes('LGA115X'))) errors.push(`CPU 쿨러가 ${socket} 소켓을 지원하지 않음`)
      else confirmed.push("CPU 쿨러 소켓 지원 확인")
    }
  }
  if (gpu && box) {
    const gpuLen = normalizeComponent("vga",gpu).specs.gpuLengthMm ?? numberNear(textOf(gpu), [/(?:가로\s*\(길이\)|gpu\s*length|length)\s*[:：]?\s*(\d{3}(?:\.\d+)?)\s*mm/i])
    const caseLen = normalizeComponent("case",box).specs.maxGpuLengthMm ?? numberNear(textOf(box), [/(?:gpu|vga)\s*(?:최대\s*)?(?:장착\s*)?(?:가능\s*)?(?:길이|공간|지원)?\s*[:：]?\s*(\d{3}(?:\.\d+)?)\s*mm/i])
    if (gpuLen === null || caseLen === null) unverified.push("GPU 실제 길이 또는 케이스 최대 GPU 장착 길이 확인 필요")
    else if (gpuLen > caseLen) errors.push(`GPU 장착 길이 초과: ${gpuLen}mm > ${caseLen}mm`)
    else confirmed.push(`GPU 장착 길이 ${gpuLen}mm / 한계 ${caseLen}mm`)
  }
  if (cooler && box && normalizeComponent("cooler",cooler).eligibility.eligible) {
    const coolerSpecs=normalizeComponent("cooler",cooler).specs
    const caseSpecs=normalizeComponent("case",box).specs
    if (coolerSpecs.radiatorClassMm) {
      const supported=caseSpecs.supportedRadiatorClassesMm || []
      if (!supported.length) unverified.push("케이스 라디에이터 장착 규격 확인 필요")
      else if (!supported.includes(coolerSpecs.radiatorClassMm)) errors.push(`수랭 라디에이터 ${coolerSpecs.radiatorClassMm}mm 장착 불가`)
      else unverified.push(`라디에이터 ${coolerSpecs.radiatorClassMm}mm 지원은 확인됨. 실제 ${coolerSpecs.radiatorLengthMm || '미상'}mm 길이·두께·장착 위치 간섭 확인 필요`)
    } else {
    const height = coolerSpecs.coolerHeightMm ?? numberNear(textOf(cooler), [/(?:높이|height)\s*[:：]?\s*(\d{2,3}(?:\.\d+)?)\s*mm/i])
    const limit = caseSpecs.maxCoolerHeightMm ?? numberNear(textOf(box), [/(?:cpu\s*쿨러|쿨러|cpu\s*cooler)\s*(?:최대\s*)?(?:높이|장착\s*높이|height)\s*[:：]?\s*(\d{2,3}(?:\.\d+)?)\s*mm/i])
    if (height === null || limit === null) unverified.push("CPU 쿨러 높이 또는 케이스 쿨러 높이 제한 확인 필요")
    else if (height > limit) errors.push(`쿨러 높이 초과: ${height}mm > ${limit}mm`)
    else confirmed.push(`CPU 쿨러 높이 ${height}mm / 한계 ${limit}mm`)
    }
  }
  if (power && box) {
    // PSU 길이와 케이스 PSU 장착 깊이: 두 값이 명시된 경우에만 판정.
    const psuLength = normalizeComponent("power",power).specs.psuLengthMm ?? numberNear(textOf(power), [/(?:본체\s*길이|제품\s*길이|파워\s*길이|psu\s*length|depth|깊이)\s*[:：]?\s*(\d{2,3}(?:\.\d+)?)\s*mm/i])
    const casePsuLimit = normalizeComponent("case",box).specs.maxPsuLengthMm ?? numberNear(textOf(box), [/(?:psu|파워(?:서플라이)?|전원공급장치)\s*(?:최대\s*)?(?:장착\s*)?(?:가능\s*)?(?:길이|깊이|depth|공간)\s*(?:최대\s*)?[:：]?\s*(\d{2,3}(?:\.\d+)?)\s*mm/i])
    if (psuLength === null || casePsuLimit === null) unverified.push("파워서플라이 실제 길이/케이스 장착 깊이 확인 필요")
    else if (psuLength > casePsuLimit) errors.push(`파워서플라이 길이 초과: ${psuLength}mm > ${casePsuLimit}mm`)
    else confirmed.push(`파워서플라이 길이 ${psuLength}mm / 한계 ${casePsuLimit}mm`)
    const psuType = normalizeComponent("power",power).specs.psuFormFactor ?? textOf(power).match(/\b(?:sfx-l|sfx|atx)\b/i)?.[0]?.toUpperCase()
    const caseText = textOf(box)
    const psuContexts = [...caseText.matchAll(/(?:파워(?:서플라이)?|psu|전원공급장치)\s*(?:장착\s*)?(?:규격|지원|타입|form\s*factor)\s*[:：]?\s*([^;\n.]{0,65})/gi)].map(m=>m[1])
    const types = normalizeComponent("case",box).specs.supportedPsuFormFactors || [...psuContexts.join(" ").matchAll(/\b(?:sfx-l|sfx|atx)\b/gi)].map(m=>m[0].toUpperCase())
    if (!psuType || !types.length) unverified.push("파워서플라이/케이스 장착 규격(ATX·SFX) 확인 필요")
    else if (!types.includes(psuType)) errors.push(`파워 장착 규격 불일치: PSU ${psuType}, 케이스 지원 ${types.join("/")}`)
    else confirmed.push(`파워 장착 규격 ${psuType} 지원 확인`)
  }
  return { errors: [...new Set(errors)], unverified: [...new Set(unverified)], confirmed }
}
