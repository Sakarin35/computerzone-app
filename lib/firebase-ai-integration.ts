import { db } from "./firebase"
import { collection, getDocs, query, where, limit } from "firebase/firestore"

export interface ComponentData {
  id: string
  name: string
  price: number
  category: string
  image?: string
  description?: string
  specs?: string
  stock_status?: string
  trend_score?: number
  popularity_score?: number
  brand?: string
  release_year?: number
  // AI 관련 속성 추가 (ai-parts-manager.ts에서 사용)
  performance_rating?: number
  value_rating?: number
  ai_trend_score?: number
  last_ai_analysis?: string
  ai_analysis_version?: string
}

// TrendAnalysis 타입을 더 유연하게 수정
export interface TrendAnalysis {
  [category: string]:
    | {
        total_products: number
        average_price: number
        top_brands: Array<{ brand: string; count: number }>
        recent_products_ratio: number
        price_range: { min: number; max: number }
        sample_products: Array<{
          name: string
          price: number
          brand?: string
          release_year?: number
        }>
      }
    | {
        categories_analyzed: number
        total_products: number
        data_source: string
        analysis_timestamp: string
        firebase_status?: string
      }
    | string
    | undefined
}

// Firebase 데이터 구조 확인 및 디버깅
export async function debugFirebaseStructure(): Promise<void> {
  try {
    console.log("🔍 Firebase 데이터 구조 확인 중...")

    // 가능한 컬렉션 경로들 확인
    const possiblePaths = [
      "items",
      "components",
      "products",
      "parts",
      "crawled_components",
      "crawled_components/Cpu/items",
      "crawled_components/Vga/items",
      "crawled_components/Memory/items",
    ]

    for (const path of possiblePaths) {
      try {
        console.log(`📂 경로 확인: ${path}`)
        const testRef = collection(db, path)
        const testQuery = query(testRef, limit(1))
        const testSnapshot = await getDocs(testQuery)

        if (!testSnapshot.empty) {
          const sampleDoc = testSnapshot.docs[0]
          console.log(`✅ 데이터 발견: ${path}`)
          console.log(`📄 샘플 문서 ID: ${sampleDoc.id}`)
          console.log(`📋 샘플 데이터:`, sampleDoc.data())

          // 카테고리 필드 확인
          const data = sampleDoc.data()
          console.log(`🏷️ 카테고리 필드들:`, {
            category: data.category,
            type: data.type,
            kind: data.kind,
            class: data.class,
          })
        } else {
          console.log(`❌ 데이터 없음: ${path}`)
        }
      } catch (error) {
        console.log(`❌ 경로 오류: ${path} -`, error)
      }
    }
  } catch (error) {
    console.error("❌ Firebase 구조 확인 실패:", error)
  }
}

// 목업 데이터 (Firebase 할당량 초과 시 사용) - AI 관련 속성 추가
const MOCK_COMPONENTS_DATA: Record<string, ComponentData[]> = {
  Cpu: [
    {
      id: "intel-i7-14700k",
      name: "Intel Core i7-14700K 14세대 랩터레이크 리프레시",
      price: 520000,
      category: "Cpu",
      image: "/placeholder.svg?height=300&width=300",
      description: "14세대 인텔 코어 프로세서, 최신 게이밍 성능",
      specs: "20코어 28스레드, 기본 3.4GHz, 최대 5.6GHz, LGA1700",
      brand: "Intel",
      release_year: 2024,
      trend_score: 95,
      popularity_score: 88,
      performance_rating: 92,
      value_rating: 85,
      ai_trend_score: 90,
    },
    {
      id: "amd-ryzen7-7800x3d",
      name: "AMD Ryzen 7 7800X3D 젠4 3D V-Cache",
      price: 580000,
      category: "Cpu",
      image: "/placeholder.svg?height=300&width=300",
      description: "3D V-Cache 기술로 게이밍 최적화",
      specs: "8코어 16스레드, 기본 4.2GHz, 최대 5.0GHz, AM5",
      brand: "AMD",
      release_year: 2023,
      trend_score: 92,
      popularity_score: 90,
      performance_rating: 95,
      value_rating: 88,
      ai_trend_score: 88,
    },
    {
      id: "intel-i5-13600k",
      name: "Intel Core i5-13600K 13세대 랩터레이크",
      price: 350000,
      category: "Cpu",
      image: "/placeholder.svg?height=300&width=300",
      description: "가성비 최고의 게이밍 CPU",
      specs: "14코어 20스레드, 기본 3.5GHz, 최대 5.1GHz, LGA1700",
      brand: "Intel",
      release_year: 2023,
      trend_score: 89,
      popularity_score: 92,
      performance_rating: 88,
      value_rating: 92,
      ai_trend_score: 85,
    },
    {
      id: "amd-ryzen5-7600x",
      name: "AMD Ryzen 5 7600X 젠4 아키텍처",
      price: 280000,
      category: "Cpu",
      image: "/placeholder.svg?height=300&width=300",
      description: "합리적인 가격의 고성능 CPU",
      specs: "6코어 12스레드, 기본 4.7GHz, 최대 5.3GHz, AM5",
      brand: "AMD",
      release_year: 2023,
      trend_score: 85,
      popularity_score: 87,
      performance_rating: 85,
      value_rating: 90,
      ai_trend_score: 82,
    },
  ],
  Vga: [
    {
      id: "rtx-4070-super",
      name: "NVIDIA GeForce RTX 4070 SUPER 16GB",
      price: 750000,
      category: "Vga",
      image: "/placeholder.svg?height=300&width=300",
      description: "최신 Ada Lovelace 아키텍처, 레이트레이싱 지원",
      specs: "16GB GDDR6X, 2475MHz 부스트, DLSS 3.0 지원",
      brand: "NVIDIA",
      release_year: 2024,
      trend_score: 94,
      popularity_score: 91,
      performance_rating: 93,
      value_rating: 87,
      ai_trend_score: 91,
    },
    {
      id: "rtx-4060-ti",
      name: "NVIDIA GeForce RTX 4060 Ti 16GB",
      price: 620000,
      category: "Vga",
      image: "/placeholder.svg?height=300&width=300",
      description: "1440p 게이밍에 최적화된 성능",
      specs: "16GB GDDR6, 2535MHz 부스트, 128bit 메모리 버스",
      brand: "NVIDIA",
      release_year: 2023,
      trend_score: 88,
      popularity_score: 89,
      performance_rating: 86,
      value_rating: 89,
      ai_trend_score: 86,
    },
    {
      id: "rx-7800-xt",
      name: "AMD Radeon RX 7800 XT 16GB",
      price: 680000,
      category: "Vga",
      image: "/placeholder.svg?height=300&width=300",
      description: "RDNA 3 아키텍처, 뛰어난 가성비",
      specs: "16GB GDDR6, 2430MHz 게임 클럭, 256bit 메모리",
      brand: "AMD",
      release_year: 2023,
      trend_score: 86,
      popularity_score: 85,
      performance_rating: 88,
      value_rating: 91,
      ai_trend_score: 84,
    },
    {
      id: "rtx-4080-super",
      name: "NVIDIA GeForce RTX 4080 SUPER 16GB",
      price: 1350000,
      category: "Vga",
      image: "/placeholder.svg?height=300&width=300",
      description: "4K 게이밍을 위한 하이엔드 GPU",
      specs: "16GB GDDR6X, 2550MHz 부스트, 256bit 메모리",
      brand: "NVIDIA",
      release_year: 2024,
      trend_score: 91,
      popularity_score: 82,
      performance_rating: 96,
      value_rating: 78,
      ai_trend_score: 89,
    },
  ],
  Memory: [
    {
      id: "ddr5-32gb-5600",
      name: "G.SKILL Trident Z5 DDR5-5600 32GB (16GBx2)",
      price: 180000,
      category: "Memory",
      image: "/placeholder.svg?height=300&width=300",
      description: "최신 DDR5 메모리, 고성능 게이밍",
      specs: "DDR5-5600, CL36-36-36-96, 1.25V, RGB 라이팅",
      brand: "G.SKILL",
      release_year: 2023,
      trend_score: 90,
      popularity_score: 88,
      performance_rating: 90,
      value_rating: 85,
      ai_trend_score: 87,
    },
    {
      id: "ddr4-32gb-3200",
      name: "Corsair Vengeance LPX DDR4-3200 32GB (16GBx2)",
      price: 120000,
      category: "Memory",
      image: "/placeholder.svg?height=300&width=300",
      description: "검증된 안정성의 DDR4 메모리",
      specs: "DDR4-3200, CL16-18-18-36, 1.35V, 로우 프로파일",
      brand: "Corsair",
      release_year: 2022,
      trend_score: 75,
      popularity_score: 85,
      performance_rating: 78,
      value_rating: 88,
      ai_trend_score: 75,
    },
    {
      id: "ddr5-16gb-6000",
      name: "Kingston FURY Beast DDR5-6000 16GB (8GBx2)",
      price: 110000,
      category: "Memory",
      image: "/placeholder.svg?height=300&width=300",
      description: "고속 DDR5 메모리, 오버클럭 지원",
      specs: "DDR5-6000, CL40-40-40-80, 1.35V, Intel XMP 3.0",
      brand: "Kingston",
      release_year: 2023,
      trend_score: 87,
      popularity_score: 83,
      performance_rating: 88,
      value_rating: 90,
      ai_trend_score: 84,
    },
  ],
  SSD: [
    {
      id: "samsung-980-pro-2tb",
      name: "Samsung 980 PRO NVMe SSD 2TB",
      price: 280000,
      category: "SSD",
      image: "/placeholder.svg?height=300&width=300",
      description: "PCIe 4.0 최고 성능 SSD",
      specs: "2TB, PCIe 4.0 x4, 7000MB/s 읽기, 6900MB/s 쓰기",
      brand: "Samsung",
      release_year: 2023,
      trend_score: 92,
      popularity_score: 90,
      performance_rating: 95,
      value_rating: 82,
      ai_trend_score: 88,
    },
    {
      id: "wd-sn850x-1tb",
      name: "WD Black SN850X NVMe SSD 1TB",
      price: 150000,
      category: "SSD",
      image: "/placeholder.svg?height=300&width=300",
      description: "게이밍 최적화 고성능 SSD",
      specs: "1TB, PCIe 4.0 x4, 7300MB/s 읽기, 6600MB/s 쓰기",
      brand: "Western Digital",
      release_year: 2023,
      trend_score: 89,
      popularity_score: 87,
      performance_rating: 92,
      value_rating: 88,
      ai_trend_score: 85,
    },
  ],
  "M.B": [
    {
      id: "asus-z790-hero",
      name: "ASUS ROG MAXIMUS Z790 HERO",
      price: 680000,
      category: "M.B",
      image: "/placeholder.svg?height=300&width=300",
      description: "최고급 Z790 칩셋 메인보드",
      specs: "LGA1700, DDR5-7800+, PCIe 5.0, WiFi 6E, 10Gb LAN",
      brand: "ASUS",
      release_year: 2023,
      trend_score: 88,
      popularity_score: 82,
      performance_rating: 90,
      value_rating: 75,
      ai_trend_score: 81,
    },
    {
      id: "msi-b650-tomahawk",
      name: "MSI MAG B650 TOMAHAWK WIFI",
      price: 280000,
      category: "M.B",
      image: "/placeholder.svg?height=300&width=300",
      description: "가성비 뛰어난 AM5 메인보드",
      specs: "AM5, DDR5-5200+, PCIe 4.0, WiFi 6, USB 3.2 Gen2",
      brand: "MSI",
      release_year: 2023,
      trend_score: 85,
      popularity_score: 88,
      performance_rating: 85,
      value_rating: 92,
      ai_trend_score: 86,
    },
  ],
  Power: [
    {
      id: "seasonic-focus-850w",
      name: "Seasonic FOCUS GX-850 80PLUS Gold",
      price: 180000,
      category: "Power",
      image: "/placeholder.svg?height=300&width=300",
      description: "고효율 80PLUS Gold 인증 파워",
      specs: "850W, 80PLUS Gold, 풀모듈러, 10년 보증",
      brand: "Seasonic",
      release_year: 2023,
      trend_score: 87,
      popularity_score: 89,
      performance_rating: 88,
      value_rating: 90,
      ai_trend_score: 84,
    },
    {
      id: "corsair-rm750x",
      name: "Corsair RM750x 80PLUS Gold",
      price: 150000,
      category: "Power",
      image: "/placeholder.svg?height=300&width=300",
      description: "안정적인 성능의 모듈러 파워",
      specs: "750W, 80PLUS Gold, 풀모듈러, 저소음 팬",
      brand: "Corsair",
      release_year: 2023,
      trend_score: 84,
      popularity_score: 86,
      performance_rating: 85,
      value_rating: 88,
      ai_trend_score: 82,
    },
  ],
  Case: [
    {
      id: "fractal-torrent-black",
      name: "Fractal Design Torrent Black",
      price: 220000,
      category: "Case",
      image: "/placeholder.svg?height=300&width=300",
      description: "최고의 에어플로우 설계",
      specs: "미드타워, 강화유리, 180mm 팬 x2, USB-C 포트",
      brand: "Fractal Design",
      release_year: 2023,
      trend_score: 86,
      popularity_score: 84,
      performance_rating: 88,
      value_rating: 85,
      ai_trend_score: 83,
    },
    {
      id: "lian-li-o11-dynamic",
      name: "Lian Li O11 Dynamic EVO",
      price: 180000,
      category: "Case",
      image: "/placeholder.svg?height=300&width=300",
      description: "수냉 최적화 프리미엄 케이스",
      specs: "미드타워, 듀얼 강화유리, 360mm 라디에이터 지원",
      brand: "Lian Li",
      release_year: 2023,
      trend_score: 88,
      popularity_score: 87,
      performance_rating: 90,
      value_rating: 82,
      ai_trend_score: 85,
    },
  ],
  Cooler: [
    {
      id: "noctua-nh-d15",
      name: "Noctua NH-D15 듀얼 타워 쿨러",
      price: 120000,
      category: "Cooler",
      image: "/placeholder.svg?height=300&width=300",
      description: "최고 성능의 공랭 쿨러",
      specs: "듀얼 타워, 140mm 팬 x2, LGA1700/AM5 지원",
      brand: "Noctua",
      release_year: 2023,
      trend_score: 89,
      popularity_score: 91,
      performance_rating: 92,
      value_rating: 88,
      ai_trend_score: 87,
    },
    {
      id: "arctic-liquid-freezer-280",
      name: "Arctic Liquid Freezer II 280",
      price: 150000,
      category: "Cooler",
      image: "/placeholder.svg?height=300&width=300",
      description: "가성비 최고의 일체형 수냉",
      specs: "280mm 라디에이터, P14 PWM 팬 x2, 6년 보증",
      brand: "Arctic",
      release_year: 2023,
      trend_score: 87,
      popularity_score: 88,
      performance_rating: 90,
      value_rating: 92,
      ai_trend_score: 86,
    },
  ],
}

// Firebase 연결 상태 확인
async function checkFirebaseConnection(): Promise<boolean> {
  try {
    console.log("🔍 Firebase 연결 상태 확인 중...")
    const testRef = collection(db, "crawled_components")
    const testQuery = query(testRef, limit(1))
    const testSnapshot = await getDocs(testQuery)

    console.log("✅ Firebase 연결 성공")
    return true
  } catch (error: any) {
    console.error("❌ Firebase 연결 실패:", error.message)

    if (error.message.includes("quota") || error.message.includes("exceeded")) {
      console.warn("⚠️ Firebase 할당량 초과 - 목업 데이터 사용")
    }

    return false
  }
}

// 모든 컴포넌트 가져오기 (Firebase 또는 목업 데이터) - 강화된 버전
export async function getAllComponents(): Promise<Record<string, ComponentData[]>> {
  try {
    console.log("🔍 컴포넌트 데이터 가져오기 시작...")

    // Firebase 연결 확인
    const isFirebaseAvailable = await checkFirebaseConnection()

    if (!isFirebaseAvailable) {
      console.log("📦 목업 데이터 사용 중...")
      return MOCK_COMPONENTS_DATA
    }

    // 디버깅 정보 출력
    await debugFirebaseStructure()

    const allComponents: Record<string, ComponentData[]> = {}

    // 방법 1: crawled_components 컬렉션 사용 (기존 fetch-components.ts와 호환)
    try {
      console.log("📦 방법 1: crawled_components 컬렉션에서 데이터 가져오기...")
      const categoriesSnapshot = await getDocs(collection(db, "crawled_components"))

      if (!categoriesSnapshot.empty) {
        const categoryIds = categoriesSnapshot.docs.map((doc) => doc.id)
        console.log(`📂 발견된 카테고리: ${categoryIds.join(", ")}`)

        for (const categoryId of categoryIds) {
          try {
            const itemsCollectionRef = collection(db, "crawled_components", categoryId, "items")
            const itemsQuery = query(itemsCollectionRef, limit(100))
            const componentsSnapshot = await getDocs(itemsQuery)

            if (!componentsSnapshot.empty) {
              const components: ComponentData[] = []
              componentsSnapshot.forEach((doc) => {
                const data = doc.data()
                components.push({
                  id: doc.id,
                  name: data.name || "Unknown",
                  price: typeof data.price === "number" ? data.price : 0,
                  category: categoryId,
                  image: data.image || "/placeholder.svg",
                  description: data.description || "",
                  specs: data.specs || "",
                  brand: extractBrand(data.name || ""),
                  release_year: extractReleaseYear(data.name || ""),
                  trend_score: calculateTrendScore({
                    id: doc.id,
                    name: data.name || "",
                    price: typeof data.price === "number" ? data.price : 0,
                    category: categoryId,
                    brand: extractBrand(data.name || ""),
                    release_year: extractReleaseYear(data.name || ""),
                  }),
                  performance_rating: data.performance_rating || 75,
                  value_rating: data.value_rating || 75,
                  ai_trend_score: data.ai_trend_score || 0,
                })
              })
              allComponents[categoryId] = components
              console.log(`✅ ${categoryId}: ${components.length}개 로드됨`)
            }
          } catch (categoryError) {
            console.error(`❌ ${categoryId} 카테고리 로딩 실패:`, categoryError)
          }
        }
      }
    } catch (error) {
      console.error("❌ 방법 1 실패:", error)
    }

    // 방법 2: items 컬렉션에서 전체 데이터 가져오기
    if (Object.keys(allComponents).length === 0) {
      try {
        console.log("📦 방법 2: items 컬렉션에서 전체 데이터 가져오기...")
        const itemsRef = collection(db, "items")
        const allItemsQuery = query(itemsRef, limit(200))
        const allItemsSnapshot = await getDocs(allItemsQuery)

        if (!allItemsSnapshot.empty) {
          console.log(`📊 전체 문서 수: ${allItemsSnapshot.size}`)
          const categoryMap: Record<string, ComponentData[]> = {}

          allItemsSnapshot.forEach((doc) => {
            const data = doc.data()
            const category = data.category || data.type || data.kind || data.class || "기타"

            if (!categoryMap[category]) {
              categoryMap[category] = []
            }

            categoryMap[category].push({
              id: doc.id,
              name: data.name || "이름 없음",
              price: Number(data.price) || 0,
              category: category,
              image: data.image || data.imageUrl || data.img || "/placeholder.svg",
              description: data.description || data.desc || "",
              specs: data.specs || data.specification || data.spec || "",
              stock_status: data.stock_status || data.status || "available",
              trend_score: Number(data.trend_score) || 0,
              popularity_score: Number(data.popularity_score) || 0,
              brand: extractBrand(data.name || ""),
              release_year: extractReleaseYear(data.name || ""),
              performance_rating: data.performance_rating || 75,
              value_rating: data.value_rating || 75,
              ai_trend_score: data.ai_trend_score || 0,
            })
          })

          Object.assign(allComponents, categoryMap)
          console.log("📊 카테고리별 분류 결과:")
          Object.entries(categoryMap).forEach(([cat, items]) => {
            console.log(`  ${cat}: ${items.length}개`)
          })
        }
      } catch (error) {
        console.error("❌ 방법 2 실패:", error)
      }
    }

    // 데이터가 없으면 목업 데이터 사용
    if (Object.keys(allComponents).length === 0) {
      console.log("📦 Firebase에서 데이터를 가져올 수 없어 목업 데이터 사용")
      return MOCK_COMPONENTS_DATA
    }

    const totalCount = Object.values(allComponents).reduce((sum, arr) => sum + arr.length, 0)
    console.log(`✅ 전체 ${totalCount}개 제품 로드 완료`)

    return allComponents
  } catch (error) {
    console.error("❌ getAllComponents 전체 오류:", error)
    return MOCK_COMPONENTS_DATA
  }
}

// 트렌딩 컴포넌트 가져오기 - 강화된 버전
export async function getTrendingComponents(category: string, limitCount = 20): Promise<ComponentData[]> {
  try {
    console.log(`🔥 ${category} 트렌딩 컴포넌트 가져오기...`)

    // Firebase 연결 확인
    const isFirebaseAvailable = await checkFirebaseConnection()

    if (!isFirebaseAvailable) {
      console.log(`📦 ${category} 목업 데이터 사용`)
      const mockData = MOCK_COMPONENTS_DATA[category] || []
      return mockData.sort((a, b) => (b.trend_score || 0) - (a.trend_score || 0)).slice(0, limitCount)
    }

    // 여러 방법으로 시도
    const attempts = [
      // 방법 1: crawled_components에서 가져오기
      async () => {
        console.log(`🔍 방법 1: crawled_components/${category}/items`)
        const itemsCollectionRef = collection(db, "crawled_components", category, "items")
        const itemsQuery = query(itemsCollectionRef, limit(limitCount * 2))
        const snapshot = await getDocs(itemsQuery)

        if (!snapshot.empty) {
          const components: ComponentData[] = []
          snapshot.forEach((doc) => {
            const data = doc.data()
            const component: ComponentData = {
              id: doc.id,
              name: data.name || "이름 없음",
              price: Number(data.price) || 0,
              category: data.category || category,
              image: data.image || "/placeholder.svg",
              description: data.description || "",
              specs: data.specs || "",
              brand: extractBrand(data.name || ""),
              release_year: extractReleaseYear(data.name || ""),
              performance_rating: data.performance_rating || 75,
              value_rating: data.value_rating || 75,
              ai_trend_score: data.ai_trend_score || 0,
            }
            component.trend_score = calculateTrendScore(component)
            components.push(component)
          })

          return components.sort((a, b) => (b.trend_score || 0) - (a.trend_score || 0)).slice(0, limitCount)
        }
        return []
      },

      // 방법 2: items 컬렉션에서 카테고리 필터링
      async () => {
        console.log(`🔍 방법 2: items 컬렉션에서 ${category} 필터링`)
        const itemsRef = collection(db, "items")

        // 다양한 카테고리 값들 시도
        const possibleCategoryValues = [
          category,
          category.toLowerCase(),
          category.toUpperCase(),
          category.charAt(0).toUpperCase() + category.slice(1),
        ]

        for (const catValue of possibleCategoryValues) {
          try {
            const q = query(itemsRef, where("category", "==", catValue), limit(limitCount * 2))
            const snapshot = await getDocs(q)

            if (!snapshot.empty) {
              console.log(`✅ ${catValue}로 ${snapshot.size}개 문서 발견`)
              const components: ComponentData[] = []

              snapshot.forEach((doc) => {
                const data = doc.data()
                const component: ComponentData = {
                  id: doc.id,
                  name: data.name || "이름 없음",
                  price: Number(data.price) || 0,
                  category: data.category || category,
                  image: data.image || data.imageUrl || "/placeholder.svg",
                  description: data.description || "",
                  specs: data.specs || "",
                  brand: extractBrand(data.name || ""),
                  release_year: extractReleaseYear(data.name || ""),
                  performance_rating: data.performance_rating || 75,
                  value_rating: data.value_rating || 75,
                  ai_trend_score: data.ai_trend_score || 0,
                }
                component.trend_score = calculateTrendScore(component)
                components.push(component)
              })

              return components.sort((a, b) => (b.trend_score || 0) - (a.trend_score || 0)).slice(0, limitCount)
            }
          } catch (error) {
            console.log(`❌ ${catValue} 시도 실패:`, error)
          }
        }
        return []
      },

      // 방법 3: 전체 데이터에서 필터링
      async () => {
        console.log(`🔍 방법 3: 전체 데이터에서 ${category} 필터링`)
        const allComponents = await getAllComponents()

        // 다양한 카테고리 키 시도
        const possibleKeys = [
          category,
          category.toLowerCase(),
          category.toUpperCase(),
          category.charAt(0).toUpperCase() + category.slice(1),
        ]

        for (const key of possibleKeys) {
          if (allComponents[key] && allComponents[key].length > 0) {
            console.log(`✅ ${key}에서 ${allComponents[key].length}개 발견`)
            return allComponents[key].slice(0, limitCount)
          }
        }

        // 부분 매칭 시도
        for (const [key, components] of Object.entries(allComponents)) {
          if (
            key.toLowerCase().includes(category.toLowerCase()) ||
            category.toLowerCase().includes(key.toLowerCase())
          ) {
            console.log(`✅ 부분 매칭: ${key}에서 ${components.length}개 발견`)
            return components.slice(0, limitCount)
          }
        }

        return []
      },
    ]

    // 각 방법을 순차적으로 시도
    for (let i = 0; i < attempts.length; i++) {
      try {
        const result = await attempts[i]()
        if (result.length > 0) {
          console.log(`✅ 방법 ${i + 1} 성공: ${category} ${result.length}개 로드됨`)
          return result
        }
      } catch (error) {
        console.error(`❌ 방법 ${i + 1} 실패:`, error)
      }
    }

    // 모든 방법 실패 시 목업 데이터 사용
    console.log(`📦 Firebase 실패, ${category} 목업 데이터 사용`)
    const mockData = MOCK_COMPONENTS_DATA[category] || []
    return mockData.sort((a, b) => (b.trend_score || 0) - (a.trend_score || 0)).slice(0, limitCount)
  } catch (error) {
    console.error(`❌ getTrendingComponents 전체 오류:`, error)
    return []
  }
}

// 시장 트렌드 생성 - 강화된 버전
export async function generateMarketTrends(): Promise<TrendAnalysis> {
  try {
    console.log("📊 시장 트렌드 데이터 생성 중...")

    const allComponents = await getAllComponents()
    const marketTrends: TrendAnalysis = {}

    if (Object.keys(allComponents).length === 0) {
      console.warn("⚠️ 컴포넌트 데이터가 없어 기본 트렌드 데이터 생성")
      marketTrends.summary = {
        categories_analyzed: 0,
        total_products: 0,
        data_source: "Fallback - No Firebase Data",
        analysis_timestamp: new Date().toISOString(),
        firebase_status: "연결 실패",
      }
      marketTrends.error = "시장 트렌드 생성 실패"
      marketTrends.details = "Firebase에서 데이터를 가져올 수 없습니다."
      return marketTrends
    }

    for (const [category, components] of Object.entries(allComponents)) {
      if (components.length === 0) continue

      // 가격 분석
      const prices = components.map((c) => c.price).filter((p) => p > 0)
      const avgPrice = prices.length > 0 ? prices.reduce((a, b) => a + b, 0) / prices.length : 0

      // 브랜드 분석
      const brandCount: Record<string, number> = {}
      components.forEach((c) => {
        if (c.brand) {
          brandCount[c.brand] = (brandCount[c.brand] || 0) + 1
        }
      })

      // 최신 제품 비율
      const currentYear = new Date().getFullYear()
      const recentProducts = components.filter((c) => c.release_year && c.release_year >= currentYear - 1).length

      marketTrends[category] = {
        total_products: components.length,
        average_price: Math.round(avgPrice),
        top_brands: Object.entries(brandCount)
          .sort(([, a], [, b]) => b - a)
          .slice(0, 3)
          .map(([brand, count]) => ({ brand, count })),
        recent_products_ratio: components.length > 0 ? (recentProducts / components.length) * 100 : 0,
        price_range:
          prices.length > 0
            ? {
                min: Math.min(...prices),
                max: Math.max(...prices),
              }
            : { min: 0, max: 0 },
        sample_products: components.slice(0, 3).map((c) => ({
          name: c.name,
          price: c.price,
          brand: c.brand,
          release_year: c.release_year,
        })),
      }
    }

    const totalProducts = Object.values(allComponents).reduce((sum, arr) => sum + arr.length, 0)
    console.log(
      `✅ 시장 트렌드 데이터 생성 완료: ${Object.keys(marketTrends).length}개 카테고리, ${totalProducts}개 제품`,
    )

    marketTrends.summary = {
      categories_analyzed: Object.keys(marketTrends).length - 1, // summary 제외
      total_products: totalProducts,
      data_source: totalProducts > 50 ? "Firebase + Mock Data" : "Mock Data Only",
      analysis_timestamp: new Date().toISOString(),
      firebase_status: (await checkFirebaseConnection()) ? "연결됨" : "할당량 초과",
    }

    return marketTrends
  } catch (error) {
    console.error("❌ generateMarketTrends 오류:", error)
    const errorResult: TrendAnalysis = {}
    errorResult.error = "시장 트렌드 생성 실패"
    errorResult.details = error instanceof Error ? error.message : String(error)
    errorResult.summary = {
      categories_analyzed: 0,
      total_products: 0,
      data_source: "Error Fallback",
      analysis_timestamp: new Date().toISOString(),
      firebase_status: "오류",
    }
    return errorResult
  }
}

// 브랜드 추출 함수
function extractBrand(name: string): string {
  const brands = [
    "AMD",
    "Intel",
    "NVIDIA",
    "ASUS",
    "MSI",
    "Gigabyte",
    "ASRock",
    "Corsair",
    "Samsung",
    "Kingston",
    "Crucial",
    "Western Digital",
    "Seagate",
    "Cooler Master",
    "Noctua",
    "be quiet!",
    "Fractal Design",
    "EVGA",
    "Zotac",
    "Palit",
    "Gainward",
    "Inno3D",
    "PNY",
    "G.SKILL",
    "Team",
    "Patriot",
    "HyperX",
    "Thermaltake",
    "Seasonic",
    "Arctic",
    "Lian Li",
  ]

  const nameLower = name.toLowerCase()
  for (const brand of brands) {
    if (nameLower.includes(brand.toLowerCase())) {
      return brand
    }
  }

  // 첫 번째 단어를 브랜드로 가정
  const firstWord = name.split(" ")[0] || "Unknown"
  return firstWord.length > 1 ? firstWord : "Unknown"
}

// 출시년도 추출 함수
function extractReleaseYear(name: string): number {
  const currentYear = new Date().getFullYear()

  // 직접적인 년도 매칭
  const yearMatch = name.match(/20\d{2}/)
  if (yearMatch) {
    const year = Number.parseInt(yearMatch[0])
    if (year >= 2020 && year <= currentYear + 1) {
      return year
    }
  }

  // CPU 세대별 추정
  if (name.includes("14세대") || name.includes("14th")) return 2024
  if (name.includes("13세대") || name.includes("13th")) return 2023
  if (name.includes("12세대") || name.includes("12th")) return 2022
  if (name.includes("11세대") || name.includes("11th")) return 2021

  // GPU 세대별 추정
  if (name.includes("RTX 40") || name.includes("RTX40")) return 2023
  if (name.includes("RTX 30") || name.includes("RTX30")) return 2021
  if (name.includes("GTX 16")) return 2019

  // AMD CPU
  if (name.includes("Ryzen 7000") || name.includes("7000시리즈")) return 2022
  if (name.includes("Ryzen 5000") || name.includes("5000시리즈")) return 2021

  // AMD GPU
  if (name.includes("RX 7000") || name.includes("RX7000")) return 2023
  if (name.includes("RX 6000") || name.includes("RX6000")) return 2021

  return currentYear - 1 // 기본값: 작년
}

// 트렌드 점수 계산 함수
function calculateTrendScore(component: ComponentData): number {
  let score = 0

  // 최신성 점수 (40점)
  const currentYear = new Date().getFullYear()
  if (component.release_year) {
    const yearDiff = currentYear - component.release_year
    if (yearDiff === 0)
      score += 40 // 올해 출시
    else if (yearDiff === 1)
      score += 30 // 작년 출시
    else if (yearDiff === 2)
      score += 20 // 2년 전
    else score += 10 // 그 이전
  }

  // 가격 적정성 점수 (30점)
  const price = component.price || 0
  if (price >= 50000 && price <= 500000)
    score += 30 // 적정 가격대
  else if (price >= 30000 && price <= 1000000)
    score += 20 // 허용 가격대
  else score += 10 // 기타

  // 브랜드 점수 (20점)
  const topBrands = ["AMD", "Intel", "NVIDIA", "ASUS", "MSI", "Samsung", "G.SKILL", "Corsair"]
  if (topBrands.includes(component.brand || "")) score += 20
  else score += 10

  // 개인 사용자 적합성 (10점)
  const name = component.name?.toLowerCase() || ""
  if (name.includes("gaming") || name.includes("게이밍")) score += 10
  else if (name.includes("pro") || name.includes("creator")) score += 8
  else if (name.includes("server") || name.includes("enterprise"))
    score -= 10 // 기업용 감점
  else if (name.includes("refurb") || name.includes("중고"))
    score -= 15 // 중고 감점
  else score += 5

  return Math.max(0, score)
}

// 컴포넌트 상세 정보 가져오기
export async function getComponentDetails(componentId: string): Promise<ComponentData | null> {
  try {
    const componentsRef = collection(db, "components")
    const q = query(componentsRef, where("id", "==", componentId), limit(1))
    const snapshot = await getDocs(q)

    if (snapshot.empty) {
      return null
    }

    const doc = snapshot.docs[0]
    return { ...doc.data(), id: doc.id } as ComponentData
  } catch (error) {
    console.error("Error fetching component details:", error)
    return null
  }
}
