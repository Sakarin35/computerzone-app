# Computerzone 4단계 M1 — 추천을 보여주면서 미확인 호환성 안내 및 논문 실험 기록

작성: 2026-12-08. **웹 저장소 전용 패치**입니다. 다나와 크롤러에는 적용하지 않습니다.

## 목적과 주요 변경

기존 8부품 판정 엔진의 `pass / unverified / fail` 로직을 바꾸지 않고, **규격 미확인(`unverified`)만으로 추천 견적 결과와 AI 설명을 막지 않도록** 사용자 흐름을 변경합니다. '확인된 충돌(`fail`)' 또는 Firestore 문서 ID·원본 가격 불일치는 여전히 차단합니다. `catalogScreening.candidate`와 견적 호환성은 전혀 다른 값입니다. `pass`도 조립 보증은 아닙니다.

- `/recommend-result`: 서버 DB 대조가 `unverified`일 때 결과·분석을 경고와 함께 표시. 구형 '추정 전력 부족 가능성'은 독립적인 차단 사유로 사용하지 않고, **서버 확정 `fail` 판정이 우선**입니다.
- `/quote`: 미확인 규격은 최종 승인으로 단정하지 않고, AI 설명과 함께 사전 검증 한계 및 개별 미확인 항목을 표시합니다.
- `/api/analyze-quote`, `/api/ai-recommend-with-tools`: 명확한 `fail`과 DB 불일치는 거절; `unverified`는 성공 응답에 검증 보고서 포함. AI가 물리 호환성 PASS를 대신 주장하지 않도록 안내합니다.
- 두 사용자 화면에 **논문 실험용 검증 기록 JSON 저장** 버튼을 추가했습니다. 사용자 식별정보·인증정보·Firestore 전체 문서·원문 상품 설명은 포함하지 않으며, 공개 제품명·가격·규칙 판정·예산/용도만 포함합니다.
- 새 오프라인 도구로 여러 실행 결과의 PASS/미확인/FAIL 개수와 항목별 빈도를 집계합니다. **실제 조립 성공률/정확도 실험이 아닙니다.**

## 설치

ZIP 내부의 `app/`, `lib/`, `scripts/`, `tests/`, `docs/` 경로를 그대로 다음 GitHub 저장소 루트에 압축 해제하세요.

```powershell
cd C:\computerzone\computerzone-app
node --test tests/step4-m1-user-report.test.cjs tests/step4-verifier-policy.test.cjs tests/step4-engineering-compatibility.test.cjs
npx tsc --noEmit
npm run build
npm run dev
```

위 변경에서 새로운 `node_modules`와 환경변수는 추가하지 않습니다. 변경 전에 작업물을 Git에 커밋하거나 원본 파일을 별도 백업하는 것을 권장합니다.

## 사용자 실행 확인

1. `/recommend-survey`에서 용도·예산을 선택하고 `/recommend-result`를 확인합니다.
2. Firestore 대조가 성공한 경우, 새 결과 화면에서 `확인된 규격 검증`, `추가 확인 필요`, `확정 충돌`이 구분되어야 합니다.
3. 결과에서 `논문 실험용 검증 기록 JSON 저장` 클릭 → 다운로드 폴더에 `step4-m1-experiment-recommend-result-*.json` 생성.
4. 직접 견적의 `/quote`에서 '견적 분석' 버튼을 누른 뒤 동일한 실험 기록 저장 버튼으로 `step4-m1-experiment-quote-*.json`을 다운로드할 수 있습니다.
5. **실제 `fail` 부품 조합을 만들어 확인한다면** AI가 안전하다고 설명하거나 견적을 확정하지 않아야 합니다. 다만 불필요한 실데이터 수정은 하지 마세요.
6. 미확인 견적을 나중에 저장하거나 견적 페이지로 넘길 때는 한 번 더 경고 확인이 뜹니다.

**주의:** 이미 8부품을 구성하는 프리셋이 전혀 없거나 DB 원본이 불일치하면 결과가 생성되지 않을 수 있습니다. 이를 '미확인 규격으로 차단됨'과 혼동하지 마세요. 구조화 규격이 없는 항목도 자동 PASS로 승격하지 않습니다.

## 실험 결과 집계 (Firestorе 조회/수정 없음)

브라우저에서 다운받은 JSON을 **프로젝트 외부의 개인 폴더**에 모읍니다. 같은 이름의 파일이나 다른 JSON이 섞이지 않게 하는 것을 권장합니다.

```powershell
cd C:\computerzone\computerzone-app
node scripts/step4/summarize-build-experiments.mjs `
  --input 'C:\computerzone\step4-m1-experiments' `
  --output 'reports\step4\m1-experiment-summary.json'
```

위 스크립트는 해당 폴더의 `step4-m1-experiment-recommend-result-*.json` 및 `step4-m1-experiment-quote-*.json`만 읽습니다. 결과 요약은 `reports/step4/m1-experiment-summary.json`에 남습니다. 여러 번 실행한 동일한 조건은 **중복 제거하지 않으며** 실험의 반복 횟수로 그대로 집계합니다.

연구 반복 실행 권장표(예: 사무/게임/작업 목적 × 저·중·고 예산, 각 조건 3회)와 실행 일시, DB 상품 집합 변화, 생성 실패의 경우 사유를 별도 적으세요. **실제로 실행하지 않은 추천은 결과표에 넣지 마세요.**

## 코드 파일

- `lib/build-verification-presentation.ts`: 판정 결과·개수·사용자 고지 순수 함수
- `lib/build-experiment-export.ts`: 브라우저에서 직접 내려받는 논문 실험 표본
- `lib/preset-based-recommender.ts`: 근거 없는 소비전력 추정 부족 경고만 확정 실패와 분리
- `app/recommend-result/page.tsx`: 추천 `unverified` 결과 표시, 사용자 경고/내보내기
- `app/quote/page.tsx`: 직접 견적 안내/내보내기
- `app/api/analyze-quote/route.ts`: `fail`만 차단하고 설명 추가
- `app/api/ai-recommend-with-tools/route.ts`: AI 분석/선택도 동일 정책 적용
- `scripts/step4/summarize-build-experiments.mjs`: 오프라인 집계
- `tests/step4-m1-user-report.test.cjs`: 판정·차단·요약 회귀 테스트

## 보존해야 할 기존 작업

- 이전 K/L1/L2.1 백업 및 수동 승인 파일과 **모든 9개 PENDING 상태는 변경하지 않습니다.**
- Firestore 상품 컬렉션 쓰기/삭제·크롤링·마이그레이션 기능 없음.
- 이번 단계에서는 케이스별 조건부 PSU 길이를 수치로 임의 갱신하지 않았고, 개별 조건부 장착을 자동으로 확정하지 않습니다. 개별 조건부 판정은 공식 근거가 포함된 별도 데이터 스키마와 정책이 마련돼야 합니다.
- 개발 환경에서는 오프라인 엔진·정규화·UI/서버 경로 관련 테스트를 수행했으나, 실제 운영 Firestore에서 8개 추천 부품의 실사용 페이지를 누르는 E2E 테스트 및 Next.js 전체 빌드는 **사용자의 PC에서 추가 확인해야 합니다.**
