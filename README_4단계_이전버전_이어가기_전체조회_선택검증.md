# Computerzone 4단계 이어가기 — 1차 실질 보완 (완료판 아님)

## 기준 코드와 작업 범위

- **기준:** `Computerzone_4단계_M11_크기상관없음_실험기록_오류수정_웹전용.zip` 적용 상태를 재구성한 웹 저장소. **이전에 제공했던 '4단계 최종마감' ZIP과 파일은 기준으로 사용하지 않았습니다.**
- ZIP 압축을 `C:\computerzone\computerzone-app` 바로 아래에 풀 수 있도록 최상위 `lib/`, `app/`, `scripts/`, `tests/`, `docs/` 구조로 제공했습니다.
- 이 패키지는 크롤러를 수정하지 않고, Firestore에 쓰거나 제품을 일괄 갱신하지 않습니다.
- 작업 범위: (1) Firestore 1,000개 상한 제거 및 완전한 페이지 읽기 (2) 목록의 `excluded` 제외, `unverified` 보존 (3) 캐시 구버전 격리 (4) 직접 견적의 로컬 데이터/저장값 우회 방지 (5) 읽기 전용 실제 DB 감사 및 회귀 테스트.
- **의도적으로 포함하지 않은 것:** 5단계 설문 변경, 6단계 AI 대체 부품 전체 재검증 개편, 이전 L2 제조사 `PENDING` 9개 Firestore 쓰기.

## 코드의 주요 동작

1. `fetchComponents()`는 8개 고정 카테고리의 `items`를 **문서 ID 오름차순으로 200개씩 끝까지** 조회합니다. 카테고리별 최대 12,000개라는 안전 상한이 있습니다.
2. 어느 페이지든 조회 오류, 중복 ID, 상한 초과가 있으면 전체 요청을 실패시킵니다. 부분 데이터가 성공처럼 반환되지 않습니다.
3. `fetchComponentsByCategory` 역시 전체 카테고리를 조회한 후 메모리에서 정렬하므로 우선순위가 없는 문서도 누락되지 않습니다.
4. 캐시 키를 `step4_full_catalog_v1_*`로 변경했습니다. 기존에 저장된 1,000개짜리 캐시를 자동 재사용하지 않습니다.
5. `/parts-db`와 `/custom`에서는 `catalogScreening.status`가 `candidate` 혹은 `unverified`인 제품만 선택 목록에 표시합니다. `unverified`는 추가 확인 표시를 붙이되 실제 호환성 PASS라고 주장하지 않습니다. 상태가 누락된 제품도 우선 숨기고 감사 결과에서 별도 확인합니다.
6. `/custom`에서 DB 조회 실패 시 미리 준비된 로컬 예시 상품을 실판매 제품으로 표시하지 않고 오류를 보여줍니다. 브라우저에 저장됐던 이전 선택도 최신 DB의 선택 가능 ID·이름·가격 기준으로 다시 맞춥니다.
7. 감사 스크립트는 Firestore **읽기만** 수행합니다. 기록은 카테고리별 건수·판정 수·ID 지문만으로 구성하며 이름·가격·원문·문서 ID를 기록하지 않습니다.

## 설치 전 주의

PowerShell에서 `git status --short`로 기존 수정 사항을 먼저 확인하고, 필요하면 작업 파일을 백업하십시오. 이 ZIP에는 전체 내용이 담긴 수정 파일들이 있으므로 압축 해제하면 해당 파일이 덮어써집니다. **기존 작업이 있다면 무작정 덮어쓰지 마세요.**

기존 '최종마감 ZIP'을 **적용하지 않았다면** 바로 이 패키지를 적용하면 됩니다. **이미 적용했다면** 이번 패키지의 공통 경로 파일들이 새 구현으로 바뀌지만, 이전 패키지에만 들어 있던 `lib/core-part-visibility.ts`, `lib/firestore-cursor-pagination.ts`, `tests/step4-final-*.test.cjs` 등은 남아 있을 수 있습니다. 이들은 이번 기준에 포함하지 않았으므로 실행·인용하지 마십시오. 별도로 삭제하기 전에 `git status`와 실제 import 사용 여부를 확인하십시오.

## 1. 오프라인 회귀 테스트

```powershell
cd C:\computerzone\computerzone-app
node --test tests/step4-continuation-catalog.test.cjs tests/step4-continuation-audit.test.mjs
node --test tests/step4-verifier-policy.test.cjs tests/step4-engineering-compatibility.test.cjs tests/step4-m1-user-report.test.cjs tests/step4-m11-runtime-fixes.test.cjs tests/step4-pass-readiness.test.cjs tests/step4-pass-audit.test.cjs
npx tsc --noEmit
npm run build
```

개발 환경에서 **신규/관련 테스트 합계 92/92 통과**, 변경 TypeScript/TSX 8개 파일 transpile 성공, 독립 페이지네이션/선별 TS 타입 검사 성공. `node_modules`가 설치되지 않은 이 실행 환경에서 **Next.js 전체 빌드는 실행하지 않았습니다.** 사용자 PC의 `tsc` 및 `npm run build`가 최종 기준입니다.

## 2. 실제 Firestore 8개 카테고리 재감사 (반드시 실제 사용 환경에서 실행)

먼저 오프라인 샘플:

```powershell
node scripts/step4/audit-catalog-continuation.mjs `
  --fixture tests/fixtures/step4-continuation-mini.json
```

실제 데이터(명시적 읽기 전용 5,536건 이상 조회):

```powershell
node scripts/step4/audit-catalog-continuation.mjs `
  --full `
  --confirm-full-read FULL_SCAN
```

결과: `reports/step4/catalog-continuation-audit.json` (제품명/ID/개별 가격 없음). 비교할 기존 기준은 **2026-12-03** 감사 때 `Cpu 366, M.B 635, Memory 574, Vga 723, SSD 743, Power 649, Case 773, Cooler 1073 = 5536`입니다. 이 수치는 **현재 고정 기대값이 아니며** 원본 DB 변경에 따라 달라질 수 있습니다. `invalidScreening`이 양수면 별도 조사해야 합니다.

환경 변수/권한 때문에 실 DB를 읽지 못하면 보고서는 성공 처리되지 않습니다. Admin SDK 검사는 **브라우저의 Firestore Security Rules나 캐시를 검증하지 못합니다**.

## 3. 브라우저 통합 검사

```powershell
npm run dev
```

Chrome 개발자도구 콘솔을 연 상태에서 `/parts-db`, `/custom`을 차례로 엽니다.

- `[4단계 전체 조회] Cooler: N개` 등 8개 카테고리의 조회 수가 감사 보고서의 raw `total`과 동일한지 봅니다. 브라우저 쪽의 **선택 가능 수**는 `excluded` 및 분류 상태 없는 상품이 제외되어 더 적을 수 있습니다.
- `/parts-db`: `excluded` 부품이 표시/선택되지 않고 `unverified`는 남는지 확인합니다.
- `/custom`: 이전 세션에서 선택된 상품이 현재 DB의 제외품 또는 삭제품이면 자동으로 견적에서 제외되고, DB 접속 실패 시 로컬 더미 제품이 표시되지 않아야 합니다.
- 추천 결과와 직접 견적의 정상/미확인/확정 충돌 사례를 재실행하고, 소켓/DDR 등 확정 오류가 계속 차단되는지 봅니다.
- 실제 Firestore의 데이터 변동 또는 브라우저 규칙/캐시 때문에 Admin 기준 건수와 불일치하면 4단계를 **완료로 취급하지 않습니다.**

## 4. 현 시점 완료 판단

**4단계는 아직 진행 중입니다.** 이번 패키지는 오프라인 1차 수정 및 감사 도구만 통과했습니다. 실제 `--full` DB 감사/브라우저 결과가 없으며, 미확인 규격을 0개로 만들 필요는 없습니다. `L2` 승인 `PENDING` 9개는 그대로 유지합니다. 사용자 설문 개편은 합의에 따라 **5단계**에서 수행하며, 8단계의 실험 1·2는 아직 본격적으로 수행하지 않습니다.

보안: `.env.local`, 서비스 계정 키, 로컬 L1 백업, L2 승인 JSON은 GitHub에 올리지 마세요. 연구용 보고서는 제품 개별 정보가 없는 요약만 공유하세요.
