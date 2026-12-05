# Computerzone 4단계-B — 검증 정책 단일화와 직접 견적 오류 상세 표시

## 적용 범위
4단계 기존 검증 엔진(1차 패키지)을 **이미 설치한 프로젝트**를 대상으로 합니다. 테스트된 소스 기준:
- 2026-12-04 사용자가 제공한 `app/quote/page.tsx`
- 4단계 1차 패키지 통합 이후의 `lib/server-build-verifier.ts`, `app/api/analyze-quote/route.ts`, `app/api/compatibility-check/route.ts`

### 변경되는 코드 (5개 파일)
- `lib/build-verification-policy.ts` **새 파일**: 예산·최소 RAM·SSD 요구사항을 호환성 판정과 분리. 구조화된 규격/수동 오버라이드만 확정 용량 근거로 사용.
- `lib/server-build-verifier.ts` **교체**: Firestore 실문서 ID/이름/가격 대조 + 신규 `checkEngineeringCompatibility()` + 별도 사용자 요구사항을 결합. 레거시 추정 기반 `validateRecommendedBuild()` / `checkPhysicalCompatibility()`를 최종 판정에서 제외. `dbStatus`, `compatibility`, `requirements` 추가(기존 반환 필드 유지).
- `app/api/analyze-quote/route.ts` **교체**: `fail`·`unverified`는 422와 전체 검증 보고서 반환. OpenAI API 키가 없는 경우에도 4단계 DB 검증은 수행. `pass` 이후에만 LLM 호출.
- `app/api/compatibility-check/route.ts` **교체**: 미검증 상태는 `isCompatible:false`; DB ID/이름/가격 불일치를 critical issue에 추가.
- `app/quote/page.tsx` **교체**: Firestore 문서 ID 누락을 브라우저에서 조기 감지하고, API 422 발생 시 `DB/호환성/요구사항`의 실패·확인필요·확인완료 내역 표시.

### 테스트 파일 (신규)
- `tests/step4-verifier-policy.test.cjs`: 모의 Firestore 원본을 사용한 오프라인 테스트 15개. 네트워크나 API 키 불필요.

## 설치
1. 로컬 변경사항을 먼저 Git 커밋하거나 복사본을 마련하세요. 코드가 ZIP 작성 당시와 다르게 수정됐다면 바로 덮어쓰지 말고 VS Code에서 파일 비교하세요.
2. `C:\computerzone\computerzone-app` **프로젝트 외부**에 원본 4개 파일을 백업하세요(프로젝트 안에 .ts 백업을 넣으면 tsconfig가 읽어 TypeScript 검사가 실패할 수 있음).
3. ZIP의 `app/`, `lib/`, `tests/`를 **프로젝트 루트에 경로 그대로** 복사해 덮어쓰세요. 별도로 DB 마이그레이션/1차 통합 스크립트를 다시 실행하지 마세요.
4. 프로젝트 루트에서 다음을 실행하세요.

```powershell
node --test tests/step4-engineering-compatibility.test.cjs
node --test tests/step4-verifier-policy.test.cjs
npx tsc --noEmit
npm run build
npm run dev
```

`node --test`가 TypeScript 모듈을 찾지 못하면 `npm install`로 기존 프로젝트 의존성 설치 상태를 확인하세요. 테스트는 TypeScript의 transpileModule을 사용합니다.

## 실제 검증 (사용자 PC에서 필요)
1. `/custom`에서 제품 ID가 있는 8개 부품을 새로 선택하고 `/quote?source=custom`에서 **견적 분석하기** 클릭.
2. DB ID/가격이 일치하면 상단의 DB 검사 8/8 표시. 충돌은 빨간색으로, 누락 규격은 황색 `추가 확인`으로 보여야 함.
3. 메인보드가 DDR5인데 메모리가 DDR4이면 `mb-ram-ddr`이 fail로 표시돼야 함.
4. GPU 보조전원, M.2 포트, GPU 슬롯 여유가 미확인인 정상처럼 보이는 구성은 `unverified`가 될 수 있음. 이 상태를 통과로 조작하지 않음.
5. API `/api/verify-recommendation` 및 `/api/compatibility-check`에도 동일한 부품 목록을 전달해 판정 일치 확인.

## 읽기량 / 안전
- 패치 자체 및 오프라인 테스트: Firestore **읽기/쓰기/삭제 0회**.
- 실제 서버에서 8개 부품 검증 요청 시: 기존과 동일하게 최대 8개 문서 ID 재조회 (별도 캐시 여부에 따라 실제 과금 읽기는 달라짐).
- Firestore 문서 변경, API 키 변경, 레거시 프리셋 삭제 없음.
- OpenAI 호출은 `status:pass`이고 API 키가 구성된 경우에만 진행.
- `unverified`는 **안전하지 않다고 판정한 것은 아니지만 안전하다고 입증하지도 못한 상태**임. 자동 승인하지 않음.

## 남은 작업
- 4-3 규격 데이터 커버리지·검증 조건 보완: 실제 DB의 GPU 보조전원, SSD 포트, 슬롯 공간 등의 추가 자료 필요.
- 4-5 실제 Firestore/브라우저 통합 테스트: 사용자 PC의 실제 데이터로 확인 필요.
- 5·6단계 AI 후보 검색/재선택은 본 패키지에 포함하지 않음.
- 9단계 중복 조회·필터·임의 점수·UI 최적화는 범위 밖.

## 주의: 과거 견적 ID 복구 패치와의 관계
과거에 제공한 `4단계_과거견적_ID누락_안전복구패치.zip`과 별개입니다. 과거 견적을 자동 복구하지 않습니다. 해당 패치를 이미 적용했다면 이 ZIP의 `app/quote/page.tsx`를 바로 덮어쓰지 마세요. 두 수정사항을 병합해야 합니다.
