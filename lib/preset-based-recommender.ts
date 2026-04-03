import { findMatchingPresets, type ExpertPreset } from "./expert-presets"
import type { FirebaseComponentData } from "./fetch-components"
import { findCpuBenchmark, findGpuBenchmark, getCpuSocket } from "./benchmark-data-updated"

interface ComponentMatch {
  component: FirebaseComponentData
  matchScore: number
}

// CPU 이름 매칭 (유사도 점수)
function matchCpuName(presetCpu: string, componentName: string): number {
  const preset = presetCpu.toLowerCase().replace(/\s+/g, "")
  const component = componentName.toLowerCase().replace(/\s+/g, "")

  let score = 0

  // Intel 매칭
  if (preset.includes("i5") && component.includes("i5")) score += 50
  if (preset.includes("i7") && component.includes("i7")) score += 50
  if (preset.includes("i9") && component.includes("i9")) score += 50
  if (preset.includes("울트라5") || preset.includes("ultra5")) {
    if (component.includes("ultra") && component.includes("5")) score += 50
  }
  if (preset.includes("울트라7") || preset.includes("ultra7")) {
    if (component.includes("ultra") && component.includes("7")) score += 50
  }

  // AMD 매칭
  if (preset.includes("라이젠5") || preset.includes("ryzen5")) {
    if (component.includes("ryzen") && component.includes("5")) score += 50
  }
  if (preset.includes("라이젠7") || preset.includes("ryzen7")) {
    if (component.includes("ryzen") && component.includes("7")) score += 50
  }
  if (preset.includes("라이젠9") || preset.includes("ryzen9")) {
    if (component.includes("ryzen") && component.includes("9")) score += 50
  }

  // 세대/모델 번호 매칭
  const presetNumbers = preset.match(/\d+/g) || []
  const componentNumbers = component.match(/\d+/g) || []

  for (const pNum of presetNumbers) {
    for (const cNum of componentNumbers) {
      if (pNum === cNum) score += 20
      else if (Math.abs(Number.parseInt(pNum) - Number.parseInt(cNum)) <= 100) score += 10
    }
  }

  // X3D 매칭
  if (preset.includes("x3d") && component.includes("x3d")) score += 30

  // F 접미사 매칭
  if (preset.includes("f") && component.includes("f")) score += 10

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

// 프리셋 기반으로 실제 Firebase 부품 매칭
export function matchComponentsFromPreset(
  preset: ExpertPreset,
  firebaseData: Record<string, FirebaseComponentData[]>,
  size?: string
): Record<string, FirebaseComponentData> | null {
  const result: Record<string, FirebaseComponentData> = {}

  console.log(`[v0] 프리셋 매칭 시작: ${preset.id} (${preset.cpu}, ${preset.gpu})`)

  // 1. CPU 매칭 (임계값: 50점 - 개선된 알고리즘으로 충분히 도달 가능)
  const cpuComponents = firebaseData.Cpu || []
  const cpuMatches: ComponentMatch[] = cpuComponents
    .map((comp) => ({
      component: comp,
      matchScore: matchCpuName(preset.cpu, comp.name),
    }))
    .filter((m) => m.matchScore >= 50)
    .sort((a, b) => b.matchScore - a.matchScore)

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
    return null
  }

  // 2. GPU 매칭 (내장 그래픽이 아닌 경우만, 임계값: 60점)
  if (!preset.gpu.includes("내장")) {
    const gpuComponents = firebaseData.Vga || []
    const gpuMatches: ComponentMatch[] = gpuComponents
      .map((comp) => ({
        component: comp,
        matchScore: matchGpuName(preset.gpu, comp.name),
      }))
      .filter((m) => m.matchScore >= 60)
      .sort((a, b) => b.matchScore - a.matchScore)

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
  const memoryComponents = firebaseData.Memory || []
  const ramMatches: ComponentMatch[] = memoryComponents
    .map((comp) => ({
      component: comp,
      matchScore: matchRamCapacity(preset.ram, comp.name),
    }))
    .filter((m) => m.matchScore > 40)
    .sort((a, b) => b.matchScore - a.matchScore)

  if (ramMatches.length > 0) {
    result.memory = ramMatches[0].component
    console.log(`[v0] RAM 매칭: ${preset.ram} -> ${result.memory.name} (점수: ${ramMatches[0].matchScore})`)
  } else {
    console.log(`[v0] RAM 매칭 실패: ${preset.ram}`)
    return null
  }

  // 4. CPU 소켓에 맞는 메인보드 선택
  const cpuSocket = getCpuSocket(result.cpu.name) || "LGA1700"
  console.log(`[v0] CPU 소켓 판별: ${result.cpu.name} -> ${cpuSocket}`)

  const mbComponents = firebaseData["M.B"] || []
  console.log(`[v0] 메인보드 전체 개수: ${mbComponents.length}`)
  
  // 소켓 호환성 매칭 (더 유연한 방식)
  const mbMatches = mbComponents.filter((comp) => {
    const text = `${comp.name} ${comp.specs || ""} ${comp.description || ""}`.toLowerCase()
    
    // 소켓별 칩셋 매칭
    if (cpuSocket === "LGA1700") {
      return text.includes("lga1700") || text.includes("b760") || text.includes("z790") || 
             text.includes("h770") || text.includes("b660") || text.includes("z690")
    } else if (cpuSocket === "LGA1200") {
      return text.includes("lga1200") || text.includes("b560") || text.includes("z590") || text.includes("h510")
    } else if (cpuSocket === "AM5") {
      return text.includes("am5") || text.includes("b650") || text.includes("x670") || text.includes("a620")
    } else if (cpuSocket === "AM4") {
      return text.includes("am4") || text.includes("b550") || text.includes("x570") || text.includes("b450")
    }
    
    return false
  })

  console.log(`[v0] ${cpuSocket} 호환 메인보드: ${mbMatches.length}개`)
  
  if (mbMatches.length > 0) {
    // 가격 중간 정도의 메인보드 선택
    mbMatches.sort((a, b) => a.price - b.price)
    const midIndex = Math.floor(mbMatches.length / 2)
    result.mb = mbMatches[midIndex]
    console.log(`[v0] ✅ 메인보드 매칭 성공: ${cpuSocket} -> ${result.mb.name} (${mbMatches.length}개 중 선택)`)
  } else {
    // 메인보드 매칭 실패해도 계속 진행 (메인보드 없이도 추천 가능)
    console.log(`[v0] ⚠️ ${cpuSocket} 호환 메인보드 없음, 메인보드 없이 진행`)
  }

  // 5. SSD 선택 (NVMe 우선, 용량 필터 완화)
  const ssdComponents = firebaseData.SSD || firebaseData.Ssd || firebaseData.ssd || []
  console.log(`[v0] SSD 전체 개수: ${ssdComponents.length}`)

  if (ssdComponents.length > 0) {
    const text = (c: FirebaseComponentData) =>
      `${c.name} ${c.specs || ""} ${c.description || ""}`.toLowerCase()

    // 1순위: NVMe + 충분한 용량 (256GB 이상)
    const nvmeMatches = ssdComponents.filter((c) => {
      const t = text(c)
      const isNvme = t.includes("nvme") || t.includes("m.2") || t.includes("m2")
      const hasCapacity =
        t.includes("256gb") || t.includes("500gb") || t.includes("512gb") ||
        t.includes("1tb") || t.includes("2tb") || t.includes("4tb")
      return isNvme && hasCapacity
    })

    // 2순위: NVMe이기만 하면 됨 (용량 무관)
    const nvmeAny = ssdComponents.filter((c) => {
      const t = text(c)
      return t.includes("nvme") || t.includes("m.2") || t.includes("m2")
    })

    // 3순위: SSD이기만 하면 됨
    const pool =
      nvmeMatches.length > 0 ? nvmeMatches :
      nvmeAny.length > 0     ? nvmeAny :
                                ssdComponents

    pool.sort((a, b) => a.price - b.price)
    // 너무 저가(0원짜리 더미) 제외하고 가장 저렴한 것
    const validPool = pool.filter((c) => c.price > 0)
    result.ssd = validPool.length > 0 ? validPool[0] : pool[0]
    console.log(`[v0] ✅ SSD 매칭 성공: ${result.ssd?.name} (${result.ssd?.price?.toLocaleString()}원) [풀: ${pool.length}개]`)
  } else {
    console.log(`[v0] ❌ SSD 데이터 없음 (키 확인: ${Object.keys(firebaseData).join(", ")})`)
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
  
  // GPU 전력 계산 (RTX 5000 시리즈 포함)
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
  console.log(`[v0] 파워 계산: CPU ${cpuPower}W + GPU ${gpuPower}W + 기타 ${basePower}W = ${totalPower}W -> 권장 ${recommendedPower}W`)

  const powerComponents = firebaseData.Power || []
  const powerMatches = powerComponents.filter((comp) => {
    const wattage = Number.parseInt(comp.name.match(/(\d+)w/i)?.[1] || "0")
    return wattage >= recommendedPower && wattage <= recommendedPower + 250
  })

  if (powerMatches.length > 0) {
    powerMatches.sort((a, b) => a.price - b.price)
    result.power = powerMatches[0]
    console.log(`[v0] ✅ 파워 매칭 성공: ${result.power.name}`)
  } else {
    // 매칭 실패 시 권장 용량 이상 중 가장 저렴한 것
    const fallbackMatches = powerComponents.filter(comp => {
      const wattage = Number.parseInt(comp.name.match(/(\d+)w/i)?.[1] || "0")
      return wattage >= recommendedPower
    })
    if (fallbackMatches.length > 0) {
      fallbackMatches.sort((a, b) => a.price - b.price)
      result.power = fallbackMatches[0]
      console.log(`[v0] ✅ 파워 대체 매칭: ${result.power.name} (${recommendedPower}W 이상)`)
    } else if (powerComponents.length > 0) {
      powerComponents.sort((a, b) => b.price - a.price)
      result.power = powerComponents[0]
      console.log(`[v0] ⚠️ 파워 매칭 실패, 최고 용량 선택: ${result.power.name}`)
    }
  }

  // 7. 케이스 선택 (메인보드 폼팩터 + size 파라미터 반영)
  const caseComponents = firebaseData.Case || []
  if (caseComponents.length > 0) {
    // 메인보드 폼팩터 감지
    const mbText = result.mb ? `${result.mb.name} ${result.mb.specs || ""}`.toLowerCase() : ""
    const isMicroAtxMb = mbText.includes("matx") || mbText.includes("micro") || mbText.includes("m-atx") || mbText.includes("b650m") || mbText.includes("b760m")
    const isAtxMb = !isMicroAtxMb

    // size 파라미터 기반 필터 (미드타워, 미니타워 등)
    let sizeFiltered = caseComponents
    if (size === "mid-tower" || size === "미드타워") {
      const midTowerCases = caseComponents.filter(c => {
        const t = `${c.name} ${c.description || ""}`.toLowerCase()
        return t.includes("mid") || t.includes("미들") || t.includes("미드") || t.includes("atx") && !t.includes("micro") && !t.includes("matx") && !t.includes("mini")
      })
      if (midTowerCases.length > 0) sizeFiltered = midTowerCases
    } else if (size === "mini-tower" || size === "미니타워") {
      const miniCases = caseComponents.filter(c => {
        const t = `${c.name} ${c.description || ""}`.toLowerCase()
        return t.includes("mini") || t.includes("itx") || t.includes("matx") || t.includes("micro")
      })
      if (miniCases.length > 0) sizeFiltered = miniCases
    }

    // 메인보드 폼팩터와 케이스 호환 필터
    let compatibleCases = sizeFiltered
    if (isAtxMb) {
      // ATX 메인보드 -> ATX 지원 케이스만 (Micro-ATX 전용 제외)
      const atxCases = sizeFiltered.filter(c => {
        const t = `${c.name} ${c.description || ""}`.toLowerCase()
        const isMicroOnly = (t.includes("matx") || t.includes("micro")) && !t.includes("atx") 
        const isMiniOnly = t.includes("mini") && !t.includes("atx")
        return !isMicroOnly && !isMiniOnly
      })
      if (atxCases.length > 0) compatibleCases = atxCases
    }

    compatibleCases.sort((a, b) => a.price - b.price)
    result.case = compatibleCases[Math.floor(compatibleCases.length / 3)]
    console.log(`[v0] 케이스 매칭: size=${size}, MB폼팩터=${isAtxMb ? "ATX" : "Micro-ATX"} -> ${result.case?.name}`)
  }

  // 8. 쿨러 선택 (CPU 소켓 호환 필터 + TDP/등급 기반)
  const coolerComponents = firebaseData.Cooler || []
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
      // 소켓 정보가 아예 없는 쿨러는 범용으로 간주 (제외하지 않음)
      if (!hasSocketInfo) return true

      if (cpuSocket === "AM5") return text.includes("am5")
      if (cpuSocket === "AM4") return text.includes("am4")
      if (cpuSocket === "LGA1700") return text.includes("lga1700") || text.includes("1700")
      if (cpuSocket === "LGA1851") return text.includes("lga1851") || text.includes("1851")
      if (cpuSocket === "LGA1200") return text.includes("lga1200") || text.includes("1200")
      return true
    })

    // 소켓 호환 쿨러가 있으면 그 안에서 선택, 없으면 전체에서 선택(fallback)
    const pool = socketCompatibleCoolers.length > 0 ? socketCompatibleCoolers : coolerComponents
    pool.sort((a, b) => a.price - b.price)
    const coolerIndex = Math.min(Math.floor(pool.length * priceRatio), pool.length - 1)
    result.cooler = pool[coolerIndex]
    console.log(`[v0] ✅ 쿨러 매칭: ${coolerTier}, 소켓=${cpuSocket}, 호환쿨러=${socketCompatibleCoolers.length}개 -> ${result.cooler.name}`)
  }

  const componentKeys = Object.keys(result)
  console.log(`[v0] 프리셋 매칭 완료: 총 ${componentKeys.length}개 부품`)
  console.log(`[v0] ✅ 포함된 부품:`, componentKeys.join(', '))
  console.log(`[v0] ${result.mb ? '✅' : '❌'} MB 포함, ${result.ssd ? '✅' : '❌'} SSD 포함`)
  return result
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

  // 예산 상한 (priceRange별 총액 기준 - 추가 부품 포함)
  const budgetCeilings: Record<string, number> = {
    // 현재 키
    "mid-low":  1000000,
    "mid-a":    1500000,
    "mid-b":    2000000,
    "mid-c":    2500000,
    "mid-d":    3000000,
    "high":     99999999,
    // 구형 키 호환
    "budget-1": 1000000,
    "budget-2": 1500000,
    "budget-3": 2000000,
    "budget-4": 2500000,
    "budget-5": 3000000,
    "budget-6": 99999999,
    "low":      1000000,
    "mid":      2000000,
    "mid-high": 3000000,
    "premium":  99999999,
  }
  const budgetCeiling = budgetCeilings[budget] ?? 99999999
  console.log(`[v0] 예산 상한: ${budgetCeiling.toLocaleString()}원`)

  // 2. 각 프리셋을 실제 부품으로 매칭 시도
  for (const preset of matchingPresets) {
    const components = matchComponentsFromPreset(preset, firebaseData, size)

    if (components) {
      const hasCpu = components.cpu !== undefined
      const hasRam = components.memory !== undefined
      const componentCount = Object.keys(components).length

      if (hasCpu && hasRam && componentCount >= 3) {
        const totalPrice = Object.values(components).reduce((sum, c) => sum + (c?.price || 0), 0)
        console.log(`[v0] 프리셋 ${preset.id} 총 가격: ${totalPrice.toLocaleString()}원 / 상한: ${budgetCeiling.toLocaleString()}원`)

        if (totalPrice > budgetCeiling) {
          console.log(`[v0] 예산 ���과 (${totalPrice.toLocaleString()}원), 다음 프리셋 시도`)
          continue
        }

        const componentKeys = Object.keys(components)
        console.log(`[v0] 프리셋 ${preset.id} 매칭 성공! (${componentCount}개 부품, ${totalPrice.toLocaleString()}원)`)
        console.log(`[v0] 부품 목록:`, componentKeys.join(", "))
        console.log(`[v0] ${components.ssd ? 'SSD 포함: ' + components.ssd.name : 'SSD 없음'}`)
        console.log(`[v0] ${components.mb ? 'MB 포함: ' + components.mb.name : 'MB 없음'}`)
        return components
      } else {
        console.log(`[v0] 프리셋 ${preset.id} 필수 부품 부족 (CPU: ${hasCpu}, RAM: ${hasRam}, 총: ${componentCount}개)`)
      }
    }
  }

  console.log("[v0] 모든 프리셋 매칭 실패")
  return null
}
