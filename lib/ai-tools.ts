// PC 빌딩을 위한 AI 함수(Tool) 정의

export const pcBuildingTools = [
  {
    type: "function" as const,
    function: {
      name: "search_components",
      description: "카테고리, 예산, 조건에 맞는 부품을 검색합니다. 벤치마크 데이터가 있는 부품을 우선 반환합니다.",
      parameters: {
        type: "object",
        properties: {
          category: {
            type: "string",
            enum: ["cpu", "vga", "memory", "ssd", "mb", "power", "case", "cooler"],
            description: "부품 카테고리",
          },
          min_price: {
            type: "number",
            description: "최소 가격 (원)",
          },
          max_price: {
            type: "number",
            description: "최대 가격 (원)",
          },
          socket: {
            type: "string",
            description: "CPU 소켓 타입 (LGA1700, AM5 등) - 메인보드 검색시 필수",
          },
          purpose: {
            type: "string",
            enum: ["gaming", "office", "creative", "streaming"],
            description: "용도 (성능 우선순위 결정)",
          },
          limit: {
            type: "number",
            description: "반환할 최대 부품 수 (기본값: 5)",
          },
        },
        required: ["category"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "select_component",
      description: "검색된 부품 중 하나를 최종 선택합니다. 호환성과 벤치마크를 기반으로 선택 이유를 기록합니다.",
      parameters: {
        type: "object",
        properties: {
          category: {
            type: "string",
            enum: ["cpu", "vga", "memory", "ssd", "mb", "power", "case", "cooler"],
            description: "부품 카테고리",
          },
          component_id: {
            type: "string",
            description: "선택할 부품 ID",
          },
          component_name: {
            type: "string",
            description: "선택할 부품 이름",
          },
          reason: {
            type: "string",
            description: "선택 이유 (벤치마크, 호환성, 가성비 등)",
          },
        },
        required: ["category", "component_id", "component_name", "reason"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "get_component_specs",
      description: "부품의 상세 스펙을 가져옵니다 (TDP, 소켓, 클럭, 메모리 지원 등)",
      parameters: {
        type: "object",
        properties: {
          component_id: {
            type: "string",
            description: "부품 ID (예: intel-i7-14700k, rtx-4070-super)",
          },
        },
        required: ["component_id"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "check_compatibility",
      description: "두 부품의 호환성을 검증합니다 (소켓, 전력, 폼팩터 등)",
      parameters: {
        type: "object",
        properties: {
          component_a_id: { type: "string", description: "첫 번째 부품 ID" },
          component_b_id: { type: "string", description: "두 번째 부품 ID" },
        },
        required: ["component_a_id", "component_b_id"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "get_benchmark_data",
      description: "부품의 벤치마크 성능 데이터를 가져옵니다 (게이밍 FPS, 렌더링 점수 등)",
      parameters: {
        type: "object",
        properties: {
          component_id: { type: "string", description: "부품 ID" },
          benchmark_type: {
            type: "string",
            enum: ["gaming_1080p", "gaming_1440p", "gaming_4k", "productivity", "rendering"],
            description: "벤치마크 유형",
          },
        },
        required: ["component_id", "benchmark_type"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "calculate_total_power",
      description: "DB 전력 규격을 읽어 공통 정책의 추정 전력과 권장 PSU를 반환합니다. 미확인은 null, 제조사 권장 출력과 실제 소비전력은 구분합니다.",
      parameters: {
        type: "object",
        properties: {
          component_ids: {
            type: "array",
            items: {
              type: "string",
            },
            description: "부품 ID 배열 (예: ['intel-i7-14700k', 'rtx-4070-super', 'ddr5-32gb-5600'])",
          },
          graphics_mode: { type: "string", enum: ["discrete", "integrated", "unknown"], description: "내장 그래픽 전용 구성은 integrated로 명시하고 CPU의 실제 iGPU 규격도 확인합니다." },
        },
        required: ["component_ids"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "get_price_trend",
      description: "부품의 최근 30일 가격 추이를 가져옵니다",
      parameters: {
        type: "object",
        properties: {
          component_id: { type: "string", description: "부품 ID" },
        },
        required: ["component_id"],
      },
    },
  },
  {
    type: "function" as const,
    function: {
      name: "find_alternative_components",
      description: "비슷한 성능의 대체 부품을 찾습니다",
      parameters: {
        type: "object",
        properties: {
          component_id: { type: "string", description: "기준 부품 ID" },
          price_range_percent: {
            type: "number",
            description: "가격 범위 (기준 가격 대비 ±%)",
            default: 10,
          },
        },
        required: ["component_id"],
      },
    },
  },
]
