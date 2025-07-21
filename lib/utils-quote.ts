// 이미지 URL 최적화 함수
export function optimizeImageUrl(url: string, width?: number, height?: number): string {
  if (!url || url === "/placeholder.svg") return "/placeholder.svg"

  // 이미 최적화된 URL이거나 placeholder인 경우 그대로 반환
  if (url.includes("placeholder.svg") || url.includes("w_") || url.includes("h_")) {
    return url
  }

  // 기본 크기 설정
  const defaultWidth = width || 400
  const defaultHeight = height || 400

  // URL에 크기 파라미터 추가 (실제 이미지 서비스에 따라 조정 필요)
  try {
    const urlObj = new URL(url)
    urlObj.searchParams.set("w", defaultWidth.toString())
    urlObj.searchParams.set("h", defaultHeight.toString())
    urlObj.searchParams.set("fit", "contain")
    return urlObj.toString()
  } catch {
    // URL 파싱 실패 시 원본 반환
    return url
  }
}

// 진행률 계산 함수
export function calculateProgress(selectedComponents: Record<string, any>): number {
  const totalComponents = 8 // VGA, CPU, MB, Memory, SSD, Case, Cooler, Power
  const selectedCount = Object.keys(selectedComponents).length
  return Math.round((selectedCount / totalComponents) * 100)
}

// 모델 ID에서 표시명 추출
export function getDisplayNameFromModelId(modelId: string): string {
  if (!modelId) return "알 수 없는 제품"

  // 모델 ID가 이미 사람이 읽을 수 있는 형태인 경우 그대로 반환
  if (modelId.includes(" ") || modelId.length > 20) {
    return modelId
  }

  // 간단한 변환 규칙들
  const conversions: Record<string, string> = {
    rtx4090: "RTX 4090",
    rtx4080: "RTX 4080",
    rtx4070: "RTX 4070",
    "i9-13900k": "Intel Core i9-13900K",
    "i7-13700k": "Intel Core i7-13700K",
    "i5-13600k": "Intel Core i5-13600K",
    "ryzen9-7950x": "AMD Ryzen 9 7950X",
    "ryzen7-7700x": "AMD Ryzen 7 7700X",
    "ryzen5-7600x": "AMD Ryzen 5 7600X",
  }

  const lowerModelId = modelId.toLowerCase()
  return conversions[lowerModelId] || modelId
}

// JSON 안전 파싱
export function safeJsonParse(jsonString: string, fallback: any = {}): any {
  try {
    return JSON.parse(jsonString)
  } catch {
    return fallback
  }
}

// 가격 포맷팅
export function formatPrice(price: number): string {
  if (!price || price === 0) return "가격 정보 없음"
  return `${price.toLocaleString()}원`
}

// 호환성 체크 (간단한 예시)
export function checkCompatibility(components: Record<string, any>): {
  compatible: boolean
  warnings: string[]
} {
  const warnings: string[] = []

  // CPU와 메인보드 소켓 호환성 (예시)
  if (components.cpu && components.mb) {
    const cpuName = components.cpu.name?.toLowerCase() || ""
    const mbName = components.mb.name?.toLowerCase() || ""

    if (cpuName.includes("intel") && !mbName.includes("intel")) {
      warnings.push("CPU와 메인보드 제조사가 다릅니다.")
    }
    if (cpuName.includes("amd") && !mbName.includes("amd")) {
      warnings.push("CPU와 메인보드 제조사가 다릅니다.")
    }
  }

  // 파워 용량 체크 (예시)
  if (components.vga && components.power) {
    const vgaName = components.vga.name?.toLowerCase() || ""
    const powerName = components.power.name?.toLowerCase() || ""

    if (vgaName.includes("4090") && !powerName.includes("850w") && !powerName.includes("1000w")) {
      warnings.push("고성능 그래픽카드에 비해 파워 용량이 부족할 �� 있습니다.")
    }
  }

  return {
    compatible: warnings.length === 0,
    warnings,
  }
}

// 견적 요약 생성
export function generateQuoteSummary(components: Record<string, any>): {
  totalPrice: number
  componentCount: number
  categories: string[]
  missingCategories: string[]
} {
  const allCategories = ["vga", "cpu", "mb", "memory", "ssd", "case", "cooler", "power"]
  const selectedCategories = Object.keys(components)
  const missingCategories = allCategories.filter((cat) => !selectedCategories.includes(cat))

  const totalPrice = Object.values(components).reduce((sum: number, component: any) => {
    return sum + (component?.price || 0)
  }, 0)

  return {
    totalPrice,
    componentCount: selectedCategories.length,
    categories: selectedCategories,
    missingCategories,
  }
}
