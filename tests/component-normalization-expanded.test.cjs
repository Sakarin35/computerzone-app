
/**
 * tests/component-normalization-expanded.test.cjs
 *
 * Computerzone 2단계 규격 확장 테스트.
 *
 * 실행:
 * node tests/component-normalization-expanded.test.cjs
 *
 * Firestore 접속 및 쓰기 작업 없음.
 */

const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const ts = require("typescript")

const filename = path.resolve(
  __dirname,
  "../lib/component-normalization.ts",
)

const source = fs.readFileSync(
  filename,
  "utf8",
)

const compiled = ts.transpileModule(
  source,
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  },
).outputText

const mod = {
  exports: {},
}

new Function(
  "module",
  "exports",
  "require",
  compiled,
)(
  mod,
  mod.exports,
  require,
)

const {
  normalizeComponent,
  isEligibleComponent,
} = mod.exports

let passed = 0

function test(name, fn) {
  try {
    fn()
    passed++

    console.log(
      `PASS: ${name}`,
    )
  } catch (error) {
    console.error(
      `FAIL: ${name}`,
    )

    throw error
  }
}

/**
 * 실제 Firestore 전체 점검 보고서에서
 * 확인된 원문 표현을 기반으로 작성한 검사.
 * 원문 전체를 복제한 것은 아니다.
 */

// 1. CPU: AMD EPYC 4584PX 원문 표현
test(
  "CPU 코어·스레드·내장 GPU 미탑재",
  () => {
    const result = normalizeComponent(
      "cpu",
      {
        name:
          "AMD EPYC 4584PX (라파엘)",
        specs: `
제조회사 AMD
AMD CPU종류 EPYC 소켓 구분 AMD(소켓AM5)
코어 수 16코어 스레드 수 32스레드
메모리 규격 DDR5 내장그래픽 내장그래픽:미탑재
기본 클럭 4.2GHz 최대 클럭 5.7GHz
L3 캐시 128MB TDP 120W
`,
      },
    )

    assert.equal(
      result.eligibility.eligible,
      true,
    )

    assert.equal(
      result.specs.cpuBrand,
      "AMD",
    )

    assert.equal(
      result.specs.socket,
      "AM5",
    )

    assert.equal(
      result.specs.coreCount,
      16,
    )

    assert.equal(
      result.specs.threadCount,
      32,
    )

    assert.equal(
      result.specs.hasIntegratedGpu,
      false,
    )

    assert.equal(
      result.specs.cpuTdpW,
      120,
    )
  },
)

// 2. CPU: 내장 GPU 명시적 탑재
test(
  "CPU 내장 GPU 탑재 확인",
  () => {
    const result = normalizeComponent(
      "cpu",
      {
        name: "Intel Core CPU",
        specs: `
인텔 CPU종류 코어 i5
소켓 구분 인텔(소켓1851)
메모리 규격 DDR5
코어 수 14코어 스레드 수 14스레드
내장그래픽 인텔 UHD 그래픽
TDP 65W
`,
      },
    )

    assert.equal(
      result.specs.cpuBrand,
      "Intel",
    )

    assert.equal(
      result.specs.hasIntegratedGpu,
      true,
    )

    assert.equal(
      result.specs.socket,
      "LGA1851",
    )

    assert.equal(
      result.specs.coreCount,
      14,
    )
  },
)

// 3. CPU: 내장 GPU 정보 미확인
test(
  "CPU 내장 GPU 정보가 없으면 미확인",
  () => {
    const result = normalizeComponent(
      "cpu",
      {
        name: "AMD CPU",
        specs: `
AMD CPU종류 라이젠
소켓 구분 AMD(소켓AM5)
메모리 규격 DDR5
`,
      },
    )

    assert.equal(
      result.specs.hasIntegratedGpu,
      undefined,
    )
  },
)

// 4. 메인보드: 실제 제품 규격 표현
test(
  "메인보드 메모리 슬롯·최대 용량·M.2 슬롯",
  () => {
    const result = normalizeComponent(
      "mb",
      {
        name: "AFOX IH110D4-MA5-V2",
        specs: `
기본 사양
제품 분류 인텔 CPU용 세부 칩셋 인텔 H110
CPU 소켓 인텔(소켓1151) 메모리 종류 DDR4
폼팩터 M-ATX (17x19cm)
[메모리]
메모리 속도 2133MHz
메모리 슬롯 2개
메모리 용량 최대 32GB
[저장장치]
M.2 1개 SATA3 3개
`,
      },
    )

    assert.equal(
      result.specs.socket,
      "LGA1151",
    )

    assert.equal(
      result.specs.formFactor,
      "MATX",
    )

    assert.equal(
      result.specs.memorySlots,
      2,
    )

    assert.equal(
      result.specs.maxMemoryGb,
      32,
    )

    assert.equal(
      result.specs.m2Slots,
      1,
    )
  },
)

// 5. RAM: 실제 ADATA 원문 표현
test(
  "RAM 용량·모듈 수·표기 속도",
  () => {
    const result = normalizeComponent(
      "memory",
      {
        name: "ADATA DDR4-3200 CL22",
        specs: `
제조회사 ADATA
사용 장치 데스크탑용 제품 분류 DDR4
메모리 규격 DIMM(UDIMM) 메모리 용량 16GB
동작클럭(대역폭) 3200MHz (PC4-25600)
램타이밍 CL22-22-22
램개수 1개
`,
      },
    )

    assert.equal(
      result.eligibility.eligible,
      true,
    )

    assert.equal(
      result.specs.ddr,
      "DDR4",
    )

    assert.equal(
      result.specs.capacityGb,
      16,
    )

    assert.equal(
      result.specs.moduleCount,
      1,
    )

    assert.equal(
      result.specs.speedMtS,
      3200,
    )
  },
)

// 6. RAM: 키트 총 용량 중복 계산 방지
test(
  "RAM 32GB 2개 구성은 64GB로 계산하지 않음",
  () => {
    const result = normalizeComponent(
      "memory",
      {
        name:
          "DDR5 32GB (16GBx2)",
        specs: `
사용 장치 데스크탑용
제품 분류 DDR5
메모리 용량 32GB
램개수 2개
`,
      },
    )

    assert.equal(
      result.specs.capacityGb,
      32,
    )

    assert.equal(
      result.specs.moduleCount,
      2,
    )
  },
)

// 7. GPU: 실제 AFOX RX 580 원문 표현
test(
  "GPU VRAM·칩셋 제조사·모델·보조전원",
  () => {
    const result = normalizeComponent(
      "vga",
      {
        name:
          "AFOX 라데온 RX 580 2048SP D5 8GB",
        specs: `
제조회사 AFOX
칩셋 제조사 AMD(ATi)
제품 시리즈 라데온 RX 500
AMD 칩셋 RX 580 2048SP 인터페이스 PCIe3.0x16
권장 파워용량 정격파워400W 이상 전원 포트 8핀 x1
칩셋 사양
부스트클럭 1244MHz 스트림 프로세서 2048개
메모리 사양
메모리 종류 GDDR5 메모리 클럭 7000MHz
메모리 용량 8GB 메모리 버스 256-bit
`,
      },
    )

    assert.equal(
      result.eligibility.eligible,
      true,
    )

    assert.equal(
      result.specs.chipsetBrand,
      "AMD",
    )

    assert.equal(
      result.specs.vramGb,
      8,
    )

    assert.equal(
      result.specs.gpuModel,
      "RX 580 2048SP",
    )

    assert.equal(
      result.specs.gpuRecommendedPsuW,
      400,
    )

    assert.deepEqual(
      result.specs.powerConnectors,
      ["8핀 x1"],
    )
  },
)

// 8. GPU: VRAM 보조 표기 및 슬롯 두께
test(
  "GPU VRAM 보조 표기 및 슬롯 두께",
  () => {
    const result = normalizeComponent(
      "vga",
      {
        name: "NVIDIA GPU",
        specs: `
칩셋 제조사 NVIDIA
NVIDIA 칩셋 RTX 5070 Ti
VRAM 16GB
두께 2.5슬롯
사용 전력 285W
`,
      },
    )

    assert.equal(
      result.specs.chipsetBrand,
      "NVIDIA",
    )

    assert.equal(
      result.specs.vramGb,
      16,
    )

    assert.equal(
      result.specs.gpuThicknessSlots,
      2.5,
    )

    assert.equal(
      result.specs.gpuPowerW,
      285,
    )
  },
)

// 9. SSD: 실제 ADATA FALCON 원문 표현
test(
  "SSD 용량·인터페이스·표기 읽기·쓰기 속도",
  () => {
    const result = normalizeComponent(
      "ssd",
      {
        name: "ADATA FALCON M.2 NVMe",
        specs: `
[기본사양]
제품분류 내장형SSD 폼팩터 M.2 (2280)
인터페이스 PCIe3.0x4 (32GT/s)
프로토콜 NVMe 1.3
용량 512GB 메모리 타입 TLC
[성능]
순차읽기 3,100MB/s 순차쓰기 1,500MB/s
`,
      },
    )

    assert.equal(
      result.eligibility.eligible,
      true,
    )

    assert.equal(
      result.specs.capacityGb,
      512,
    )

    assert.equal(
      result.specs.pcieGeneration,
      3,
    )

    assert.equal(
      result.specs.interfaceType,
      "M.2 (2280)",
    )

    assert.equal(
      result.specs.advertisedReadMBps,
      3100,
    )

    assert.equal(
      result.specs.advertisedWriteMBps,
      1500,
    )
  },
)

// 10. SSD: 1TB 용량 정규화
test(
  "SSD 1TB는 1024GB로 정규화",
  () => {
    const result = normalizeComponent(
      "ssd",
      {
        name: "NVMe SSD 1TB",
        specs: `
제품분류 내장형SSD
폼팩터 M.2 (2280)
인터페이스 PCIe4.0x4
용량 1TB
`,
      },
    )

    assert.equal(
      result.specs.capacityGb,
      1024,
    )
  },
)

// 11. SSD 주변기기 제외
test(
  "SSD 변환 가이드는 내장 SSD가 아님",
  () => {
    const result = normalizeComponent(
      "ssd",
      {
        name:
          "2.5 to 3.5 하드 변환가이드",
        specs: `
제품분류 SSD/HDD 주변기기
상세분류 변환 가이드
크기 변환 2.5형→3.5형
`,
      },
    )

    assert.equal(
      result.eligibility.eligible,
      false,
    )

    assert.equal(
      result.eligibility.type,
      "ssd-accessory",
    )
  },
)

// 12. 케이스: 실제 1stPlayer 원문 표현
test(
  "케이스 지원 보드·크기·장착 치수",
  () => {
    const result = normalizeComponent(
      "case",
      {
        name:
          "1stPlayer GM7 ARGB BTF",
        specs: `
제품 분류 ATX 케이스
지원보드규격
ATX ○ ATX (후면커넥터) ○
M-ATX ○ M-ATX (후면커넥터) ○
ITX ○
VGA 길이 420mm CPU쿨러 높이 180mm
케이스 크기 미들타워
파워 장착 길이 220mm
라디에이터(상단) 최대360mm, 280mm
`,
      },
    )

    assert.equal(
      result.eligibility.eligible,
      true,
    )

    assert.deepEqual(
      result.specs.supportedMotherboards,
      ["ATX", "MATX", "ITX"],
    )

    assert.equal(
      result.specs.caseSize,
      "미들타워",
    )

    assert.equal(
      result.specs.maxGpuLengthMm,
      420,
    )

    assert.equal(
      result.specs.maxCoolerHeightMm,
      180,
    )

    assert.equal(
      result.specs.maxPsuLengthMm,
      220,
    )

    assert.deepEqual(
      result.specs.supportedRadiatorClassesMm,
      [360, 280],
    )
  },
)

// 13. 미니타워와 ITX 규격 구별
test(
  "미니타워는 곧 ITX 전용 케이스가 아님",
  () => {
    const result = normalizeComponent(
      "case",
      {
        name: "Mini Tower",
        specs: `
제품 분류 ATX 케이스
지원보드규격
M-ATX ○ M-ITX ○
VGA 길이 320mm
케이스 크기 미니타워
`,
      },
    )

    assert.equal(
      result.specs.caseSize,
      "미니타워",
    )

    assert.deepEqual(
      result.specs.supportedMotherboards,
      ["MATX", "ITX"],
    )
  },
)

// 14. 수랭 CPU 쿨러
test(
  "수랭 쿨러 라디에이터 규격·두께",
  () => {
    const result = normalizeComponent(
      "cooler",
      {
        name:
          "1stPlayer TS4 360 ARGB",
        specs: `
냉각 방식 수랭 A/S기간 5년
인텔 소켓
LGA1851 ○ LGA1700 ○
AMD 소켓
AM5 ○ AM4 ○
라디에이터 3열
라디에이터 길이 394mm
라디에이터 두께 27mm
`,
      },
    )

    assert.equal(
      result.eligibility.eligible,
      true,
    )

    assert.equal(
      result.specs.coolerType,
      "liquid",
    )

    assert.equal(
      result.specs.radiatorClassMm,
      360,
    )

    assert.equal(
      result.specs.radiatorLengthMm,
      394,
    )

    assert.equal(
      result.specs.radiatorThicknessMm,
      27,
    )

    assert.ok(
      result.specs.sockets.includes(
        "AM5",
      ),
    )
  },
)

// 15. 팬 허브는 CPU 쿨러가 아님
test(
  "팬 허브 제외",
  () => {
    const result = normalizeComponent(
      "cooler",
      {
        name:
          "3RSYS CH10 ARGB AND PWM HUB",
        specs: `
제품 종류 팬컨트롤러
색상 블랙
컨트롤러 유형
팬허브 ○ RGB허브 ○
입력단자 PWM ○
`,
      },
    )

    assert.equal(
      result.eligibility.eligible,
      false,
    )
  },
)

// 16. 정보가 없는 경우 임의 값 생성 금지
test(
  "미확인 규격은 임의로 채우지 않음",
  () => {
    const result = normalizeComponent(
      "vga",
      {
        name: "Unknown GPU",
        specs:
          "칩셋 제조사 NVIDIA",
      },
    )

    assert.equal(
      result.specs.chipsetBrand,
      "NVIDIA",
    )

    assert.equal(
      result.specs.vramGb,
      undefined,
    )

    assert.equal(
      result.specs.gpuLengthMm,
      undefined,
    )

    assert.equal(
      result.specs.gpuPowerW,
      undefined,
    )
  },
)

// 17. 기존 isEligibleComponent 호출 형식
test(
  "기존 적격성 검사 API 유지",
  () => {
    const ok = isEligibleComponent(
      "memory",
      {
        name: "DDR5 Desktop RAM",
        specs:
          "사용 장치 데스크탑용 제품 분류 DDR5 메모리 용량 16GB",
      },
    )

    assert.equal(ok, true)
  },
)

console.log(
  `PASS: 2단계 규격 확장 테스트 ${passed}개`,
)
