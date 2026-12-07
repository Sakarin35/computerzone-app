# 4단계 후속 — 자동 추천 / 직접 견적의 부품 적격성 정책 분리

## 결정 사항 (2026-12-08)

- **자동 추천**: Firestore 원본 `catalogScreening.status === 'candidate'` AND `autoRecommendationCandidate === true`인 제품만 후보로 허용한다. 미확인/제외/분류 누락 제품은 추천하지 않는다. 8개 부품 조합의 **확정 충돌은 여전히 차단**, 확정 충돌이 없는 상태에서도 슬롯 두께, 케이블 수 등 미확인 항목은 거짓 PASS 처리하지 않고 사용자에게 알린다.
- **직접 견적**: `unverified` 상품은 사용자가 직접 선택할 수 있고, 분석에서는 기존 결정론적 검증 결과 `unverified` 경고를 표시한다. `excluded` 상품은 핵심 부품으로 선택하지 않는다.
- Firestore 제품 데이터/정규화/크롤러 코드를 수정하지 않는다.
- 이미지 링크 404는 외부 이미지 문제로 추적만 한다. 전체 카탈로그 캐시 재설계, 성능지표 저장 오류는 **후속 단계(필요하면 9단계)** 로 미룬다.

## 실제 확인한 성능 측정 코드

기존 `lib/performance-tracker.ts`:
- 자동 저장: 브라우저에서 60초마다 `addDoc(performance_metrics, {...})` — 문서 **쓰기**. 선택적 `category` 또는 `itemCount`가 `undefined`이면 Firestore 클라이언트에서 저장이 거부됨. 이 오류 자체는 **읽기 사용량** 증가 원인이 아니다.
- 관리자 성능 페이지에서 `loadHistoricalStats` 실행 시에만 기록을 `getDocs()`로 조회하고 쿼리당 최대 100문서.
- 무료 할당량 초과 당시의 5.4만 읽기에 대한 컬렉션별 실제 상세 내역은 이 코드만으로 확정할 수 없다. 카탈로그 전체 조회(최대 5,536문서/회)가 반복된 것이 가능한 주요 원인.

## 적용

**기준 코드**: 이전 `4단계 이어가기 1차` + `2차 직접견적 타입/조회 수정` 적용 상태. 폐기된 '최종 마감' ZIP을 기준으로 하지 않는다.

ZIP을 `C:\computerzone\computerzone-app` 루트에 압축 해제한다. 기존 변경사항은 Git/로컬 백업으로 보존한다.

````powershell
cd C:\computerzone\computerzone-app
node --test tests/step4-recommendation-selection-policy.test.cjs `
  tests/step4-m1-user-report.test.cjs `
  tests/step4-verifier-policy.test.cjs `
  tests/step4-engineering-compatibility.test.cjs
npx tsc --noEmit
npm run build
````

기존 추천 화면과 AI 도구 호출 추천 각각 실행하여, `unverified` 제품이 자동으로 나오지 않고, 직접 견적에서는 같은 제품의 선택/분석이 가능함을 확인한다. 사용량 한도가 초과된 경우 재조회·추천 실행을 반복하지 않는다.

**주의:** 3단계의 `candidate`는 개별 부품의 필수 규격 확보 여부이지 완전한 8부품 공학적 PASS가 아니다. 최종 조합의 확정 충돌은 차단해야 하고, 미확인 세부 조립 사항은 경고를 유지해야 한다.

## 변경 파일

- `lib/step4-auto-recommendation-policy.ts` (신규)
- `lib/ai-tool-functions.ts` (AI 검색 및 선택)
- `lib/preset-based-recommender.ts` (기존 프리셋 후보)
- `app/recommend-result/page.tsx` (최소 RAM/SSD로 대체 선택할 때 후보 제한)
- `app/api/ai-recommend-with-tools/route.ts` (AI 추천의 DB 재조회 후 후보 재검사)
- `app/api/verify-recommendation/route.ts` (일반 추천 화면의 DB 재조회 후 후보 재검사)
- `tests/step4-recommendation-selection-policy.test.cjs` (신규 정책 검증)

실제 DB 쓰기 없음. 브라우저의 `localStorage` 오류 및 `performance_metrics` 오류에 관한 기존 코드는 이번 ZIP에서 건드리지 않는다.
