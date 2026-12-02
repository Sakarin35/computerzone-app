// AI 함수 실행 로직

import { fetchComponentsByCategoryWithEnhancedCache } from "./firebase-cache-enhanced"
import { isEligibleComponent, type BuildCategory } from "./component-normalization"
import { 
  findCpuBenchmark, 
  findGpuBenchmark, 
  ssdBenchmarks, 
  memoryBenchmarks,
  getCpuSocket,
  findSsdBenchmark,
  findMemoryBenchmark
} from "./benchmark-data"

// AI가 선택한 부품을 저장하는 임시 저장소
const selectedComponents: Record<string, { id: string; name: string; price: number; reason: string }> = {}

interface CompatibilityResult {
  compatible: boolean
  reason: string
  warnings?: string[]
}

interface BenchmarkResult {
  component_name: string
  benchmark_type: string
  results: any
  source: string
}

interface PowerCalculation {
  total_watts: number
  recommended_psu_wattage: number
  breakdown: { category: string; watts: number }[]
  safety_margin: string
}

// 카테고리에서 부품 검색하는 헬퍼 함수
async function findComponentById(componentId: string): Promise<any | null> {
  const categoryMap: Record<string, string> = {
    cpu: "CPU",
    vga: "VGA", 
    memory: "메모리",
    ssd: "SSD",
    mb: "메인보드",
    power: "파워",
    case: "케이스",
    cooler: "쿨러",
  }

  for (const [key, categoryName] of Object.entries(categoryMap)) {
    try {
      const components = await fetchComponentsByCategoryWithEnhancedCache(categoryName)
      const found = components.find(
        (c: any) => c.id === componentId || c.name?.toLowerCase().includes(componentId.toLowerCase())
      )
      if (found) {
        return { ...found, categoryKey: key }
      }
    } catch (e) {
      // 카테고리 검색 실패시 다음으로
    }
  }
  return null
}

export async function executeToolCall(toolName: string, args: any): Promise<any> {
  console.log(`[Tool Execution] ${toolName}`, args)

  try {
    switch (toolName) {
      case "search_components":
        return await searchComponents(args)

      case "select_component":
        return await selectComponent(args)

      case "get_component_specs":
        return await getComponentSpecs(args.component_id)

      case "check_compatibility":
        return await checkCompatibility(args.component_a_id, args.component_b_id)

      case "get_benchmark_data":
        return await getBenchmarkData(args.component_id, args.benchmark_type)

      case "calculate_total_power":
        return await calculateTotalPower(args.component_ids)

      case "get_price_trend":
        return await getPriceTrend(args.component_id)

      case "find_alternative_components":
        return await findAlternatives(args.component_id, args.price_range_percent || 10)

      default:
        throw new Error(`Unknown tool: ${toolName}`)
    }
  } catch (error) {
    console.error(`[Tool Error] ${toolName}:`, error)
    return {
      error: true,
      message: error instanceof Error ? error.message : "Unknown error",
      tool: toolName,
    }
  }
}

// 부품 검색 함수 (AI가 호출)
async function searchComponents(args: {
  category: string
  min_price?: number
  max_price?: number
  socket?: string
  purpose?: string
  limit?: number
}): Promise<any> {
  const { category, min_price = 0, max_price = 10000000, socket, purpose, limit = 5 } = args

  console.log(`[v0] 부품 검색: ${category}, 가격: ${min_price}-${max_price}, 소켓: ${socket || "N/A"}`)

  const categoryMap: Record<string, string> = {
    cpu: "CPU",
    vga: "VGA",
    memory: "메모리",
    ssd: "SSD",
    mb: "메인보드",
    power: "파워",
    case: "케이스",
    cooler: "쿨러",
  }

  const firebaseCategory = categoryMap[category.toLowerCase()]
  if (!firebaseCategory) {
    return { error: true, message: `알 수 없는 카테고리: ${category}` }
  }

  try {
    const allComponents = await fetchComponentsByCategoryWithEnhancedCache(firebaseCategory)
    console.log(`[v0] ${firebaseCategory} 전체 부품 수: ${allComponents.length}`)

    // AI가 후보를 받기 전에 유형을 확인한다. 가격 확장에서도 동일한 풀 사용.
    const eligibleComponents=allComponents.filter(c=>isEligibleComponent(category.toLowerCase() as BuildCategory,c))
    console.log(`[v0] ${category} 실제 부품 적격: ${eligibleComponents.length}/${allComponents.length}`)
    // 가격 필터링
    let filtered = eligibleComponents.filter(
      (c: any) => c.price >= min_price && c.price <= max_price
    )
    console.log(`[v0] ${firebaseCategory} 가격 필터 후: ${filtered.length}개 (${min_price}~${max_price}원)`)

    // 가격 필터 결과가 너무 적으면 범위를 확장
    if (filtered.length < 3 && eligibleComponents.length > 0) {
      console.log(`[v0] ⚠️ 가격 필터 결과가 적음, 범위 2배 확장`)
      const expandedMin = Math.max(0, min_price * 0.5)
      const expandedMax = max_price * 2
      filtered = eligibleComponents.filter(
        (c: any) => c.price >= expandedMin && c.price <= expandedMax
      )
      console.log(`[v0] 확장된 가격 범위 (${expandedMin}~${expandedMax}원): ${filtered.length}개`)
    }

    // 메인보드 소켓 필터링
    if (category === "mb" && socket) {
      filtered = filtered.filter((c: any) => {
        const name = (c.name || "").toLowerCase()
        const specs = (c.specs || c.description || "").toLowerCase()
        
        if (socket === "LGA1700") {
          return name.includes("b760") || name.includes("z790") || name.includes("h770") || specs.includes("lga1700")
        } else if (socket === "LGA1200") {
          return name.includes("b560") || name.includes("z590") || name.includes("h510") || specs.includes("lga1200")
        } else if (socket === "AM5") {
          return name.includes("b650") || name.includes("x670") || name.includes("a620") || specs.includes("am5")
        } else if (socket === "AM4") {
          return name.includes("b550") || name.includes("x570") || name.includes("b450") || specs.includes("am4")
        }
        return true
      })
    }

    // 벤치마크 점수 추가 및 정렬
    const withBenchmarks = filtered.map((c: any) => {
      let benchmarkScore = 0
      let benchmarkInfo = null

      if (category === "cpu") {
        const bench = findCpuBenchmark(c.name)
        if (bench) {
          benchmarkScore = bench.cpuMark
          benchmarkInfo = { cpuMark: bench.cpuMark, value: bench.value }
        }
      } else if (category === "vga") {
        const bench = findGpuBenchmark(c.name)
        if (bench) {
          benchmarkScore = bench.g3dMark
          benchmarkInfo = { g3dMark: bench.g3dMark, value: bench.value }
        }
      } else if (category === "ssd") {
        const bench = findSsdBenchmark(c.name)
        if (bench) {
          benchmarkScore = bench.readSpeed
          benchmarkInfo = { readSpeed: bench.readSpeed, writeSpeed: bench.writeSpeed }
        }
      } else if (category === "memory") {
        const bench = findMemoryBenchmark(c.name + " " + (c.specs || ""))
        if (bench) {
          benchmarkScore = bench.transferSpeed
          benchmarkInfo = { transferSpeed: bench.transferSpeed }
        }
      }

      return {
        ...c,
        benchmarkScore,
        benchmarkInfo,
        hasBenchmark: benchmarkScore > 0
      }
    })

    // 정렬: 벤치마크 있는 부품 우선, 용도별 최적화
    withBenchmarks.sort((a: any, b: any) => {
      // 벤치마크 데이터 존재 여부 (50점)
      let scoreA = a.hasBenchmark ? 50 : 0
      let scoreB = b.hasBenchmark ? 50 : 0

      // 벤치마크 점수 반영
      if (category === "cpu" || category === "vga") {
        scoreA += Math.min(a.benchmarkScore / 500, 50)
        scoreB += Math.min(b.benchmarkScore / 500, 50)
      }

      // 용도별 추가 점수
      if (purpose === "gaming" && category === "vga") {
        const nameA = (a.name || "").toLowerCase()
        const nameB = (b.name || "").toLowerCase()
        if (nameA.includes("rtx 4090")) scoreA += 30
        else if (nameA.includes("rtx 4080")) scoreA += 25
        else if (nameA.includes("rtx 4070")) scoreA += 20
        if (nameB.includes("rtx 4090")) scoreB += 30
        else if (nameB.includes("rtx 4080")) scoreB += 25
        else if (nameB.includes("rtx 4070")) scoreB += 20
      }

      return scoreB - scoreA
    })

    console.log(`[v0] ${firebaseCategory} 정렬 완료, 상위 ${limit}개 반환`)

    // 상위 N개 반환
    const topComponents = withBenchmarks.slice(0, limit).map((c: any) => ({
      id: c.id,
      name: c.name,
      price: c.price,
      specs: c.specs || c.description || "",
      benchmarkScore: c.benchmarkScore,
      benchmarkInfo: c.benchmarkInfo,
      hasBenchmark: c.hasBenchmark,
      socket: category === "cpu" ? getCpuSocket(c.name) : undefined
    }))

    console.log(`[v0] 검색 결과: ${category} ${topComponents.length}개 발견`)

    return {
      category,
      found: topComponents.length,
      components: topComponents,
      filter_applied: { min_price, max_price, socket, purpose }
    }
  } catch (error) {
    console.log(`[v0] 검색 실패: ${category} - ${error}`)
    return { error: true, message: `부품 검색 실패: ${error}` }
  }
}

// 부품 선택 함수 (AI가 호출)
async function selectComponent(args: {
  category: string
  component_id: string
  component_name: string
  reason: string
}): Promise<any> {
  const { category, component_id, component_name, reason } = args

  console.log(`[v0] 부품 선택 시도: ${category} - ${component_name}`)

  // 부품 정보 조회
  const component = await findComponentById(component_id) || await findComponentById(component_name)
  
  if (!component) {
    console.log(`[v0] 부품을 찾을 수 없음: ${component_name}`)
    return { error: true, message: `부품을 찾을 수 없습니다: ${component_name}` }
  }

  if (component.categoryKey !== category || !isEligibleComponent(category as BuildCategory,component)) {
    return {error:true,message:`부품 유형이 ${category} 슬롯과 일치하지 않아 선택할 수 없습니다: ${component.name}`}
  }
  // 선택 저장
  selectedComponents[category] = {
    id: component.id || component_id,
    name: component.name || component_name,
    price: component.price || 0,
    reason
  }

  console.log(`[v0] 부품 선택 완료: ${category} - ${component.name} (${component.price}원)`)

  // 벤치마크 정보 추가
  let benchmarkInfo = null
  if (category === "cpu") {
    const bench = findCpuBenchmark(component.name)
    if (bench) benchmarkInfo = { cpuMark: bench.cpuMark }
  } else if (category === "vga") {
    const bench = findGpuBenchmark(component.name)
    if (bench) benchmarkInfo = { g3dMark: bench.g3dMark }
  } else if (category === "ssd") {
    const bench = findSsdBenchmark(component.name)
    if (bench) benchmarkInfo = { readSpeed: bench.readSpeed }
  } else if (category === "memory") {
    const bench = findMemoryBenchmark(component.name)
    if (bench) benchmarkInfo = { transferSpeed: bench.transferSpeed }
  }

  return {
    success: true,
    selected: {
      category,
      id: component.id,
      name: component.name,
      price: component.price,
      reason,
      benchmarkInfo
    },
    message: `${category} 선택 완료: ${component.name}`
  }
}

// 선택된 부품 목록 반환
export function getSelectedComponents() {
  return selectedComponents
}

// 선택 초기화
export function clearSelectedComponents() {
  for (const key in selectedComponents) {
    delete selectedComponents[key]
  }
}

async function getComponentSpecs(componentId: string): Promise<any> {
  const component = await findComponentById(componentId)
  
  if (component) {
    return {
      id: component.id,
      name: component.name,
      category: component.category,
      price: component.price,
      specs: component.specs || "스펙 정보 없음",
      performance_rating: component.performance_rating || 75,
      value_rating: component.value_rating || 75,
    }
  }

  return { error: true, message: "부품을 찾을 수 없습니다" }
}

async function checkCompatibility(componentAId: string, componentBId: string): Promise<CompatibilityResult> {
  const compA = await findComponentById(componentAId)
  const compB = await findComponentById(componentBId)

  if (!compA || !compB) {
    return {
      compatible: false,
      reason: "부품 정보를 찾을 수 없습니다",
    }
  }

  const categoryA = compA.category?.toLowerCase() || compA.categoryKey
  const categoryB = compB.category?.toLowerCase() || compB.categoryKey

  // CPU + 메인보드 호환성
  if (
    (categoryA === "cpu" && categoryB === "메인보드") ||
    (categoryA === "메인보드" && categoryB === "cpu") ||
    (categoryA === "cpu" && categoryB === "mb") ||
    (categoryA === "mb" && categoryB === "cpu")
  ) {
    const cpu = categoryA.includes("cpu") ? compA : compB
    const mb = categoryA.includes("cpu") ? compB : compA

    const cpuSocket = extractSocket((cpu.name || "") + " " + (cpu.specs || ""))
    const mbSocket = extractSocket((mb.name || "") + " " + (mb.specs || ""))

    if (cpuSocket && mbSocket && cpuSocket !== mbSocket) {
      return {
        compatible: false,
        reason: `소켓 불일치: CPU(${cpuSocket}) vs 메인보드(${mbSocket})`,
      }
    }
  }

  // 파워 서플라이 용량 체크
  if (categoryA === "파워" || categoryA === "power" || categoryB === "파워" || categoryB === "power") {
    const psu = (categoryA === "파워" || categoryA === "power") ? compA : compB
    const other = (categoryA === "파워" || categoryA === "power") ? compB : compA

    const psuWattage = Number.parseInt((psu.name || "").match(/(\d+)W/i)?.[1] || "0")
    const estimatedPower = estimateComponentPower(other)

    if (psuWattage > 0 && estimatedPower > psuWattage * 0.8) {
      return {
        compatible: false,
        reason: `파워 부족: 예상 소비 전력(${estimatedPower}W) vs 파워 용량(${psuWattage}W)`,
        warnings: ["파워 용량을 최소 20% 여유있게 선택하는 것을 권장합니다"],
      }
    }
  }

  return {
    compatible: true,
    reason: "호환 가능",
  }
}

function extractSocket(text: string): string | null {
  const socketPatterns = [/AM5/i, /AM4/i, /LGA\s*1700/i, /LGA\s*1200/i, /LGA\s*1151/i, /LGA\s*2066/i, /TR4/i, /sTRX4/i]

  for (const pattern of socketPatterns) {
    const match = text.match(pattern)
    if (match) {
      return match[0].toUpperCase().replace(/\s+/g, "")
    }
  }

  return null
}

async function getBenchmarkData(componentId: string, benchmarkType: string): Promise<BenchmarkResult> {
  const component = await findComponentById(componentId)

  if (component) {
    const categoryKey = component.categoryKey || component.category?.toLowerCase()
    const componentName = component.name || componentId
    
    // 카테고리별 벤치마크 검색
    let benchmark = null
    
    if (categoryKey === "cpu" || categoryKey === "CPU") {
      const cpuBench = findCpuBenchmark(componentName)
      if (cpuBench) {
        benchmark = {
          cpuMark: cpuBench.cpuMark,
          value: cpuBench.value,
          priceUSD: cpuBench.priceUSD
        }
      }
    } else if (categoryKey === "vga" || categoryKey === "VGA" || categoryKey === "gpu") {
      const gpuBench = findGpuBenchmark(componentName)
      if (gpuBench) {
        benchmark = {
          g3dMark: gpuBench.g3dMark,
          value: gpuBench.value,
          priceUSD: gpuBench.priceUSD
        }
      }
    } else if (categoryKey === "ssd" || categoryKey === "SSD" || categoryKey === "storage") {
      const normalizedName = componentName.toLowerCase()
      for (const [key, value] of Object.entries(ssdBenchmarks)) {
        if (normalizedName.includes(key) || key.includes(normalizedName)) {
          benchmark = value
          break
        }
      }
    } else if (categoryKey === "memory" || categoryKey === "메모리" || categoryKey === "ram") {
      const normalizedName = componentName.toLowerCase()
      for (const [key, value] of Object.entries(memoryBenchmarks)) {
        if (normalizedName.includes(key)) {
          benchmark = value
          break
        }
      }
    }

    if (benchmark) {
      return {
        component_name: componentName,
        benchmark_type: benchmarkType,
        results: benchmark,
        source: "database",
      }
    }

    // 벤치마크 데이터가 없으면 추정치 생성
    return {
      component_name: componentName,
      benchmark_type: benchmarkType,
      results: generateEstimatedBenchmark(component, benchmarkType),
      source: "estimated",
    }
  }

  return {
    component_name: "Unknown",
    benchmark_type: benchmarkType,
    results: null,
    source: "error",
  }
}

async function calculateTotalPower(componentIds: string[]): Promise<PowerCalculation> {
  const breakdown: { category: string; watts: number }[] = []
  let totalWatts = 0

  for (const componentId of componentIds) {
    const comp = await findComponentById(componentId)
    if (comp) {
      const watts = estimateComponentPower(comp)
      breakdown.push({
        category: comp.category || comp.categoryKey,
        watts: watts,
      })
      totalWatts += watts
    }
  }

  const recommendedWattage = Math.ceil((totalWatts * 1.3) / 50) * 50

  return {
    total_watts: totalWatts,
    recommended_psu_wattage: recommendedWattage,
    breakdown: breakdown,
    safety_margin: "30% 여유분 포함",
  }
}

async function getPriceTrend(componentId: string): Promise<any> {
  const component = await findComponentById(componentId)
  
  return {
    component_id: componentId,
    component_name: component?.name || "Unknown",
    current_price: component?.price || null,
    trend: "stable",
    price_history: [],
    note: "가격 추이 데이터 수집 중",
  }
}

async function findAlternatives(componentId: string, priceRangePercent: number): Promise<any> {
  const component = await findComponentById(componentId)

  if (component) {
    return {
      original_component: {
        id: component.id,
        name: component.name,
        price: component.price,
      },
      alternatives: [],
      note: "대체 부품 추천 기능 개발 중",
    }
  }

  return { alternatives: [], error: "부품을 찾을 수 없습니다" }
}

function estimateComponentPower(component: any): number {
  const text = ((component.name || "") + " " + (component.specs || "")).toLowerCase()

  // TDP 또는 전력 정보 추출
  const tdpMatch = text.match(/(\d+)\s*w(?:att)?/i)
  if (tdpMatch) {
    return Number.parseInt(tdpMatch[1])
  }

  // 카테고리별 기본 추정치
  const categoryKey = component.categoryKey || component.category?.toLowerCase() || ""
  const defaultPower: Record<string, number> = {
    cpu: 150,
    vga: 250,
    메모리: 10,
    memory: 10,
    ssd: 5,
    메인보드: 50,
    mb: 50,
    쿨러: 10,
    cooler: 10,
    케이스: 0,
    case: 0,
    파워: 0,
    power: 0,
  }

  return defaultPower[categoryKey] || 50
}

// 벤치마크 추정치 생성
function generateEstimatedBenchmark(component: any, benchmarkType: string): any {
  const performanceRating = component.performance_rating || 70

  if (benchmarkType.includes("gaming")) {
    const baseFps = performanceRating * 1.5
    return {
      average_fps: Math.round(baseFps),
      min_fps: Math.round(baseFps * 0.8),
      max_fps: Math.round(baseFps * 1.2),
      note: "성능 점수 기반 추정치",
    }
  }

  if (benchmarkType === "productivity" || benchmarkType === "rendering") {
    return {
      score: Math.round(performanceRating * 100),
      relative_performance: performanceRating >= 85 ? "높음" : performanceRating >= 70 ? "중간" : "낮음",
      note: "성능 점수 기반 추정치",
    }
  }

  return {
    score: performanceRating,
    note: "벤치마크 데이터 수집 필요",
  }
}
