import { doc, getDoc } from "firebase/firestore"
import { db } from "./firebase"
import { validateRecommendedBuild, budgetLimit } from "./recommendation-build-validator"
import { checkPhysicalCompatibility } from "./physical-compatibility"
import type { FirebaseComponentData } from "./fetch-components"
import { getRamCapacityGb, getSsdCapacityGb } from "./requirement-capacity"

export const BUILD_CATEGORIES: Record<string, string> = {
  cpu:"Cpu", vga:"Vga", mb:"M.B", memory:"Memory", ssd:"SSD", power:"Power", case:"Case", cooler:"Cooler",
}
export interface DbPartCheck {
  category: string; id: string; match: boolean; nameMatch: boolean; priceMatch: boolean;
  specsMatch: boolean | null; reason: string
}
export interface BuildDbVerification {
  status: "pass" | "fail" | "unverified"
  canonicalComponents: Record<string, FirebaseComponentData>
  dbChecks: DbPartCheck[]
  price: { total: number; budgetLimit: number | null; withinBudget: boolean | null }
  errors: string[]; unverified: string[]; confirmed: string[]; verifiedAt: string
}
const equal = (a: string, b: string) => a.trim().replace(/\s+/g," ").toLowerCase() === b.trim().replace(/\s+/g," ").toLowerCase()

// 본 함수는 신뢰할 수 없는 사용자 입력을 Firestore ID에 맞춰 다시 불러온 뒤 판정한다.
export async function verifyBuildAgainstDb(args: {
  components: Record<string, FirebaseComponentData>, budget?: string, size?: string,
  ramMin?: number, ssdMin?: number, allowIntegratedGpu?: boolean,
}): Promise<BuildDbVerification> {
  const { components, budget = "", size = "", ramMin = 0, ssdMin = 0, allowIntegratedGpu = false } = args
  const canonical: Record<string, FirebaseComponentData> = {}
  const dbChecks: DbPartCheck[] = []
  const suppliedKeys = Object.keys(components || {})
  const invalidCategories = suppliedKeys.filter(k => !(k in BUILD_CATEGORIES))
  if (invalidCategories.length) throw new Error(`지원하지 않는 부품 카테고리: ${invalidCategories.join(", ")}`)

  await Promise.all(Object.entries(BUILD_CATEGORIES).map(async ([key, dbCategory]) => {
    const part = components[key]
    // 내장 그래픽을 쓰는 사무용 견적에는 VGA가 없을 수 있음.
    if (key === "vga" && !part && allowIntegratedGpu) return
    if (!part?.id || /[/\\]/.test(part.id)) {
      dbChecks.push({category:key,id:"",match:false,nameMatch:false,priceMatch:false,specsMatch:null,reason:"부품 누락 또는 ID 형식 오류"})
      return
    }
    const snap = await getDoc(doc(db, "crawled_components", dbCategory, "items",part.id))
    if (!snap.exists()) {
      dbChecks.push({category:key,id:part.id,match:false,nameMatch:false,priceMatch:false,specsMatch:null,reason:"DB에 해당 문서 ID 없음"})
      return
    }
    const data = snap.data()
    const actual: FirebaseComponentData = {
      id:snap.id, category:dbCategory, name:String(data.name||""), price:Number(data.price),
      specs:String(data.specs||""), description:String(data.description||""), image:data.image || "/placeholder.svg", url:data.url || "",
    }
    canonical[key] = actual
    const nameMatch = equal(String(part.name || ""),actual.name)
    const priceMatch = Number(part.price) === actual.price
    const submittedSpecs = String(part.specs || "").trim()
    // specs 미전달 시 일치 여부는 미평가: 일치라고 보고하지 않는다.
    const specsMatch = !submittedSpecs ? null : equal(submittedSpecs,actual.specs)
    const match = nameMatch && priceMatch && specsMatch !== false && Number.isFinite(actual.price) && actual.price > 0
    dbChecks.push({ category:key,id:part.id,match,nameMatch,priceMatch,specsMatch,
      reason:!match?"모델명·가격·사양 불일치 또는 잘못된 DB 가격":specsMatch === null?"모델명·가격 일치, 입력 사양 미제공":"모델명·가격·사양 일치" })
  }))

  const strict = validateRecommendedBuild(canonical,budget || "high",allowIntegratedGpu,size)
  const physical = checkPhysicalCompatibility(canonical,size)
  const issues: string[] = [...strict.reasons]
  const unverified = [...strict.unverified]
  const ramCapacity = getRamCapacityGb(canonical.memory)
  if (ramMin > 0) {
    if (ramCapacity === null) unverified.push(`RAM 용량 ${ramMin}GB 충족 여부 확인 필요`)
    else if (ramCapacity < ramMin) issues.push(`최소 RAM ${ramMin}GB 미충족: ${ramCapacity}GB`)
  }
  const ssdCapacity = getSsdCapacityGb(canonical.ssd)
  if (ssdMin > 0) {
    if (ssdCapacity === null) unverified.push(`SSD 용량 ${ssdMin}GB 충족 여부 확인 필요`)
    else if (ssdCapacity < ssdMin) issues.push(`최소 SSD ${ssdMin}GB 미충족: ${ssdCapacity}GB`)
  }
  if (dbChecks.some(c=>c.specsMatch===null && c.match)) unverified.push("일부 부품의 사양 문자열은 입력값과 대조하지 못함(원본 DB 사양 사용)")
  const limit = budget ? budgetLimit(budget) : Infinity
  const budgetKnown = budget ? Number.isFinite(limit) : false
  if (budget && !budgetKnown) unverified.push("예산 상한 미정: 초과 여부 평가 불가")
  const status = issues.length || dbChecks.some(c=>!c.match) ? "fail" : unverified.length ? "unverified" : "pass"
  return {
    status, canonicalComponents:canonical,
    dbChecks:dbChecks.sort((a,b)=>a.category.localeCompare(b.category)),
    price:{total:strict.total,budgetLimit:budgetKnown?limit:null,withinBudget:budgetKnown?strict.total<=limit:null},
    errors:[...new Set(issues)], unverified:[...new Set(unverified)],confirmed:physical.confirmed,
    verifiedAt:new Date().toISOString(),
  }
}
