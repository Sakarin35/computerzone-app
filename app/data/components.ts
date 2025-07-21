export interface ComponentOption {
  id: string
  name: string
  price: number
  image: string
  description: string
  rank: number
}

export type ComponentType = "cpu" | "vga" | "memory" | "ssd" | "mb" | "power" | "case" | "cooler"

export const componentNames: Record<ComponentType, string> = {
  cpu: "CPU",
  vga: "그래픽카드",
  memory: "메모리",
  ssd: "SSD",
  mb: "메인보드",
  power: "파워서플라이",
  case: "케이스",
  cooler: "쿨러",
}

export const componentOrder: ComponentType[] = ["vga", "cpu", "mb", "memory", "ssd", "case", "cooler", "power"]

// 로컬 컴포넌트 옵션 데이터 (rank 속성 포함)
export const componentOptions: Record<ComponentType, ComponentOption[]> = {
  cpu: [
    {
      id: "cpu-1",
      name: "AMD 라이젠5-5세대 7600 (라파엘)",
      price: 238760,
      image: "/placeholder.svg?height=300&width=300",
      description:
        "AMD 라이젠5-5세대 7600 (라파엘) CPU입니다. 고성능 게이밍과 멀티태스킹에 최적화된 프로세서로, 뛰어난 성능과 전력 효율성을 제공합니다.",
      rank: 1,
    },
    {
      id: "cpu-2",
      name: "인텔 코어i7-14세대 14700K (랩터레이크 리프레시)",
      price: 490330,
      image: "/placeholder.svg?height=300&width=300",
      description:
        "인텔 코어i7-14세대 14700K (랩터레이크 리프레시) CPU입니다. 최신 아키텍처로 설계된 고성능 프로세서입니다.",
      rank: 2,
    },
  ],
  vga: [
    {
      id: "vga-1",
      name: "COLORFUL iGame 지포스 RTX 5060 ULTRA DUO OC D6 8GB",
      price: 504000,
      image: "/placeholder.svg?height=300&width=300",
      description:
        "COLORFUL iGame 지포스 RTX 5060 ULTRA DUO OC D6 8GB 그래픽카드입니다. 최신 게임을 고화질로 즐길 수 있는 성능을 제공합니다.",
      rank: 1,
    },
  ],
  memory: [
    {
      id: "memory-1",
      name: "CORSAIR DDR5-6000 CL30 Dominator Titanium BLACK 패키지",
      price: 519330,
      image: "/placeholder.svg?height=300&width=300",
      description:
        "CORSAIR DDR5-6000 CL30 Dominator Titanium BLACK 패키지 메모리입니다. 고속 DDR5 메모리로 시스템 성능을 극대화합니다.",
      rank: 1,
    },
  ],
  ssd: [
    {
      id: "ssd-1",
      name: "Western Digital WD BLACK SN850P 히트싱크 for PS5 M.2 NVMe",
      price: 375000,
      image: "/placeholder.svg?height=300&width=300",
      description:
        "Western Digital WD BLACK SN850P 히트싱크 for PS5 M.2 NVMe SSD입니다. 초고속 로딩과 뛰어난 성능을 제공합니다.",
      rank: 1,
    },
  ],
  mb: [
    {
      id: "mb-1",
      name: "ASUS ROG STRIX X670-A GAMING WIFI 대원씨티에스",
      price: 522800,
      image: "/placeholder.svg?height=300&width=300",
      description:
        "ASUS ROG STRIX X670-A GAMING WIFI 대원씨티에스 메인보드입니다. 최신 AMD 프로세서를 지원하는 고급형 메인보드입니다.",
      rank: 1,
    },
  ],
  power: [
    {
      id: "power-1",
      name: "마이크로닉스 ASTRO II GD 1650W 80PLUS골드 풀모듈러 ATX3.0",
      price: 495150,
      image: "/placeholder.svg?height=300&width=300",
      description:
        "마이크로닉스 ASTRO II GD 1650W 80PLUS골드 풀모듈러 ATX3.0 파워서플라이입니다. 안정적인 전력 공급을 보장합니다.",
      rank: 1,
    },
  ],
  case: [
    {
      id: "case-1",
      name: "Fractal Design Torrent Compact White TG Clear Tint",
      price: 339000,
      image: "/placeholder.svg?height=300&width=300",
      description:
        "Fractal Design Torrent Compact White TG Clear Tint 케이스입니다. 뛰어난 쿨링 성능과 세련된 디자인을 자랑합니다.",
      rank: 1,
    },
  ],
  cooler: [
    {
      id: "cooler-1",
      name: "TRYX TRYX PANORAMA 3D PRO 360 2025",
      price: 517960,
      image: "/placeholder.svg?height=300&width=300",
      description:
        "TRYX TRYX PANORAMA 3D PRO 360 2025 쿨러입니다. 뛰어난 냉각 성능과 RGB 조명으로 시스템을 돋보이게 합니다.",
      rank: 1,
    },
  ],
}
