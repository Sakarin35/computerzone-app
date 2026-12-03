/**
 * node --test tests/step3-offline.test.mjs
 * Firebase 접속 0회. 로컬 가짜 제품 8개로 오프라인 품질검사 확인.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import path from 'node:path'
import os from 'node:os'
import { mkdtemp, mkdir, readFile, writeFile, rm } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { encodeValue, decodeValue } from '../scripts/step3/firestore-codec.mjs'
import { CATEGORIES, EXPECTED_PROJECT_ID, sha256File } from '../scripts/step3/common.mjs'

const examples = {
  Cpu: { name:'CPU test',price:125000,specs:'AMD CPU종류 라이젠 소켓 구분 AMD(소켓AM5) 코어 수 8코어 스레드 수 16스레드 TDP 65W' },
  'M.B': { name:'MB test',price:128000,specs:'CPU 소켓 AMD(소켓AM5) 메모리 종류 DDR5 폼팩터 M-ATX 메모리 슬롯 2개 메모리 용량 최대 128GB' },
  Memory: { name:'RAM test',price:80000,specs:'사용 장치 데스크탑용 제품 분류 DDR5 메모리 용량 32GB 램개수 2개' },
  Vga: { name:'GPU test',price:350000,specs:'칩셋 제조사 NVIDIA NVIDIA 칩셋 RTX 4060 Ti 전원 포트 8핀 x1 가로(길이) 251mm 메모리 용량 8GB' },
  SSD: { name:'SSD test',price:85000,specs:'제품분류 내장형SSD 폼팩터 M.2 (2280) 인터페이스 PCIe4.0x4 용량 1TB 순차읽기 5,000MB/s' },
  Power: { name:'PSU test',price:70000,specs:'제품분류 ATX 파워 정격 출력 750W 깊이 140mm' },
  Case: { name:'Case test',price:50000,specs:'제품 분류 ATX 케이스 지원보드규격 ATX ○ M-ATX ○ ITX ○ VGA 길이 350mm CPU쿨러 높이 170mm 케이스 크기 미들타워' },
  Cooler: { name:'Cooler test',price:50000,specs:'냉각 방식 수랭 AMD 소켓 AM5 ○ 라디에이터 3열 라디에이터 길이 395mm' },
}

test('타입 래핑과 일반 Map 키 충돌 없이 원본 필드 보존', () => {
  const original = { a: [1, false, { kind: 'timestamp', x: null }], nested: { sku: 'a' }, raw: Buffer.from([0, 4, 255]) }
  const result = decodeValue(encodeValue(original))
  assert.deepEqual(result.a.slice(0, 2), [1, false])
  assert.equal(result.a[2].kind, "timestamp")
  assert.equal(result.a[2].x, null)
  assert.equal(result.nested.sku, "a")
  assert.deepEqual(result.raw, original.raw)
})

test('정규화 dry-run 오프라인 전체 흐름·해시·개수 검증', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'cz-step3-'))
  try {
    const backup = path.join(dir, 'backup'); const report = path.join(dir, 'report')
    await mkdir(backup)
    const lines = CATEGORIES.map((category, i) => JSON.stringify({
      category, productId: `test-${i}`, path: `crawled_components/${category}/items/test-${i}`,
      updateTime: null, data: encodeValue(examples[category]),
    }) + '\n').join('')
    await writeFile(path.join(backup,'catalog.jsonl'), lines)
    const manifest = {
      format: 'computerzone-firestore-jsonl-v1', complete: true, projectId: EXPECTED_PROJECT_ID,
      completedAt: new Date().toISOString(), totalDocuments: CATEGORIES.length,
      categories: Object.fromEntries(CATEGORIES.map(c => [c, { before:1,documents:1,after:1 }])),
      sha256: createHash('sha256').update(lines).digest('hex'), bytes: Buffer.byteLength(lines),
    }
    await writeFile(path.join(backup,'manifest.json'), JSON.stringify(manifest))
    assert.equal((await sha256File(path.join(backup,'catalog.jsonl'))).digest, manifest.sha256)
    const stdout = execFileSync(process.execPath, [
      'scripts/step3/dry-run-normalization.mjs', '--backup',backup,'--report-dir',report,
    ], {cwd: process.cwd(),encoding:'utf8',env: process.env})
    assert.match(stdout,/Firestore 읽기 0회 \/ 쓰기 0회/)
    const result = JSON.parse(await readFile(path.join(report,'summary.json'),'utf8'))
    assert.equal(result.totalDocuments,8)
    assert.equal(result.parseErrors,0)
    assert.equal(result.categories.Vga.eligible,1)
    const preview = await readFile(path.join(report,'normalized-preview.jsonl'),'utf8')
    assert.equal(preview.trim().split('\n').length,8)
    const gpu = preview.trim().split('\n').map(JSON.parse).find(x => x.category === 'Vga')
    assert.deepEqual(gpu.specsDataPreview.powerConnectors,['8핀 x1'])
    // 무결성 훼손 검출
    await writeFile(path.join(backup,'catalog.jsonl'),lines+'tampered\n')
    assert.throws(() => execFileSync(process.execPath,[
      'scripts/step3/dry-run-normalization.mjs','--backup',backup,'--report-dir',path.join(dir,'bad-report'),
    ],{cwd: process.cwd(),stdio:'pipe',env:process.env}), /Command failed/)
  } finally { await rm(dir, { recursive: true, force: true }) }
})
