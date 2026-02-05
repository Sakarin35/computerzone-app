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
  score: number  // 0-100점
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
    
    console.log(`[v0] CPU 소켓: ${cpuSocket}, 메인보드: ${components.mb.name}, 매칭: ${socketMatched}`)
    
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
    
    console.log(`[v0] 메인보드 DDR4:${mbSupportsDDR4}, DDR5:${mbSupportsDDR5} / RAM DDR4:${ramIsDDR4}, DDR5:${ramIsDDR5}`)
    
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
    
    const mbFormFactor = mbText.includes("e-atx") || mbText.includes("eatx") ? "E-ATX"
      : mbText.includes("m-atx") || mbText.includes("micro atx") || mbText.includes("matx") ? "M-ATX"
      : mbText.includes("mini-itx") || mbText.includes("mini itx") ? "Mini-ITX"
      : mbText.includes("atx") ? "ATX"
      : "Unknown"
    
    const caseSupportsATX = caseText.includes("atx") && !caseText.includes("m-atx") && !caseText.includes("micro")
    const caseSupportsEATX = caseText.includes("e-atx") || caseText.includes("eatx")
    const caseSupportsMATX = caseText.includes("m-atx") || caseText.includes("micro atx") || caseText.includes("matx")
    const caseSupportsITX = caseText.includes("mini-itx") || caseText.includes("mini itx") || caseText.includes("mitx")
    
    console.log(`[v0] 메인보드 폼팩터: ${mbFormFactor}, 케이스 지원: ATX=${caseSupportsATX}, E-ATX=${caseSupportsEATX}, M-ATX=${caseSupportsMATX}, ITX=${caseSupportsITX}`)
    
    let formFactorMatched = true
    if (mbFormFactor === "E-ATX" && !caseSupportsEATX) {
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
      
      console.log(`[v0] 병목 체크 - CPU:${cpuScore}(${cpuNormalized}) vs GPU:${gpuScore}, 비율:${imbalanceRatio.toFixed(2)}`)
      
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

  // 5. 파워 용량 체크 (경고)
  if (components.power && (components.cpu || components.vga)) {
    const powerText = `${components.power.name} ${components.power.description || ""}`.toLowerCase()
    const powerMatch = powerText.match(/(\d+)w/)
    
    if (powerMatch) {
      const powerWattage = Number.parseInt(powerMatch[1])
      
      // 간단한 전력 소비 추정
      let estimatedPower = 200  // 기본 시스템 + 메인보드 + RAM + SSD
      
      if (components.cpu) {
        const cpuBench = findCpuBenchmark(components.cpu.name)
        const cpuName = components.cpu.name.toLowerCase()
        if (cpuName.includes("i9") || cpuName.includes("9950") || cpuName.includes("9900")) {
          estimatedPower += 150
        } else if (cpuName.includes("i7") || cpuName.includes("7900") || cpuName.includes("7950")) {
          estimatedPower += 120
        } else if (cpuName.includes("i5") || cpuName.includes("7700") || cpuName.includes("7800")) {
          estimatedPower += 90
        } else {
          estimatedPower += 65
        }
      }
      
      if (components.vga) {
        const vgaName = components.vga.name.toLowerCase()
        if (vgaName.includes("5090") || vgaName.includes("4090")) {
          estimatedPower += 450
        } else if (vgaName.includes("5080") || vgaName.includes("4080")) {
          estimatedPower += 350
        } else if (vgaName.includes("5070") || vgaName.includes("4070")) {
          estimatedPower += 250
        } else if (vgaName.includes("4060") || vgaName.includes("3060")) {
          estimatedPower += 170
        } else {
          estimatedPower += 150
        }
      }
      
      const recommendedPower = Math.ceil(estimatedPower * 1.3 / 50) * 50  // 30% 여유 + 50W 단위
      
      console.log(`[v0] 전력 체크 - 파워:${powerWattage}W, 예상소비:${estimatedPower}W, 권장:${recommendedPower}W`)
      
      if (powerWattage < estimatedPower) {
        warnings.push({
          level: "warning",
          category: "파워 부족",
          title: "파워 용량이 부족할 수 있습니다",
          description: `시스템 예상 소비 전력은 약 ${estimatedPower}W이지만, 선택한 파워는 ${powerWattage}W입니다. 최소 ${recommendedPower}W 이상을 권장합니다.`,
          affected: [components.power.name]
        })
      } else if (powerWattage > recommendedPower * 2) {
        info.push({
          level: "info",
          category: "파워 과다",
          title: "파워 용량이 시스템 대비 과도합니다",
          description: `시스템 예상 소비 전력은 ${estimatedPower}W이고 권장 용량은 ${recommendedPower}W인데, ${powerWattage}W 파워를 선택하셨습니다. 기능상 문제는 없으나 비용 효율이 낮을 수 있습니다.`,
          affected: [components.power.name]
        })
      }
    }
  }

  // 6. 쿨러 체크 (정보)
  if (components.cpu && components.cooler) {
    const cpuName = components.cpu.name.toLowerCase()
    const coolerText = `${components.cooler.name} ${components.cooler.description || ""}`.toLowerCase()
    
    const isHighEndCPU = cpuName.includes("i9") || cpuName.includes("9950") || cpuName.includes("9900") || cpuName.includes("14900") || cpuName.includes("13900")
    const isWaterCooler = coolerText.includes("수랭") || coolerText.includes("aio") || coolerText.includes("liquid") || coolerText.includes("kraken") || coolerText.includes("h150")
    const isHighEndCooler = coolerText.includes("360") || coolerText.includes("420") || coolerText.includes("plus") || coolerText.includes("elite")
    
    if (isHighEndCooler && !isHighEndCPU) {
      info.push({
        level: "info",
        category: "쿨러 과다",
        title: "CPU 대비 쿨러가 고사양입니다",
        description: `선택한 CPU는 중급 모델인데, 최상급 쿨러를 선택하셨습니다. 기능상 문제는 없으나 비용 효율이 낮을 수 있습니다.`,
        affected: [components.cpu.name, components.cooler.name]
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
    isCompatible: issues.length === 0,
    score,
    issues,
    warnings,
    info
  }
}
