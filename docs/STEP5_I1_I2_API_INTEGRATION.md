# 5-I-1/2 및 I-3 일부 — v2 API 통합 (오프라인 검증)

기준: 사용자 제공 `computerzone-app-main1-2 (3).zip`의 ZIP 주석 커밋 `3cb542f4c2bde612988a1a35c58ae849d69d8c45`. 수정 전 회귀 582/582. H 별도 manifest는 확보하지 못했으므로 H --check 결과를 새로 주장하지 않는다. 기존 v1 및 견적서, 운영 규칙, 실제 벤치마크 파일은 수정하지 않았다.

## 구현 및 안전 경계

- POST `/api/recommendation/v2`: JSON 8 KiB 스트리밍 제한, `{plan}` 외 필드 거부, 기존 plan 파서, 고정 빈 reviewed dataset 로더. CPU primary의 active series 및 관측이 없으면 상품/AI 조회 0. 외장 필수일 때 GPU primary도 필요. 내장 가능 분기는 GPU 자료 없이도 시험 가능.
- `recommendation-v2-catalog`: 8개 슬롯 및 기존 200/12,000 페이지 수집기, 중복/누락/오류 차단. SKU ID는 Firestore 경로, name/price/raw/structured/override/meta/screening/description 보존. 비정상 구조 데이터는 fail closed. 상품 이외의 원문/타임스탬프/이미지 등은 반환하지 않음.
- `recommendation-v2-service`: 기존 E4/E5/F/G 재사용, 후보 선택 후 별도 정본 조회, 전체 JSON 증거 동일성 대조 및 목적별 benchmark/예산/공학/전력/지원정책 재검사. 차이 409, 읽기 오류 503, 데이터 부족/탐색 상태 200. 미확인 유지, 구매 보장 아님. 정상 없는 완전 탐색 후 직접 배분 동일 총액 대안만 제공(대안 내부 재탐색 노드 포함). 증액 상한 제공하지 않음. 승인 및 저장은 미연결.
- 서버 Admin reader: 기본 비활성, 고정 프로젝트 일치·UID allowlist·ID 토큰 검증 및 ADC 필요. 읽기 전용 트랜잭션으로 전체 카탈로그/최종 재조회 각각 일관 스냅샷을 구성할 의도. 실제 SDK/권한/읽기 시점·제한/쿼터는 미검증. 권한은 별도 승인 후 최소 권한 IAM으로 검토해야 하며 Security Rules를 변경하지 않는다. 배포 시 활성화하지 말 것. 단일 프로세스 동시 요청 제한은 다중 인스턴스 쿼터가 아님.
- 실제 route는 고정 빈 데이터셋 및 transport 미연결이므로 현재 DB/AI 호출 0. 실제 OpenAI SDK transport와 허가 설정은 다음 통합 및 권리 확인 후 작업; 모의 transport만 시험. 결과 projection에서 CPU/GPU 점수뿐 아니라 지표명·시험 버전·순위·출처/파생 근거 문장을 제거. 내부 datasetVersion/정책 버전과 제한 상태만 표기. 7단계에서 권리 범위 검토.
- 결과 UI: 사용자 클릭 시 POST, AbortController/요청 세대 검사, 사용자/plan 변경 시 컴포넌트 교체, 결과 타입/총액/그룹/슬롯 수 검증, demo 분리. 취소는 서버 읽기 비용의 취소를 보장하지 않음. H의 시험 preview는 그대로 유지. 대안 승인, 견적서 이동 버튼 disabled 유지. 시험 데이터의 저장/전달 경로 없음.

## 검증 및 연구 기록

- [모의] 변경 전 582/582, 변경 후 610/610(신규 28개); invalid plan/HTTP, 빈/잘못된/fixture dataset, partial primary, 1,073개 cooler, 원본 변경 9종, 외장8/내장7, 미확인·중고, 동일 예산 대안, 접근 오류, 모의 AI, UI 계약, 순수 모듈 타입 검사. 실제 추천 정확도/조립 성공률과 무관. 테스트의 reviewed-shaped 데이터는 명시적으로 합성이고 테스트 프로세스에만 존재한다.
- [빌드] 신규 순수 TypeScript 모듈과 의존성에 실제 tsconfig 옵션 strict=false 및 strict=true 적용: 오류 0. SDK/React/Next 파일은 TS/TSX 구문 검사만 시행. 의존성 미설치 및 npm 캐시 없음으로 전체 tsc/Next build 미완료. 사용자 PC에서 전체 검사 필요.
- [실DB/실API] 조회/쓰기/호출 없음. 실제 벤치마크 수집 없음. 기존 운영 API·UI 유지.
- 논문 그림 7: 설문 → 자료 준비도 검사 → 권한 및 카탈로그 → 기존 후보 탐색 → 선택 → 서버 정본 재대조 → 전체 재검증 → 안전한 결과/대안. 5-I의 원본 변동 차단 및 조기 종료 시험을 신규 코드 기능 검증으로 기록. 실제 운영 결과로 해석 금지.
- 남은 5-I: 실제 SDK 타입/빌드 및 브라우저 검증, 견적서 계약(정본 ID, 전체 v2 plan, 승인/저장 직전 재검증), 대안 승인 API, 명시 증액 정책/요청량, 실제 OpenAI SDK 연동 및 비용·권리 제어, 운영용 권한/분산 제한. 이후 6/7/8/9 기존 계획 유지. 이 패치는 5-I 전체 완료가 아니다.
