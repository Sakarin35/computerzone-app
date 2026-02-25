// 설문 코드값을 실제 사용자 표시 텍스트로 변환하는 유틸리티

export function getPurposeLabel(value: string): string {
  const labels: Record<string, string> = {
    office: "사무용",
    gaming: "게이밍",
    creative: "크리에이티브",
    streaming: "방송/스트리밍",
  }
  return labels[value] || value
}

export function getBudgetLabel(value: string): string {
  const labels: Record<string, string> = {
    "mid-low": "50-100만원",
    "mid-a":   "100-150만원",
    "mid-b":   "150-200만원",
    "mid-c":   "200-250만원",
    "mid-d":   "250-300만원",
    "high":    "300만원 이상",
  }
  return labels[value] || value
}
export function getBrandLabel(value: string): string {
  const labels: Record<string, string> = {
    "intel-nvidia": "Intel + NVIDIA",
    "amd-radeon": "AMD + 라데온",
    "amd-nvidia": "AMD + NVIDIA",
    "no-preference": "상관없음",
    "intel-amd": "Intel + AMD", // 추가 매핑
  }
  return labels[value] || value
}

export function getDesignLabel(value: string): string {
  const labels: Record<string, string> = {
    "rgb": "RGB 조명",
    "minimal": "깔끔한 디자인",
    "compact": "컴팩트",
    "dont-care": "상관없음",
  }
  return labels[value] || value
}

export function getPerformanceLabel(value: string): string {
  const labels: Record<string, string> = {
    "cpu": "CPU 성능",
    "gpu": "GPU 성능",
    "memory": "메모리 용량",
    "storage": "저장장치 속도",
  }
  return labels[value] || value
}

export function getSizeLabel(value: string): string {
  const labels: Record<string, string> = {
    "compact": "콤팩트",
    "mid-tower": "미드타워",
    "mini-itx": "미니 ITX",
    "all-in-one": "올인원",
  }
  return labels[value] || value
}
