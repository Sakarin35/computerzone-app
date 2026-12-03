
/**
 * tests/component-categories.test.cjs
 *
 * 실행:
 * node tests/component-categories.test.cjs
 */

const assert =
  require("node:assert/strict")

const fs =
  require("node:fs")

const path =
  require("node:path")

const ts =
  require("typescript")

const filename = path.resolve(
  __dirname,
  "../lib/component-categories.ts",
)

const source = fs.readFileSync(
  filename,
  "utf8",
)

const compiled =
  ts.transpileModule(
    source,
    {
      compilerOptions: {
        module:
          ts.ModuleKind.CommonJS,
        target:
          ts.ScriptTarget.ES2020,
      },
    },
  ).outputText

const moduleObject = {
  exports: {},
}

new Function(
  "module",
  "exports",
  compiled,
)(
  moduleObject,
  moduleObject.exports,
)

const {
  BUILD_SLOTS,
  DB_CATEGORY_IDS,
  DB_CATEGORY_BY_SLOT,
  normalizeBuildSlot,
  getDbCategoryId,
  isBuildSlot,
} = moduleObject.exports

// 정확히 8개 카테고리인지 검사
assert.equal(
  BUILD_SLOTS.length,
  8,
)

assert.equal(
  DB_CATEGORY_IDS.length,
  8,
)

// 중복 Firestore 경로 금지
assert.equal(
  new Set(
    DB_CATEGORY_IDS,
  ).size,
  8,
)

// 모든 내부 슬롯이 정확한 DB ID로 변환되는지 확인
for (
  const [slot, dbCategory]
  of Object.entries(
    DB_CATEGORY_BY_SLOT,
  )
) {
  assert.equal(
    normalizeBuildSlot(slot),
    slot,
  )

  assert.equal(
    normalizeBuildSlot(dbCategory),
    slot,
  )

  assert.equal(
    getDbCategoryId(slot),
    dbCategory,
  )

  assert.equal(
    getDbCategoryId(dbCategory),
    dbCategory,
  )
}

// 과거 코드에서 사용하던 다양한 이름 검사
assert.equal(
  getDbCategoryId("CPU"),
  "Cpu",
)

assert.equal(
  getDbCategoryId("VGA"),
  "Vga",
)

assert.equal(
  getDbCategoryId("메모리"),
  "Memory",
)

assert.equal(
  getDbCategoryId("메인보드"),
  "M.B",
)

assert.equal(
  getDbCategoryId("파워"),
  "Power",
)

assert.equal(
  getDbCategoryId("케이스"),
  "Case",
)

assert.equal(
  getDbCategoryId("쿨러"),
  "Cooler",
)

assert.equal(
  getDbCategoryId("SSD"),
  "SSD",
)

assert.equal(
  getDbCategoryId("GPU"),
  "Vga",
)

// 알 수 없는 분류 거부
assert.equal(
  normalizeBuildSlot("unknown"),
  null,
)

assert.equal(
  getDbCategoryId("unknown"),
  null,
)

assert.equal(
  isBuildSlot("cpu"),
  true,
)

assert.equal(
  isBuildSlot("CPU"),
  false,
)

console.log(
  "PASS: 8개 Firestore 카테고리 매핑 검사",
)
