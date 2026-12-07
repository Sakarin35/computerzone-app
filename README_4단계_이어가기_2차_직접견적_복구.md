# Computerzone 4단계 이어가기 — 2차: 직접 견적 로딩·TypeScript 복구

## 적용 기준

- **직전 기준:** `Computerzone_4단계_이전버전기반_이어가기_전체조회_선택검증_1차.zip`을 적용한 웹 저장소.
- **이전 '최종마감' ZIP은 기준에 포함하지 않습니다.** 4단계는 **진행 중**입니다.
- 이 패키지는 `app/custom/page.tsx`, `lib/fetch-components.ts` 두 소스 파일의 **전체 내용**과 신규 테스트·문서를 담았습니다. Windows의 실제 프로젝트 루트에 덮어쓰는 구조입니다.
- **Firestore 읽기 코드만 수정**하며, Firestore 상품 DB 필드/9개 PSU 후보/크롤러/추천 설문은 수정하지 않습니다.

## 확인된 현상과 수정 내역

### 사용자 PC에서 확정된 문제
- 2026-12-08 사용자 로그: TypeScript TS2304 등 총 12개 오류(직접 견적 11, fetch-components 1); `npm run build` 실패.
- `/custom` 화면: Firestore 데이터를 불러올 수 없다는 오류 화면. 원인은 기존 화면에서 SDK 코드가 표기되지 않아 **아직 확정할 수 없음**.
- `/parts-db`에서는 제품 목록 표시됨.
- 관리자 SDK 기반 읽기 전용 감사: 전 카테고리 5,536건, Cooler 1,073건, `candidate 3962 / unverified 684 / excluded 890 / invalidScreening 0` 조회 성공. 이 기록만으로 브라우저 Firestore 보안 규칙을 검증할 수는 없음.

### 코드 수정
1. `/custom`에서 `selectCatalogItems`, `selectCatalogByCategory`, `reconcileSelectedCatalog`를 실제 import하여 **누락 이름 오류 제거**.
2. 페이지네이션 반환 문서를 `QueryDocumentSnapshot<DocumentData>`로 명시해 `.data()`를 호출할 수 있도록 수정.
3. 직접 견적이 부품 DB와 **동일한 강화 캐시/전체 조회 함수**를 사용하도록 통일. 불필요한 5,536건 재조회 가능성 완화.
4. 사용자 Firebase Auth 초기화가 끝난 뒤 카탈로그를 조회하도록 변경. 인증되지 않은 경우 로그인 안내.
5. 조회 실패 시 빈 목록/로컬 가짜 상품으로 대체하지 않고 콘솔에 **원본 오류**를 남기며, Firebase 오류 코드를 화면에 표시하도록 변경.
6. 일부 카테고리 결과가 비어도 정상인 양 견적을 생성하지 않고 오류로 표시. 오래된 비동기 요청은 취소 표시 후 결과를 적용하지 않음.

## 사용자 PC 적용/검증

PowerShell 예시:

```powershell
cd C:\computerzone\computerzone-app

git status --short
# 기존 파일의 로컬 수정이 필요한 경우 먼저 별도 백업 또는 커밋 후 압축 해제

node --test tests/step4-runtime-repair.test.cjs `
  tests/step4-continuation-catalog.test.cjs `
  tests/step4-continuation-audit.test.mjs

npx tsc --noEmit
npm run build
npm run dev
```

- 개발 환경에서 관련 회귀 테스트 **97/97 PASS**, TS/TSX 구문 변환 검사 PASS.
- **실제 TypeScript 전체 타입 검사 / Next.js 빌드 / 브라우저 조회는 이 실행 환경에서 미수행.** 사용자의 Windows 설치 환경에서 확인 필요.
- `node scripts/step4/audit-catalog-continuation.mjs --full --confirm-full-read FULL_SCAN`은 **이미 5,536건으로 통과**했으므로 이 복구 패치를 적용하는 데 다시 실행할 필요는 없음.

### 브라우저에서 확인

1. 로그인 상태에서 `http://localhost:3000/parts-db`를 한 번 열어 전체 데이터를 불러온 뒤 `http://localhost:3000/custom`을 방문.
2. 직접 견적 화면에서 CPU, 그래픽카드, 메인보드 등 제품 목록을 확인하고 실제 선택 동작을 검증.
3. `/custom`이 여전히 오류라면 **F12 → Console**에서 `❌ [커스텀] Firestore 조회 실패:` 로그의 `code`를 확인하고 공유. 오류 종류를 모르는 상태에서 Firebase 보안 규칙을 임의로 바꾸지 말 것.
4. `/parts-db`에서 캐시 데이터를 이용할 수 있으므로 목록 표시만으로 Firestore가 **현재** 성공했다고 단정하지 말 것.

### 흔한 오류 구분

- `permission-denied`: 현재 로그인 사용자에게 Firestore 읽기 권한이 있는지 확인. 로컬 `firestore.rules` 파일의 내용과 **실제 배포된 보안 규칙**은 다를 수 있음.
- `unavailable`: 네트워크/Firestore 서비스 일시 장애 가능성. 재시도.
- `resource-exhausted`: 쿼터/동시 요청 확인.
- `failed-precondition`: 오류 상세 메시지, 쿼리/인덱스 점검.
- 로그인하지 않았다면 `auth/login-required` 안내 표시.

## 4단계는 아직 진행 중

- 전체 관리자 SDK 감사: **성공** (5,536건).
- 클라이언트 카테고리 전체 조회 및 실제 선택: **재검증 필요**.
- 조회 장애와 캐시·이전 저장 견적 처리: 코드 수정/모의 테스트 통과, **실사용 검증 필요**.
- 최종 호환성 검증·추천/직접 견적 통합: 추가 실사용 검증 필요.
- 5단계 설문 개편은 이 패키지의 수정 대상이 아님.
