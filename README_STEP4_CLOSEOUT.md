# Computerzone 4단계 최종 보완 — 2026-12-08 KST

기준: 사용자 제공 `computerzone-app-main1-2 (2).zip` (ZIP 주석 커밋 e907c06c33d405d230b40a5a2581203674add64a). 현재 Windows 작업 트리와 배포 상태는 미확인. 4단계 종료 선언 아님.

## 변경 파일 (6개 수정 + 신규 테스트 1개)
- `lib/preset-based-recommender.ts`: CPU 계열·등급·모델·접미사 분리 비교. AMD/Ultra 공백 제거 오류 수정. 매칭 실패 시 동일 모델에 대한 원본→ranking→candidate→tier→가격→적격성→50점→최종 매칭 진단. GPU 매칭, candidate 정책, 기존 점수 임계값, 프리셋 및 예산 상한은 변경하지 않음.
- `lib/build-verification-presentation.ts`: 동일 검사 ID 기준 전문가 분석 카드 생성; 같은 제목/본문 또는 빈 설명 억제; 시스템 전체 전력 미검증 명시.
- `app/recommend-result/page.tsx`: 별도 compatibility-check 재조회 대신 이미 받은 최종 검증 응답으로 상하단 판정 일치. 기존 엔드포인트는 삭제하지 않음. 저장 시 재검증 유지. 견적서 이동 시 ramMin/ssdMin 및 원문 specs 보존. 기존 전력 추정 표시 구분.
- `app/quote/page.tsx`: 원문 specs 전달, 견적/요청 조건/계정 변경 또는 컴포넌트 제거 시 분석 초기화 및 AbortController 취소. 취소를 무시하고 도착한 이전 응답도 무시. 서버에서 이미 진행 중인 요청·과금을 취소한다고 보장하지 않음.
- `lib/engineering-compatibility.ts`: gpu-psu-watt의 PASS 범위 설명만 추가. 검사 ID·조건·상태 및 기존 검사 건수 유지. 시스템 전체 최대 소비전력 계산은 5단계.
- `lib/build-experiment-export.ts`: 기존 기록 버전 및 내부 ID 비공개 정책 유지. scenario에 ramMin/ssdMin만 추가.
- `tests/step4-closeout-regression.test.cjs`: 신규 오프라인 회귀 17건.

## 적용 (Windows)
1. 개발 서버 종료. GitHub Desktop에서 변경사항 및 현재 커밋 확인. 작업 트리 백업. 이 ZIP을 별도 폴더로 풀기.
2. `FILE_SHA256_STEP4_CLOSEOUT.json`의 before 값과 현재 프로젝트의 각 파일 SHA256을 비교. `Get-FileHash -Algorithm SHA256 .\lib\preset-based-recommender.ts` 등. 불일치하면 덮어쓰지 말고 기존 변경을 먼저 대조. 신규 테스트(before=null)가 이미 있다면 별도 비교.
3. ZIP의 app/, lib/, tests/ 내부 7개 파일만 동일 상대 경로에 복사. README, 체크섬, diff 및 테스트 로그는 참고 자료이며 프로젝트에 복사할 필요 없음.
4. GitHub Desktop Changes에서 변경을 확인. Firestore/환경변수/의존성/크롤러 파일 변경은 없어야 함.

## PowerShell 오프라인 회귀 및 빌드
```powershell
cd C:\computerzone\computerzone-app
node --test tests/step4-continuation-catalog.test.cjs tests/step4-continuation-audit.test.mjs tests/step4-runtime-repair.test.cjs
node --test tests/step4-recommendation-selection-policy.test.cjs tests/step4-recommendation-guidance.test.cjs
node --test tests/step4-verifier-policy.test.cjs tests/step4-engineering-compatibility.test.cjs tests/step4-m1-user-report.test.cjs tests/step4-m11-runtime-fixes.test.cjs
node --test tests/step4-closeout-regression.test.cjs
npx tsc --noEmit
npm run build
```
의존성이 이미 설치된 환경에서 실행. 이번 작업 환경은 의존성 원본 미설치 상태이고 npm ci --offline --ignore-scripts 실패(ENOTCACHED, zod 캐시 없음). 전체 타입 검사·Next 빌드 및 실제 브라우저 확인 미실행. 글로벌 TypeScript와 Node v22.16.0으로 기존 회귀 93/93, 신규 17/17, 통합 110/110 통과. `git diff --check` 통과. 테스트는 모의/오프라인이며 실제 운영 DB·AI 호출은 하지 않음.

## 브라우저 확인 (할당량 확인 후 필요한 횟수만)
- 이전과 동일한 일반 게이밍 mid-b, 브랜드/크기 상관없음, GPU 우선. CPU 매칭 진단이 나오면 객체를 펼쳐 exactRaw, candidate, tier, price, eligible, score50, exactModelMatches를 기록. 9800X3D 등 실제 상품이 candidate인지에 따라 결과가 달라질 수 있음. 예산 상한 2,000,000원 유지 확인. 동일 GPU 모델 접미사 혼용 금지.
- AI 전문가 분석에서 동일 제목/설명은 한 번만, 다른 검사 ID/원문은 유지. 상단 구매 전 확인과 판정 원문 유지. 전문가 분석의 별도 compatibility-check 호출이 없어야 함. 개발 모드 전체 중복 조회나 Firestore 청구량 감소는 미검증.
- 추천→견적서 전환: mid-d(250~300만), high(300만 이상) 각각 동일 ID/수량/가격/원문 specs 및 purpose/budget/size/ramMin/ssdMin 비교. Network에서 verify-recommendation 응답과 analyze-quote의 verification 비교. 양쪽 canonicalComponents의 specsData/specsOverrides 및 검사 ID·status·detail 비교. 시간 차이로 DB가 달라지면 이를 별도 기록. 연구 JSON에는 기존 개인정보/내부 ID 비공개 정책 유지; ID와 규격 스냅샷은 로컬에서 별도 확인.
- 직접 견적: 분석 시작 후 수량 변경, 이전 응답이 표시되지 않음. 새 분석에서 현재 견적 기준 검증. 소켓/폼팩터 확정 충돌 fail, 미확인 유지, 제외 상품 차단.
- 파워 제조사 권장값 미달 fail, 값 누락 unverified, 충족은 해당 검사만 pass. 시스템 전체 전력 계산은 여전히 추정이며 5단계에서 통합.

## 남은 범위
실제 DB에 있는 AMD 모델의 최종 적격성/매칭 및 실가격, 고정된 전체 카탈로그의 mid-b 전체 조합 재현, 브라우저 수량 변경/직접 견적, 일반/AI 추천 실동작, 동일 조건 실제 견적서 판정, 전체 빌드. 모의 DB 8종을 사용한 mid-d/high API 검증 결과 일치 테스트는 통과(실제 OpenAI 없이 보고서만 비교). 실제 조립 성공률·검증 정확도·청구량을 측정한 것은 아님.
5단계: 설문, 프리셋/하이브리드 추천, PSU/쿨러 실제 규격 기반 공통 계산과 예산 재조정, 요청별 AI 상태; 6단계: 대체 부품 적용 및 전체 재검증; 7~9단계 기존 계획 유지. 운영 DB 9건은 PENDING 유지.
