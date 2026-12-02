/** 메모리 키트/SSD 이름에서 식별 가능한 용량을 보수적으로 추출한다. */
import type { FirebaseComponentData } from "./fetch-components"

const source = (part?: FirebaseComponentData) => `${part?.name || ""} ${part?.specs || ""}`
export function getRamCapacityGb(part?: FirebaseComponentData): number | null {
  if (!part) return null
  const text = source(part)
  const multiplied = [...text.matchAll(/(\d+(?:\.\d+)?)\s*gb\s*[x×]\s*(\d+)/gi)].map(m=>Number(m[1])*Number(m[2]))
  const explicit = [...text.matchAll(/(\d+(?:\.\d+)?)\s*gb/gi)].map(m=>Number(m[1]))
  const values = [...multiplied, ...explicit].filter(v => v>0 && v<=1024)
  return values.length ? Math.max(...values) : null
}
export function getSsdCapacityGb(part?: FirebaseComponentData): number | null {
  if (!part) return null
  const text = source(part)
  const tb = [...text.matchAll(/(\d+(?:\.\d+)?)\s*tb/gi)].map(m=>Number(m[1])*1024)
  const gb = [...text.matchAll(/(\d+)\s*gb/gi)].map(m=>Number(m[1]))
  const values = [...tb, ...gb].filter(v=>v>0 && v<=32768)
  return values.length ? Math.max(...values) : null
}
