import { readPsuRating, POWER_POLICY, calculateSystemPower, type PowerBuild } from "./system-power"
import { readRecommendationEvidence } from "./recommendation-spec-evidence"

/**
 * lib/ai-tool-functions.ts
 *
 * AI 함수 호출 실행 로직.
 *
 * 1단계 변경 사항:
 * - Firestore 카테고리 매핑 통합
 * - AI 도구 카테고리명 정규화
 *
 * 나머지 추천 알고리즘은 기존 동작 유지.
 */

import {
  fetchComponentsByCategoryWithEnhancedCache,
} from "./firebase-cache-enhanced"

import {
  isEligibleComponent,
} from "./component-normalization"
import { isAutoRecommendationCandidate } from "./step4-auto-recommendation-policy"

import {
  DB_CATEGORY_BY_SLOT,
  getDbCategoryId,
  normalizeBuildSlot,
} from "./component-categories"

import {
  findCpuBenchmark,
  findGpuBenchmark,
  ssdBenchmarks,
  memoryBenchmarks,
  getCpuSocket,
  findSsdBenchmark,
  findMemoryBenchmark,
} from "./benchmark-data"

import type {
  BuildCategory,
} from "./component-normalization"

// 기존 선택 상태. 5단계에서 요청별 상태로 교체 예정.
const selectedComponents: Record<
  string,
  {
    id: string
    name: string
    price: number
    reason: string
  }
> = {}

interface CompatibilityResult {
  compatible: boolean | null
  status?: "pass" | "fail" | "unverified"
  reason: string
  warnings?: string[]
}

interface BenchmarkResult {
  component_name: string
  benchmark_type: string
  results: any
  source: string
}

/**
 * 기존 방식대로 여러 카테고리에서 제품을 검색한다.
 *
 * 변경점:
 * DB_CATEGORY_BY_SLOT을 통해 실제 Firestore 경로를 사용한다.
 *
 * 향후에는 카테고리 + 정확한 문서 ID 조회로 교체한다.
 */
async function toolCatalogCategory(category:string){
 if(process.env.NODE_ENV==='development'&&process.env.COMPUTERZONE_SHARED_CATALOG==='true'){
  const {scopedProducts}=await import('./shared-product-request.server');return (await scopedProducts())[category]||[]
 }
 return fetchComponentsByCategoryWithEnhancedCache(category)
}
async function findComponentById(
  componentId: string,
): Promise<any | null> {
  for (
    const [key, categoryName]
    of Object.entries(DB_CATEGORY_BY_SLOT)
  ) {
    try {
      const components =
        await toolCatalogCategory(
          categoryName,
        )

      const found = components.find(
        (component: any) =>
          component.id === componentId ||
          component.name
            ?.toLowerCase()
            .includes(componentId.toLowerCase()),
      )

      if (found) {
        return {
          ...found,
          categoryKey: key,
        }
      }
    } catch {
      // 해당 카테고리 조회 실패 시 다음 카테고리 검색
    }
  }

  return null
}

/**
 * AI 도구 호출 라우터.
 * 기존 외부 인터페이스를 유지한다.
 */
export async function executeToolCall(
  toolName: string,
  args: any,
): Promise<any> {
  console.log(
    `[Tool Execution] ${toolName}`,
    args,
  )

  try {
    switch (toolName) {
      case "search_components":
        return await searchComponents(args)

      case "select_component":
        return await selectComponent(args)

      case "get_component_specs":
        return await getComponentSpecs(
          args.component_id,
        )

      case "check_compatibility":
        return await checkCompatibility(
          args.component_a_id,
          args.component_b_id,
        )

      case "get_benchmark_data":
        return await getBenchmarkData(
          args.component_id,
          args.benchmark_type,
        )

      case "calculate_total_power":
        return await calculateTotalPower(
          args.component_ids, args.graphics_mode,
        )

      case "get_price_trend":
        return await getPriceTrend(
          args.component_id,
        )

      case "find_alternative_components":
        return await findAlternatives(
          args.component_id,
          args.price_range_percent || 10,
        )

      default:
        throw new Error(
          `Unknown tool: ${toolName}`,
        )
    }
  } catch (error) {
    console.error(
      `[Tool Error] ${toolName}:`,
      error,
    )

    return {
      error: true,
      message:
        error instanceof Error
          ? error.message
          : "Unknown error",
      tool: toolName,
    }
  }
}

/**
 * AI용 부품 검색.
 *
 * 1단계 변경:
 * getDbCategoryId()로 Firestore 경로 통일.
 */
async function searchComponents(args: {
  category: string
  min_price?: number
  max_price?: number
  socket?: string
  purpose?: string
  limit?: number
}): Promise<any> {
  const {
    category,
    min_price = 0,
    max_price = 10000000,
    socket,
    purpose,
    limit = 5,
  } = args

  const buildCategory = normalizeBuildSlot(
    category,
  )

  const firebaseCategory = getDbCategoryId(
    category,
  )

  if (
    !buildCategory ||
    !firebaseCategory
  ) {
    return {
      error: true,
      message:
        `알 수 없는 카테고리: ${category}`,
    }
  }

  console.log(
    `[v0] 부품 검색: ${buildCategory}, ` +
    `가격: ${min_price}-${max_price}, ` +
    `소켓: ${socket || "N/A"}`,
  )

  try {
    const allComponents =
      await toolCatalogCategory(
        firebaseCategory,
      )

    console.log(
      `[v0] ${firebaseCategory} 전체 부품 수: ` +
      allComponents.length,
    )

    const eligibleComponents =
      allComponents.filter(
        (component) =>
          isEligibleComponent(
            buildCategory as BuildCategory,
            component,
          ) && isAutoRecommendationCandidate(component),
      )

    console.log(
      `[v0] ${buildCategory} 적격: ` +
      `${eligibleComponents.length}/${allComponents.length}`,
    )

    let filtered = eligibleComponents.filter(
      (component) =>
        component.price >= min_price &&
        component.price <= max_price,
    )

    console.log(
      `[v0] 가격 필터 후 ${filtered.length}개`,
    )

    // 기존 가격 범위 확장 방식 유지.
    // 5단계에서 하드 예산 정책과 분리한다.
    if (
      filtered.length < 3 &&
      eligibleComponents.length > 0
    ) {
      const expandedMin = Math.max(
        0,
        min_price * 0.5,
      )

      const expandedMax = max_price * 2

      console.log(
        `[v0] 가격 범위 확장: ` +
        `${expandedMin}~${expandedMax}`,
      )

      filtered = eligibleComponents.filter(
        (component) =>
          component.price >= expandedMin &&
          component.price <= expandedMax,
      )
    }

    // 기존 메인보드 소켓 필터 유지.
    if (
      buildCategory === "mb" &&
      socket
    ) {
      filtered = filtered.filter(
        (component) => {
          const name = (
            component.name || ""
          ).toLowerCase()

          const specs = (
            component.specs ||
            component.description ||
            ""
          ).toLowerCase()

          if (socket === "LGA1700") {
            return (
              name.includes("b760") ||
              name.includes("z790") ||
              name.includes("h770") ||
              specs.includes("lga1700")
            )
          }

          if (socket === "LGA1200") {
            return (
              name.includes("b560") ||
              name.includes("z590") ||
              name.includes("h510") ||
              specs.includes("lga1200")
            )
          }

          if (socket === "AM5") {
            return (
              name.includes("b650") ||
              name.includes("x670") ||
              name.includes("a620") ||
              specs.includes("am5")
            )
          }

          if (socket === "AM4") {
            return (
              name.includes("b550") ||
              name.includes("x570") ||
              name.includes("b450") ||
              specs.includes("am4")
            )
          }

          return true
        },
      )
    }

    const withBenchmarks = filtered.map(
      (component) => {
        let benchmarkScore = 0
        let benchmarkInfo: any = null

        if (buildCategory === "cpu") {
          const bench = findCpuBenchmark(
            component.name,
          )

          if (bench) {
            benchmarkScore = bench.cpuMark

            benchmarkInfo = {
              cpuMark: bench.cpuMark,
              value: bench.value,
            }
          }
        } else if (
          buildCategory === "vga"
        ) {
          const bench = findGpuBenchmark(
            component.name,
          )

          if (bench) {
            benchmarkScore = bench.g3dMark

            benchmarkInfo = {
              g3dMark: bench.g3dMark,
              value: bench.value,
            }
          }
        } else if (
          buildCategory === "ssd"
        ) {
          const bench = findSsdBenchmark(
            component.name,
          )

          if (bench) {
            benchmarkScore = bench.readSpeed

            benchmarkInfo = {
              readSpeed: bench.readSpeed,
              writeSpeed: bench.writeSpeed,
            }
          }
        } else if (
          buildCategory === "memory"
        ) {
          const bench = findMemoryBenchmark(
            component.name +
            " " +
            (component.specs || ""),
          )

          if (bench) {
            benchmarkScore =
              bench.transferSpeed

            benchmarkInfo = {
              transferSpeed:
                bench.transferSpeed,
            }
          }
        }

        return {
          ...component,
          benchmarkScore,
          benchmarkInfo,
          hasBenchmark:
            benchmarkScore > 0,
        }
      },
    )

    // 기존 정렬 로직 유지.
    withBenchmarks.sort(
      (a, b) => {
        let scoreA =
          a.hasBenchmark ? 50 : 0

        let scoreB =
          b.hasBenchmark ? 50 : 0

        if (
          buildCategory === "cpu" ||
          buildCategory === "vga"
        ) {
          scoreA += Math.min(
            a.benchmarkScore / 500,
            50,
          )

          scoreB += Math.min(
            b.benchmarkScore / 500,
            50,
          )
        }

        if (
          purpose === "gaming" &&
          buildCategory === "vga"
        ) {
          const nameA = (
            a.name || ""
          ).toLowerCase()

          const nameB = (
            b.name || ""
          ).toLowerCase()

          if (
            nameA.includes("rtx 4090")
          ) {
            scoreA += 30
          } else if (
            nameA.includes("rtx 4080")
          ) {
            scoreA += 25
          } else if (
            nameA.includes("rtx 4070")
          ) {
            scoreA += 20
          }

          if (
            nameB.includes("rtx 4090")
          ) {
            scoreB += 30
          } else if (
            nameB.includes("rtx 4080")
          ) {
            scoreB += 25
          } else if (
            nameB.includes("rtx 4070")
          ) {
            scoreB += 20
          }
        }

        return scoreB - scoreA
      },
    )

    const topComponents =
      withBenchmarks
        .slice(0, limit)
        .map((component) => ({
          id: component.id,
          name: component.name,
          price: component.price,
          specs:
            component.specs ||
            component.description ||
            "",
          recommendationEvidence: readRecommendationEvidence(buildCategory,component),
          benchmarkScore:
            component.benchmarkScore,
          benchmarkInfo:
            component.benchmarkInfo,
          hasBenchmark:
            component.hasBenchmark,
          socket:
            buildCategory === "cpu"
              ? getCpuSocket(
                  component.name,
                )
              : undefined,
        }))

    console.log(
      `[v0] ${firebaseCategory} ` +
      `${topComponents.length}개 반환`,
    )

    return {
      category: buildCategory,
      found: topComponents.length,
      components: topComponents,
      filter_applied: {
        min_price,
        max_price,
        socket,
        purpose,
      },
    }
  } catch (error) {
    console.error(
      `[v0] 부품 검색 실패: ${buildCategory}`,
      error,
    )

    return {
      error: true,
      message: `부품 검색 실패: ${error}`,
    }
  }
}

/**
 * AI 선택 결과 저장.
 * 저장 방식 자체는 5단계에서 개선한다.
 */
async function selectComponent(args: {
  category: string
  component_id: string
  component_name: string
  reason: string
}): Promise<any> {
  const {
    category,
    component_id,
    component_name,
    reason,
  } = args

  const buildCategory = normalizeBuildSlot(
    category,
  )

  if (!buildCategory) {
    return {
      error: true,
      message:
        `지원하지 않는 부품 카테고리: ${category}`,
    }
  }

  console.log(
    `[v0] 부품 선택: ${buildCategory} - ${component_name}`,
  )

  const component =
    await findComponentById(
      component_id,
    ) ||
    await findComponentById(
      component_name,
    )

  if (!component) {
    return {
      error: true,
      message:
        `부품을 찾을 수 없습니다: ${component_name}`,
    }
  }

  if (
    component.categoryKey !==
      buildCategory ||
    !isEligibleComponent(
      buildCategory as BuildCategory,
      component,
    ) ||
    !isAutoRecommendationCandidate(component)
  ) {
    return {
      error: true,
      message:
        `부품 유형 또는 자동 추천 적격성이 ${buildCategory} 슬롯과 일치하지 않음: ` +
        component.name,
    }
  }

  selectedComponents[buildCategory] = {
    id: component.id || component_id,
    name:
      component.name || component_name,
    price: component.price || 0,
    reason,
  }

  let benchmarkInfo: any = null

  if (buildCategory === "cpu") {
    const bench = findCpuBenchmark(
      component.name,
    )

    if (bench) {
      benchmarkInfo = {
        cpuMark: bench.cpuMark,
      }
    }
  } else if (
    buildCategory === "vga"
  ) {
    const bench = findGpuBenchmark(
      component.name,
    )

    if (bench) {
      benchmarkInfo = {
        g3dMark: bench.g3dMark,
      }
    }
  } else if (
    buildCategory === "ssd"
  ) {
    const bench = findSsdBenchmark(
      component.name,
    )

    if (bench) {
      benchmarkInfo = {
        readSpeed: bench.readSpeed,
      }
    }
  } else if (
    buildCategory === "memory"
  ) {
    const bench = findMemoryBenchmark(
      component.name,
    )

    if (bench) {
      benchmarkInfo = {
        transferSpeed:
          bench.transferSpeed,
      }
    }
  }

  return {
    success: true,
    selected: {
      category: buildCategory,
      id: component.id,
      name: component.name,
      price: component.price,
      reason,
      benchmarkInfo,
    },
    message:
      `${buildCategory} 선택 완료: ` +
      component.name,
  }
}

/**
 * 현재 선택 상태 반환.
 * 기존 API와의 호환성을 위해 유지한다.
 */
export function getSelectedComponents() {
  return selectedComponents
}

export function clearSelectedComponents() {
  for (
    const key in selectedComponents
  ) {
    delete selectedComponents[key]
  }
}

/**
 * 제품 세부 규격 조회.
 * 임의 평가점수는 5단계에서 제거한다.
 */
async function getComponentSpecs(
  componentId: string,
): Promise<any> {
  const component =
    await findComponentById(
      componentId,
    )

  if (component) {
    return {
      id: component.id,
      name: component.name,
      category: component.category,
      price: component.price,
      specs:
        component.specs ||
        "스펙 정보 없음",
      recommendationEvidence: readRecommendationEvidence(component.categoryKey,component),
      performance_rating:
        component.performance_rating || 75,
      value_rating:
        component.value_rating || 75,
    }
  }

  return {
    error: true,
    message:
      "부품을 찾을 수 없습니다",
  }
}

/**
 * 기존 쌍별 호환성 검사.
 *
 * DB 카테고리 이름을 내부 슬롯명으로 변환한다.
 * 전체 견적의 물리 호환성 검사는
 * server-build-verifier를 우선한다.
 */
async function checkCompatibility(
  componentAId: string,
  componentBId: string,
): Promise<CompatibilityResult> {
  const compA =
    await findComponentById(
      componentAId,
    )

  const compB =
    await findComponentById(
      componentBId,
    )

  if (!compA || !compB) {
    return {
      compatible: false,
      reason:
        "부품 정보를 찾을 수 없습니다",
    }
  }

  const categoryA = normalizeBuildSlot(
    compA.categoryKey ||
    compA.category ||
    "",
  )

  const categoryB = normalizeBuildSlot(
    compB.categoryKey ||
    compB.category ||
    "",
  )

  if (
    (categoryA === "cpu" &&
      categoryB === "mb") ||
    (categoryA === "mb" &&
      categoryB === "cpu")
  ) {
    const cpu =
      categoryA === "cpu"
        ? compA
        : compB

    const mb =
      categoryA === "cpu"
        ? compB
        : compA

    const cpuSocket =
      extractSocket(
        (cpu.name || "") +
        " " +
        (cpu.specs || ""),
      )

    const mbSocket =
      extractSocket(
        (mb.name || "") +
        " " +
        (mb.specs || ""),
      )

    if (
      cpuSocket &&
      mbSocket &&
      cpuSocket !== mbSocket
    ) {
      return {
        compatible: false,
        reason:
          `소켓 불일치: ` +
          `CPU(${cpuSocket}) vs ` +
          `메인보드(${mbSocket})`,
      }
    }
  }

  if (categoryA === "power" || categoryB === "power") {
    // A pair cannot establish whole-system power. Only an explicit manufacturer floor can reject.
    const psu = categoryA === "power" ? compA : compB
    const other = categoryA === "power" ? compB : compA
    const otherSlot = categoryA === "power" ? categoryB : categoryA
    const rated = readPsuRating(psu).value
    const recommended = otherSlot === 'vga' ? readRecommendationEvidence('vga',other).evidence.gpuRecommendedPsuW.value : null
    if (rated !== null && typeof recommended === 'number' && rated < recommended) return {compatible:false,status:"fail",reason:`GPU 제조사 권장 PSU ${recommended}W 미달: ${rated}W`}
    return {compatible:null,status:'unverified',reason:'두 부품만으로 시스템 전체 전력 호환성을 확인할 수 없습니다. calculate_total_power 및 최종 검증 필요',warnings:['미확인: 확정적인 비호환 판정이 아님']}
  }

  return {
    compatible: true,
    reason: "호환 가능",
  }
}

function extractSocket(
  text: string,
): string | null {
  const socketPatterns = [
    /AM5/i,
    /AM4/i,
    /LGA\s*1700/i,
    /LGA\s*1200/i,
    /LGA\s*1151/i,
    /LGA\s*2066/i,
    /TR4/i,
    /sTRX4/i,
  ]

  for (
    const pattern of socketPatterns
  ) {
    const match = text.match(
      pattern,
    )

    if (match) {
      return match[0]
        .toUpperCase()
        .replace(/\s+/g, "")
    }
  }

  return null
}

/**
 * 벤치마크 검색.
 * 현재 추정치 경로는 후속 단계에서 제거한다.
 */
async function getBenchmarkData(
  componentId: string,
  benchmarkType: string,
): Promise<BenchmarkResult> {
  const component =
    await findComponentById(
      componentId,
    )

  if (component) {
    const categoryKey =
      component.categoryKey ||
      normalizeBuildSlot(
        component.category || "",
      )

    const componentName =
      component.name || componentId

    let benchmark: any = null

    if (categoryKey === "cpu") {
      const cpuBench =
        findCpuBenchmark(
          componentName,
        )

      if (cpuBench) {
        benchmark = {
          cpuMark:
            cpuBench.cpuMark,
          value:
            cpuBench.value,
          priceUSD:
            cpuBench.priceUSD,
        }
      }
    } else if (
      categoryKey === "vga"
    ) {
      const gpuBench =
        findGpuBenchmark(
          componentName,
        )

      if (gpuBench) {
        benchmark = {
          g3dMark:
            gpuBench.g3dMark,
          value:
            gpuBench.value,
          priceUSD:
            gpuBench.priceUSD,
        }
      }
    } else if (
      categoryKey === "ssd"
    ) {
      const normalizedName =
        componentName.toLowerCase()

      for (
        const [key, value]
        of Object.entries(
          ssdBenchmarks,
        )
      ) {
        if (
          normalizedName.includes(key) ||
          key.includes(normalizedName)
        ) {
          benchmark = value
          break
        }
      }
    } else if (
      categoryKey === "memory"
    ) {
      const normalizedName =
        componentName.toLowerCase()

      for (
        const [key, value]
        of Object.entries(
          memoryBenchmarks,
        )
      ) {
        if (
          normalizedName.includes(key)
        ) {
          benchmark = value
          break
        }
      }
    }

    if (benchmark) {
      return {
        component_name:
          componentName,
        benchmark_type:
          benchmarkType,
        results: benchmark,
        source: "database",
      }
    }

    // 추정 성능 생성은 5단계에서 제거 예정.
    return {
      component_name:
        componentName,
      benchmark_type:
        benchmarkType,
      results:
        generateEstimatedBenchmark(
          component,
          benchmarkType,
        ),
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

/**
 * 기존 전력 추정 도구.
 */
async function calculateTotalPower(componentIds: string[], graphicsMode?: string) {
  const parts: PowerBuild = {}
  if (graphicsMode!==undefined && !['discrete','integrated','unknown'].includes(graphicsMode)) return {error:true,message:'그래픽 구성 입력 오류'}
  if (!Array.isArray(componentIds) || !componentIds.length || componentIds.length>8 || new Set(componentIds).size!==componentIds.length) return {error:true,message:'서로 다른 실제 부품 ID 최대 8개 필요'}
  for (const id of componentIds) {
    const comp = await findComponentById(id)
    const slot = comp && normalizeBuildSlot(comp.categoryKey || comp.category || '')
    if (!comp || !slot || parts[slot]) return {error:true,message:'DB 상품 누락 또는 동일 슬롯 중복',id}
    parts[slot]=comp
  }
  // In a partial tool call, absent VGA does not prove an integrated build.
  if(parts.vga&&graphicsMode==='integrated') return {error:true,message:'외장 GPU와 내장 그래픽 전용 구성 충돌'}
  const estimate=calculateSystemPower(parts,{graphicsMode:parts.vga?'discrete':graphicsMode==='integrated'?'integrated':'unknown'})
  return {total_watts:estimate.totalPower,recommended_psu_wattage:estimate.recommendedPsu,breakdown:[{category:'cpu',...estimate.cpu},{category:'vga',...estimate.gpu},{category:'others',watts:estimate.otherPower,source:estimate.otherComplete?'DB':'allowance'}],safety_margin:`${POWER_POLICY.margin*100}% 추정 여유`,estimate}
}

/**
 * 기존 가격 추이 도구.
 * 실제 가격 이력 연동은 아직 구현되지 않았다.
 */
async function getPriceTrend(
  componentId: string,
): Promise<any> {
  const component =
    await findComponentById(
      componentId,
    )

  return {
    component_id: componentId,
    component_name:
      component?.name || "Unknown",
    current_price:
      component?.price || null,
    trend: "stable",
    price_history: [],
    note: "가격 추이 데이터 수집 중",
  }
}

/**
 * 기존 대체 부품 도구.
 * 실제 대체 후보 검색은 아직 구현되지 않았다.
 */
async function findAlternatives(
  componentId: string,
  priceRangePercent: number,
): Promise<any> {
  const component =
    await findComponentById(
      componentId,
    )

  if (component) {
    return {
      original_component: {
        id: component.id,
        name: component.name,
        price: component.price,
      },
      alternatives: [],
      note:
        "대체 부품 추천 기능 개발 중",
    }
  }

  return {
    alternatives: [],
    error:
      "부품을 찾을 수 없습니다",
  }
}

/**
 * 기존 성능 추정 함수.
 *
 * 현재 추천 엔진과의 호환성 때문에 보존.
 * 실측값이 아니므로 5단계에서 제거한다.
 */
function generateEstimatedBenchmark(
  component: any,
  benchmarkType: string,
): any {
  const performanceRating =
    component.performance_rating || 70

  if (
    benchmarkType.includes(
      "gaming",
    )
  ) {
    const baseFps =
      performanceRating * 1.5

    return {
      average_fps:
        Math.round(baseFps),
      min_fps:
        Math.round(
          baseFps * 0.8,
        ),
      max_fps:
        Math.round(
          baseFps * 1.2,
        ),
      note:
        "성능 점수 기반 추정치",
    }
  }

  if (
    benchmarkType === "productivity" ||
    benchmarkType === "rendering"
  ) {
    return {
      score:
        Math.round(
          performanceRating * 100,
        ),
      relative_performance:
        performanceRating >= 85
          ? "높음"
          : performanceRating >= 70
            ? "중간"
            : "낮음",
      note:
        "성능 점수 기반 추정치",
    }
  }

  return {
    score: performanceRating,
    note:
      "벤치마크 데이터 수집 필요",
  }
}
