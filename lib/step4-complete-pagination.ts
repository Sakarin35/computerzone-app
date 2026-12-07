/** Stage 4 continuation. In-memory collector for ordered Firestore pages. No database writes. */
export type CatalogDoc = { id: string }

export async function collectOrderedPages<T extends CatalogDoc>(
  loadPage: (previous: T | null, pageSize: number) => Promise<readonly T[]>,
  options: { pageSize?: number; maxDocuments?: number } = {},
): Promise<T[]> {
  const pageSize = options.pageSize ?? 200
  const maxDocuments = options.maxDocuments ?? 12000
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 500) {
    throw new Error('페이지 크기는 1~500이어야 합니다.')
  }
  if (!Number.isSafeInteger(maxDocuments) || maxDocuments < pageSize) {
    throw new Error('문서 수 상한이 페이지 크기보다 작습니다.')
  }

  const documents: T[] = []
  const ids = new Set<string>()
  let previous: T | null = null
  // At most ceil(maxDocuments / pageSize) full pages + one terminating empty page.
  const maxPages = Math.ceil(maxDocuments / pageSize) + 1
  for (let pages = 0; pages < maxPages; pages++) {
    const batch = await loadPage(previous, pageSize)
    if (!Array.isArray(batch) || batch.length > pageSize) {
      throw new Error('Firestore 페이지 조회 결과 형식/크기가 잘못되었습니다.')
    }
    for (const doc of batch) {
      if (!doc || typeof doc.id !== 'string' || !doc.id.trim()) {
        throw new Error('Firestore 문서 ID가 누락되었습니다.')
      }
      if (ids.has(doc.id)) {
        throw new Error('Firestore 페이지 간 중복 문서 ID 발견: 전체 조회 중단')
      }
      ids.add(doc.id)
      documents.push(doc)
      if (documents.length > maxDocuments) {
        throw new Error('Firestore 문서 수 안전 상한 초과: 불완전한 목록 폐기')
      }
    }
    if (batch.length < pageSize) return documents
    previous = batch[batch.length - 1]
  }
  throw new Error('Firestore 최대 페이지 횟수 초과: 전체 조회 중단')
}
