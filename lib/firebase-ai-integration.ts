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
      "components/cpu/items",
      "components/vga/items",
      "components/memory/items",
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

// 모든 컴포넌트 가져오기 (실제 Firebase 구조에 맞게)
export async function getAllComponents(): Promise<Record<string, ComponentData[]>> {
  try {
    console.log("🔍 Firebase에서 모든 컴포넌트 데이터 가져오기 시작...")

    // 먼저 구조 확인
    await debugFirebaseStructure()

    const allComponents: Record<string, ComponentData[]> = {}

    // 방법 1: items 컬렉션에서 카테고리별로 가져오기
    try {
      console.log("📦 방법 1: items 컬렉션에서 전체 데이터 가져오기...")
      const itemsRef = collection(db, "items")
      const allItemsQuery = query(itemsRef, limit(200)) // 전체 데이터 가져오기
      const allItemsSnapshot = await getDocs(allItemsQuery)

      console.log(`📊 전체 문서 수: ${allItemsSnapshot.size}`)

      if (!allItemsSnapshot.empty) {
        // 카테고리별로 분류
        const categoryMap: Record<string, ComponentData[]> = {}

        allItemsSnapshot.forEach((doc) => {
          const data = doc.data()
          console.log(`📄 문서 ${doc.id}:`, {
            name: data.name?.substring(0, 30) + "...",
            category: data.category,
            price: data.price,
          })

          // 다양한 카테고리 필드명 시도
          const category = data.category || data.type || data.kind || data.class || "기타"

          if (!categoryMap[category]) {
            categoryMap[category] = []
          }

          categoryMap[category].push({
            id: doc.id,
            name: data.name || "이름 없음",
            price: Number(data.price) || 0,
            category: category,
            image: data.image || data.imageUrl || data.img || "",
            description: data.description || data.desc || "",
            specs: data.specs || data.specification || data.spec || "",
            stock_status: data.stock_status || data.status || "available",
            trend_score: Number(data.trend_score) || 0,
            popularity_score: Number(data.popularity_score) || 0,
            brand: extractBrand(data.name || ""),
            release_year: extractReleaseYear(data.name || ""),
          })
        })

        console.log("📊 카테고리별 분류 결과:")
        Object.entries(categoryMap).forEach(([cat, items]) => {
          console.log(`  ${cat}: ${items.length}개`)
        })

        return categoryMap
      }
    } catch (error) {
      console.error("❌ 방법 1 실패:", error)
    }

    // 방법 2: components 하위 컬렉션에서 가져오기
    try {
      console.log("📦 방법 2: components 하위 컬렉션에서 가져오기...")
      const categories = ["cpu", "vga", "memory", "ssd", "mb", "power", "case", "cooler"]

      for (const category of categories) {
        try {
          const componentRef = collection(db, `components/${category}/items`)
          const componentQuery = query(componentRef, limit(50))
          const componentSnapshot = await getDocs(componentQuery)

          if (!componentSnapshot.empty) {
            const components: ComponentData[] = []
            componentSnapshot.forEach((doc) => {
              const data = doc.data()
              components.push({
                id: doc.id,
                name: data.name || "이름 없음",
                price: Number(data.price) || 0,
                category: category,
                image: data.image || data.imageUrl || "",
                description: data.description || "",
                specs: data.specs || "",
                brand: extractBrand(data.name || ""),
                release_year: extractReleaseYear(data.name || ""),
              })
            })

            allComponents[category] = components
            console.log(`✅ ${category}: ${components.length}개 로드됨`)
          }
        } catch (categoryError) {
          console.error(`❌ ${category} 카테고리 로딩 실패:`, categoryError)
        }
      }
    } catch (error) {
      console.error("❌ 방법 2 실패:", error)
    }

    // 방법 3: 다른 가능한 구조들 시도
    if (Object.keys(allComponents).length === 0) {
      console.log("📦 방법 3: 다른 컬렉션 구조 시도...")

      const alternativePaths = ["products", "parts", "hardware", "pc_components"]

      for (const path of alternativePaths) {
        try {
          const altRef = collection(db, path)
          const altQuery = query(altRef, limit(100))
          const altSnapshot = await getDocs(altQuery)

          if (!altSnapshot.empty) {
            console.log(`✅ ${path}에서 ${altSnapshot.size}개 문서 발견`)

            altSnapshot.forEach((doc) => {
              const data = doc.data()
              const category = data.category || data.type || "기타"

              if (!allComponents[category]) {
                allComponents[category] = []
              }

              allComponents[category].push({
                id: doc.id,
                name: data.name || "이름 없음",
                price: Number(data.price) || 0,
                category: category,
                image: data.image || "",
                description: data.description || "",
                specs: data.specs || "",
                brand: extractBrand(data.name || ""),
                release_year: extractReleaseYear(data.name || ""),
              })
            })
            break
          }
        } catch (error) {
          console.error(`❌ ${path} 시도 실패:`, error)
        }
      }
    }

    const totalCount = Object.values(allComponents).reduce((sum, arr) => sum + arr.length, 0)
    console.log(`✅ 최종 결과: ${totalCount}개 제품 로드 완료`)
    console.log(
      "📊 카테고리별 결과:",
      Object.keys(allComponents).map((cat) => `${cat}: ${allComponents[cat].length}개`),
    )

    return allComponents
  } catch (error) {
    console.error("❌ getAllComponents 전체 오류:", error)
    return {}
  }
}

// 트렌딩 컴포넌트 가져오기 (실제 데이터 구조에 맞게)
export async function getTrendingComponents(category: string, limitCount = 20): Promise<ComponentData[]> {
  try {
    console.log(`🔥 ${category} 트렌딩 컴포넌트 가져오기...`)

    // 여러 방법으로 시도
    const attempts = [
      // 방법 1: items 컬렉션에서 카테고리 필터링
      async () => {
        console.log(`🔍 방법 1: items 컬렉션에서 ${category} 필터링`)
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
                components.push({
                  id: doc.id,
                  name: data.name || "이름 없음",
                  price: Number(data.price) || 0,
                  category: data.category || category,
                  image: data.image || data.imageUrl || "",
                  description: data.description || "",
                  specs: data.specs || "",
                  brand: extractBrand(data.name || ""),
                  release_year: extractReleaseYear(data.name || ""),
                  trend_score: calculateTrendScore({
                    id: doc.id,
                    name: data.name || "",
                    price: Number(data.price) || 0,
                    category: category,
                    brand: extractBrand(data.name || ""),
                    release_year: extractReleaseYear(data.name || ""),
                  }),
                })
              })

              return components.sort((a, b) => (b.trend_score || 0) - (a.trend_score || 0)).slice(0, limitCount)
            }
          } catch (error) {
            console.log(`❌ ${catValue} 시도 실패:`, error)
          }
        }
        return []
      },

      // 방법 2: components 하위 컬렉션
      async () => {
        console.log(`🔍 방법 2: components/${category}/items`)
        const componentRef = collection(db, `components/${category}/items`)
        const q = query(componentRef, limit(limitCount))
        const snapshot = await getDocs(q)

        if (!snapshot.empty) {
          const components: ComponentData[] = []
          snapshot.forEach((doc) => {
            const data = doc.data()
            components.push({
              id: doc.id,
              name: data.name || "이름 없음",
              price: Number(data.price) || 0,
              category: category,
              image: data.image || "",
              description: data.description || "",
              specs: data.specs || "",
              brand: extractBrand(data.name || ""),
              release_year: extractReleaseYear(data.name || ""),
            })
          })
          return components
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

    console.warn(`⚠️ 모든 방법 실패: ${category} 0개 로드됨`)
    return []
  } catch (error) {
    console.error(`❌ getTrendingComponents 전체 오류:`, error)
    return []
  }
}

// 시장 트렌드 생성
export async function generateMarketTrends(): Promise<Record<string, any>> {
  try {
    console.log("📊 시장 트렌드 데이터 생성 중...")

    const allComponents = await getAllComponents()
    const marketTrends: Record<string, any> = {}

    if (Object.keys(allComponents).length === 0) {
      console.warn("⚠️ 컴포넌트 데이터가 없어 기본 트렌드 데이터 생성")
      return {
        message: "Firebase에서 데이터를 가져올 수 없어 기본 분석을 제공합니다.",
        categories_found: 0,
        total_products: 0,
        data_source: "fallback",
      }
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
        })),
      }
    }

    const totalProducts = Object.values(allComponents).reduce((sum, arr) => sum + arr.length, 0)
    console.log(
      `✅ 시장 트렌드 데이터 생성 완료: ${Object.keys(marketTrends).length}개 카테고리, ${totalProducts}개 제품`,
    )

    return {
      ...marketTrends,
      summary: {
        categories_analyzed: Object.keys(marketTrends).length,
        total_products: totalProducts,
        data_source: "Firebase Firestore",
        analysis_timestamp: new Date().toISOString(),
      },
    }
  } catch (error) {
    console.error("❌ generateMarketTrends 오류:", error)
    return {
      error: "시장 트렌드 생성 실패",
      details: error instanceof Error ? error.message : String(error),
    }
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
    "G.Skill",
    "Team",
    "Patriot",
    "HyperX",
    "Thermaltake",
    "Seasonic",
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
  const topBrands = ["AMD", "Intel", "NVIDIA", "ASUS", "MSI", "Samsung"]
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
