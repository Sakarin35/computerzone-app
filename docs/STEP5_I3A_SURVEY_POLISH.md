# 5-I-3a v2.2 설문·결과 UI 보완 (2026-12-11)

## 원인 및 결정
- 사용자 스크린샷에는 구 버전 안내와 자동 비례 재배분 문구가 남아 있었다. 실제 사용 중인 디렉터리/패치 상태는 원격 확인할 수 없다. 이전 I-1/2 또는 I-3a 기준을 해시로 판별해 통합 패치를 적용한다. 부분 적용/직접 변경은 거부한다.
- 이전 I-3a에서도 원 단위의 직접 입력 및 마지막 잔액과 눈금 기반 손잡이 위치가 다를 수 있었다. v2.2는 native range의 value를 실제 원 단위로 제어하고, 포인터 입력만 그룹별 10만원/5만원 눈금 및 잔액 상한으로 스냅한다. 키보드도 같은 정책을 적용한다. 다른 그룹 금액과 눈금 범위는 변경하지 않는다. 예산 감액 후 초과 금액은 사용자가 직접 줄인다. 계약, 추천 엔진, AI 균형 모드, 전체 배분 합계 일치 규칙은 변경하지 않는다.
- 구 설문의 보라 계열 배경을 참고하여 밝은 흰색 카드, 진한 글자, 진행률, 활성 단계 구분을 추가한다. v2.2 표시로 버전 확인 가능. 결과 화면도 동일 디자인으로 변경한다. 실제 브라우저 시각 검증은 미실시.

## 벤치마크 후보 (7단계 검토 사항; 실제 데이터 미수집)
- PassMark CPU Mark/Single Thread Rating, G3D Mark 및 전체 PC의 PassMark Rating 후보. G3D Mark는 해상도별 실제 FPS가 아니고, 모델별 점수를 합산해 전체 PC Rating을 계산할 수 없다. 공식 라이선스 페이지는 공개 비교·추천 사이트 제한을 명시. 사용자 문의 회신 대기, 명시적 허용 전 도입 금지. https://www.passmark.com/services/market-analysis.php ; https://www.passmark.com/support/performancetest_faq/understanding-results.php
- Blender Open Data CPU/GPU 렌더링: 익명화된 공개 데이터 CC0. https://opendata.blender.org/download/ ; https://www.blender.org/news/introducing-blender-benchmark/
- Photoshop/2D: PugetBench for Photoshop, 실제 앱 기반 전체 시스템 결과. 공개 결과와 재사용 허가는 별개; 라이선스/통제된 CPU·GPU 비교 여부 확인 필요. https://www.pugetsystems.com/pugetbench/creators/photoshop/ ; https://www.pugetsystems.com/pugetbench/licensing/ . 영상 편집도 PugetBench for Premiere Pro 후보.
- 3DMark 거절 정책 유지. 실제 지표 계약 변경은 7단계. 실험 성능 평가는 동일 버전/시험 조건과 독립적인 시스템 단위 측정이 필요. 측정 불가 시 범위 제한 명시. 기존 서비스 제거는 실제 데이터 및 견적서 전달 기능 검증 전 보류.

## 증빙
[모의] 전체 623/623 (기준 619 + 추가 4) 통과. 포인터용 실제 연결 함수, 키보드, 타 그룹 상태 불변, 원 단위 잔액 및 복원, JSX 연결 및 표시 검증. 기존 순수 모듈 타입/strict 및 TSX 구문 회귀 테스트 통과. [빌드] 현재 환경 의존성 미설치로 전체 tsc/Next.js build 및 브라우저 렌더 미검증. [실DB] 조회/수정 0, 실제 API/크롤링/벤치마크 수집 0.
