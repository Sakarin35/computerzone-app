/**
 * tests/gpu-power-connectors.test.cjs
 *
 * 2단계 최종 보완 회귀 테스트.
 *
 * 실행:
 * node tests/gpu-power-connectors.test.cjs
 *
 * Firestore 접근 없음.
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
  compiled,
)(
  mod,
  mod.exports,
)

const {
  normalizeComponent,
} = mod.exports

let passed = 0

function check(
  name,
  specs,
  expected,
) {
  const result = normalizeComponent(
    "vga",
    {
      name,
      specs:
        "칩셋 제조사 NVIDIA\n" +
        specs,
    },
  )

  assert.deepEqual(
    result.specs.powerConnectors,
    expected,
    `${name}: ${
      JSON.stringify(result.specs)
    }`,
  )

  passed++

  console.log(
    `PASS: ${name}`,
  )
}

// 1. RTX 5090 실제 표본에서 발견한 오류
check(
  "RTX 5090 - GPU 길이 혼입 방지",
  "전원 포트 16핀(12V2x6) x1 가로(길이) 246mm",
  ["16핀(12V2x6) x1"],
)

// 2. RTX 4060 Ti 실제 표본에서 발견한 오류
check(
  "RTX 4060 Ti - GPU 길이 혼입 방지",
  "전원 포트 8핀 x1 가로(길이) 251mm",
  ["8핀 x1"],
)

// 3. 하나의 커넥터
check(
  "GPU 8핀 1개",
  "전원 포트 8핀 x1",
  ["8핀 x1"],
)

// 4. 복수 커넥터
check(
  "GPU 8핀 2개 + 6핀 1개",
  "전원 포트 8핀 x2 + 6핀 x1",
  [
    "8핀 x2",
    "6핀 x1",
  ],
)

// 5. 6+2핀 보조전원
check(
  "GPU PCIe 6+2핀 2개",
  "전원 커넥터 8핀(6+2) x2",
  ["8핀(6+2) x2"],
)

// 6. 커넥터 정보가 없는 경우
check(
  "GPU 전원 포트 정보 없음",
  "메모리 용량 8GB 가로(길이) 280mm",
  undefined,
)

// 7. 커넥터 뒤에 그래픽 출력 정보
check(
  "GPU 그래픽 출력 항목 혼입 방지",
  "전원 포트 8핀 x1 그래픽 출력 HDMI 1개 DisplayPort 2개",
  ["8핀 x1"],
)

// 8. 커넥터 정보가 없는 전원 포트
check(
  "GPU 빈 전원 포트",
  "전원 포트 정보 없음",
  undefined,
)

// 9. 같은 커넥터의 중복 표기 제거
check(
  "GPU 커넥터 중복 제거",
  "전원 포트 8핀 x1, 8핀 x1",
  ["8핀 x1"],
)

// 10. 원문에 명시된 개수 표현
check(
  "GPU 8핀 2개",
  "전원 포트 8핀 2개",
  ["8핀 2개"],
)

console.log(
  `PASS: GPU 보조전원 추출 테스트 ${passed}개`,
)
