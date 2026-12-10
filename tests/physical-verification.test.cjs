
/**
 * tests/physical-verification.test.cjs
 *
 * 실행:
 * node tests/physical-verification.test.cjs
 */

const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")
const ts = require("typescript")

const root = path.resolve(__dirname, "..")
const modules = {}

function load(relative) {
  if (modules[relative]) {
    return modules[relative]
  }

  const pathname = path.join(
    root,
    relative + ".ts",
  )

  const src = fs.readFileSync(
    pathname,
    "utf8",
  )

  const js = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText

  const module = {
    exports: {},
  }

  modules[relative] = module.exports

  const dependencies = {
    "./system-power":"lib/system-power",
    "./power-model-data":"lib/power-model-data",
    "./recommendation-spec-evidence":"lib/recommendation-spec-evidence",
    "./get-mb-socket": "lib/get-mb-socket",
    "./benchmark-data-updated":
      "lib/benchmark-data-updated",
    "./cpu-cooler-eligibility":
      "lib/cpu-cooler-eligibility",
    "./physical-compatibility":
      "lib/physical-compatibility",
    "./recommendation-ranking":
      "lib/recommendation-ranking",
    "./fetch-components":
      "lib/fetch-components",
    "./component-normalization":
      "lib/component-normalization",

    // 1단계 신규 모듈 등록
    "./component-categories":
      "lib/component-categories",
  }

  function stubRequire(name) {
    if (
      name === "./benchmark-data-updated"
    ) {
      return {
        getCpuSocket: (name) => {
          const s = name.toLowerCase()

          if (/i5-?14600/.test(s)) {
            return "LGA1700"
          }

          if (/ryzen.?7.?7800/.test(s)) {
            return "AM5"
          }

          return "Unknown"
        },
      }
    }

    if (
      name === "./recommendation-ranking"
    ) {
      return {
        rankComponentsForRecommendation:
          (arr) =>
            arr.map((x) => ({
              tier:
                /thermal pad/i.test(x.name)
                  ? "excluded"
                  : "standard",
            })),
      }
    }

    if (dependencies[name]) {
      return load(dependencies[name])
    }

    throw new Error(
      "Missing test import " + name,
    )
  }

  new Function(
    "require",
    "module",
    "exports",
    js,
  )(
    stubRequire,
    module,
    module.exports,
  )

  modules[relative] = module.exports

  return module.exports
}

const {
  checkPhysicalCompatibility,
} = load("lib/physical-compatibility")

const {
  validateRecommendedBuild,
} = load("lib/recommendation-build-validator")

const {
  getRamCapacityGb,
  getSsdCapacityGb,
} = load("lib/requirement-capacity")

const part = (
  id,
  name,
  price,
  specs = "",
) => ({
  id,
  name,
  price,
  specs,
  description: "",
})

const build = {
  cpu: part(
    "cpu",
    "Intel Core i5-14600KF",
    280000,
    "인텔 CPU종류 코어 i5 소켓 구분 인텔(소켓1700) 메모리 규격 DDR5",
  ),

  mb: part(
    "mb",
    "COLORFUL B760M-K D5",
    140000,
    "CPU 소켓 인텔(소켓1700) 메모리 종류 DDR5 폼팩터 M-ATX (24.4x24.4cm)",
  ),

  memory: part(
    "ram",
    "DDR5 32GB (16GBx2)",
    120000,
    "사용 장치 데스크탑용 제품 분류 DDR5 메모리 용량 32GB",
  ),

  ssd: part(
    "ssd",
    "SSD 1TB",
    110000,
    "제품분류 내장형SSD 폼팩터 M.2 (2280) 인터페이스 PCIe4.0 용량 1TB",
  ),

  vga: part(
    "gpu",
    "RTX 5060 Ti",
    530000,
    "칩셋 제조사 NVIDIA NVIDIA 칩셋 RTX 5060 Ti 가로(길이) 285mm",
  ),

  power: part(
    "psu",
    "750W ATX Power",
    120000,
    "제품 분류 ATX 파워 정격출력 750W 깊이 160mm",
  ),

  case: part(
    "case",
    "Mini case",
    110000,
    "제품 분류 ATX 케이스\n" +
    "지원보드규격\n" +
    "M-ATX ○ M-ITX ○\n" +
    "VGA 길이 340mm CPU쿨러 높이 170mm\n" +
    "케이스 크기 미니타워 지원파워규격 표준-ATX\n" +
    "파워 장착 길이 200mm",
  ),

  cooler: part(
    "cooler",
    "DEEPCOOL AK400 CPU cooler",
    40000,
    "냉각 방식 공랭 인텔 소켓 LGA1700 ○ 높이 155mm",
  ),
}

const base = checkPhysicalCompatibility(
  build,
)

assert.deepEqual(
  base.errors,
  [],
  base.errors.join("; "),
)

assert.equal(
  getRamCapacityGb(build.memory),
  32,
)

assert.equal(
  getSsdCapacityGb(build.ssd),
  1024,
)

const overall = validateRecommendedBuild(
  build,
  "mid-b",
  false,
  "",
)

assert.equal(
  overall.ok,
  true,
  overall.reasons.join("; "),
)

function expectError(changes, text) {
  const result = checkPhysicalCompatibility({
    ...build,
    ...changes,
  })

  assert.ok(
    result.errors.some(
      (x) => x.includes(text),
    ),
    JSON.stringify(result),
  )
}

// CPU 쿨러가 아닌 상품
expectError(
  {
    cooler: part(
      "thermal",
      "Thermalright ODYSSEY THERMAL PAD",
      15000,
    ),
  },
  "쿨러가 아닌",
)

// GPU 장착 길이 초과
expectError(
  {
    vga: part(
      "gpu",
      "RTX 5060 Ti",
      530000,
      "칩셋 제조사 NVIDIA 가로(길이) 355mm",
    ),
  },
  "GPU 장착 길이 초과",
)

// 파워서플라이 장착 깊이 초과
expectError(
  {
    power: part(
      "psu",
      "750W ATX Power",
      120000,
      "제품 분류 ATX 파워 정격출력 750W 깊이 230mm",
    ),
  },
  "파워서플라이 길이 초과",
)

// 메인보드 케이스 장착 규격 불일치
expectError(
  {
    mb: part(
      "mb",
      "ATX mainboard",
      150000,
      "CPU 소켓 인텔(소켓1700) 메모리 종류 DDR5 폼팩터 ATX",
    ),
  },
  "메인보드의 케이스",
)

// CPU 소켓 불일치
expectError(
  {
    mb: part(
      "mb",
      "AM5 board",
      150000,
      "CPU 소켓 AMD(소켓AM5) 메모리 종류 DDR5 폼팩터 M-ATX",
    ),
  },
  "소켓 불일치",
)

// DDR 세대 불일치
expectError(
  {
    memory: part(
      "ram",
      "DDR4 32GB",
      100000,
      "사용 장치 데스크탑용 제품 분류 DDR4 메모리 용량 32GB",
    ),
  },
  "DDR 규격 불일치",
)

// 실제 규격 정보가 없으면 미확인 처리
const missing = checkPhysicalCompatibility({
  ...build,
  vga: part(
    "gpu",
    "RTX 5060 Ti",
    530000,
    "VRAM 8GB",
  ),
})

assert.ok(
  missing.unverified.some(
    (x) => x.includes("GPU 실제 길이"),
  ),
)

assert.equal(
  missing.errors.some(
    (x) => x.includes("GPU 장착 길이"),
  ),
  false,
)

// 예산 초과 검증
assert.equal(
  validateRecommendedBuild(
    build,
    "mid-low",
  ).ok,
  false,
  "Budget exceeded should be rejected",
)

console.log(
  "PASS: realistic physical conflicts, unknown specifications, budget & capacities",
)
