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
  firebaseData: Record<string, FirebaseComponentData[]>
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

  const mbComponents = firebaseData.M_B || []
  const mbMatches = mbComponents.filter((comp) => {
    const text = `${comp.name} ${comp.specs || ""}`.toLowerCase()
    return text.includes(cpuSocket.toLowerCase())
  })

  if (mbMatches.length > 0) {
    // 가격 중간 정도의 메인보드 선택
    mbMatches.sort((a, b) => a.price - b.price)
    const midIndex = Math.floor(mbMatches.length / 2)
    result.mb = mbMatches[midIndex]
    console.log(`[v0] 메인보드 매칭: ${cpuSocket} -> ${result.mb.name}`)
  } else {
    console.log(`[v0] 메인보드 매칭 실패: ${cpuSocket}`)
    return null
  }

  // 5. SSD 선택 (500GB 이상, NVMe 우선)
  const ssdComponents = firebaseData.Ssd || []
  const ssdMatches = ssdComponents.filter((comp) => {
    const text = comp.name.toLowerCase()
    const hasCapacity = text.includes("500gb") || text.includes("1tb") || text.includes("2tb")
    const isNvme = text.includes("nvme") || text.includes("m.2")
    return hasCapacity && isNvme
  })

  if (ssdMatches.length > 0) {
    ssdMatches.sort((a, b) => a.price - b.price)
    result.ssd = ssdMatches[0]
    console.log(`[v0] SSD 매칭: ${result.ssd.name}`)
  } else if (ssdComponents.length > 0) {
    result.ssd = ssdComponents[0]
  }

  // 6. 파워 선택 (예상 소비 전력 기준)
  let estimatedWattage = 150 // 기본 (CPU, 메인보드, 기타)
  if (result.vga) {
    const gpuBench = findGpuBenchmark(result.vga.name)
    estimatedWattage += gpuBench ? 200 : 150 // GPU 전력
  }
  const recommendedPower = Math.ceil(estimatedWattage * 1.3 / 50) * 50 // 30% 여유, 50W 단위

  const powerComponents = firebaseData.Power || []
  const powerMatches = powerComponents.filter((comp) => {
    const wattage = Number.parseInt(comp.name.match(/(\d+)w/i)?.[1] || "0")
    return wattage >= recommendedPower && wattage <= recommendedPower + 200
  })

  if (powerMatches.length > 0) {
    powerMatches.sort((a, b) => a.price - b.price)
    result.power = powerMatches[0]
    console.log(`[v0] 파워 매칭: ${estimatedWattage}W 예상 -> ${result.power.name}`)
  } else if (powerComponents.length > 0) {
    result.power = powerComponents[0]
  }

  // 7. 케이스 선택 (메인보드 폼팩터 호환)
  const caseComponents = firebaseData.Case || []
  if (caseComponents.length > 0) {
    caseComponents.sort((a, b) => a.price - b.price)
    result.case = caseComponents[Math.floor(caseComponents.length / 3)] // 중저가
    console.log(`[v0] 케이스 매칭: ${result.case.name}`)
  }

  // 8. 쿨러 선택
  const coolerComponents = firebaseData.Cooler || []
  if (coolerComponents.length > 0) {
    const cpuTier = result.cpu.name.toLowerCase()
    let coolerIndex = 0

    // CPU 등급에 따라 쿨러 선택
    if (cpuTier.includes("i9") || cpuTier.includes("ryzen 9") || cpuTier.includes("9900") || cpuTier.includes("9800")) {
      coolerIndex = Math.floor(coolerComponents.length * 0.7) // 상급 쿨러
    } else if (cpuTier.includes("i7") || cpuTier.includes("ryzen 7")) {
      coolerIndex = Math.floor(coolerComponents.length * 0.5) // 중급 쿨러
    } else {
      coolerIndex = Math.floor(coolerComponents.length * 0.3) // 보급형 쿨러
    }

    coolerComponents.sort((a, b) => a.price - b.price)
    result.cooler = coolerComponents[Math.min(coolerIndex, coolerComponents.length - 1)]
    console.log(`[v0] 쿨러 매칭: ${result.cooler.name}`)
  }

  console.log(`[v0] 프리셋 매칭 완료: 총 ${Object.keys(result).length}개 부품`)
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

  // 2. 각 프리셋을 실제 부품으로 매칭 시도
  for (const preset of matchingPresets) {
    const components = matchComponentsFromPreset(preset, firebaseData)

    if (components && Object.keys(components).length >= 6) {
      // 최소 6개 부품 (CPU, MB, RAM, SSD, Power, Case)
      console.log(`[v0] 프리셋 ${preset.id} 매칭 성공!`)
      return components
    }
  }

  console.log("[v0] 모든 프리셋 매칭 실패")
  return null
}
