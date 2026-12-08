import { findMatchingPresets, type ExpertPreset } from "./expert-presets"
import type { FirebaseComponentData } from "./fetch-components"
import { findCpuBenchmark, findGpuBenchmark, getCpuSocket } from "./benchmark-data-updated"
import { rankComponentsForRecommendation } from "./recommendation-ranking"
import { validateRecommendedBuild, budgetLimit } from "./recommendation-build-validator"
import { normalizeComponent, isEligibleComponent, type BuildCategory } from "./component-normalization"
import { isAutoRecommendationCandidate } from "./step4-auto-recommendation-policy"

interface ComponentMatch {
  component: FirebaseComponentData
  matchScore: number
}

/** 제품 모델의 숫자+접미사가 같아야 한다. 'Ryzen 7' 같은 계열만으로 다른 CPU를 선택하지 않음. */
export function isCpuModelMatch(wanted: string, actual: string): boolean {
  // 등급 숫자(라이젠7/울트라 5)를 SKU 숫자와 합치지 않는다.
  // 다나와 표기(라이젠7-6세대 9800X3D, 코어i5-14세대 14600KF)도 지원한다.
  const model = (text: string) => {
    const name = text.toLowerCase()
    const ryzen = name.match(/(?:ryzen|라이젠)\s*([3579])(?:\s*-?\s*\d{1,2}\s*세대)?[\s-]*(\d{4}(?:x3d|xt|x|g|f|t)?)(?![a-z0-9])/i)
    if (ryzen) return `ryzen${ryzen[1]}:${ryzen[2]}`
    const ultra = name.match(/(?:ultra|울트라)\s*([3579])(?:\s*-?\s*\d{1,2}\s*세대)?[\s-]*(\d{3}(?:kf|k|f|t)?)(?![a-z0-9])/i)
    if (ultra) return `ultra${ultra[1]}:${ultra[2]}`
    const intel = name.match(/(?:^|[^a-z0-9]|core)i\s*([3579])(?:\s*-?\s*\d{1,2}\s*세대)?[\s-]*(\d{4,5}(?:ks|kf|k|f|t)?)(?![a-z0-9])/i)
    return intel ? `corei${intel[1]}:${intel[2]}` : ""
  }
  const expected = model(wanted)
  return Boolean(expected) && model(actual) === expected
}

function isGpuModelMatch(wanted: string, actual: string): boolean {
  const key = (text: string) => {
    const compact = text.toLowerCase().replace(/\s+/g, "")
    const match = compact.match(/(rtx|gtx|rx)(\d{3,4})(ti|super|xtx|xt)?/)
    if (match) return `${match[1]}${match[2]}${match[3] || ""}`
    const arc = compact.match(/(?:arc|아크)([ab]\d{3})/)
    return arc ? `arc${arc[1]}` : ""
  }
  return Boolean(key(wanted)) && key(wanted) === key(actual)
}

function getReliableCpuSocket(name: string): string {
  const lower = name.toLowerCase()
  // 구형 getCpuSocket()의 X3D/숫자 부분 문자열 오판을 방지한다.
  const ryzen = lower.match(/(?:라이젠|ryzen)\s*[- ]?[3579][^\d]{0,15}(\d{4})/i)
  if (ryzen) {
    const model = Number(ryzen[1])
    if (model >= 9000 && model < 10000) return "AM5"
    if (model >= 7000 && model < 8000) return "AM5"
    if (model >= 3000 && model < 6000) return "AM4"
  }
  const intel = lower.match(/(?:core|코어|i[3579]|울트라|ultra)[^\d]{0,15}(\d{3,5})/i)
  if (/(?:ultra|울트라)/i.test(lower)) return "LGA1851"
  if (intel) {
    const n = intel[1]
    const generation = n.length === 5 ? Number(n.slice(0, 2)) : Number(n.slice(0, 2))
    if (generation >= 12 && generation <= 14) return "LGA1700"
    if (generation >= 10 && generation <= 11) return "LGA1200"
  }
  return getCpuSocket(name)
}

// CPU 이름 매칭 (유사도 점수)
function matchCpuName(presetCpu: string, componentName: string): number {
  // 공백 제거본과 원본 소문자 둘 다 사용
  const presetRaw  = presetCpu.toLowerCase()
  const preset     = presetRaw.replace(/\s+/g, "")
  const compRaw    = componentName.toLowerCase()
  const component  = compRaw.replace(/\s+/g, "")

  let score = 0

  // ── Intel Core (i시리즈) 매칭 ──
  if (preset.includes("i3") && component.includes("i3")) score += 50
  if (preset.includes("i5") && component.includes("i5")) score += 50
  if (preset.includes("i7") && component.includes("i7")) score += 50
  if (preset.includes("i9") && component.includes("i9")) score += 50

  // ── Intel Core Ultra 매칭 (공백 있는 "울트라 5 / 울트라 7" 포함) ──
  const isUltra5 = presetRaw.includes("울트라 5") || presetRaw.includes("ultra 5") ||
                   preset.includes("울트라5")      || preset.includes("ultra5")
  const isUltra7 = presetRaw.includes("울트라 7") || presetRaw.includes("ultra 7") ||
                   preset.includes("울트라7")      || preset.includes("ultra7")
  const isUltra9 = presetRaw.includes("울트라 9") || presetRaw.includes("ultra 9") ||
                   preset.includes("울트라9")      || preset.includes("ultra9")

  if (isUltra5 && (component.includes("ultra") || compRaw.includes("울트라")) && component.includes("5")) score += 50
  if (isUltra7 && (component.includes("ultra") || compRaw.includes("울트라")) && component.includes("7")) score += 50
  if (isUltra9 && (component.includes("ultra") || compRaw.includes("울트라")) && component.includes("9")) score += 50

  // ── AMD Ryzen 매칭 (공백 있는 "라이젠 5 / 7" 포함) ──
  const isR3 = presetRaw.includes("라이젠 3") || presetRaw.includes("ryzen 3") || preset.includes("라이젠3") || preset.includes("ryzen3")
  const isR5 = presetRaw.includes("라이젠 5") || presetRaw.includes("ryzen 5") || preset.includes("라이젠5") || preset.includes("ryzen5")
  const isR7 = presetRaw.includes("라이젠 7") || presetRaw.includes("ryzen 7") || preset.includes("라이젠7") || preset.includes("ryzen7")
  const isR9 = presetRaw.includes("라이젠 9") || presetRaw.includes("ryzen 9") || preset.includes("라이젠9") || preset.includes("ryzen9")

  if (isR3 && (component.includes("ryzen") || compRaw.includes("라이젠")) && component.includes("3")) score += 50
  if (isR5 && (component.includes("ryzen") || compRaw.includes("라이젠")) && component.includes("5")) score += 50
  if (isR7 && (component.includes("ryzen") || compRaw.includes("라이젠")) && component.includes("7")) score += 50
  if (isR9 && (component.includes("ryzen") || compRaw.includes("라이젠")) && component.includes("9")) score += 50

  // ── 모델 번호 매칭 (4자리 이상 숫자 우선) ──
  const presetNumbers = preset.match(/\d+/g) || []
  const componentNumbers = component.match(/\d+/g) || []

  for (const pNum of presetNumbers) {
    for (const cNum of componentNumbers) {
      if (pNum.length >= 3 && pNum === cNum) score += 25       // 정확히 일치 (265, 7500 등)
      else if (pNum === cNum) score += 15                       // 짧은 숫자 일치
      else if (pNum.length >= 3 && Math.abs(Number.parseInt(pNum) - Number.parseInt(cNum)) <= 50) score += 8
    }
  }

  // ── 접미사 매칭 ──
  if (preset.includes("x3d") && component.includes("x3d")) score += 35
  if (preset.endsWith("f")   && component.includes("f"))   score += 8
  if (preset.includes("k")   && component.includes("k") && !component.includes("sk")) score += 8

  return score
}

// GPU 이름 매칭
function matchGpuName(presetGpu: string, componentName: string): number {
  const preset = presetGpu.toLowerCase().replace(/\s+/g, "")
  const component = componentName.toLowerCase().replace(/\s+/g, "")

  let score = 0

  // 내장 그래픽
  if (preset.includes("내장") || preset.includes("integrated")) {
    return 0 // 내장 그래픽은 별도 VGA 불필요
  }

  // NVIDIA RTX 매칭 (개선)
  if (preset.includes("rtx") || preset.includes("지포스")) {
    if (component.includes("rtx") || component.includes("geforce") || component.includes("지포스")) score += 45

    const presetModel = preset.match(/rtx\s*(\d{4})/i)?.[1] // 4자리 (3060, 4090 등)
    const componentModel = component.match(/rtx\s*(\d{4})/i)?.[1]

    if (presetModel && componentModel) {
      const diff = Math.abs(Number.parseInt(presetModel) - Number.parseInt(componentModel))
      if (diff === 0) score += 40
      else if (diff <= 10) score += 25 // 3060 vs 3070
      else if (diff <= 100) score += 15 // 3060 vs 3050
    }

    // Ti/Super 매칭
    if ((preset.includes("ti") && component.includes("ti")) || 
        (preset.includes("super") && component.includes("super"))) {
      score += 20
    }
  }

  // NVIDIA GTX 매칭
  if (preset.includes("gtx")) {
    if (component.includes("gtx")) score += 50

    const presetModel = preset.match(/gtx\s*(\d+)/)?.[1]
    const componentModel = component.match(/gtx\s*(\d+)/)?.[1]

    if (presetModel && componentModel && presetModel === componentModel) score += 40
  }

  // AMD Radeon 매칭
  if (preset.includes("rx")) {
    if (component.includes("rx") || component.includes("radeon")) score += 50

    const presetModel = preset.match(/rx\s*(\d+)/)?.[1]
    const componentModel = component.match(/rx\s*(\d+)/)?.[1]

    if (presetModel && componentModel) {
      if (presetModel === componentModel) score += 40
      else if (Math.abs(Number.parseInt(presetModel) - Number.parseInt(componentModel)) <= 100) score += 20
    }
  }

  // Ti, XT, SUPER 매칭
  if (preset.includes("ti") && component.includes("ti")) score += 15
  if (preset.includes("xt") && component.includes("xt")) score += 15
  if (preset.includes("super") && component.includes("super")) score += 15

  return score
}

// 메모리 용량 매칭
function matchRamCapacity(presetRam: string, componentName: string): number {
  const presetSize = Number.parseInt(presetRam.match(/(\d+)gb/i)?.[1] || "0")
  const componentSize = Number.parseInt(componentName.match(/(\d+)gb/i)?.[1] || "0")

  if (presetSize === componentSize) return 100
  if (Math.abs(presetSize - componentSize) <= 8) return 70
  if (componentSize > presetSize) return 50 // 더 큰 용량은 허용
  return 20
}

// 가격대·용도 기반 품질 등급 판별
// "quality" : 150만원 이상 게이밍·크리에이티브·스트리밍 → 신뢰 브랜드/인증 부품 우선
// "balanced": 100~150만원 또는 사무용 100만원 이상      → 중간 품질
// "budget"  : 그 외 저가                                → 가성비 우선
type QualityTier = "quality" | "balanced" | "budget"

function getQualityTier(budget: string, purpose: string): QualityTier {
  const highBudget = ["mid-b", "mid-c", "mid-d", "high"] // 150만원 이상
  const midBudget  = ["mid-a"]                            // 100~150만원

  if (highBudget.includes(budget) && purpose !== "office") return "quality"
  if (midBudget.includes(budget)  && purpose !== "office") return "balanced"
  if (highBudget.includes(budget) && purpose === "office") return "balanced"
  return "budget"
}

// 프리셋 기반으로 실제 Firebase 부품 매칭
export function matchComponentsFromPreset(
  preset: ExpertPreset,
  firebaseData: Record<string, FirebaseComponentData[]>,
  size?: string,
  budget?: string,
  purpose?: string
): Record<string, FirebaseComponentData> | null {
  const result: Record<string, FirebaseComponentData> = {}
  const tier: QualityTier = getQualityTier(budget ?? "mid-low", purpose ?? "gaming")

  // 부품 DB 추천순에서 검증한 '핵심 부품 여부' 판정을 추천 견적에도 재사용한다.
  // 설명(description)은 부속품 안내가 섞여 있으므로 제품 유형 판단에 사용하지 않는다.
  const filtered: Record<string, FirebaseComponentData[]> = {}
  const categoryKeys: Record<string, BuildCategory> = {Cpu:'cpu',Vga:'vga','M.B':'mb',Memory:'memory',SSD:'ssd',Power:'power',Case:'case',Cooler:'cooler'}
  let rankedCpus: ReturnType<typeof rankComponentsForRecommendation<FirebaseComponentData>> = []
  for (const [key, items] of Object.entries(firebaseData)) {
    const evaluated = rankComponentsForRecommendation(items, key)
    if (key === "Cpu") rankedCpus = evaluated
    filtered[key] = evaluated
      .filter(item => isAutoRecommendationCandidate(item.component) && item.tier !== "excluded" && Number.isFinite(item.component.price) && item.component.price >= 10000 && (!categoryKeys[key] || isEligibleComponent(categoryKeys[key],item.component)))
      .map(item => item.component)
  }

  console.log(`[v0] 프리셋 매칭 시작: ${preset.id} (${preset.cpu}, ${preset.gpu}) | 품질등급=${tier}`)

  // 1. CPU 매칭 (임계값: 50점 - 개선된 알고리즘으로 충분히 도달 가능)
  const cpuComponents = filtered.Cpu || []
  const cpuMatches: ComponentMatch[] = cpuComponents
    .map((comp) => ({
      component: comp,
      matchScore: matchCpuName(preset.cpu, comp.name),
    }))
    .filter((m) => m.matchScore >= 50 && isCpuModelMatch(preset.cpu, m.component.name))
    .sort((a, b) => b.matchScore - a.matchScore || a.component.price - b.component.price)

  if (cpuMatches.length > 0) {
    result.cpu = cpuMatches[0].component
    console.log(`[v0] ✅ CPU 매칭 성공: ${preset.cpu} -> ${result.cpu.name} (점수: ${cpuMatches[0].matchScore})`)
  } else {
    // 디버깅: 상위 3개 점수 출력
    const topCpus = cpuComponents
      .map(c => ({ name: c.name, score: matchCpuName(preset.cpu, c.name) }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
    console.log(`[v0] ❌ CPU 매칭 실패: ${preset.cpu}`)
    console.log(`[v0] 최고 점수 3개:`, topCpus)
    // 동일 모델만 단계별로 계측한다. 추가 DB 조회나 후보 정책 변경 없음.
    const exactRaw = (firebaseData.Cpu || []).filter(c => isCpuModelMatch(preset.cpu, c.name))
    const exactRanked = rankedCpus.filter(c => isCpuModelMatch(preset.cpu, c.component.name))
    const eligibleScreen = exactRanked.filter(c => isAutoRecommendationCandidate(c.component))
    const eligibleTier = eligibleScreen.filter(c => c.tier !== "excluded")
    const eligiblePrice = eligibleTier.filter(c => Number.isFinite(c.component.price) && c.component.price >= 10000)
    const eligibleType = eligiblePrice.filter(c => isEligibleComponent("cpu", c.component))
    console.log("[4단계 CPU 매칭 진단]", {
      preset: preset.id, wanted: preset.cpu, total: (firebaseData.Cpu || []).length,
      exactRaw: exactRaw.length, exactRanked: exactRanked.length,
      candidate: eligibleScreen.length, tier: eligibleTier.length, price: eligiblePrice.length,
      eligible: eligibleType.length,
      score50: eligibleType.filter(c => matchCpuName(preset.cpu, c.component.name) >= 50).length,
      exactModelMatches: cpuMatches.length,
      sameModel: exactRanked.map(c => ({id: c.component.id, name: c.component.name,
        screening: c.component.catalogScreening?.status, tier: c.tier, price: c.component.price, score: matchCpuName(preset.cpu, c.component.name)})),
    })
    return null
  }

  // 2. GPU 매칭 (내장 그래픽이 아닌 경우만, 임계값: 60점)
  if (!preset.gpu.includes("내장")) {
    const gpuComponents = filtered.Vga || []
    const gpuMatches: ComponentMatch[] = gpuComponents
      .map((comp) => ({
        component: comp,
        matchScore: matchGpuName(preset.gpu, comp.name),
      }))
      .filter((m) => m.matchScore >= 60 && isGpuModelMatch(preset.gpu, m.component.name))
      .sort((a, b) => b.matchScore - a.matchScore || a.component.price - b.component.price)

    if (gpuMatches.length > 0) {
      result.vga = gpuMatches[0].component
      console.log(`[v0] ✅ GPU 매칭 성공: ${preset.gpu} -> ${result.vga.name} (점수: ${gpuMatches[0].matchScore})`)
    } else {
      const topGpus = gpuComponents
        .map(c => ({ name: c.name, score: matchGpuName(preset.gpu, c.name) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 3)
      console.log(`[v0] ❌ GPU 매칭 실패: ${preset.gpu}`)
      console.log(`[v0] 최고 점수 3개:`, topGpus)
      return null
    }
  }

  // 3. 메모리 매칭 (임계값: 40점)
  const memoryComponents = filtered.Memory || []
  const ramMatches: ComponentMatch[] = memoryComponents
    .map((comp) => ({
      component: comp,
      matchScore: matchRamCapacity(preset.ram, comp.name),
    }))
    .filter((m) => m.matchScore > 40 && /ddr[345]/i.test(m.component.name + " " + (m.component.specs || "")))
    .sort((a, b) => b.matchScore - a.matchScore || a.component.price - b.component.price)

  const expectedSocket = getReliableCpuSocket(result.cpu.name)
  const platformRamMatches = ramMatches.filter(m => {
    const ramType = `${m.component.name} ${m.component.specs || ""}`.match(/ddr\s*([345])/i)?.[1]
    return expectedSocket === "AM5" ? ramType === "5" : expectedSocket === "AM4" ? ramType === "4" : true
  })
  if (platformRamMatches.length > 0) {
    result.memory = platformRamMatches[0].component
    console.log(`[v0] RAM 매칭: ${preset.ram} -> ${result.memory.name} (점수: ${ramMatches[0].matchScore})`)
  } else {
    console.log(`[v0] RAM 매칭 실패: ${preset.ram}`)
    return null
  }

  // 4. CPU 소켓에 맞는 메인보드 선택
  const cpuSocket = getReliableCpuSocket(result.cpu.name)
  console.log(`[v0] CPU 소켓 판별: ${result.cpu.name} -> ${cpuSocket}`)

  const mbComponents = filtered["M.B"] || []
  console.log(`[v0] 메인보드 전체 개수: ${mbComponents.length}`)
  
  // 소켓 호환성 매칭 (더 유연한 방식)
  const mbMatches = mbComponents.filter((comp) => {
    if (cpuSocket === "Unknown") return false
    const text = `${comp.name} ${comp.specs || ""} ${comp.description || ""}`.toLowerCase()
    
    // 제품명이나 규격에 명시된 소켓/칩셋만 신뢰하며, 주변기기 설명은 판단에 사용하지 않는다.
    if (!/(?:메인보드|motherboard|\b[abzxh]\d{3,4}\b|\b(?:lga\d{4}|am[45])\b)/i.test(`${comp.name} ${comp.specs || ""}`)) return false
    // 소켓별 칩셋 매칭
    if (cpuSocket === "LGA1700") {
      return text.includes("lga1700") || text.includes("b760") || text.includes("z790") || 
             text.includes("h770") || text.includes("b660") || text.includes("z690")
    } else if (cpuSocket === "LGA1200") {
      return text.includes("lga1200") || text.includes("b560") || text.includes("z590") || text.includes("h510")
    } else if (cpuSocket === "LGA1851") {
      return text.includes("lga1851") || /\b(?:b860|h810|z890|h870)(?:m|e)?\b/i.test(text)
    } else if (cpuSocket === "AM5") {
      return text.includes("am5") || /\b(?:b650|b850|x670|x870|a620|b840)(?:m|e)?\b/i.test(text)
    } else if (cpuSocket === "AM4") {
      return text.includes("am4") || /\b(?:b550|x570|b450|a520|x470)(?:m|e)?\b/i.test(text)
    }
    
    return false
  })

  const selectedRamDdr = (`${result.memory.name} ${result.memory.specs || ""}`).match(/ddr\s*([345])/i)?.[1]
  const ddrCompatibleMb = mbMatches.filter(comp => {
    const text = `${comp.name} ${comp.specs || ""}`.toLowerCase()
    // Mini-ITX 요청이면 M-ATX 보드로 조용히 대체하지 않는다.
    if (size === "mini-itx" && !/(?:mini[- ]?itx|\bitx\b|[- ]i(?:\s|$))/i.test(comp.name)) return false
    const boardDdr = text.match(/ddr\s*([345])/i)?.[1]
    if (selectedRamDdr && boardDdr && boardDdr !== selectedRamDdr) return false
    // AM5 플랫폼은 DDR5, AM4 플랫폼은 DDR4를 사용한다.
    if (cpuSocket === "AM5" && selectedRamDdr !== "5") return false
    if (cpuSocket === "AM4" && selectedRamDdr !== "4") return false
    return true
  })
  console.log(`[v0] ${cpuSocket} 호환 메인보드: ${ddrCompatibleMb.length}개`)
  
  if (ddrCompatibleMb.length > 0) {
    ddrCompatibleMb.sort((a, b) => a.price - b.price)
    // quality 티어: 상위 칩셋(X670, Z790, B850) 우선, 없으면 중간 이상 선택
    // balanced 티어: 중간 선택
    // budget 티어: 가장 저렴한 것
    let mbIdx: number
    if (tier === "quality") {
      const premiumMb = ddrCompatibleMb.filter(c => {
        const n = `${c.name} ${c.specs || ""}`.toLowerCase()
        return n.includes("x670") || n.includes("x870") || n.includes("z790") ||
               n.includes("z890") || n.includes("b850") || n.includes("b760")
      })
      if (premiumMb.length > 0) {
        premiumMb.sort((a, b) => a.price - b.price)
        result.mb = premiumMb[0]
      } else {
        mbIdx = Math.floor(ddrCompatibleMb.length * 0.6)
        result.mb = ddrCompatibleMb[Math.min(mbIdx, ddrCompatibleMb.length - 1)]
      }
    } else if (tier === "balanced") {
      mbIdx = Math.floor(ddrCompatibleMb.length / 2)
      result.mb = ddrCompatibleMb[mbIdx]
    } else {
      mbIdx = Math.floor(ddrCompatibleMb.length / 3)
      result.mb = ddrCompatibleMb[mbIdx]
    }
    console.log(`[v0] ✅ 메인보드 [${tier}]: ${cpuSocket} -> ${result.mb?.name}`)
  } else {
    console.log(`[v0] ❌ ${cpuSocket} 호환 메인보드 또는 RAM 규격 불일치`)
    return null
  }

  // 5. SSD 선택 — 품질 등급별 기준 적용
  const ssdComponents = filtered.SSD || filtered.Ssd || filtered.ssd || []

  if (ssdComponents.length > 0) {
    const t = (c: FirebaseComponentData) =>
      `${c.name} ${c.specs || ""} ${c.description || ""}`.toLowerCase()

    // 신뢰 브랜드 필터 (quality/balanced 티어)
    const trustedBrands = (c: FirebaseComponentData) => {
      const name = c.name.toLowerCase()
      return name.includes("samsung") || name.includes("삼성") ||
             name.includes("sk hynix") || name.includes("hynix") ||
             name.includes("western digital") || name.includes("wd") ||
             name.includes("seagate") || name.includes("crucial") ||
             name.includes("lexar") || name.includes("kingston") ||
             name.includes("micron") || name.includes("corsair")
    }

    // SATA 어댑터·USB 컨트롤러와 같은 비SSD 제품은 목록에 있더라도 후보에서 제외한다.
    // 2280 규격 필터 (데스크탑 표준)
    const is2280 = (c: FirebaseComponentData) => {
      const txt = t(c)
      return txt.includes("2280") || (!txt.includes("2242") && !txt.includes("2230") && !txt.includes("2260"))
    }

    // NVMe + 500GB 이상 필터
    const isNvme500 = (c: FirebaseComponentData) => {
      const txt = t(c)
      const nvme = txt.includes("nvme") || txt.includes("m.2") || txt.includes("m2")
      const cap  = txt.includes("500gb") || txt.includes("512gb") ||
                   txt.includes("1tb")   || txt.includes("2tb") || txt.includes("4tb")
      return nvme && cap
    }

    const isNvmeAny = (c: FirebaseComponentData) => {
      const txt = t(c)
      return txt.includes("nvme") || txt.includes("m.2") || txt.includes("m2")
    }

    let pool: FirebaseComponentData[]

    if (tier === "quality") {
      // 신뢰브랜드 + 2280 + NVMe 500GB+ → 신뢰브랜드 + NVMe → NVMe 전체
      const q1 = ssdComponents.filter(c => trustedBrands(c) && is2280(c) && isNvme500(c))
      const q2 = ssdComponents.filter(c => trustedBrands(c) && isNvmeAny(c))
      const q3 = ssdComponents.filter(c => isNvme500(c))
      pool = q1.length > 0 ? q1 : q2.length > 0 ? q2 : q3.length > 0 ? q3 : ssdComponents
      pool.sort((a, b) => a.price - b.price)
      // 하위 30% 제외 — 가성비 최하위 배제
      const pickIdx = Math.max(0, Math.floor(pool.length * 0.3))
      result.ssd = pool[pickIdx] ?? pool[0]
    } else if (tier === "balanced") {
      // 2280 + NVMe → NVMe 전체
      const b1 = ssdComponents.filter(c => is2280(c) && isNvme500(c))
      const b2 = ssdComponents.filter(c => isNvmeAny(c))
      pool = b1.length > 0 ? b1 : b2.length > 0 ? b2 : ssdComponents
      pool.sort((a, b) => a.price - b.price)
      result.ssd = pool[0]
    } else {
      // budget: 가장 저렴한 NVMe
      const nvmePool = ssdComponents.filter(c => isNvmeAny(c))
      pool = nvmePool.length > 0 ? nvmePool : ssdComponents
      pool.sort((a, b) => a.price - b.price)
      result.ssd = pool[0]
    }

    console.log(`[v0] ✅ SSD [${tier}]: ${result.ssd?.name} (${result.ssd?.price?.toLocaleString()}원)`)
  } else {
    console.log(`[v0] ❌ SSD 데이터 없음 (키: ${Object.keys(firebaseData).join(", ")})`)
  }

  // 6. 파워 선택 (정확한 CPU+GPU 전력 계산)
  let cpuPower = 65
  let gpuPower = 0
  let basePower = 150 // MB, RAM, SSD, 팬 등
  
  // CPU 전력 계산
  if (result.cpu) {
    const cpuName = result.cpu.name.toLowerCase()
    if (cpuName.includes("14900") || cpuName.includes("13900") || cpuName.includes("9950") || cpuName.includes("9900")) {
      cpuPower = 250
    } else if (cpuName.includes("i9") || cpuName.includes("9800") || cpuName.includes("7950") || cpuName.includes("7900")) {
      cpuPower = 170
    } else if (cpuName.includes("i7") || cpuName.includes("라이젠 7") || cpuName.includes("ryzen 7") || 
               cpuName.includes("7800") || cpuName.includes("7700") || cpuName.includes("7500")) {
      cpuPower = 120
    } else {
      cpuPower = 65
    }
  }
  
  // GPU 전력 계산 (RTX 5000 시���즈 포함)
  if (result.vga) {
    const gpuName = result.vga.name.toLowerCase()
    if (gpuName.includes("5090") || gpuName.includes("4090")) {
      gpuPower = 450
    } else if (gpuName.includes("5080") || gpuName.includes("5070") || gpuName.includes("4080") || gpuName.includes("4070")) {
      gpuPower = 320
    } else if (gpuName.includes("5060") || gpuName.includes("3090") || gpuName.includes("3080") || gpuName.includes("3070")) {
      gpuPower = 250
    } else if (gpuName.includes("4060") || gpuName.includes("3060")) {
      gpuPower = 170
    } else {
      gpuPower = 150
    }
  }
  
  const totalPower = cpuPower + gpuPower + basePower
  const recommendedPower = Math.ceil(totalPower * 1.2 / 50) * 50 // 20% 여유, 50W 단위
  console.log(`[v0] 파워 계산: CPU ${cpuPower}W + GPU ${gpuPower}W + 기타 ${basePower}W = ${totalPower}W -> ���장 ${recommendedPower}W`)

  const powerComponents = filtered.Power || []

  // 80PLUS 인증 필터 (quality/balanced 티어 전용)
  const hasBronzeOrHigher = (c: FirebaseComponentData) => {
    const name = `${c.name} ${c.specs || ""}`.toLowerCase()
    return name.includes("gold") || name.includes("bronze") ||
           name.includes("platinum") || name.includes("titanium") ||
           name.includes("80plus") || name.includes("80+") ||
           name.includes("골드") || name.includes("브론즈")
  }

  if (powerComponents.length > 0) {
    const wattFilter = (min: number, max: number) =>
      powerComponents.filter(c => {
        const w = Number.parseInt(c.name.match(/(\d+)w/i)?.[1] || "0")
        return w >= min && w <= max
      })

    const wattFallback = (min: number) =>
      powerComponents.filter(c => {
        const w = Number.parseInt(c.name.match(/(\d+)w/i)?.[1] || "0")
        return w >= min
      })

    let powerPool = wattFilter(recommendedPower, recommendedPower + 250)
    if (powerPool.length === 0) powerPool = wattFallback(recommendedPower)
    // 출력 미달 제품을 임의로 선택하지 않는다. 적정 출력 파워가 없다면 프리셋 실패 처리.
    if (powerPool.length === 0) { console.warn("권장 출력에 맞는 파워 없음"); return null }

    if (tier === "quality") {
      // 인증 제품 우선, 없으면 전체에서 선택
      const certified = powerPool.filter(hasBronzeOrHigher)
      const qPool = certified.length > 0 ? certified : powerPool
      qPool.sort((a, b) => a.price - b.price)
      // 최하위 20% 제외 (미인증 저가 배제 효과)
      const qIdx = Math.max(0, Math.floor(qPool.length * 0.2))
      result.power = qPool[qIdx]
    } else if (tier === "balanced") {
      const certified = powerPool.filter(hasBronzeOrHigher)
      const bPool = certified.length > 0 ? certified : powerPool
      bPool.sort((a, b) => a.price - b.price)
      result.power = bPool[0]
    } else {
      powerPool.sort((a, b) => a.price - b.price)
      result.power = powerPool[0]
    }

    console.log(`[v0] ✅ 파워 [${tier}]: ${result.power?.name} (권장 ${recommendedPower}W)`)
  }

  // 7. 케이스 선택 (메인보드 폼팩터 + size 파라미터 반영)
  const caseComponents = filtered.Case || []
  if (caseComponents.length > 0) {
    const boardFactor = result.mb ? normalizeComponent("mb",result.mb).specs.formFactor : undefined
    if (!boardFactor) return null // 제품명 추측 대신 DB의 '폼팩터'를 사용
    let compatibleCases = caseComponents.filter(c => {
      const cs=normalizeComponent("case",c).specs
      if (!cs.supportedMotherboards?.includes(boardFactor)) return false
      if (size === "mid-tower" || size === "미들타워" || size === "미드타워") return cs.caseSize === "미들타워"
      if (size === "mini-tower" || size === "미니타워") return cs.caseSize === "미니타워"
      return true
    })
    if (!compatibleCases.length) return null
    const isAtxMb = boardFactor === "ATX" || boardFactor === "EATX"

    compatibleCases.sort((a, b) => a.price - b.price)

    // quality 티어: 하위 25% 저가 케이스 제외
    // balanced 티어: 하위 10% 제외
    const skipRatio = tier === "quality" ? 0.25 : tier === "balanced" ? 0.1 : 0
    const pickIdx = Math.min(
      Math.floor(compatibleCases.length * skipRatio) + Math.floor(compatibleCases.length * 0.2),
      compatibleCases.length - 1
    )
    result.case = compatibleCases[Math.max(0, pickIdx)]
    console.log(`[v0] 케이스 [${tier}]: size=${size}, MB폼팩터=${isAtxMb ? "ATX" : "Micro-ATX"} -> ${result.case?.name}`)
  }

  // 8. 쿨러 선택: 가격·브랜드보다 실제 CPU 쿨러 여부를 먼저 검사한다.
  // 이름이 모호하면 제품 사양에 '쿨러'가 적혀 있어도 자동 추천하지 않는다.
  const coolerComponents = (filtered.Cooler || []).filter(comp => isEligibleComponent("cooler",comp))
  console.log(`[v0] CPU 쿨러 적격 후보: ${coolerComponents.length}/${(filtered.Cooler || []).length}개`)
  if (coolerComponents.length === 0) {
    console.warn("CPU 쿨러 후보가 없습니다. 써멀패드나 팬으로 대체하지 않습니다.")
    return null
  }
  if (coolerComponents.length > 0 && result.cpu) {
    const cpuTier = result.cpu.name.toLowerCase()
    let coolerTier = "보급형"
    let priceRatio = 0.2

    // CPU 등급에 따라 쿨러 가격 비율 결정
    if (cpuTier.includes("14900") || cpuTier.includes("13900") || cpuTier.includes("i9") ||
        cpuTier.includes("9950") || cpuTier.includes("9900") || cpuTier.includes("9800")) {
      priceRatio = 0.75
      coolerTier = "최상급"
    } else if (cpuTier.includes("i7") || cpuTier.includes("라이젠 7") || cpuTier.includes("ryzen 7") ||
               cpuTier.includes("7800") || cpuTier.includes("7900") || cpuTier.includes("7700")) {
      priceRatio = 0.55
      coolerTier = "상급"
    } else if (cpuTier.includes("i5") || cpuTier.includes("라이젠 5") || cpuTier.includes("ryzen 5") ||
               cpuTier.includes("7600") || cpuTier.includes("7500")) {
      priceRatio = 0.35
      coolerTier = "중급"
    }

    // 소켓 호환 쿨러만 필터링
    const socketCompatibleCoolers = coolerComponents.filter((comp) => {
      const text = `${comp.name} ${comp.specs || ""} ${comp.description || ""}`.toLowerCase()
      const hasSocketInfo = text.includes("am5") || text.includes("am4") ||
                            text.includes("lga1700") || text.includes("lga1851") || text.includes("lga1200")
      // 규격 정보가 없는 쿨러는 자동으로 범용 호환이라고 추정하지 않는다.
      if (!hasSocketInfo) return false

      if (cpuSocket === "AM5") return text.includes("am5")
      if (cpuSocket === "AM4") return text.includes("am4")
      if (cpuSocket === "LGA1700") return text.includes("lga1700") || text.includes("1700")
      if (cpuSocket === "LGA1851") return text.includes("lga1851") || text.includes("1851")
      if (cpuSocket === "LGA1200") return text.includes("lga1200") || text.includes("1200")
      return true
    })

    // 소켓 지원이 명시적으로 불일치하면 쿨러를 임의로 대체하지 않는다.
    const pool = socketCompatibleCoolers
    if (pool.length === 0) {
      console.warn(`CPU 소켓 ${cpuSocket} 지원이 확인된 쿨러가 없습니다.`)
      return null
    }
    pool.sort((a, b) => a.price - b.price)

    // quality 티어: 듀얼 타워 / 수랭 우선 — 없으면 상위 50% 가격대에서 선택
    // balanced 티어: 상위 40% 가격대에서 선택
    // budget 티어: priceRatio 그대로
    let coolerIndex: number
    if (tier === "quality") {
      const isDualOrLiquid = (c: FirebaseComponentData) => {
        const n = `${c.name} ${c.specs || ""}`.toLowerCase()
        return n.includes("240") || n.includes("280") || n.includes("360") ||
               n.includes("aio") || n.includes("수랭") || n.includes("liquid") ||
               n.includes("dual") || n.includes("듀얼") || n.includes("pa120") ||
               n.includes("peerless") || n.includes("assassin")
      }
      const highEndPool = pool.filter(isDualOrLiquid)
      if (highEndPool.length > 0) {
        highEndPool.sort((a, b) => a.price - b.price)
        coolerIndex = 0
        result.cooler = highEndPool[coolerIndex]
      } else {
        // 고급 쿨러 없으면 상위 50% 가격대
        coolerIndex = Math.max(0, Math.floor(pool.length * 0.5))
        result.cooler = pool[Math.min(coolerIndex, pool.length - 1)]
      }
    } else if (tier === "balanced") {
      coolerIndex = Math.min(Math.floor(pool.length * 0.4), pool.length - 1)
      result.cooler = pool[coolerIndex]
    } else {
      coolerIndex = Math.min(Math.floor(pool.length * priceRatio), pool.length - 1)
      result.cooler = pool[coolerIndex]
    }
    console.log(`[v0] ✅ 쿨러 [${tier}]: 소켓=${cpuSocket} -> ${result.cooler?.name}`)
  }

  const componentKeys = Object.keys(result)
  console.log(`[v0] 프리셋 매칭 완료: 총 ${componentKeys.length}개 부품`)
  console.log(`[v0] ✅ 포함된 부품:`, componentKeys.join(', '))
  console.log(`[v0] ${result.mb ? '✅' : '❌'} MB 포함, ${result.ssd ? '✅' : '❌'} SSD 포함`)
  return result
}

/**
 * 기존 추정 기반 파워 소비전력 부족 가능성은 확정 불일치가 아니다.
 * 실제 중단 여부는 Firestore 원본과 구조화 규격을 대조하는 서버 단계가 결정한다.
 * 모델명·가격·제품 종류·확정 물리 충돌 등 기존의 명확한 실패는 여기서 계속 거절한다.
 */
function legacyAdvisoryOnly(reasons: string[]): boolean {
  return reasons.length > 0 && reasons.every(reason => /^파워 용량 부족 가능성:/.test(reason))
}

// 최적의 견적 추천
export function recommendFromPresets(
  budget: string,
  purpose: string,
  brand: string,
  firebaseData: Record<string, FirebaseComponentData[]>,
  size?: string,
  performance?: string
): Record<string, FirebaseComponentData> | null {
  console.log("[v0] 프리셋 기반 추천 시작:", { budget, purpose, brand })

  // 1. 매칭되는 프리셋 찾기
  const matchingPresets = findMatchingPresets(budget, purpose, brand || undefined, 10)

  if (matchingPresets.length === 0) {
    console.log("[v0] 매칭되는 프리셋 없음")
    return null
  }

  console.log(`[v0] ${matchingPresets.length}개 프리셋 발견:`, matchingPresets.map((p) => p.id))

  // 실제 제품 총액의 상한 (프리셋 표기 가격이 아닌 Firestore 실가격 기준).
  const budgetCeiling = budgetLimit(budget)
  console.log(`예산 상한: ${budgetCeiling.toLocaleString()}원`)

  // 2. 각 프리셋을 실제 부품으로 매칭 시도
  for (const preset of matchingPresets) {
    const components = matchComponentsFromPreset(preset, firebaseData, size, budget, purpose)

    if (components) {
      const validity = validateRecommendedBuild(components, budget, preset.gpu.includes("내장"), size)
      if (!validity.ok && !legacyAdvisoryOnly(validity.reasons)) {
        console.warn(`프리셋 ${preset.id} 거부: ${validity.reasons.join(" / ")}`)
        continue
      }
      if (!validity.ok) console.warn(`프리셋 ${preset.id} 추정 기반 경고: ${validity.reasons.join(" / ")}`)
      console.log(`프리셋 ${preset.id} 후보 구성 완료(서버 최종 검증 필요): ${validity.total.toLocaleString()}원`)
      return components
    }
  }

  console.log("모든 프리셋 매칭 실패 — 이전 예산 구간 폴백 시도")

  // 예산 구간 계층: 현재 구간 초과 시 한 단계 낮은 구간에서 가장 비싼 순으로 재시도
  const budgetTierOrder = ["mid-low", "mid-a", "mid-b", "mid-c", "mid-d", "high"]
  const currentTierIndex = budgetTierOrder.indexOf(budget)

  if (currentTierIndex > 0) {
    const fallbackBudget = budgetTierOrder[currentTierIndex - 1]
    console.log(`폴백 예산 구간: ${budget} → ${fallbackBudget} (가장 비싼 순)`)

    const fallbackPresets = findMatchingPresets(fallbackBudget, purpose, brand || undefined, 10)
    // 가장 비싼 프리셋부터 시도 (price 내림차순)
    fallbackPresets.sort((a, b) => b.price - a.price)

    for (const preset of fallbackPresets) {
      const components = matchComponentsFromPreset(preset, firebaseData, size, fallbackBudget, purpose)
      if (components) {
        const validity = validateRecommendedBuild(components, budget, preset.gpu.includes("내장"), size)
        if (validity.ok || legacyAdvisoryOnly(validity.reasons)) {
          if (!validity.ok) console.warn(`폴백 프리셋 ${preset.id} 추정 기반 경고: ${validity.reasons.join(" / ")}`)
          console.log(`폴백 프리셋 ${preset.id} 후보 구성 완료(서버 최종 검증 필요): ${validity.total.toLocaleString()}원`)
          return components
        }
        console.warn(`폴백 프리셋 ${preset.id} 거부: ${validity.reasons.join(" / ")}`)
      }
    }
    console.log("폴백 구간에서도 매칭 실패")
  }

  return null
}
