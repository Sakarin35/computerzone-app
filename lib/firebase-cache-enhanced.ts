import {
  sharedBrowserCatalogEnabled,
  fetchComponents as originalFetchComponents,
  fetchComponentsByCategory as originalFetchComponentsByCategory,
  type FirebaseComponentData,
} from "./fetch-components"
import { performanceTracker } from "./performance-tracker"
import { cacheMonitor } from "./cache-monitor"

// 브라우저 localStorage를 활용한 영구 캐시
class EnhancedComponentCache {
  private static instance: EnhancedComponentCache
  private memoryCache: Map<string, { data: any; timestamp: number }> = new Map()
  private readonly MEMORY_CACHE_DURATION = 10 * 60 * 1000 // 10분
  private readonly STORAGE_CACHE_DURATION = 60 * 60 * 1000 // 1시간
  private readonly STORAGE_PREFIX = "pc_cache_"

  static getInstance(): EnhancedComponentCache {
    if (!EnhancedComponentCache.instance) {
      EnhancedComponentCache.instance = new EnhancedComponentCache()
    }
    return EnhancedComponentCache.instance
  }

  private getFromMemory(key: string): any | null {
    const cached = this.memoryCache.get(key)
    if (!cached) {
      console.log(`[v0] 메모리 캐시 미스: ${key}`)
      return null
    }

    const isExpired = Date.now() - cached.timestamp > this.MEMORY_CACHE_DURATION
    if (isExpired) {
      console.log(`[v0] 메모리 캐시 만료: ${key}`)
      this.memoryCache.delete(key)
      return null
    }

    console.log(`[v0] ✅ 메모리 캐시 히트: ${key}`)
    return cached.data
  }

  private getFromStorage(key: string): any | null {
    try {
      const storageKey = this.STORAGE_PREFIX + key
      const cached = localStorage.getItem(storageKey)
      if (!cached) {
        console.log(`[v0] localStorage 캐시 미스: ${key}`)
        return null
      }

      const parsed = JSON.parse(cached)
      const isExpired = Date.now() - parsed.timestamp > this.STORAGE_CACHE_DURATION

      if (isExpired) {
        console.log(`[v0] localStorage 캐시 만료: ${key}`)
        localStorage.removeItem(storageKey)
        return null
      }

      console.log(`[v0] ✅ localStorage 캐시 히트: ${key}`)
      return parsed.data
    } catch (error) {
      console.error("[v0] Storage cache error:", error)
      return null
    }
  }

  // 캐시에서 데이터 가져오기 (메모리 → localStorage 순서)
  get(key: string): { data: any; source: "memory" | "storage" | null } {
    console.log(`[v0] 캐시 조회 시작: ${key}`)

    // 1. 메모리 캐시 확인
    const memoryData = this.getFromMemory(key)
    if (memoryData) {
      console.log(`[v0] Level 1 (메모리) 사용: ${key}`)
      return { data: memoryData, source: "memory" }
    }

    // 2. localStorage 캐시 확인
    const storageData = this.getFromStorage(key)
    if (storageData) {
      console.log(`[v0] Level 2 (localStorage) 사용: ${key}`)
      // 메모리 캐시에도 저장
      this.setMemory(key, storageData)
      return { data: storageData, source: "storage" }
    }

    console.log(`[v0] Level 3 (Firebase) 필요: ${key}`)
    return { data: null, source: null }
  }

  private setMemory(key: string, data: any): void {
    this.memoryCache.set(key, {
      data,
      timestamp: Date.now(),
    })
    console.log(`[v0] 메모리 캐시 저장: ${key}`)
  }

  private setStorage(key: string, data: any): void {
    try {
      const storageKey = this.STORAGE_PREFIX + key
      const cacheData = {
        data,
        timestamp: Date.now(),
      }
      localStorage.setItem(storageKey, JSON.stringify(cacheData))
      console.log(`[v0] localStorage 캐시 저장: ${key}`)
    } catch (error) {
      console.error("[v0] Storage cache save error:", error)
    }
  }

  // 캐시에 데이터 저장 (메모리 + localStorage)
  set(key: string, data: any): void {
    console.log(`[v0] 캐시 저장: ${key}, 데이터 크기: ${JSON.stringify(data).length} bytes`)
    this.setMemory(key, data)
    this.setStorage(key, data)
  }

  // 캐시 상태 확인
  getStats(): { memory: number; storage: number; keys: string[] } {
    const storageKeys = Object.keys(localStorage).filter((key) => key.startsWith(this.STORAGE_PREFIX))

    return {
      memory: this.memoryCache.size,
      storage: storageKeys.length,
      keys: Array.from(this.memoryCache.keys()),
    }
  }

  // 캐시 초기화
  clear(): void {
    console.log("[v0] 캐시 전체 초기화")
    this.memoryCache.clear()

    // localStorage 캐시도 초기화
    const keysToRemove = Object.keys(localStorage).filter((key) => key.startsWith(this.STORAGE_PREFIX))
    keysToRemove.forEach((key) => {
      localStorage.removeItem(key)
      console.log(`[v0] localStorage 삭제: ${key}`)
    })
  }
}

const cache = EnhancedComponentCache.getInstance()

// 🚀 향상된 fetchComponents (성능 측정 + 강화된 캐시)
export async function fetchComponentsWithEnhancedCache(): Promise<Record<string, FirebaseComponentData[]>> {
  if(sharedBrowserCatalogEnabled())return originalFetchComponents()
  const cacheKey = "step4_full_catalog_v1_all_components"
  console.log(`[v0] fetchComponentsWithEnhancedCache 호출: ${cacheKey}`)

  const startTime = cacheMonitor.startRequest()
  const tracking = performanceTracker.startTracking("fetchComponents")

  // 캐시에서 먼저 확인
  const cached = cache.get(cacheKey)
  if (cached.data) {
    const cacheLevel = cached.source === "memory" ? 1 : 2
    console.log(`[v0] 캐시에서 데이터 반환: Level ${cacheLevel}`)
    cacheMonitor.recordHit(cacheLevel)
    cacheMonitor.endRequest(startTime)
    cacheMonitor.saveStats()
    performanceTracker.endTracking(tracking, cacheLevel, true)
    return cached.data
  }

  // 캐시에 없으면 Firebase에서 가져오기
  console.log(`[v0] Firebase에서 데이터 가져오기`)
  const data = await originalFetchComponents()

  // 성공적으로 데이터를 가져왔으면 캐시에 저장
  if (data && ["Cpu", "M.B", "Memory", "Vga", "SSD", "Power", "Case", "Cooler"].every(category => Array.isArray(data[category]))) {
    console.log(`[v0] Firebase 데이터 수신: ${Object.keys(data).length}개 카테고리`)
    cache.set(cacheKey, data)
  }

  cacheMonitor.recordHit(3)
  cacheMonitor.endRequest(startTime)
  cacheMonitor.saveStats()
  performanceTracker.endTracking(tracking, 3, true)

  return data
}

// 🚀 향상된 fetchComponentsByCategory
export async function fetchComponentsByCategoryWithEnhancedCache(category: string): Promise<FirebaseComponentData[]> {
  if(sharedBrowserCatalogEnabled())return originalFetchComponentsByCategory(category)
  const all=cache.get("step4_full_catalog_v1_all_components").data
  if(all&&Array.isArray(all[category]))return structuredClone(all[category])
  const cacheKey = `step4_full_catalog_v1_category_${category}`
  console.log(`[v0] fetchComponentsByCategoryWithEnhancedCache 호출: ${cacheKey}`)

  const startTime = cacheMonitor.startRequest()
  const tracking = performanceTracker.startTracking("fetchComponentsByCategory", category)

  // 캐시에서 먼저 확인
  const cached = cache.get(cacheKey)
  if (cached.data) {
    const cacheLevel = cached.source === "memory" ? 1 : 2
    console.log(`[v0] 캐시에서 데이터 반환: Level ${cacheLevel}, ${cached.data.length}개 부품`)
    cacheMonitor.recordHit(cacheLevel)
    cacheMonitor.endRequest(startTime)
    cacheMonitor.saveStats()
    performanceTracker.endTracking(tracking, cacheLevel, true, cached.data.length)
    return cached.data
  }

  // 캐시에 없으면 Firebase에서 가져오기
  console.log(`[v0] Firebase에서 ${category} 데이터 가져오기`)
  const data = await originalFetchComponentsByCategory(category)

  // 성공적으로 데이터를 가져왔으면 캐시에 저장
  if (data && data.length > 0) {
    console.log(`[v0] Firebase 데이터 수신: ${data.length}개 부품`)
    cache.set(cacheKey, data)
  } else {
    console.warn(`[v0] ⚠️ Firebase에서 데이터를 받지 못함: ${category}`)
  }

  cacheMonitor.recordHit(3)
  cacheMonitor.endRequest(startTime)
  cacheMonitor.saveStats()
  performanceTracker.endTracking(tracking, 3, true, data.length)

  return data
}

// 캐시 관리 함수들
export function getEnhancedCacheStats() {
  return cache.getStats()
}

export function clearEnhancedCache() {
  cache.clear()
}

// 기존 함수들도 그대로 export (호환성 유지)
export {
  fetchComponents as fetchComponentsOriginal,
  fetchComponentsByCategory as fetchComponentsByCategoryOriginal,
  fetchComponentById,
} from "./fetch-components"
export type { FirebaseComponentData } from "./fetch-components"
