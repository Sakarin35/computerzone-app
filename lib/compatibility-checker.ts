import { powerForBuild, describeCoolingBasis } from "./system-power"
import type { FirebaseComponentData } from "@/lib/fetch-components"
import { findCpuBenchmark, findGpuBenchmark, getCpuSocket } from "@/lib/benchmark-data-updated"

export interface CompatibilityIssue {
  level: "critical" | "warning" | "info"
  category: string
  title: string
  description: string
  affected: string[]
}

export interface CompatibilityResult {
  isCompatible: boolean
  score?: number  // 레거시 필드: 새 추천 UI/검증 API에서는 사용하지 않음
  issues: CompatibilityIssue[]
  warnings: CompatibilityIssue[]
  info: CompatibilityIssue[]
}

export type PerformancePriority = "cpu" | "gpu" | "memory" | "storage" | null

/**
 * 종합 호환성 체크 함수
 * - CPU-메인보드 소켓 호환성
 * - 메인보드-RAM DDR 타입 호환성
 * - 메인보드-케이스 폼팩터 호환성
 * - CPU-GPU 병목 현상 체크
 * - 파워 용량 체크
 * - 쿨러-CPU 소켓 호환성
 * - M.2 SSD PCIe 세대 vs 메인보드 지원 세대
 * - GPU 길이 vs 케이스 최대 GPU 장착 길이
 */
export function checkFullCompatibility(
  components: Record<string, FirebaseComponentData>,
  performance?: PerformancePriority
): CompatibilityResult {
  const issues: CompatibilityIssue[] = []
  const warnings: CompatibilityIssue[] = []
  const info: CompatibilityIssue[] = []

  // 1. CPU-메인보드 소켓 호환성 (치명적)
  if (components.cpu && components.mb) {
    const cpuSocket = getCpuSocket(components.cpu.name)
    const mbText = `${components.mb.name} ${components.mb.specs || ""} ${components.mb.description || ""}`.toLowerCase()
    
    let socketMatched = false
    
    if (cpuSocket === "LGA1700") {
      socketMatched = mbText.includes("lga1700") || mbText.includes("1700") || mbText.includes("b760") || mbText.includes("z790") || mbText.includes("h770")
    } else if (cpuSocket === "LGA1200") {
      socketMatched = mbText.includes("lga1200") || mbText.includes("1200") || mbText.includes("b560") || mbText.includes("z590") || mbText.includes("h510")
    } else if (cpuSocket === "LGA1151") {
      socketMatched = mbText.includes("lga1151") || mbText.includes("1151") || mbText.includes("b360") || mbText.includes("z390") || mbText.includes("h310")
    } else if (cpuSocket === "AM5") {
      socketMatched = mbText.includes("am5") || mbText.includes("b650") || mbText.includes("x670") || mbText.includes("a620")
    } else if (cpuSocket === "AM4") {
      socketMatched = mbText.includes("am4") || mbText.includes("b550") || mbText.includes("x570") || mbText.includes("b450")
    }
    
    
    if (!socketMatched) {
      issues.push({
        level: "critical",
        category: "소켓 불일치",
        title: "CPU와 메인보드 소켓이 호환되지 않습니다",
        description: `CPU는 ${cpuSocket} 소켓이지만, 선택한 메인보드는 이를 지원하지 않습니다. CPU가 물리적으로 장착되지 않습니다.`,
        affected: [components.cpu.name, components.mb.name]
      })
    }
  }

  // 2. 메인보드-RAM DDR 타입 호환성 (치명적)
  if (components.mb && components.memory) {
    const mbText = `${components.mb.name} ${components.mb.specs || ""} ${components.mb.description || ""}`.toLowerCase()
    const memText = `${components.memory.name} ${components.memory.specs || ""} ${components.memory.description || ""}`.toLowerCase()
    
    const mbSupportsDDR4 = mbText.includes("ddr4")
    const mbSupportsDDR5 = mbText.includes("ddr5")
    const ramIsDDR4 = memText.includes("ddr4")
    const ramIsDDR5 = memText.includes("ddr5")
    
    
    if ((mbSupportsDDR4 && !mbSupportsDDR5 && ramIsDDR5) || (mbSupportsDDR5 && !mbSupportsDDR4 && ramIsDDR4)) {
      issues.push({
        level: "critical",
        category: "메모리 불일치",
        title: "메인보드와 RAM DDR 타입이 호환되지 않습니다",
        description: mbSupportsDDR4 
          ? "메인보드는 DDR4 전용인데 DDR5 RAM을 선택했습니다. 홈 위치가 달라 장착이 불가능합니다."
          : "메인보드는 DDR5 전용인데 DDR4 RAM을 선택했습니다. 홈 위치가 달라 장착이 불가능합니다.",
        affected: [components.mb.name, components.memory.name]
      })
    }
  }

  // 3. 메인보드-케이스 폼팩터 호환성 (치명적)
  if (components.mb && components.case) {
    const mbText = `${components.mb.name} ${components.mb.specs || ""} ${components.mb.description || ""}`.toLowerCase()
    const caseText = `${components.case.name} ${components.case.specs || ""} ${components.case.description || ""}`.toLowerCase()
    
    // MB 폼팩터 감지 (ATX 키워드 + 칩셋 이름 보완)
    const mbIsMatx = mbText.includes("m-atx") || mbText.includes("micro atx") || mbText.includes("matx")
      || mbText.includes("b650m") || mbText.includes("b760m") || mbText.includes("b550m") || mbText.includes("a520m")
    const mbIsItx = mbText.includes("mini-itx") || mbText.includes("mini itx")
    const mbIsEatx = mbText.includes("e-atx") || mbText.includes("eatx")
    const mbIsAtx = !mbIsMatx && !mbIsItx && !mbIsEatx && mbText.includes("atx")
    const mbFormFactor = mbIsEatx ? "E-ATX" : mbIsMatx ? "M-ATX" : mbIsItx ? "Mini-ITX" : mbIsAtx ? "ATX" : "Unknown"

    // 케이스 폼팩터 지원 감지
    const caseSupportsEATX = caseText.includes("e-atx") || caseText.includes("eatx")
    const isMidTower = caseText.includes("mid") || caseText.includes("미들") || caseText.includes("미드") || caseText.includes("tower")
    const hasMicroAtx = caseText.includes("matx") || caseText.includes("m-atx") || caseText.includes("micro atx")
    const hasPureAtx = caseText.replace(/m-?atx|micro\s*atx|matx/g, "").includes("atx")
    const caseSupportsATX = hasPureAtx || isMidTower || caseSupportsEATX
    const caseSupportsMATX = hasMicroAtx || caseSupportsATX
    const caseSupportsITX = caseText.includes("mini-itx") || caseText.includes("mini itx") || caseText.includes("mitx") || caseSupportsMATX

    // 케이스 폼팩터 판별 가능 여부 (불가시 오탐 방지를 위해 체크 생략)
    const caseFormFactorKnown = hasPureAtx || isMidTower || hasMicroAtx || caseSupportsEATX || caseSupportsITX

    let formFactorMatched = true
    if (mbFormFactor === "Unknown" || !caseFormFactorKnown) {
      // 폼팩터 판별 불가 시 오류 생략
      formFactorMatched = true
    } else if (mbFormFactor === "E-ATX" && !caseSupportsEATX) {
      formFactorMatched = false
    } else if (mbFormFactor === "ATX" && !(caseSupportsATX || caseSupportsEATX)) {
      formFactorMatched = false
    } else if (mbFormFactor === "M-ATX" && !(caseSupportsMATX || caseSupportsATX || caseSupportsEATX)) {
      formFactorMatched = false
    }
    
    if (!formFactorMatched) {
      issues.push({
        level: "critical",
        category: "케이스 크기 불일치",
        title: "메인보드가 케이스에 들어가지 않습니다",
        description: `선택한 케이스는 ${mbFormFactor} 메인보드를 지원하지 않습니다. 케이스 크기가 작아서 메인보드가 물리적으로 장착되지 않습니다.`,
        affected: [components.mb.name, components.case.name]
      })
    }
  }

  // 4. CPU-GPU 병목 현상 체크 (경고)
  if (components.cpu && components.vga) {
    const cpuBench = findCpuBenchmark(components.cpu.name)
    const gpuBench = findGpuBenchmark(components.vga.name)
    
    if (cpuBench && gpuBench) {
      const cpuScore = cpuBench.cpuMark
      const gpuScore = gpuBench.g3dMark
      
      // CPU 점수를 GPU 점수와 비교 가능한 스케일로 변환 (경험적 공식)
      const cpuNormalized = cpuScore * 0.8  // 대략적인 비율 조정
      const imbalanceRatio = cpuNormalized / gpuScore
      
      
      if (imbalanceRatio < 0.4) {
        warnings.push({
          level: "warning",
          category: "CPU 병목",
          title: "CPU 성능이 GPU에 비해 부족합니다",
          description: `${components.vga.name}의 성능을 ${components.cpu.name}이 충분히 끌어내지 못할 수 있습니다. 그래픽카드가 제 성능을 발휘하지 못할 가능성이 있습니다.`,
          affected: [components.cpu.name, components.vga.name]
        })
      } else if (imbalanceRatio > 2.5) {
        warnings.push({
          level: "warning",
          category: "GPU 병목",
          title: "GPU 성능이 CPU에 비해 부족합니다",
          description: `${components.cpu.name}의 성능에 비해 ${components.vga.name}이 저사양입니다. CPU의 잠재력을 충분히 활용하지 못할 수 있습니다.`,
          affected: [components.cpu.name, components.vga.name]
        })
      }
    }
  }

  // 5. Common reference estimate; never certify maximum system power here.
  if (components.power && (components.cpu || components.vga)) {
    const estimate = powerForBuild(components)
    if (estimate.selectionStatus === 'below-policy') {
      warnings.push({level:'warning',category:'파워 부족',title:'파워 선정 기준 미달',description:estimate.calculation,affected:[components.power.name]})
    } else {
      info.push({level:'info',category:'전력 참고',title:'시스템 전력 추정',description:estimate.calculation,affected:[components.power.name]})
    }
  }

  // 6. 쿨러 소켓 호환성 체크 (치명적) + TDP 과다 체크 (정보)
  if (components.cpu && components.cooler) {
    const cpuSocket = getCpuSocket(components.cpu.name)
    const coolerText = `${components.cooler.name} ${components.cooler.specs || ""} ${components.cooler.description || ""}`.toLowerCase()

    // 쿨러가 지원하는 소켓 목록 판별
    const coolerSupportsAM5 = coolerText.includes("am5")
    const coolerSupportsAM4 = coolerText.includes("am4")
    const coolerSupportsLGA1700 = coolerText.includes("lga1700") || coolerText.includes("1700")
    const coolerSupportsLGA1851 = coolerText.includes("lga1851") || coolerText.includes("1851")
    const coolerSupportsLGA1200 = coolerText.includes("lga1200") || coolerText.includes("1200")
    // 소켓 정보가 전혀 없으면 체크 생략 (오탐 방지)
    const coolerSocketInfoKnown = coolerSupportsAM5 || coolerSupportsAM4 || coolerSupportsLGA1700 || coolerSupportsLGA1851 || coolerSupportsLGA1200

    if (coolerSocketInfoKnown) {
      let socketCompatible = false
      if (cpuSocket === "AM5") socketCompatible = coolerSupportsAM5
      else if (cpuSocket === "AM4") socketCompatible = coolerSupportsAM4
      else if (cpuSocket === "LGA1700") socketCompatible = coolerSupportsLGA1700
      else if (cpuSocket === "LGA1851") socketCompatible = coolerSupportsLGA1851
      else if (cpuSocket === "LGA1200") socketCompatible = coolerSupportsLGA1200
      else socketCompatible = true  // 알 수 없는 소켓은 체크 생략

      if (!socketCompatible) {
        issues.push({
          level: "critical",
          category: "쿨러 소켓 불일치",
          title: "CPU 쿨러가 CPU 소켓을 지원하지 않습니다",
          description: `${components.cpu.name}은 ${cpuSocket} 소켓이지만, ${components.cooler.name}은 ${cpuSocket} 소켓을 지원하지 않습니다. 쿨러를 장착할 수 없습니다.`,
          affected: [components.cpu.name, components.cooler.name]
        })
      }
    }

    // TDP 과다 정보
    const cpuName = components.cpu.name.toLowerCase()
    const isHighEndCPU = cpuName.includes("i9") || cpuName.includes("9950") || cpuName.includes("9900") || cpuName.includes("14900") || cpuName.includes("13900")
    const isHighEndCooler = coolerText.includes("360") || coolerText.includes("420") || coolerText.includes("plus") || coolerText.includes("elite")
    if (isHighEndCooler && !isHighEndCPU) {
      info.push({
        level: "info",
        category: "쿨러 과다",
        title: "CPU 대비 쿨러가 고사양입니다",
        description: `선택한 CPU는 중급 모델인데 최상급 쿨러를 선택하셨습니다. 기능상 문제는 없으나 비용 효율이 낮을 수 있습니다.`,
        affected: [components.cpu.name, components.cooler.name]
      })
    }
  }

  // 7. M.2 SSD PCIe 세대 vs 메인보드 지원 체크 (정보)
  if (components.ssd && components.mb) {
    const ssdText = `${components.ssd.name} ${components.ssd.specs || ""} ${components.ssd.description || ""}`.toLowerCase()
    const mbText = `${components.mb.name} ${components.mb.specs || ""} ${components.mb.description || ""}`.toLowerCase()

    const ssdIsPcie5 = ssdText.includes("pcie 5") || ssdText.includes("pcie5") || ssdText.includes("gen 5") || ssdText.includes("gen5")
    const ssdIsPcie4 = ssdText.includes("pcie 4") || ssdText.includes("pcie4") || ssdText.includes("gen 4") || ssdText.includes("gen4")
    const ssdIsNvme = ssdText.includes("nvme") || ssdText.includes("m.2")

    const mbSupportsPcie5 = mbText.includes("pcie 5") || mbText.includes("pcie5") || mbText.includes("gen 5") || mbText.includes("gen5")
    const mbSupportsPcie4 = mbText.includes("pcie 4") || mbText.includes("pcie4") || mbText.includes("gen 4") || mbText.includes("gen4")
      || mbText.includes("b650") || mbText.includes("x670") || mbText.includes("a620")  // AM5 보드는 기본 PCIe 4.0 M.2
      || mbText.includes("b760") || mbText.includes("z790") || mbText.includes("h770")  // 12-14세대 인텔도 PCIe 4.0 M.2

    // PCIe 5.0 SSD인데 메인보드가 PCIe 5.0 미지원 시 → 정보 (동작은 하나 성능 제한)
    if (ssdIsNvme && ssdIsPcie5 && !mbSupportsPcie5) {
      info.push({
        level: "info",
        category: "M.2 PCIe 세대 불일치",
        title: "SSD가 메인보드보다 높은 PCIe 세대입니다",
        description: `${components.ssd.name}은 PCIe 5.0 지원 SSD이지만, ${components.mb.name}은 PCIe 5.0 M.2 슬롯을 지원하지 않을 수 있습니다. 장착은 가능하나 PCIe 4.0 속도로 동작해 SSD 최대 성능을 발휘하지 못합니다.`,
        affected: [components.ssd.name, components.mb.name]
      })
    }
    // PCIe 4.0 SSD인데 메인보드 PCIe 4.0 미확인 시 → 정보
    else if (ssdIsNvme && ssdIsPcie4 && !mbSupportsPcie4 && !mbSupportsPcie5) {
      info.push({
        level: "info",
        category: "M.2 PCIe 세대 확인 필요",
        title: "메인보드의 M.2 PCIe 4.0 지원을 확인하세요",
        description: `${components.ssd.name}은 PCIe 4.0 SSD입니다. 선택한 메인보드의 M.2 슬롯이 PCIe 4.0을 지원하는지 제조사 스펙을 확인하세요. PCIe 3.0만 지원하면 읽기 속도가 약 절반으로 줄어듭니다.`,
        affected: [components.ssd.name, components.mb.name]
      })
    }
  }

  // 8. GPU 길이 vs 케이스 최대 GPU 장착 길이 체크 (경고)
  if (components.vga && components.case) {
    const vgaText = `${components.vga.name} ${components.vga.specs || ""} ${components.vga.description || ""}`.toLowerCase()
    const caseText = `${components.case.name} ${components.case.specs || ""} ${components.case.description || ""}`.toLowerCase()

    // GPU 길이 추정 (이름 기반)
    let gpuLength = 0
    const gpuLengthMatch = vgaText.match(/(\d{3})\s*mm/)
    if (gpuLengthMatch) {
      gpuLength = Number.parseInt(gpuLengthMatch[1])
    } else {
      // 모델명으로 대략 추정
      if (vgaText.includes("4090") || vgaText.includes("5090") || vgaText.includes("4080") || vgaText.includes("5080")) {
        gpuLength = 340
      } else if (vgaText.includes("4070") || vgaText.includes("5070") || vgaText.includes("3090") || vgaText.includes("3080")) {
        gpuLength = 320
      } else if (vgaText.includes("4060") || vgaText.includes("5060") || vgaText.includes("3070") || vgaText.includes("3060")) {
        gpuLength = 285
      }
    }

    // 케이스 최대 GPU 장착 길이 추정
    let caseMaxGpuLength = 0
    const caseGpuMatch = caseText.match(/gpu[^\d]*(\d{3})\s*mm/) || caseText.match(/그래픽카드[^\d]*(\d{3})\s*mm/) || caseText.match(/vga[^\d]*(\d{3})\s*mm/)
    if (caseGpuMatch) {
      caseMaxGpuLength = Number.parseInt(caseGpuMatch[1])
    } else if (caseText.includes("itx") || caseText.includes("mini")) {
      caseMaxGpuLength = 280  // 미니 ITX 케이스 기본값
    } else if (caseText.includes("mid") || caseText.includes("미들") || caseText.includes("미드") || caseText.includes("tower")) {
      caseMaxGpuLength = 380  // 미드타워 기본값
    }

    if (gpuLength > 0 && caseMaxGpuLength > 0 && gpuLength > caseMaxGpuLength) {
      warnings.push({
        level: "warning",
        category: "GPU 길이 초과",
        title: "GPU가 케이스에 들어가지 않을 수 있습니다",
        description: `선택한 GPU는 약 ${gpuLength}mm이지만, 케이스의 최대 GPU 장착 길이는 ${caseMaxGpuLength}mm로 추정됩니다. 구매 전 케이스 제조사 스펙에서 최대 그래픽카드 길이를 반드시 확인하세요.`,
        affected: [components.vga.name, components.case.name]
      })
    } else if (gpuLength > 330 && caseText.includes("itx")) {
      warnings.push({
        level: "warning",
        category: "GPU 길이 초과 가능성",
        title: "ITX 케이스에 대형 GPU 장착 시 확인 필요",
        description: `ITX 케이스는 일반적으로 최대 GPU 길이가 제한됩니다. 선택한 GPU(${gpuLength > 0 ? gpuLength + "mm 추정" : "대형 모델"})가 케이스에 맞는지 제조사 스펙을 반드시 확인하세요.`,
        affected: [components.vga.name, components.case.name]
      })
    }
  }

  // 종합 점수 계산
  let score = 100
  score -= issues.length * 40  // 치명적 문제당 -40점
  score -= warnings.length * 15  // 경고당 -15점
  score -= info.length * 5  // 정보당 -5점
  score = Math.max(0, Math.min(100, score))

  return {
    isCompatible: issues.length === 0,  // 치명적 문제가 없으면 호환 가능
    score,
    issues,
    warnings,
    info
  }
}

// Legacy UI adapters now use one common policy.
export function calculatePowerRequirement(components: Record<string, FirebaseComponentData>) { return powerForBuild(components) }
export function generateCoolerRecommendation(components: Record<string, FirebaseComponentData>) { return describeCoolingBasis(components.cpu) }
