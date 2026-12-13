/**
 * STEP 4-B — Firestore 원본 대조 + 결정론적 공학 검증.
 *
 * 직접 견적과 AI 추천 검증 API가 동일한 결과를 사용하도록 단일 진입점을 제공한다.
 * 레거시 validateRecommendedBuild / checkPhysicalCompatibility의 추정 기반
 * 판단은 여기서 병합하지 않는다. 새 검증기는 specsData/Overrides만으로 판정한다.
 * Firestore 읽기만 수행하며 쓰기/삭제하지 않는다.
 */
import { doc, getDoc } from "firebase/firestore"
import { db } from "./firebase"
import { checkEngineeringCompatibility, type EngineeringVerification } from "./engineering-compatibility"
import { assessBuildRequirements, combineVerificationStatus, type RequirementAssessment, type VerificationStatus } from "./build-verification-policy"
import { DB_CATEGORY_BY_SLOT } from "./component-categories"
import type { RamPurchase } from "./recommendation-ram-configuration"
import type { FirebaseComponentData } from "./fetch-components"

export const BUILD_CATEGORIES: Record<string, string> = { ...DB_CATEGORY_BY_SLOT }

export interface DbPartCheck {
  category: string
  id: string
  match: boolean
  nameMatch: boolean
  priceMatch: boolean
  specsMatch: boolean | null
  reason: string
}

export interface BuildDbVerification {
  status: VerificationStatus
  dbStatus: "pass" | "fail"
  compatibility: EngineeringVerification
  requirements: RequirementAssessment
  canonicalComponents: Record<string, FirebaseComponentData>
  configuredComponents?: Record<string, FirebaseComponentData & {ramPurchase?:RamPurchase}>
  quantities?: Record<string, number>
  dbChecks: DbPartCheck[]
  price: { total: number; budgetLimit: number | null; withinBudget: boolean | null }
  errors: string[]
  unverified: string[]
  confirmed: string[]
  verifiedAt: string
}

const equal = (a: string, b: string): boolean =>
  a.trim().replace(/\s+/g, " ").toLowerCase() === b.trim().replace(/\s+/g, " ").toLowerCase()

function asPlainRecord(value: unknown): Record<string, any> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, any> : undefined
}

export async function verifyBuildAgainstDb(args: {
  components: Record<string, FirebaseComponentData>
  budget?: string
  size?: string
  ramMin?: number
  ssdMin?: number
  allowIntegratedGpu?: boolean
  quantities?: Record<string, number>
  readCanonical?: (ids: Record<string,string>) => Promise<Partial<Record<string,FirebaseComponentData>>>
}): Promise<BuildDbVerification> {
  const { components, budget = "", size = "", ramMin = 0, ssdMin = 0, allowIntegratedGpu = false, quantities = {}, readCanonical } = args
  if (!components || typeof components !== "object" || Array.isArray(components)) {
    throw new Error("견적 부품 정보가 올바르지 않습니다.")
  }
  const invalidCategories = Object.keys(components).filter(
    key => !Object.prototype.hasOwnProperty.call(BUILD_CATEGORIES, key),
  )
  if (invalidCategories.length) {
    throw new Error(`지원하지 않는 부품 카테고리: ${invalidCategories.join(", ")}`)
  }

  for (const [slot,q] of Object.entries(quantities)) {
    if (!Object.hasOwn(components,slot) || !(slot === 'memory' ? [1,2,4].includes(q) : q === 1)) throw Error('Unsupported purchase quantity')
  }
  const ids=Object.fromEntries(Object.entries(components).filter(([,p])=>typeof p?.id==='string'&&p.id.trim()&&!/[/\\]/.test(p.id)&&p.id!=='.'&&p.id!=='..').map(([slot,p])=>[slot,p.id]))
  const selected=readCanonical?await readCanonical(ids):null
  const canonical: Record<string, FirebaseComponentData> = {}
  const dbChecks: DbPartCheck[] = []

  await Promise.all(Object.entries(BUILD_CATEGORIES).map(async ([key, dbCategory]) => {
    const part = components[key]
    if (key === "vga" && !part && allowIntegratedGpu) return

    if (!part || typeof part.id !== "string" || !part.id.trim() || /[/\\]/.test(part.id)) {
      dbChecks.push({
        category: key, id: "", match: false, nameMatch: false, priceMatch: false,
        specsMatch: null, reason: part ? "Firestore 문서 ID 누락 또는 형식 오류" : "선택되지 않은 필수 부품",
      })
      return
    }

    const snap = selected?null:await getDoc(doc(db, "crawled_components", dbCategory, "items", part.id))
    if (selected?!selected[key]:!snap?.exists()) {
      dbChecks.push({
        category: key, id: part.id, match: false, nameMatch: false, priceMatch: false,
        specsMatch: null, reason: "해당 문서 ID가 Firestore에 존재하지 않음",
      })
      return
    }
    const data = snap?.data() ?? {}
    const actual: FirebaseComponentData = selected ? selected[key]! : {
      id: snap!.id, category: dbCategory,
      name: String(data.name || ""), price: Number(data.price),
      specs: String(data.specs || ""), description: String(data.description || ""),
      image: data.image || "/placeholder.svg", url: data.url || "",
      specsData: asPlainRecord(data.specsData),
      specsOverrides: asPlainRecord(data.specsOverrides),
      specsMeta: asPlainRecord(data.specsMeta) as FirebaseComponentData["specsMeta"],
      catalogScreening: asPlainRecord(data.catalogScreening) as FirebaseComponentData["catalogScreening"],
    }
    canonical[key] = actual
    const nameMatch = equal(String(part.name || ""), actual.name)
    const priceMatch = Number.isFinite(Number(part.price)) && Number(part.price) === actual.price
    const submittedSpecs = String(part.specs || "").trim()
    const specsMatch = submittedSpecs ? equal(submittedSpecs, actual.specs || "") : null
    const match = part.id === actual.id && nameMatch && priceMatch && specsMatch !== false && Number.isFinite(actual.price) && actual.price > 0
    dbChecks.push({
      category: key, id: part.id, match, nameMatch, priceMatch, specsMatch,
      reason: !Number.isFinite(actual.price) || actual.price <= 0
        ? "DB에 유효한 제품 가격 없음"
        : !nameMatch ? "DB 원본과 제품명이 다름"
        : !priceMatch ? "DB 원본과 가격이 다름 (새 가격 확인 후 다시 선택 필요)"
        : specsMatch === false ? "DB 원본과 제출한 사양 문자열이 다름"
        : specsMatch === null ? "제품명·가격 일치 (입력 사양 생략, DB 원본 사용)"
        : "제품명·가격·사양 일치",
    })
  }))

  // DB matching always uses unit listings. Only a local analysis clone has aggregate RAM values.
  const configured:Record<string,FirebaseComponentData & {ramPurchase?:RamPurchase}>={...canonical}
  const quantityErrors:string[]=[]
  const q=quantities.memory??1
  if(q>1&&canonical.memory){
    const {projectRamPurchase}=await import('./recommendation-ram-configuration')
    const projected=projectRamPurchase(canonical.memory,q as 2|4,canonical.memory.id)
    if(projected)configured.memory={...canonical.memory,...projected}
    else quantityErrors.push('RAM 구매 수량에 대한 구조화 용량·모듈·규격 검증 불가 (2/4개 모듈 구성만 지원)')
  }
  const compatibility = checkEngineeringCompatibility(configured, {
    allowIntegratedGpu, requestedSize: size,
  })
  const priceTotal = Object.entries(canonical).reduce((sum, [slot,part]) =>
    sum + (Number.isFinite(part.price) && part.price > 0 ? part.price*(quantities[slot]??1) : 0), 0)
  const requirements = assessBuildRequirements({ components: configured, total: priceTotal, budget, ramMin, ssdMin })
  const dbStatus: "pass" | "fail" = dbChecks.some(check => !check.match) ? "fail" : "pass"
  const status = combineVerificationStatus(dbStatus, compatibility.status, requirements.status,quantityErrors.length?"fail":"pass")

  return {
    status, dbStatus, compatibility, requirements, canonicalComponents: canonical, configuredComponents:configured, quantities,
    dbChecks: dbChecks.sort((a,b) => a.category.localeCompare(b.category)),
    price: { total: priceTotal, budgetLimit: requirements.budgetLimit, withinBudget: requirements.withinBudget },
    errors: [...new Set([...compatibility.errors, ...requirements.errors,...quantityErrors])],
    unverified: [...new Set([...compatibility.unverified, ...requirements.unverified])],
    confirmed: [...new Set([...compatibility.confirmed, ...requirements.confirmed])],
    verifiedAt: new Date().toISOString(),
  }
}
