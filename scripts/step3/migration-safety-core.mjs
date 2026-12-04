/** Computerzone Stage 3 — pure safety checks. No Firebase imports or writes. */
import { createHash } from 'node:crypto'

export const OWN_FIELDS = Object.freeze(['specsData', 'specsMeta', 'catalogScreening'])
export const CONFIRMS = Object.freeze({ pilot: 'WRITE_PILOT', apply: 'WRITE_ALL_5536', 'rollback-pilot': 'ROLLBACK_PILOT_FIELDS', 'rollback-all': 'ROLLBACK_ALL_3_FIELDS' })
export const LOCAL_ACK = 'I_ACCEPT_LIMITED_LOCAL_RECOVERY'
export const BACKUP_RESOURCE = /^projects\/computerzone-176e4\/locations\/[a-z0-9-]+\/backups\/[A-Za-z0-9_-]+$/

export function digest(text) { return createHash('sha256').update(text).digest('hex') }

export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value && typeof value === 'object') {
    return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

export function patchFor(row) {
  if (!row || !row.proposedFields || !row.catalogScreening) throw new Error('저장 계획에 필요한 필드가 없습니다.')
  const { specsData, specsMeta } = row.proposedFields
  if (!specsData || Array.isArray(specsData) || typeof specsData !== 'object' ||
      !specsMeta || typeof specsMeta !== 'object' || Array.isArray(specsMeta) ||
      !['candidate', 'unverified', 'excluded'].includes(row.catalogScreening.status) ||
      typeof row.catalogScreening.autoRecommendationCandidate !== 'boolean' ||
      !Array.isArray(row.catalogScreening.reasons) ||
      row.catalogScreening.autoRecommendationCandidate !== (row.catalogScreening.status === 'candidate')) {
    throw new Error(`저장 계획이 올바르지 않습니다: ${row.docPath || '?'}`)
  }
  return { specsData, specsMeta, catalogScreening: row.catalogScreening }
}

export function classifyLive(originalEncoded, liveEncoded, row, encodeValue) {
  if (!liveEncoded || liveEncoded.kind !== 'map' || !liveEncoded.fields ||
      !originalEncoded || originalEncoded.kind !== 'map' || !originalEncoded.fields) return 'mismatch'
  if (OWN_FIELDS.some(field => Object.hasOwn(originalEncoded.fields, field))) return 'unsupported-existing-fields'
  const liveRest = { kind: 'map', fields: { ...liveEncoded.fields } }
  for (const field of OWN_FIELDS) delete liveRest.fields[field]
  if (canonical(liveRest) !== canonical(originalEncoded)) return 'mismatch'
  const present = OWN_FIELDS.filter(field => Object.hasOwn(liveEncoded.fields, field))
  if (present.length === 0) return 'original'
  if (present.length !== OWN_FIELDS.length) return 'partial-fields'
  const expected = encodeValue(patchFor(row)).fields
  if (OWN_FIELDS.every(field => canonical(liveEncoded.fields[field]) === canonical(expected[field]))) return 'applied'
  return 'different-fields'
}

export function pickPilotRows(rows) {
  const wishes = [
    ['Cpu', 'candidate'], ['M.B', 'excluded'], ['Memory', 'unverified'],
    ['Vga', 'candidate'], ['SSD', 'excluded'], ['Power', 'unverified'],
    ['Case', 'unverified'], ['Cooler', 'excluded'],
  ]
  return wishes.map(([cat, status]) => {
    const item = rows.find(row => row.category === cat && row.catalogScreening?.status === status)
    if (!item) throw new Error(`소규모 샘플 부족: ${cat} / ${status}`)
    return item
  })
}

export function validateWriteGate(mode, args) {
  if (!Object.hasOwn(CONFIRMS, mode)) throw new Error('쓰기 모드가 아닙니다.')
  if (args.confirmWrite !== CONFIRMS[mode]) throw new Error(`쓰기 확인이 없습니다: --confirm-write ${CONFIRMS[mode]}`)
  if (mode.startsWith('rollback-')) return
  const managed = BACKUP_RESOURCE.test(args.backupResource || '')
  const local = typeof args.localProof === 'string' && args.localProof.trim().length > 0
  if (managed === local) {
    throw new Error('관리형 백업 --backup-resource 또는 로컬 복구 증빙 --local-proof 중 정확히 하나만 지정하세요.')
  }
  if(local && args.acceptLocalRisk !== LOCAL_ACK) {
    throw new Error(`무료 로컬 복구의 제한을 이해한 경우에만 --accept-local-risk ${LOCAL_ACK} 를 지정하세요.`)
  }
}
