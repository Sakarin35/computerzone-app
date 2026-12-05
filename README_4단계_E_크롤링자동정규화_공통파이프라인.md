# Computerzone 4단계 E — 재크롤링 연동 가능한 규격 자동 정규화 (1차)

## 반드시 먼저 알아둘 사항

**이 패키지는 기존 DB 수정 패키지가 아닙니다.**

- 기존 Firestore 5,536개 문서를 수정/삭제하지 않습니다.
- 추가 파일만 복사합니다. 기존 `lib/component-normalization.ts`, `lib/component-specs-schema.ts`, `lib/engineering-compatibility.ts`를 덮어쓰지 않습니다.
- 3단계 정규화 + 적격성 판정 함수 그대로 호출하고 4단계 신규 명시 필드만 제한적으로 추출합니다.
- 추후 크롤러에 연결할 **공통 재사용 모듈** 및 **트랜잭션 저장 어댑터 예시**를 포함합니다.
- 제공된 Next.js 저장소에는 주기적 크롤링/실제 크롤러의 원본 수집·저장 구현이 없어 **기존 크롤러와의 연결, 스케줄 실행, 실제 DB 쓰기는 아직 하지 않았습니다**.
- 이 단계의 실제 성과는 새 크롤링 기록을 동일한 파서로 재정규화할 수 있고, 원문 변동 시 예전 자동 추출 필드가 남지 않도록 설계했다는 것입니다.

## 파일

| 경로 | 역할 |
|---|---|
| `lib/crawler-spec-enrichment.ts` | GPU 보조전원 요구 수량, 명시 GPU/케이스 슬롯 두께, 명시 SSD M.2 규격의 보수적 추출 |
| `lib/crawler-normalization-pipeline.ts` | 3단계 `normalizeComponent` + `assessAutoRecommendationCandidate` + E 추출기 통합, 이전값 재검사, 리뷰/갱신/스킵 판단 |
| `scripts/step4/load-crawler-normalizer.mjs` | Node.js에서 기존 TS 파서를 실행하기 위한 CLI 전용 로더 |
| `scripts/step4/preview-crawler-enrichment.mjs` | **읽기 전용** 실DB/fixture 자동 보강 가능성 분석 |
| `examples/crawler-upsert-adapter.mjs` | 기존 크롤러의 **서버측 DB 쓰기 직전**에 연결할 트랜잭션 예제 (실행·배포되지 않음) |
| `tests/step4-crawler-enrichment.test.mjs`, `tests/step4-crawl-upsert-adapter.test.mjs` | 자동 추출·안전 업데이트·중복 방지·모의 DB 트랜잭션 테스트 |
| `tests/crawl-enrichment-fixture.json` | 모의 테스트 원문 샘플 (실제 상품 아님) |

## 1. 설치

현재 4단계 C/D가 적용된 프로젝트 루트(`C:\computerzone\computerzone-app`)를 Git에 커밋하거나 백업합니다.
ZIP 내 `lib`, `scripts`, `examples`, `tests` 폴더를 해당 프로젝트 루트에 **새 파일로** 복사합니다.

```powershell
cd C:\computerzone\computerzone-app
node --test tests/step4-crawler-enrichment.test.mjs tests/step4-crawl-upsert-adapter.test.mjs
npx tsc --noEmit
npm run build
```

**현재 사용자 PC 전체 빌드는 별도로 실행해야 합니다.** 본 패키지는 독립 테스트 28개와 별도 타입 검사를 수행했습니다.

## 2. 먼저 오프라인 fixture 테스트

```powershell
node scripts/step4/preview-crawler-enrichment.mjs --fixture tests/crawl-enrichment-fixture.json
```

결과 파일: `reports/step4/live-crawl-enrichment-preview.json`

## 3. 실제 Firestore 소량 점검 (DB 읽기만 수행)

4단계 D에서 이미 성공한 ADC 인증을 재사용합니다.

```powershell
node scripts/step4/preview-crawler-enrichment.mjs
```

- 기본 8개 카테고리 × 각 최대 25개 문서, 총 최대 200개 읽기
- 현재 `specsData` 충족률과 새로운 크롤링 파서를 적용한 가상 충족률 비교
- 안전한 자동 갱신 예상(`wouldUpdate`), 사용자 개입 필요(`review`) 수 집계
- 보고서에 제품명, 제품 ID, 상세 원문, API 키를 저장하지 않음
- 데이터 읽기에 대한 Firestore 과금은 발생할 수 있음
- 현재 DB는 **변경하지 않음**

전체 조사 명령은 약 5,536건의 문서 읽기를 다시 발생시킬 수 있으므로 **소량 결과를 확인한 후에만** 사용합니다.

```powershell
node scripts/step4/preview-crawler-enrichment.mjs --full --confirm-full-read FULL_SCAN
```

## 4. 크롤러의 매 실행마다 자동 정규화하기 위한 연결 위치

**기존 크롤러의 Firestore upsert 직전**에서 공통 함수 호출:

```text
원본 수집 → 제품 카테고리·ID 확정 → 원본 명칭·가격·규격 확보
         → prepareCrawledPartUpdate(category, newRaw, oldDoc, collectedAt)
         → [update] 동일 트랜잭션으로 원본과 구조화 필드 모두 기록
         → [unchanged] DB 쓰기 생략
         → [review] 자동 갱신 중단·검토 큐/로그로 분기
```

구현 예제: `examples/crawler-upsert-adapter.mjs`의 `upsertOneCrawledProduct()`.

**주의**: 기존 크롤러에서 사용 중인 문서 ID 생성, 원본 데이터 수집, 이미지·링크 저장, 증분 갱신 및 스케줄링 방식을 아직 알 수 없습니다. 예제 그대로 독립 배포하지 마세요. 기존 크롤러의 원본 저장 코드와 결합한 뒤 에뮬레이터→소량 파일럿→실서비스 순서로 검증해야 합니다.

### 왜 통합 저장이 필수인가?

크롤러가 `specs`만 업데이트하고 `specsData`를 그대로 두면 신규 원문과 오래된 자동 추출 규격이 충돌합니다. 따라서 **원본 `specs`와 새 `specsData`를 원자적으로 업데이트**해야 합니다.

더욱이 Firestore에 `set({specsData: newSpecs},{merge:true})`를 사용하면 기존 객체의 하위 키가 남을 수 있으므로, 실제 저장 어댑터는 **`update({specsData: ...})`로 전체 `specsData` 맵을 교체**하도록 작성했습니다. `specsOverrides`는 업데이트 대상에 포함하지 않습니다.

### 자동 필드와 수동 정정의 소유권

- `specs`/`name`/`price`: 원본 크롤러 소유
- `specsData`: 버전이 지정된 자동 파서 소유, 매 크롤링 재계산
- `specsEvidence`: 파서가 실제로 매칭한 원문 조각, 재계산
- `specsMeta`: 추출 시간/파서 버전, 재계산
- `specsOverrides`: 검증된 수동 정정 소유, 크롤러가 **절대 갱신하지 않음**
- `catalogScreening`: 3단계 적격성 함수를 이용해 다시 계산 (조합 PASS 보증 아님)
- 사용자의 평점, 인기 점수, 기존 우선순위: 변경 없음

이전 `specsData`에 자동 파서가 재현할 수 없는 수동 정보가 섞여 있으면 **`review`로 갱신을 차단**합니다. 해당 정보를 근거와 함께 `specsOverrides`로 분리한 후에만 재크롤링을 재개해야 합니다.

## 5. 이번에 실제 자동 추출 가능한 규격과 한계

| 필드 | 자동 분배 여부 | 원칙 |
|---|---|---|
| `gpuAuxConnectors`, `gpuRequiresAuxPower` | 조건부 가능 | 보조전원 유형/정확한 수량이 규격 원문에 명시된 경우. 16핀 종류 불명확하면 보류 |
| `gpuThicknessSlots` | 조건부 가능 | GPU 점유 슬롯 수가 **직접** 명시된 경우만 |
| `maxGpuThicknessSlots` | 조건부 가능 | 케이스가 지원하는 **허용 한계**가 명시된 경우만 |
| `ssdM2Protocol`, `ssdM2LengthMm` | 조건부 가능 | M.2 길이와 NVMe/SATA 프로토콜이 모두 명시된 경우만. `PCIe` 단독은 NVMe라고 가정하지 않음 |
| `psuGpuConnectors` | **현재 자동화 금지** | 'PCIe 8핀 2개'는 물리적으로 독립된 케이블 두 가닥이라는 증거가 아님 |
| `psuGpuConnectorInventoryComplete` | **현재 자동화 금지** | 제조사 전체 커넥터·케이블 내역 확인 필요 |
| `m2SlotCapabilities` | **현재 자동화 금지** | 메인보드 개별 M.2 슬롯의 프로토콜/지원 길이 필요 |
| `m2SlotInventoryComplete` | **현재 자동화 금지** | 개별 슬롯 목록이 제조사 표기와 완전히 일치해야 함 |

**모든 필드가 자동으로 채워진다는 보장은 없습니다.** 0%로 나타난 일부 규격은 기존 다나와 규격 원문 자체에 없을 수 있습니다. 이 경우 추정값으로 `PASS`를 만드는 것이 아니라 **제조사 상세 사양을 크롤러의 추가 데이터 소스로 확보하고 검증하는 다음 작업**이 필요합니다.

## 6. 현재 4단계 E의 완료 범위와 미완료 범위

**작성·오프라인 검증 완료**: 공통 파서/적격성 결합, 명시적인 4단계 신규 규격 추출, 안전 재수집·덮어쓰기 정책, read-only 효과 예측 도구, Firestore transaction 결합 예제, 28개 자동 테스트, TypeScript 부분 검사.

**아직 미완료**: 현재 운영 크롤러 연결(소스 미제공), 제조사 자료 기반 상세 필드 자동 수집, 실제 Firestore 갱신·백업·롤백 검증, 재크롤링으로 신규/변경/삭제 상품을 다루는 운영 정책, 실DB 정상견적 PASS 확인.

### 다음 작업에 필요한 실제 소스

1. 현재 주기적으로 실행되는 크롤러의 **상품 상세 수집/파싱 코드**
2. 크롤러가 Firestore `crawled_components/{category}/items/{productId}`를 **생성·수정하는 코드**
3. 크롤러 스케줄링 구성 또는 배치 실행 진입점

이 세 부분이 있으면 이번 공통 파이프라인을 정확한 위치에 결합하고 전체 재수집·증분 수집 모두 자동 분배되도록 연결할 수 있습니다. 인증 키/서비스 계정 JSON은 절대 보내지 마세요.
