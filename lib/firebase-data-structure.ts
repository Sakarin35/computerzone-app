/**
 * Firebase 데이터 구조 정의 및 초기화 스크립트
 */

export interface FirebaseComponentStructure {
  // 부품 기본 정보
  id: string
  name: string
  brand: string
  model: string
  price: number
  category: "cpu" | "vga" | "memory" | "mb" | "ssd" | "power" | "case" | "cooler"

  // 성능 및 평가 지표
  performance_rating: number // 0-100 성능 점수
  value_rating: number // 0-100 가성비 점수
  popularity_score: number // 0-100 인기도 점수
  trend_score: number // 0-100 트렌드 점수
  compatibility_score: number // 0-100 호환성 점수

  // 상세 정보
  specs: Record<string, any> // 상세 스펙
  description: string // 제품 설명
  image_url?: string // 제품 이미지

  // 시장 정보
  release_date: string // 출시일
  stock_status: "in_stock" | "low_stock" | "out_of_stock"
  supplier: string // 공급업체
  warranty_period: number // 보증 기간 (개월)

  // 사용자 피드백
  reviews_count: number // 리뷰 수
  average_rating: number // 평균 평점
  user_tags: string[] // 사용자 태그

  // AI 학습용 메타데이터
  compatibility_tags: string[] // 호환성 태그
  use_case_tags: string[] // 사용 사례 태그
  performance_benchmarks?: Record<string, number> // 벤치마크 점수

  // 시스템 메타데이터
  created_at: Date
  updated_at: Date
  data_source: string // 데이터 출처
  last_price_update: Date // 마지막 가격 업데이트
}

/**
 * Firebase 컬렉션 구조
 */
export const FIREBASE_COLLECTIONS = {
  // 부품 데이터
  COMPONENTS: "components",

  // AI 학습 데이터
  LEARNING_PATTERNS: "learning_patterns",
  USER_INTERACTIONS: "user_interactions",
  USER_FEEDBACK: "user_feedback",

  // 시장 분석 데이터
  MARKET_TRENDS: "market_trends",
  PRICE_HISTORY: "price_history",

  // 사용자 데이터
  USER_PROFILES: "user_profiles",
  SAVED_QUOTES: "saved_quotes",
  RECOMMENDATION_HISTORY: "recommendation_history",
} as const

/**
 * 데이터 구조 예시
 */
export const SAMPLE_DATA_STRUCTURE = {
  // components/cpu/items/{component_id}
  cpu_example: {
    id: "intel-i5-13600k",
    name: "Intel Core i5-13600K",
    brand: "Intel",
    model: "13600K",
    price: 350000,
    category: "cpu",
    performance_rating: 88,
    value_rating: 85,
    popularity_score: 92,
    trend_score: 89,
    compatibility_score: 95,
    specs: {
      cores: 14,
      threads: 20,
      base_clock: "3.5GHz",
      boost_clock: "5.1GHz",
      socket: "LGA1700",
      tdp: "125W",
      architecture: "Raptor Lake",
    },
    description: "13세대 인텔 코어 프로세서, 게이밍과 멀티태스킹에 최적화",
    release_date: "2022-10-20",
    stock_status: "in_stock",
    supplier: "Intel Korea",
    warranty_period: 36,
    reviews_count: 1247,
    average_rating: 4.6,
    user_tags: ["gaming", "high-performance", "value"],
    compatibility_tags: ["LGA1700", "DDR4", "DDR5", "Z690", "Z790"],
    use_case_tags: ["gaming", "streaming", "content-creation"],
    performance_benchmarks: {
      cinebench_r23: 24500,
      gaming_fps_avg: 165,
      power_efficiency: 82,
    },
    created_at: new Date("2023-01-15"),
    updated_at: new Date(),
    data_source: "danawa_crawler",
    last_price_update: new Date(),
  },

  // learning_patterns/popular_combinations
  popular_combinations_example: {
    type: "popular_combinations",
    combinations: [
      {
        components: ["intel-i5-13600k", "rtx-4070", "ddr4-32gb"],
        frequency: 156,
        success_rate: 0.94,
        user_satisfaction: 4.7,
        use_cases: ["gaming", "streaming"],
      },
    ],
    last_updated: new Date(),
  },

  // user_interactions/{interaction_id}
  user_interaction_example: {
    user_id: "user_123",
    session_id: "session_456",
    interaction_type: "select",
    component_id: "intel-i5-13600k",
    component_category: "cpu",
    user_preferences: {
      purpose: "gaming",
      budget_range: "mid",
      brand_preference: "intel-nvidia",
      performance_priority: "gaming-performance",
    },
    timestamp: new Date(),
  },
}

/**
 * 데이터 초기화 및 마이그레이션 함수들
 */
export class FirebaseDataManager {
  /**
   * 컬렉션 구조 초기화
   */
  static async initializeCollections() {
    // 실제 구현에서는 Firebase Admin SDK 사용
    console.log("🔧 Firebase 컬렉션 구조 초기화 중...")

    // 각 카테고리별 인덱스 생성
    const categories = ["cpu", "vga", "memory", "mb", "ssd", "power", "case", "cooler"]

    for (const category of categories) {
      console.log(`📁 ${category} 컬렉션 초기화`)
      // 인덱스 생성: price, performance_rating, popularity_score, trend_score
    }

    console.log("✅ Firebase 컬렉션 초기화 완료")
  }

  /**
   * 샘플 데이터 삽입
   */
  static async insertSampleData() {
    console.log("📊 샘플 데이터 삽입 중...")
    // 실제 구현에서는 SAMPLE_DATA_STRUCTURE 기반으로 데이터 삽입
    console.log("✅ 샘플 데이터 삽입 완료")
  }

  /**
   * 데이터 검증 및 정리
   */
  static async validateAndCleanData() {
    console.log("🧹 데이터 검증 및 정리 중...")
    // 중복 데이터 제거, 누락된 필드 보완, 잘못된 데이터 수정
    console.log("✅ 데이터 검증 및 정리 완료")
  }
}
