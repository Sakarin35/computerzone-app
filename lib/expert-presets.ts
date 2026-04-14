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

  // ───────────────────────────────────────────────────────
  // 50–100만원 (mid-low)  — 추가 부품 +15~18만 반영
  // ───────────────────────────────────────────────────────

  // 게이밍
  { id: "GA_ML_1", price:  820000, cpu: "라이젠5 5600",    ram: "16GB", gpu: "RTX 5050",       purpose: "gaming",    priceRange: "mid-low" },
  { id: "GA_ML_2", price:  870000, cpu: "i5-12400F",       ram: "16GB", gpu: "RTX 5050",       purpose: "gaming",    priceRange: "mid-low" },
  { id: "GA_ML_3", price:  930000, cpu: "라이젠5 7500F",   ram: "16GB", gpu: "RX 6600",        purpose: "gaming",    priceRange: "mid-low" },
  { id: "GA_ML_4", price:  980000, cpu: "i5-13400F",       ram: "16GB", gpu: "RTX 5050",       purpose: "gaming",    priceRange: "mid-low" },
  { id: "GA_ML_5", price:  998000, cpu: "라이젠5 5600",    ram: "16GB", gpu: "RTX 4060",       purpose: "gaming",    priceRange: "mid-low" },

  // 크리에이티브
  { id: "CR_ML_1", price:  840000, cpu: "라이젠7 5700X",   ram: "32GB", gpu: "RTX 3050",       purpose: "creative",  priceRange: "mid-low" },
  { id: "CR_ML_2", price:  890000, cpu: "i5-13500",        ram: "16GB", gpu: "RTX 3050",       purpose: "creative",  priceRange: "mid-low" },
  { id: "CR_ML_3", price:  940000, cpu: "울트라 5 225",    ram: "16GB", gpu: "Arc A380",        purpose: "creative",  priceRange: "mid-low" },
  { id: "CR_ML_4", price:  970000, cpu: "라이젠7 7700",    ram: "32GB", gpu: "RTX 3050",       purpose: "creative",  priceRange: "mid-low" },
  { id: "CR_ML_5", price:  995000, cpu: "i5-14500",        ram: "32GB", gpu: "RTX 3050",       purpose: "creative",  priceRange: "mid-low" },

  // 방송용
  { id: "ST_ML_1", price:  860000, cpu: "i5-12400",        ram: "16GB", gpu: "RTX 5050",       purpose: "streaming", priceRange: "mid-low" },
  { id: "ST_ML_2", price:  910000, cpu: "라이젠5 7500F",   ram: "32GB", gpu: "RTX 3050",       purpose: "streaming", priceRange: "mid-low" },
  { id: "ST_ML_3", price:  945000, cpu: "i5-13400",        ram: "16GB", gpu: "RTX 5050",       purpose: "streaming", priceRange: "mid-low" },
  { id: "ST_ML_4", price:  980000, cpu: "울트라 5 225",    ram: "32GB", gpu: "RTX 3050",       purpose: "streaming", priceRange: "mid-low" },
  { id: "ST_ML_5", price:  999000, cpu: "라이젠7 5700X",   ram: "32GB", gpu: "RTX 5050",       purpose: "streaming", priceRange: "mid-low" },

  // 사무용
  { id: "OF_ML_1", price:  650000, cpu: "i3-12100",        ram: "16GB", gpu: "GT 1030",        purpose: "office",    priceRange: "mid-low" },
  { id: "OF_ML_2", price:  780000, cpu: "i5-12400",        ram: "16GB", gpu: "Arc A310",       purpose: "office",    priceRange: "mid-low" },
  { id: "OF_ML_3", price:  880000, cpu: "울트라 5 225",    ram: "16GB", gpu: "Arc A310",       purpose: "office",    priceRange: "mid-low" },
  { id: "OF_ML_4", price:  940000, cpu: "라이젠5 7600",    ram: "32GB", gpu: "GT 1030",        purpose: "office",    priceRange: "mid-low" },
  { id: "OF_ML_5", price:  990000, cpu: "i7-12700",        ram: "32GB", gpu: "RTX 3050",       purpose: "office",    priceRange: "mid-low" },

  // ───────────────────────────────────────────────────────
  // 100–150만원 (mid-a)  — 추가 부품 +18~22만 반영
  // ───────────────────────────────────────────────────────

  // 게이밍
  { id: "GA_MA_1", price: 1120000, cpu: "라이젠5 7500F",   ram: "16GB", gpu: "RTX 5060",       purpose: "gaming",    priceRange: "mid-a" },
  { id: "GA_MA_2", price: 1280000, cpu: "i5-13600KF",      ram: "16GB", gpu: "RTX 5060",       purpose: "gaming",    priceRange: "mid-a" },
  { id: "GA_MA_3", price: 1350000, cpu: "라이젠5 9600X",   ram: "16GB", gpu: "RX 9060",        purpose: "gaming",    priceRange: "mid-a" },
  { id: "GA_MA_4", price: 1440000, cpu: "i5-14600KF",      ram: "32GB", gpu: "RTX 5060",       purpose: "gaming",    priceRange: "mid-a" },
  { id: "GA_MA_5", price: 1490000, cpu: "라이젠5 7500F",   ram: "16GB", gpu: "RTX 5060 Ti",    purpose: "gaming",    priceRange: "mid-a" },

  // 크리에이티브
  { id: "CR_MA_1", price: 1180000, cpu: "울트라 5 245",    ram: "32GB", gpu: "RTX 3060",       purpose: "creative",  priceRange: "mid-a" },
  { id: "CR_MA_2", price: 1320000, cpu: "라이젠7 9700X",   ram: "32GB", gpu: "RTX 5050",       purpose: "creative",  priceRange: "mid-a" },
  { id: "CR_MA_3", price: 1390000, cpu: "i7-13700F",       ram: "32GB", gpu: "RTX 5050",       purpose: "creative",  priceRange: "mid-a" },
  { id: "CR_MA_4", price: 1450000, cpu: "울트라 5 245K",   ram: "64GB", gpu: "Arc A750",        purpose: "creative",  priceRange: "mid-a" },
  { id: "CR_MA_5", price: 1495000, cpu: "라이젠9 7900",    ram: "32GB", gpu: "RTX 5050",       purpose: "creative",  priceRange: "mid-a" },

  // 방송용
  { id: "ST_MA_1", price: 1190000, cpu: "i5-14600K",       ram: "32GB", gpu: "RTX 5050",       purpose: "streaming", priceRange: "mid-a" },
  { id: "ST_MA_2", price: 1310000, cpu: "라이젠7 7700X",   ram: "32GB", gpu: "RTX 5060",       purpose: "streaming", priceRange: "mid-a" },
  { id: "ST_MA_3", price: 1390000, cpu: "울트라 5 245K",   ram: "32GB", gpu: "RTX 5060",       purpose: "streaming", priceRange: "mid-a" },
  { id: "ST_MA_4", price: 1460000, cpu: "i7-14700F",       ram: "32GB", gpu: "RTX 5060",       purpose: "streaming", priceRange: "mid-a" },
  { id: "ST_MA_5", price: 1498000, cpu: "라이젠7 9700X",   ram: "64GB", gpu: "RTX 5050",       purpose: "streaming", priceRange: "mid-a" },

  // 사무용
  { id: "OF_MA_1", price: 1080000, cpu: "라이젠7 7700",    ram: "32GB", gpu: "GT 1030",        purpose: "office",    priceRange: "mid-a" },
  { id: "OF_MA_2", price: 1210000, cpu: "울트라 5 245",    ram: "32GB", gpu: "Arc A310",       purpose: "office",    priceRange: "mid-a" },
  { id: "OF_MA_3", price: 1320000, cpu: "i7-14700",        ram: "32GB", gpu: "RTX 3050",       purpose: "office",    priceRange: "mid-a" },
  { id: "OF_MA_4", price: 1430000, cpu: "라이젠9 7900",    ram: "32GB", gpu: "Arc A380",       purpose: "office",    priceRange: "mid-a" },
  { id: "OF_MA_5", price: 1490000, cpu: "울트라 7 265",    ram: "64GB", gpu: "RTX 3050",       purpose: "office",    priceRange: "mid-a" },

  // ───────────────────────────────────────────────────────
  // 150–200만원 (mid-b)  — 추가 부품 +22~28만 반영
  // ───────────────────────────────────────────────────────

  // 게이밍
  { id: "GA_MB_1", price: 1580000, cpu: "라이젠5 7500X3D", ram: "16GB", gpu: "RTX 5060 Ti",    purpose: "gaming",    priceRange: "mid-b" },
  { id: "GA_MB_2", price: 1720000, cpu: "라이젠7 7800X3D", ram: "16GB", gpu: "RTX 5060",       purpose: "gaming",    priceRange: "mid-b" },
  { id: "GA_MB_3", price: 1850000, cpu: "i5-14600KF",      ram: "32GB", gpu: "RTX 5060 Ti",    purpose: "gaming",    priceRange: "mid-b" },
  { id: "GA_MB_4", price: 1940000, cpu: "라이젠5 9600X",   ram: "16GB", gpu: "RTX 5070",       purpose: "gaming",    priceRange: "mid-b" },
  { id: "GA_MB_5", price: 1990000, cpu: "라이젠7 9800X3D", ram: "32GB", gpu: "RTX 5060",       purpose: "gaming",    priceRange: "mid-b" },

  // 크리에이티브
  { id: "CR_MB_1", price: 1550000, cpu: "울트라 5 245K",   ram: "32GB", gpu: "RTX 3060",       purpose: "creative",  priceRange: "mid-b" },
  { id: "CR_MB_2", price: 1680000, cpu: "라이젠9 7900",    ram: "32GB", gpu: "RTX 5050",       purpose: "creative",  priceRange: "mid-b" },
  { id: "CR_MB_3", price: 1820000, cpu: "울트라 7 265",    ram: "32GB", gpu: "RTX 5060",       purpose: "creative",  priceRange: "mid-b" },
  { id: "CR_MB_4", price: 1910000, cpu: "i7-14700K",       ram: "64GB", gpu: "RTX 5050",       purpose: "creative",  priceRange: "mid-b" },
  { id: "CR_MB_5", price: 1980000, cpu: "라이젠9 7900X",   ram: "32GB", gpu: "RTX 5060 Ti",    purpose: "creative",  priceRange: "mid-b" },

  // 방송용
  { id: "ST_MB_1", price: 1590000, cpu: "i5-14600K",       ram: "32GB", gpu: "RTX 5050",       purpose: "streaming", priceRange: "mid-b" },
  { id: "ST_MB_2", price: 1750000, cpu: "라이젠7 7700X",   ram: "32GB", gpu: "RTX 5060",       purpose: "streaming", priceRange: "mid-b" },
  { id: "ST_MB_3", price: 1840000, cpu: "울트라 7 265",    ram: "32GB", gpu: "RTX 5060",       purpose: "streaming", priceRange: "mid-b" },
  { id: "ST_MB_4", price: 1920000, cpu: "라이젠7 7800X3D", ram: "32GB", gpu: "RTX 5060 Ti",    purpose: "streaming", priceRange: "mid-b" },
  { id: "ST_MB_5", price: 1970000, cpu: "i7-14700KF",      ram: "32GB", gpu: "RTX 5060 Ti",    purpose: "streaming", priceRange: "mid-b" },

  // 사무용
  { id: "OF_MB_1", price: 1520000, cpu: "울트라 5 245K",   ram: "32GB", gpu: "내장그래픽",     purpose: "office",    priceRange: "mid-b" },
  { id: "OF_MB_2", price: 1630000, cpu: "라이젠9 7900",    ram: "64GB", gpu: "내장그래픽",     purpose: "office",    priceRange: "mid-b" },
  { id: "OF_MB_3", price: 1750000, cpu: "울트라 7 265",    ram: "32GB", gpu: "내장그래픽",     purpose: "office",    priceRange: "mid-b" },
  { id: "OF_MB_4", price: 1880000, cpu: "i9-12900K",       ram: "64GB", gpu: "내장그래픽",     purpose: "office",    priceRange: "mid-b" },
  { id: "OF_MB_5", price: 1960000, cpu: "울트라 7 265K",   ram: "64GB", gpu: "내장그래픽",     purpose: "office",    priceRange: "mid-b" },

  // ───────────────────────────────────────────────────────
  // 200–250만원 (mid-c)  — 추가 부품 +28~35만 반영
  // ───────────────────────────────────────────────────────

  // 게이밍
  { id: "GA_MC_1", price: 2050000, cpu: "라이젠7 9800X3D", ram: "16GB", gpu: "RTX 5060 Ti",    purpose: "gaming",    priceRange: "mid-c" },
  { id: "GA_MC_2", price: 2180000, cpu: "울트라 7 265K",   ram: "32GB", gpu: "RTX 5070",       purpose: "gaming",    priceRange: "mid-c" },
  { id: "GA_MC_3", price: 2290000, cpu: "라이젠7 9800X3D", ram: "32GB", gpu: "RX 9070",        purpose: "gaming",    priceRange: "mid-c" },
  { id: "GA_MC_4", price: 2380000, cpu: "i9-14900KF",      ram: "32GB", gpu: "RTX 5070",       purpose: "gaming",    priceRange: "mid-c" },
  { id: "GA_MC_5", price: 2470000, cpu: "라이젠7 9800X3D", ram: "32GB", gpu: "RTX 5070 Ti",    purpose: "gaming",    priceRange: "mid-c" },

  // 크리에이티브
  { id: "CR_MC_1", price: 2080000, cpu: "라이젠9 9900X",   ram: "32GB", gpu: "RTX 5060",       purpose: "creative",  priceRange: "mid-c" },
  { id: "CR_MC_2", price: 2150000, cpu: "울트라 7 265K",   ram: "64GB", gpu: "RTX 5060 Ti",    purpose: "creative",  priceRange: "mid-c" },
  { id: "CR_MC_3", price: 2280000, cpu: "i9-14900K",       ram: "32GB", gpu: "RTX 5070",       purpose: "creative",  priceRange: "mid-c" },
  { id: "CR_MC_4", price: 2350000, cpu: "울트라 9 285",    ram: "64GB", gpu: "RTX 5060 Ti",    purpose: "creative",  priceRange: "mid-c" },
  { id: "CR_MC_5", price: 2460000, cpu: "라이젠9 9950X",   ram: "32GB", gpu: "RTX 5070",       purpose: "creative",  priceRange: "mid-c" },

  // 방송용
  { id: "ST_MC_1", price: 2090000, cpu: "울트라 7 265K",   ram: "32GB", gpu: "RTX 5070",       purpose: "streaming", priceRange: "mid-c" },
  { id: "ST_MC_2", price: 2190000, cpu: "라이젠9 9900X",   ram: "32GB", gpu: "RTX 5060 Ti",    purpose: "streaming", priceRange: "mid-c" },
  { id: "ST_MC_3", price: 2280000, cpu: "i9-14900K",       ram: "32GB", gpu: "RTX 5070",       purpose: "streaming", priceRange: "mid-c" },
  { id: "ST_MC_4", price: 2380000, cpu: "라이젠9 9950X",   ram: "64GB", gpu: "RTX 5060 Ti",    purpose: "streaming", priceRange: "mid-c" },
  { id: "ST_MC_5", price: 2480000, cpu: "라이젠9 9900X3D", ram: "32GB", gpu: "RTX 5070",       purpose: "streaming", priceRange: "mid-c" },

  // 사무용
  { id: "OF_MC_1", price: 2050000, cpu: "라이젠9 9900X",   ram: "64GB", gpu: "내장그래픽",     purpose: "office",    priceRange: "mid-c" },
  { id: "OF_MC_2", price: 2180000, cpu: "울트라 9 285",    ram: "32GB", gpu: "내장그래픽",     purpose: "office",    priceRange: "mid-c" },
  { id: "OF_MC_3", price: 2380000, cpu: "울트라 9 285K",   ram: "64GB", gpu: "내장그래픽",     purpose: "office",    priceRange: "mid-c" },
  { id: "OF_MC_4", price: 2490000, cpu: "라이젠9 9950X",   ram: "128GB", gpu: "내장그래픽",    purpose: "office",    priceRange: "mid-c" },

  // ───────────────────────────────────────────────────────
  // 250–300만원 (mid-d)  — 추가 부품 +35~45만 반영
  // ───────────────────────────────────────────────────────

  // 게이밍
  { id: "GA_MD_1", price: 2550000, cpu: "라이젠7 9800X3D", ram: "32GB", gpu: "RTX 5070 Ti",    purpose: "gaming",    priceRange: "mid-d" },
  { id: "GA_MD_2", price: 2680000, cpu: "i9-14900K",       ram: "32GB", gpu: "RTX 5070 Ti",    purpose: "gaming",    priceRange: "mid-d" },
  { id: "GA_MD_3", price: 2790000, cpu: "라이젠9 9900X3D", ram: "32GB", gpu: "RX 9070 XT",     purpose: "gaming",    priceRange: "mid-d" },
  { id: "GA_MD_4", price: 2880000, cpu: "울트라 9 285K",   ram: "32GB", gpu: "RTX 5080",       purpose: "gaming",    priceRange: "mid-d" },
  { id: "GA_MD_5", price: 2980000, cpu: "라이젠9 9950X3D", ram: "32GB", gpu: "RTX 5070 Ti",    purpose: "gaming",    priceRange: "mid-d" },

  // 크리에이티브
  { id: "CR_MD_1", price: 2580000, cpu: "라이젠9 9950X",   ram: "64GB", gpu: "RTX 5070",       purpose: "creative",  priceRange: "mid-d" },
  { id: "CR_MD_2", price: 2650000, cpu: "울트라 9 285K",   ram: "64GB", gpu: "RTX 5060 Ti",    purpose: "creative",  priceRange: "mid-d" },
  { id: "CR_MD_3", price: 2790000, cpu: "i9-14900KS",      ram: "32GB", gpu: "RTX 5070 Ti",    purpose: "creative",  priceRange: "mid-d" },
  { id: "CR_MD_4", price: 2880000, cpu: "라이젠9 9950X",   ram: "128GB", gpu: "RTX 5060 Ti",   purpose: "creative",  priceRange: "mid-d" },
  { id: "CR_MD_5", price: 2950000, cpu: "울트라 9 285K",   ram: "64GB", gpu: "RTX 5070 Ti",    purpose: "creative",  priceRange: "mid-d" },

  // 방송용
  { id: "ST_MD_1", price: 2520000, cpu: "라이젠9 9950X",   ram: "32GB", gpu: "RTX 5070",       purpose: "streaming", priceRange: "mid-d" },
  { id: "ST_MD_2", price: 2640000, cpu: "울트라 9 285K",   ram: "32GB", gpu: "RTX 5070",       purpose: "streaming", priceRange: "mid-d" },
  { id: "ST_MD_3", price: 2750000, cpu: "라이젠9 9950X3D", ram: "32GB", gpu: "RTX 5060 Ti",    purpose: "streaming", priceRange: "mid-d" },
  { id: "ST_MD_4", price: 2880000, cpu: "울트라 9 285K",   ram: "64GB", gpu: "RTX 5070 Ti",    purpose: "streaming", priceRange: "mid-d" },
  { id: "ST_MD_5", price: 2990000, cpu: "라이젠9 9950X3D", ram: "64GB", gpu: "RTX 5070",       purpose: "streaming", priceRange: "mid-d" },

  // 사무용
  { id: "OF_MD_1", price: 2550000, cpu: "울트라 9 285K",   ram: "64GB", gpu: "RTX 5050",       purpose: "office",    priceRange: "mid-d" },
  { id: "OF_MD_2", price: 2680000, cpu: "라이젠9 9950X",   ram: "64GB", gpu: "RTX 5050",       purpose: "office",    priceRange: "mid-d" },
  { id: "OF_MD_3", price: 2880000, cpu: "울트라 9 285K",   ram: "128GB", gpu: "내장그래픽",    purpose: "office",    priceRange: "mid-d" },
  { id: "OF_MD_4", price: 2990000, cpu: "i9-14900KS",      ram: "64GB", gpu: "RTX 5060",       purpose: "office",    priceRange: "mid-d" },

  // ───────────────────────────────────────────────────────
  // 300만원 이상 (high)  — 추가 부품 +50만+ 반영
  // ───────────────────────────────────────────────────────

  // 게이밍
  { id: "GA_HI_1", price: 3250000, cpu: "라이젠9 9900X3D", ram: "32GB", gpu: "RTX 5080",       purpose: "gaming",    priceRange: "high" },
  { id: "GA_HI_2", price: 3950000, cpu: "라이젠9 9950X3D", ram: "64GB", gpu: "RTX 5080",       purpose: "gaming",    priceRange: "high" },
  { id: "GA_HI_3", price: 4800000, cpu: "울트라 9 285K",   ram: "64GB", gpu: "RTX 5090",       purpose: "gaming",    priceRange: "high" },
  { id: "GA_HI_4", price: 5500000, cpu: "라이젠9 9950X3D", ram: "128GB", gpu: "RTX 5090",      purpose: "gaming",    priceRange: "high" },

  // 크리에이티브
  { id: "CR_HI_1", price: 3400000, cpu: "울트라 9 285K",   ram: "128GB", gpu: "RTX 5070 Ti",   purpose: "creative",  priceRange: "high" },
  { id: "CR_HI_2", price: 4300000, cpu: "라이젠9 9950X",   ram: "128GB", gpu: "RTX 5080",      purpose: "creative",  priceRange: "high" },
  { id: "CR_HI_3", price: 5800000, cpu: "라이젠9 9950X",   ram: "256GB", gpu: "RTX 5080",      purpose: "creative",  priceRange: "high" },
  { id: "CR_HI_4", price: 7500000, cpu: "울트라 9 285K",   ram: "256GB", gpu: "RTX 5090",      purpose: "creative",  priceRange: "high" },

  // 방송용
  { id: "ST_HI_1", price: 3200000, cpu: "라이젠9 9950X",   ram: "64GB", gpu: "RTX 5070 Ti",    purpose: "streaming", priceRange: "high" },
  { id: "ST_HI_2", price: 3700000, cpu: "울트라 9 285K",   ram: "64GB", gpu: "RTX 5080",       purpose: "streaming", priceRange: "high" },
  { id: "ST_HI_3", price: 4100000, cpu: "라이젠9 9950X3D", ram: "64GB", gpu: "RTX 5080",       purpose: "streaming", priceRange: "high" },
  { id: "ST_HI_4", price: 5200000, cpu: "울트라 9 285K",   ram: "128GB", gpu: "RTX 5090",      purpose: "streaming", priceRange: "high" },
  { id: "ST_HI_5", price: 6300000, cpu: "라이젠9 9950X3D", ram: "128GB", gpu: "RTX 5090",      purpose: "streaming", priceRange: "high" },

  // 사무용
  { id: "OF_HI_1", price: 3150000, cpu: "울트라 9 285K",   ram: "128GB", gpu: "RTX 5060",      purpose: "office",    priceRange: "high" },
  { id: "OF_HI_2", price: 3800000, cpu: "라이젠9 9950X",   ram: "256GB", gpu: "RTX 5060",      purpose: "office",    priceRange: "high" },
  { id: "OF_HI_3", price: 5900000, cpu: "울트라 9 285K",   ram: "256GB", gpu: "RTX 5070 Ti",   purpose: "office",    priceRange: "high" },
  { id: "OF_HI_4", price: 8200000, cpu: "울트라 9 285K",   ram: "512GB", gpu: "RTX 5080",      purpose: "office",    priceRange: "high" },
]

// 프리셋 검색 함수
export function findMatchingPresets(
  budget: string,
  purpose: string,
  brand?: string,
  maxResults: number = 5
): ExpertPreset[] {
  const budgetRanges: Record<string, { min: number; max: number }> = {
    "mid-low":  { min: 500000,  max: 1000000  },
    "mid-a":    { min: 1000000, max: 1500000  },
    "mid-b":    { min: 1500000, max: 2000000  },
    "mid-c":    { min: 2000000, max: 2500000  },
    "mid-d":    { min: 2500000, max: 3000000  },
    "high":     { min: 3000000, max: 10000000 },
    // 구형 키 호환
    "budget-1": { min: 500000,  max: 1000000  },
    "budget-2": { min: 1000000, max: 1500000  },
    "budget-3": { min: 1500000, max: 2000000  },
    "budget-4": { min: 2000000, max: 2500000  },
    "budget-5": { min: 2500000, max: 3000000  },
    "budget-6": { min: 3000000, max: 10000000 },
    "low":      { min: 0,       max: 1000000  },
    "mid":      { min: 1000000, max: 2000000  },
    "mid-high": { min: 2000000, max: 3000000  },
    "premium":  { min: 3000000, max: 10000000 },
  }

  const range = budgetRanges[budget] ?? budgetRanges["mid-a"]

  const purposeMap: Record<string, string[]> = {
    gaming:    ["gaming"],
    office:    ["office"],
    creative:  ["creative"],
    streaming: ["streaming", "creative"],
    general:   ["gaming", "office"],
  }

  const targetPurposes = purposeMap[purpose] ?? ["gaming", "creative", "office", "streaming"]

  let filtered = expertPresets.filter((preset) => {
    const inBudget = preset.price >= range.min && preset.price <= range.max
    const matchPurpose = targetPurposes.includes(preset.purpose)

    let matchBrand = true
    if (brand && brand !== "no-preference" && brand !== "dont-care") {
      const cpuLower = preset.cpu.toLowerCase()
      if (brand === "intel-nvidia") {
        matchBrand =
          cpuLower.includes("i3") || cpuLower.includes("i5") ||
          cpuLower.includes("i7") || cpuLower.includes("i9") ||
          cpuLower.includes("울트라")
      } else if (brand === "amd-radeon") {
        matchBrand = cpuLower.includes("라이젠") || cpuLower.includes("ryzen")
      }
    }

    return inBudget && matchPurpose && matchBrand
  })

  // 가격 내림차순 정렬 후 상위 N개 반환
  filtered.sort((a, b) => b.price - a.price)
  return filtered.slice(0, maxResults)
}
