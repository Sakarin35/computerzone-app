# 추천 견적 긴급 보정 — CPU 쿨러/미니 ITX (2026-11-10)

## 적용 범위
- `lib/cpu-cooler-eligibility.ts` (신규): 써멀패드, 써멀구리스, 케이스 팬 단품, 장착 부속품 제외. 실제 CPU 쿨러라는 명확한 이름 근거가 있는 제품만 자동 추천.
- `lib/preset-based-recommender.ts`: 실제 CPU 쿨러만 후보로 선택, 소켓 지원 정보 없으면 보수적으로 제외, 쿨러가 없으면 추천 실패 처리. `thermalright`라는 브랜드명만으로 고급 쿨러로 취급하지 않음. Mini-ITX 요청에는 Mini-ITX 메인보드만 후보로 사용.
- `lib/recommendation-build-validator.ts`: 최종 견적에서도 써멀패드/그리스/팬 단품을 거부하고 쿨러 소켓 정보 부족을 안내. Mini-ITX 요청과 보드 규격이 불일치하면 거부.
- `app/recommend-result/page.tsx`: 최종 검사에 설문의 크기(`size`) 조건을 전달.
- `tests-recommendation.js`, `tests-recommendation-integration.js`: 회귀 테스트 보강.

## 적용 방법
기존 웹 프로젝트를 백업한 후 이 ZIP의 `lib/`와 `app/` 파일을 같은 경로에 덮어씁니다. `tests-*.js` 파일은 테스트용입니다.

명령어:
```
node tests-recommendation.js
node tests-recommendation-integration.js
npm run build
npm run dev
```

## 검증 상태
- 테스트 20개 통과.
- 실제 프리셋을 이용한 간이 통합 테스트 성공: 써멀패드와 실제 CPU 쿨러 혼재 시 실제 쿨러 선택, 써멀패드만 있으면 추천 거부.
- TypeScript 문법 변환 검사 통과.
- 실제 Firebase 연동 및 Next.js 전체 빌드는 이 환경에서 검증하지 못함.

## 알려진 한계
- 제품명과 `specs` 필드만으로 모든 규격을 검증할 수 없음. 실제 쿨러인데 이름에 명확한 근거가 없는 제품도 제외될 수 있음.
- Mini-ITX의 경우 보드 제품명에 형태 정보가 없으면 추천 실패로 처리할 수 있음. 실패한 견적을 억지로 성공 처리하지 않기 위한 임시 조치임.
- 케이스의 GPU 길이/PSU 길이 제한, M.2 SSD 성능 제약, AI 분석 화면과 별도 호환성 다이어그램 간 판정 불일치는 추후 별도 검증 필요.
- Firebase 데이터는 수정하지 않으며, 크롤러와 부품 DB 추천순 정렬 코드는 수정하지 않음.
