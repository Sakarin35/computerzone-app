
/**
 * scripts/audit-firestore-catalog.mjs
 *
 * Firestore 제품 규격 데이터 점검.
 *
 * 기본 실행:
 *   node scripts/audit-firestore-catalog.mjs
 *
 * 전체 제품 검사:
 *   node scripts/audit-firestore-catalog.mjs --all
 *
 * Firestore 읽기 전용.
 * 로컬 reports 폴더에 JSON 결과를 저장한다.
 */

import {
  applicationDefault,
  getApps,
  initializeApp,
} from "firebase-admin/app"

import {
  FieldPath,
  getFirestore,
} from "firebase-admin/firestore"

import {
  mkdir,
  writeFile,
} from "node:fs/promises"

const CATEGORIES = [
  "Cpu",
  "M.B",
  "Memory",
  "Vga",
  "SSD",
  "Power",
  "Case",
  "Cooler",
]

const auditAll =
  process.argv.includes("--all")

const maxPerCategory =
  auditAll ? Infinity : 100

const pageSize = 200

if (!getApps().length) {
  initializeApp({
    credential: applicationDefault(),
  })
}

const db = getFirestore()

const report = {
  createdAt:
    new Date().toISOString(),

  mode:
    auditAll
      ? "full"
      : "sample-100",

  categories: {},
}

for (const category of CATEGORIES) {
  const categoryRef = db
    .collection("crawled_components")
    .doc(category)

  const itemsRef =
    categoryRef.collection("items")

  const [
    categoryDoc,
    countResult,
  ] = await Promise.all([
    categoryRef.get(),
    itemsRef.count().get(),
  ])

  const totalDocuments =
    countResult.data().count

  const stats = {
    rootDocumentExists:
      categoryDoc.exists,

    totalDocuments,
    inspectedDocuments: 0,

    missingName: 0,
    invalidPrice: 0,

    missingSpecs: 0,
    nonStringSpecs: 0,
    descriptionAvailableWithoutSpecs: 0,

    existingSpecsData: 0,
    existingSpecsOverrides: 0,

    examples: [],
  }

  let lastDoc = null

  const targetCount = Math.min(
    totalDocuments,
    maxPerCategory,
  )

  while (
    stats.inspectedDocuments <
    targetCount
  ) {
    const remaining =
      targetCount -
      stats.inspectedDocuments

    let currentQuery = itemsRef
      .orderBy(FieldPath.documentId())
      .limit(
        Math.min(
          pageSize,
          remaining,
        ),
      )

    if (lastDoc) {
      currentQuery =
        currentQuery.startAfter(
          lastDoc,
        )
    }

    const snapshot =
      await currentQuery.get()

    if (snapshot.empty) {
      break
    }

    for (
      const item of snapshot.docs
    ) {
      const data = item.data()

      const hasName =
        typeof data.name === "string" &&
        data.name.trim().length > 0

      const validPrice =
        typeof data.price === "number" &&
        Number.isFinite(data.price) &&
        data.price > 0

      const hasSpecs =
        typeof data.specs === "string" &&
        data.specs.trim().length > 0

      if (!hasName) {
        stats.missingName++
      }

      if (!validPrice) {
        stats.invalidPrice++
      }

      if (!hasSpecs) {
        stats.missingSpecs++
      }

      if (
        data.specs != null &&
        typeof data.specs !== "string"
      ) {
        stats.nonStringSpecs++
      }

      if (
        !hasSpecs &&
        typeof data.description === "string" &&
        data.description.trim().length > 0
      ) {
        stats
          .descriptionAvailableWithoutSpecs++
      }

      const isRecord = (value) =>
        value !== null &&
        typeof value === "object" &&
        !Array.isArray(value)

      if (
        isRecord(data.specsData)
      ) {
        stats.existingSpecsData++
      }

      if (
        isRecord(
          data.specsOverrides,
        )
      ) {
        stats.existingSpecsOverrides++
      }

      // 카테고리별 원문 표본.
      // 개인 정보가 아닌 제품 규격만 포함할 것.
      if (
        hasSpecs &&
        stats.examples.length < 2
      ) {
        stats.examples.push({
          productId: item.id,
          specsExcerpt:
            data.specs.slice(
              0,
              1200,
            ),
        })
      }
    }

    stats.inspectedDocuments +=
      snapshot.size

    lastDoc =
      snapshot.docs[
        snapshot.docs.length - 1
      ]
  }

  report.categories[category] =
    stats
}

await mkdir(
  "reports",
  {
    recursive: true,
  },
)

const outputPath =
  "reports/step1-firestore-audit.json"

await writeFile(
  outputPath,
  JSON.stringify(
    report,
    null,
    2,
  ),
  "utf8",
)

console.table(
  Object.entries(
    report.categories,
  ).map(
    ([category, stats]) => ({
      category,
      total:
        stats.totalDocuments,
      inspected:
        stats.inspectedDocuments,
      missingSpecs:
        stats.missingSpecs,
      invalidPrice:
        stats.invalidPrice,
      existingSpecsData:
        stats.existingSpecsData,
    }),
  ),
)

console.log(
  `점검 보고서 생성: ${outputPath}`,
)

console.log(
  "Firestore 데이터 변경 없음",
)
