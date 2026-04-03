export interface ExpertPreset {
  id: string
  price: number
  cpu: string
  ram: string
  gpu: string
  purpose: "gaming" | "office" | "creative" | "streaming"
  priceRange: "mid-low" | "mid-a" | "mid-b" | "mid-c" | "mid-d" | "high"
}

export const expertPresets: ExpertPreset[] = [
  // ─────────────────────────────────────────────
  // 50-100만원 (mid-low)
  // ─────────────────────────────────────────────
  // office
  { id: "PC_i51912",  price: 623000,  cpu: "i5-12400",        ram: "8GB",  gpu: "내장그래픽",     purpose: "office",    priceRange: "mid-low" },
  { id: "PC_i51654",  price: 684000,  cpu: "i5-12400",        ram: "8GB",  gpu: "내장그래픽",     purpose: "office",    priceRange: "mid-low" },
  { id: "PC_i51612",  price: 809000,  cpu: "i5-12400",        ram: "8GB",  gpu: "내장그래픽",     purpose: "office",    priceRange: "mid-low" },
  { id: "PC_i51599",  price: 828000,  cpu: "울트라 5 225",    ram: "8GB",  gpu: "내장그래픽",     purpose: "office",    priceRange: "mid-low" },
  { id: "PC_R7810",   price: 849000,  cpu: "라이젠7 7745",    ram: "8GB",  gpu: "내장그래픽",     purpose: "office",    priceRange: "mid-low" },
  { id: "PC_R7812",   price: 876000,  cpu: "라이젠7 7745",    ram: "8GB",  gpu: "내장그래픽",     purpose: "office",    priceRange: "mid-low" },
  // gaming
  { id: "PC_R51894",  price: 881000,  cpu: "라이젠5 5600",    ram: "8GB",  gpu: "RTX 3050",       purpose: "gaming",    priceRange: "mid-low" },
  { id: "PC_R51893",  price: 885000,  cpu: "라이젠5 5600",    ram: "8GB",  gpu: "GTX 1660 SUPER", purpose: "gaming",    priceRange: "mid-low" },
  { id: "PC_R51892",  price: 890000,  cpu: "라이젠5 5600",    ram: "8GB",  gpu: "RX 6600",        purpose: "gaming",    priceRange: "mid-low" },
  { id: "PC_i51624",  price: 953000,  cpu: "울트라 5 225",    ram: "16GB", gpu: "내장그래픽",     purpose: "office",    priceRange: "mid-low" },
  { id: "PC_R51931",  price: 960000,  cpu: "라이젠5 5600",    ram: "8GB",  gpu: "RX 6600",        purpose: "gaming",    priceRange: "mid-low" },
  // creative (mid-low)
  { id: "PC_CR_ml1",  price: 870000,  cpu: "i5-12400",        ram: "16GB", gpu: "내장그래픽",     purpose: "creative",  priceRange: "mid-low" },
  { id: "PC_CR_ml2",  price: 950000,  cpu: "라이젠5 5600",    ram: "16GB", gpu: "RTX 3050",       purpose: "creative",  priceRange: "mid-low" },
  // streaming (mid-low)
  { id: "PC_ST_ml1",  price: 890000,  cpu: "라이젠5 5600",    ram: "16GB", gpu: "RTX 3050",       purpose: "streaming", priceRange: "mid-low" },
  { id: "PC_ST_ml2",  price: 960000,  cpu: "i5-12400",        ram: "16GB", gpu: "RTX 3050",       purpose: "streaming", priceRange: "mid-low" },

  // ─────────────────────────────────────────────
  // 100-150만원 (mid-a)
  // ─────────────────────────────────────────────
  // gaming
  { id: "PC_i51617",  price: 1013000, cpu: "i5-14400F",       ram: "16GB", gpu: "RTX 3050",       purpose: "gaming",    priceRange: "mid-a" },
  { id: "PC_R51891",  price: 1142000, cpu: "라이젠5 7400F",   ram: "8GB",  gpu: "RX 7600",        purpose: "gaming",    priceRange: "mid-a" },
  { id: "PC_i51657",  price: 1164000, cpu: "i5-14400F",       ram: "16GB", gpu: "RTX 3050",       purpose: "gaming",    priceRange: "mid-a" },
  { id: "PC_j51640",  price: 1246000, cpu: "i5-14400F",       ram: "16GB", gpu: "RTX 3050",       purpose: "gaming",    priceRange: "mid-a" },
  { id: "PC_R51859",  price: 1252000, cpu: "라이젠5 7645",    ram: "8GB",  gpu: "RTX 5060",       purpose: "gaming",    priceRange: "mid-a" },
  { id: "PC_i51627",  price: 1302000, cpu: "i5-14400F",       ram: "16GB", gpu: "RTX 3050",       purpose: "gaming",    priceRange: "mid-a" },
  { id: "PC_i51655",  price: 1324000, cpu: "i5-14400F",       ram: "16GB", gpu: "RTX 5060",       purpose: "gaming",    priceRange: "mid-a" },
  { id: "PC_R51939",  price: 1383000, cpu: "라이젠5 7645",    ram: "8GB",  gpu: "RTX 5060",       purpose: "gaming",    priceRange: "mid-a" },
  { id: "PC_i51656",  price: 1392000, cpu: "i5-14400F",       ram: "16GB", gpu: "RTX 5060",       purpose: "gaming",    priceRange: "mid-a" },
  { id: "PC_R51941",  price: 1400000, cpu: "라이젠5 7645",    ram: "16GB", gpu: "RX 9060",        purpose: "gaming",    priceRange: "mid-a" },
  { id: "PC_R51847",  price: 1444000, cpu: "라이젠5 7645",    ram: "16GB", gpu: "RX 9060",        purpose: "gaming",    priceRange: "mid-a" },
  { id: "PC_R51845",  price: 1475000, cpu: "라이젠5 7645",    ram: "16GB", gpu: "RX 9060",        purpose: "gaming",    priceRange: "mid-a" },
  // office (mid-a) — 신규
  { id: "PC_OF_ma1",  price: 1020000, cpu: "i5-14400",        ram: "16GB", gpu: "내장그래픽",     purpose: "office",    priceRange: "mid-a" },
  { id: "PC_OF_ma2",  price: 1150000, cpu: "울트라 5 225",    ram: "16GB", gpu: "내장그래픽",     purpose: "office",    priceRange: "mid-a" },
  { id: "PC_OF_ma3",  price: 1380000, cpu: "울트라 7 265",    ram: "16GB", gpu: "내장그래픽",     purpose: "office",    priceRange: "mid-a" },
  // creative (mid-a) — 신규
  { id: "PC_CR_ma1",  price: 1050000, cpu: "i5-14400F",       ram: "32GB", gpu: "RTX 3050",       purpose: "creative",  priceRange: "mid-a" },
  { id: "PC_CR_ma2",  price: 1250000, cpu: "라이젠5 7400F",   ram: "32GB", gpu: "RTX 5060",       purpose: "creative",  priceRange: "mid-a" },
  { id: "PC_CR_ma3",  price: 1450000, cpu: "라이젠5 7645",    ram: "32GB", gpu: "RTX 5060",       purpose: "creative",  priceRange: "mid-a" },
  // streaming (mid-a) — 신규
  { id: "PC_ST_ma1",  price: 1080000, cpu: "i5-14400F",       ram: "16GB", gpu: "RTX 3050",       purpose: "streaming", priceRange: "mid-a" },
  { id: "PC_ST_ma2",  price: 1280000, cpu: "라이젠5 7400F",   ram: "16GB", gpu: "RTX 5060",       purpose: "streaming", priceRange: "mid-a" },
  { id: "PC_ST_ma3",  price: 1450000, cpu: "i5-14400F",       ram: "16GB", gpu: "RTX 5060",       purpose: "streaming", priceRange: "mid-a" },

  // ─────────────────────────────────────────────
  // 150-200만원 (mid-b)
  // ─────────────────────────────────────────────
  // gaming
  { id: "PC_R51945",  price: 1538000, cpu: "라이젠5 7500X3D", ram: "16GB", gpu: "RTX 5060",       purpose: "gaming",    priceRange: "mid-b" },
  { id: "PC_R51947",  price: 1563000, cpu: "라이젠5 7500X3D", ram: "16GB", gpu: "RTX 5060",       purpose: "gaming",    priceRange: "mid-b" },
  { id: "PC_R51932",  price: 1639000, cpu: "라이젠5 7500F",   ram: "16GB", gpu: "RTX 5060 Ti",    purpose: "gaming",    priceRange: "mid-b" },
  { id: "PC_R7815",   price: 1690000, cpu: "라이젠7 7800X3D", ram: "16GB", gpu: "RX 9060 XT",     purpose: "gaming",    priceRange: "mid-b" },
  { id: "PC_R51937",  price: 1722000, cpu: "라이젠5 9600X",   ram: "16GB", gpu: "RTX 5060",       purpose: "gaming",    priceRange: "mid-b" },
  { id: "PC_R51883",  price: 1751000, cpu: "라이젠5 9600X",   ram: "16GB", gpu: "RX 9060 XT",     purpose: "gaming",    priceRange: "mid-b" },
  { id: "PC_R51873",  price: 1772000, cpu: "라이젠5 9600X",   ram: "16GB", gpu: "RTX 5060",       purpose: "gaming",    priceRange: "mid-b" },
  { id: "PC_R51897",  price: 1773000, cpu: "울트라 5 225",    ram: "16GB", gpu: "RTX 5060",       purpose: "gaming",    priceRange: "mid-b" },
  { id: "PC_R51903",  price: 1853000, cpu: "라이젠5 9600X",   ram: "16GB", gpu: "RTX 5060",       purpose: "gaming",    priceRange: "mid-b" },
  { id: "PC_i7751",   price: 1890000, cpu: "울트라 7 265K",   ram: "16GB", gpu: "RTX 5060",       purpose: "gaming",    priceRange: "mid-b" },
  { id: "PC_R51851",  price: 1904000, cpu: "라이젠5 7645",    ram: "16GB", gpu: "RTX 5060",       purpose: "gaming",    priceRange: "mid-b" },
  { id: "PC_R7814",   price: 1983000, cpu: "라이젠7 7800X3D", ram: "16GB", gpu: "RTX 5060 Ti",    purpose: "gaming",    priceRange: "mid-b" },
  // creative
  { id: "PC_i51623",  price: 1601000, cpu: "울트라 5 225F",   ram: "32GB", gpu: "RTX 5060",       purpose: "creative",  priceRange: "mid-b" },
  { id: "PC_R51928",  price: 1688000, cpu: "라이젠5 7400F",   ram: "32GB", gpu: "RTX 5060",       purpose: "creative",  priceRange: "mid-b" },
  { id: "PC_i51594",  price: 1709000, cpu: "울트라 5 225F",   ram: "32GB", gpu: "RTX 5060",       purpose: "creative",  priceRange: "mid-b" },
  // office (mid-b) — 신규
  { id: "PC_OF_mb1",  price: 1520000, cpu: "울트라 5 225",    ram: "32GB", gpu: "내장그래픽",     purpose: "office",    priceRange: "mid-b" },
  { id: "PC_OF_mb2",  price: 1700000, cpu: "울트라 7 265",    ram: "32GB", gpu: "내장그래픽",     purpose: "office",    priceRange: "mid-b" },
  { id: "PC_OF_mb3",  price: 1900000, cpu: "울트라 7 265K",   ram: "32GB", gpu: "내장그래픽",     purpose: "office",    priceRange: "mid-b" },
  // streaming (mid-b) — 신규
  { id: "PC_ST_mb1",  price: 1580000, cpu: "라이젠5 7500X3D", ram: "32GB", gpu: "RTX 5060",       purpose: "streaming", priceRange: "mid-b" },
  { id: "PC_ST_mb2",  price: 1720000, cpu: "i5-14400F",       ram: "32GB", gpu: "RTX 5060 Ti",    purpose: "streaming", priceRange: "mid-b" },
  { id: "PC_ST_mb3",  price: 1900000, cpu: "라이젠7 7800X3D", ram: "32GB", gpu: "RTX 5060",       purpose: "streaming", priceRange: "mid-b" },

  // ─────────────────────────────────────────────
  // 200-250만원 (mid-c)
  // ─────────────────────────────────────────────
  // creative
  { id: "PC_R51930",  price: 2043000, cpu: "라이젠5 9600X",   ram: "32GB", gpu: "RTX 5060 Ti",    purpose: "creative",  priceRange: "mid-c" },
  { id: "PC_R51912",  price: 2051000, cpu: "라이젠5 7400F",   ram: "32GB", gpu: "RTX 5060",       purpose: "creative",  priceRange: "mid-c" },
  { id: "PC_i51633",  price: 2201000, cpu: "울트라 5 245KF",  ram: "32GB", gpu: "RTX 5060 Ti",    purpose: "creative",  priceRange: "mid-c" },
  // gaming
  { id: "PC_i7752",   price: 2071000, cpu: "울트라 7 265K",   ram: "16GB", gpu: "RTX 5060 Ti",    purpose: "gaming",    priceRange: "mid-c" },
  { id: "PC_R7813",   price: 2083000, cpu: "라이젠7 7745",    ram: "16GB", gpu: "RTX 5070",       purpose: "gaming",    priceRange: "mid-c" },
  { id: "PC_R7796",   price: 2252000, cpu: "라이젠7 7800X3D", ram: "16GB", gpu: "RX 9060 XT",     purpose: "gaming",    priceRange: "mid-c" },
  // office (mid-c) — 신규
  { id: "PC_OF_mc1",  price: 2050000, cpu: "울트라 7 265K",   ram: "32GB", gpu: "내장그래픽",     purpose: "office",    priceRange: "mid-c" },
  { id: "PC_OF_mc2",  price: 2200000, cpu: "라이젠7 9700X",   ram: "32GB", gpu: "내장그래픽",     purpose: "office",    priceRange: "mid-c" },
  // streaming (mid-c) — 신규
  { id: "PC_ST_mc1",  price: 2080000, cpu: "라이젠7 7800X3D", ram: "32GB", gpu: "RTX 5060 Ti",    purpose: "streaming", priceRange: "mid-c" },
  { id: "PC_ST_mc2",  price: 2230000, cpu: "울트라 7 265K",   ram: "32GB", gpu: "RTX 5060 Ti",    purpose: "streaming", priceRange: "mid-c" },

  // ─────────────────────────────────────────────
  // 250-300만원 (mid-d)
  // ─────────────────────────────────────────────
  // gaming
  { id: "PC_R7780",   price: 2310000, cpu: "라이젠7 7800X3D", ram: "16GB", gpu: "RTX 5060",       purpose: "gaming",    priceRange: "mid-d" },
  { id: "PC_i51649",  price: 2378000, cpu: "울트라 5 225F",   ram: "16GB", gpu: "RTX 5070",       purpose: "gaming",    priceRange: "mid-d" },
  { id: "PC_R7806",   price: 2412000, cpu: "라이젠7 9700X",   ram: "16GB", gpu: "RX 9070",        purpose: "gaming",    priceRange: "mid-d" },
  { id: "PC_R7794",   price: 2479000, cpu: "라이젠7 7745",    ram: "16GB", gpu: "RTX 5060 Ti",    purpose: "gaming",    priceRange: "mid-d" },
  { id: "PC_i7753",   price: 2515000, cpu: "울트라 7 265K",   ram: "16GB", gpu: "RTX 5070",       purpose: "gaming",    priceRange: "mid-d" },
  { id: "PC_i7735",   price: 2574000, cpu: "울트라 7 265K",   ram: "16GB", gpu: "RTX 5060 Ti",    purpose: "gaming",    priceRange: "mid-d" },
  { id: "PC_R7800",   price: 2904000, cpu: "라이젠7 7800X3D", ram: "16GB", gpu: "RTX 5070",       purpose: "gaming",    priceRange: "mid-d" },
  // creative
  { id: "PC_i7740",   price: 2445000, cpu: "울트라 7 265KF",  ram: "32GB", gpu: "RTX 5060 Ti",    purpose: "creative",  priceRange: "mid-d" },
  { id: "PC_R51953",  price: 2473000, cpu: "라이젠5 9600X",   ram: "32GB", gpu: "RTX 5070",       purpose: "creative",  priceRange: "mid-d" },
  { id: "PC_R9202",   price: 2789000, cpu: "라이젠9 7945",    ram: "32GB", gpu: "RTX 5070",       purpose: "creative",  priceRange: "mid-d" },
  { id: "PC_R7801",   price: 2918000, cpu: "라이젠7 7800X3D", ram: "32GB", gpu: "RTX 5070",       purpose: "creative",  priceRange: "mid-d" },
  // office (mid-d) — 신규
  { id: "PC_OF_md1",  price: 2500000, cpu: "울트라 7 265K",   ram: "64GB", gpu: "내장그래픽",     purpose: "office",    priceRange: "mid-d" },
  { id: "PC_OF_md2",  price: 2750000, cpu: "라이젠9 9900X",   ram: "32GB", gpu: "내장그래픽",     purpose: "office",    priceRange: "mid-d" },
  // streaming (mid-d) — 신규
  { id: "PC_ST_md1",  price: 2520000, cpu: "라이젠7 9800X3D", ram: "32GB", gpu: "RTX 5070",       purpose: "streaming", priceRange: "mid-d" },
  { id: "PC_ST_md2",  price: 2800000, cpu: "울트라 7 265K",   ram: "32GB", gpu: "RTX 5070",       purpose: "streaming", priceRange: "mid-d" },

  // ─────────────────────────────────────────────
  // 300만원 이상 (high)
  // ─────────────────────────────────────────────
  // gaming
  { id: "PC_R7798",   price: 3124000, cpu: "라이젠7 7800X3D", ram: "16GB", gpu: "RTX 5070",       purpose: "gaming",    priceRange: "high" },
  // creative
  { id: "PC_R7777",   price: 3091000, cpu: "라이젠7 7800X3D", ram: "32GB", gpu: "RX 9070 XT",     purpose: "creative",  priceRange: "high" },
  { id: "PC_R7805",   price: 3209000, cpu: "라이젠7 9800X3D", ram: "32GB", gpu: "RX 9070 XT",     purpose: "creative",  priceRange: "high" },
  { id: "PC_R7793",   price: 3214000, cpu: "라이젠7 7800X3D", ram: "32GB", gpu: "RTX 5070",       purpose: "creative",  priceRange: "high" },
  { id: "PC_R7788",   price: 3240000, cpu: "라이젠7 9800X3D", ram: "32GB", gpu: "RTX 5070",       purpose: "creative",  priceRange: "high" },
  { id: "PC_R7758",   price: 3317000, cpu: "라이젠7 9800X3D", ram: "32GB", gpu: "RX 9070 XT",     purpose: "creative",  priceRange: "high" },
  { id: "PC_i7731W",  price: 3378000, cpu: "울트라 7 265K",   ram: "32GB", gpu: "RTX 5060",       purpose: "creative",  priceRange: "high" },
  { id: "PC_R7807",   price: 3450000, cpu: "라이젠7 7800X3D", ram: "32GB", gpu: "RTX 5070 Ti",    purpose: "creative",  priceRange: "high" },
  { id: "PC_R7769W",  price: 3559000, cpu: "라이젠7 9700X",   ram: "32GB", gpu: "RTX 5060 Ti",    purpose: "creative",  priceRange: "high" },
  { id: "PC_i7748W",  price: 3626000, cpu: "울트라 7 265K",   ram: "32GB", gpu: "RTX 5060 Ti",    purpose: "creative",  priceRange: "high" },
  // office (high) — 신규
  { id: "PC_OF_hi1",  price: 3100000, cpu: "울트라 9 285K",   ram: "64GB", gpu: "내장그래픽",     purpose: "office",    priceRange: "high" },
  { id: "PC_OF_hi2",  price: 3500000, cpu: "라이젠9 9950X",   ram: "64GB", gpu: "내장그래픽",     purpose: "office",    priceRange: "high" },
  // streaming (high) — 신규
  { id: "PC_ST_hi1",  price: 3200000, cpu: "라이젠7 9800X3D", ram: "32GB", gpu: "RTX 5070",       purpose: "streaming", priceRange: "high" },
  { id: "PC_ST_hi2",  price: 3600000, cpu: "울트라 9 285K",   ram: "32GB", gpu: "RTX 5070 Ti",    purpose: "streaming", priceRange: "high" },
]

// 프리셋 검색 함수
export function findMatchingPresets(
  budget: string,
  purpose: string,
  brand?: string,
  maxResults: number = 5
): ExpertPreset[] {
  // 예산 범위 매핑 (사용자 설문지와 정확히 일치)
  const budgetRanges: Record<string, { min: number; max: number }> = {
    // 현재 키
    "mid-low":  { min: 500000,  max: 1000000  }, // 50-100만원
    "mid-a":    { min: 1000000, max: 1500000  }, // 100-150만원
    "mid-b":    { min: 1500000, max: 2000000  }, // 150-200만원
    "mid-c":    { min: 2000000, max: 2500000  }, // 200-250만원
    "mid-d":    { min: 2500000, max: 3000000  }, // 250-300만원
    "high":     { min: 3000000, max: 10000000 }, // 300만원 이상
    // 구형 키 호환 (이전 URL 파라미터 대응)
    "budget-1": { min: 500000,  max: 1000000  },
    "budget-2": { min: 1000000, max: 1500000  },
    "budget-3": { min: 1500000, max: 2000000  },
    "budget-4": { min: 2000000, max: 2500000  },
    "budget-5": { min: 2500000, max: 3000000  },
    "budget-6": { min: 3000000, max: 10000000 },
    // 더 구형 키 호환
    "low":      { min: 0,       max: 1000000  },
    "mid":      { min: 1000000, max: 2000000  },
    "mid-high": { min: 2000000, max: 3000000  },
    "premium":  { min: 3000000, max: 10000000 },
  }

  const range = budgetRanges[budget] ?? budgetRanges["mid-a"]

  // 용도 매핑 (사용자 입력 -> 프리셋 purpose)
  const purposeMap: Record<string, string[]> = {
    gaming:    ["gaming"],
    office:    ["office"],
    creative:  ["creative"],
    streaming: ["streaming", "creative"],  // streaming 없으면 creative fallback
    general:   ["gaming", "office"],
  }

  const targetPurposes = purposeMap[purpose] ?? ["gaming", "creative", "office", "streaming"]

  // 필터링
  let filtered = expertPresets.filter((preset) => {
    const inBudget = preset.price >= range.min && preset.price <= range.max
    const matchPurpose = targetPurposes.includes(preset.purpose)

    // 브랜드 필터링
    let matchBrand = true
    if (brand && brand !== "no-preference" && brand !== "dont-care") {
      const cpuLower = preset.cpu.toLowerCase()
      if (brand === "intel-nvidia") {
        matchBrand = cpuLower.includes("i5") || cpuLower.includes("i7") || cpuLower.includes("i9") || cpuLower.includes("울트라")
      } else if (brand === "amd-radeon") {
        matchBrand = cpuLower.includes("라이젠") || cpuLower.includes("ryzen")
      }
    }

    return inBudget && matchPurpose && matchBrand
  })

  // 가격순 정렬
  filtered.sort((a, b) => b.price - a.price)

  // 상위 N개 반환
  return filtered.slice(0, maxResults)
}
