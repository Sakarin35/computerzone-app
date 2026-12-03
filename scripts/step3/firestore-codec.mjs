/**
 * Firestore 읽기 결과의 JSONL 직렬화.
 * 원본 객체 타입을 무조건 JSON.stringify 하는 방식과 달리 Timestamp,
 * GeoPoint, Reference, Bytes를 구분한다. 모든 Map을 래핑하므로 키 충돌이 없다.
 * 현재 패키지는 복원/쓰기 명령을 제공하지 않는다.
 */
import { Buffer } from 'node:buffer'

export function encodeValue(value) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('숫자에 NaN/Infinity가 포함되어 백업 불가')
    return value
  }
  if (value === undefined) throw new Error('Firestore 문서에 undefined 필드가 존재함')
  if (Buffer.isBuffer(value) || value instanceof Uint8Array) {
    return { kind: 'bytes', data: Buffer.from(value).toString('base64') }
  }
  if (value instanceof Date) {
    return { kind: 'date', iso: value.toISOString() }
  }
  if (Array.isArray(value)) return { kind: 'array', values: value.map(encodeValue) }
  if (typeof value === 'object') {
    const ctor = value.constructor?.name
    if (ctor === 'Timestamp' && Number.isInteger(value.seconds) && Number.isInteger(value.nanoseconds)) {
      return { kind: 'timestamp', seconds: value.seconds, nanoseconds: value.nanoseconds }
    }
    if (ctor === 'GeoPoint' && Number.isFinite(value.latitude) && Number.isFinite(value.longitude)) {
      return { kind: 'geo', latitude: value.latitude, longitude: value.longitude }
    }
    if (ctor === 'DocumentReference' && typeof value.path === 'string') {
      return { kind: 'reference', path: value.path }
    }
    if (ctor === 'VectorValue' && typeof value.toArray === 'function') {
      return { kind: 'vector', values: value.toArray().map(encodeValue) }
    }
    if (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null) {
      const fields = Object.create(null)
      for (const [key, child] of Object.entries(value)) fields[key] = encodeValue(child)
      return { kind: 'map', fields }
    }
    throw new Error(`지원하지 않는 Firestore 데이터 형식: ${ctor}`)
  }
  throw new Error(`지원하지 않는 Firestore 데이터 타입: ${typeof value}`)
}

// dry-run용 간단 디코딩. 특별한 타입은 메타값으로 복원하고 Firestore에는 쓰지 않는다.
export function decodeValue(value) {
  if (value === null || typeof value !== 'object') return value
  switch (value.kind) {
    case 'map': {
      const out = Object.create(null)
      for (const [k, v] of Object.entries(value.fields || {})) out[k] = decodeValue(v)
      return out
    }
    case 'array': return value.values.map(decodeValue)
    case 'bytes': return Buffer.from(value.data, 'base64')
    case 'timestamp': return { __firestoreType: 'timestamp', seconds: value.seconds, nanoseconds: value.nanoseconds }
    case 'date': return new Date(value.iso)
    case 'geo': return { __firestoreType: 'geo', latitude: value.latitude, longitude: value.longitude }
    case 'reference': return { __firestoreType: 'reference', path: value.path }
    case 'vector': return { __firestoreType: 'vector', values: value.values.map(decodeValue) }
    default: throw new Error(`알 수 없는 백업 태그: ${value.kind}`)
  }
}
