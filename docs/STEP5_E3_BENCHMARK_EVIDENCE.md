# 5-E-3: 다중 벤치마크 증거 및 자동 추천 적격성

## 범위 및 이전 단계와의 관계
- 5-E-1/2의 v2 설문 및 예산 검증, 4단계 candidate 선별 및 호환성 판정, 5-D 전력 계산을 그대로 유지한다.
- 새로운 `prepareBenchmarkRecommendation` / `assessBenchmarkPlanBuild` / `assessBenchmarkBudgetAlternative` 진입점에서만 CPU/GPU 벤치마크 적격성까지 엄격 검사한다. 5-E-4/5, 5-F에서 신규 추천 엔진이 이 진입점을 사용해야 한다. 현재 기존 화면·API·프리셋 경로에는 연결하지 않는다.
- 기존 `benchmark-data.ts`, `benchmark-data-updated.ts`는 별도 출처/시험 버전/표본 수/수집 시각 검증이 없고 부분 문자열 매칭이 있다. 새 경로에서 import하지 않으며 기존 화면/직접 견적 회귀를 피하려고 아직 수정하지 않는다. 기존 표의 수치를 새 검증 데이터로 승격하지 않는다.
- 현재 실제 외부 점수 수집 없음. 빈 스키마 예시 `data/benchmarks/benchmark-dataset.empty.json`는 실제 데이터셋이 아니다. 기존 운영 기능을 차단하지 않는다. 7단계에서 사용 가능한 자료를 검토한 다음 새 경로를 실제 활성화한다. 자료 부족은 예산 부족과 별개이며 예산 대안으로 벤치 적격성을 우회하지 않는다.

## 모델 매칭
- CPU: 판매 상품명에서 AMD Ryzen/Threadripper, Intel Core i/Core Ultra 데스크톱 모델을 보수적으로 식별. 한국어 세대 표기, X3D, K/KF/KS, Plus 등을 구별. DB CPU 제조사 증거와 일치 필요. 명시적 모바일/ES, 모호한 다중 모델, 미지원 모델명은 실패. 지원하지 않는 CPU 제품군은 7단계 모델 감사에서 검토 후 추가한다.
- GPU: 5-D의 규격 증거(수동 정정 > 구조화 > 원문)에서 모델과 제조사 및 VRAM을 확인. 제목의 식별 가능한 모델/VRAM과 충돌하면 제외. Ti/SUPER/XT/XTX/GRE/D V2 및 VRAM 변형 구별. 모바일 명시, 미확인·모호한 변형은 제외. 예: `vga:nvidia:rtx-5060-ti:8gb` vs `vga:nvidia:rtx-5060-ti:16gb`. 동일 칩셋/VRAM의 제조사별 실물 상품은 모두 보존. 모델 대표 점수는 개별 제조사 상품 실측으로 표시하지 않는다.
- 모든 모델명/변형을 지원한다고 주장하지 않는다. 감사 도구로 실제 매칭률과 미지원 이유를 파악한다. 이름에 나타나지 않은 제품 변형까지 확정할 수는 없다. 7단계에서 공급자 표기와 증거를 검토한다.

## 데이터 계약 (schemaVersion=1)
- datasetVersion: 데이터 스냅샷 식별자. 같은 버전 이름으로 데이터를 변경하지 않는다. kind: reviewed 또는 fixture. fixture는 기본 로더에서 거절, 명시적인 오프라인 테스트에서만 허용.
- series: id, metric, publisher, sourceUrl, testVersion, configuration, cohort, statistic, unit, scope=component, method, collectedAt(UTC ISO 밀리초), reuseBasis, reviewedBy. `cohort`는 비교 가능한 동일 시험 프로토콜, 플랫폼/렌더 백엔드 정책 등 동일 비교 집단 식별자. 단위는 metric 정의와 일치해야 한다. application/viewport 지표는 통제된 부품 비교만 허용. 전체 시스템 점수를 단일 부품 점수로 저장하지 않는다. 공개 집계는 표본 2개 이상(최소 구조적 조건이며 충분한 통계적 신뢰성을 보장하지 않음), 단일 실측은 controlled-single과 controlled-component-test 조합으로만 허용.
- activeSeries: metric마다 하나의 동일 비교 기준을 명시. 모델별로 다른 버전/코호트로 몰래 폴백하지 않음. observations: seriesId, modelKey, score(유한 양수), sampleCount, sourceUrl. 동일 시리즈·모델 중복 금지. 모든 지표는 높은 값이 더 나은 성능을 의미하도록 정의. 서로 다른 테스트의 점수를 더하거나 직접 비교하지 않는다.
- loader의 구조 검증은 출처의 진위나 라이선스를 자동 확인하는 기능이 아니다. 7단계에서 원본 자료와 사용권, 테스트 설정, 표본, 버전, 수집일을 실제 검토한 뒤 서버에서 통제하는 파일만 제공해야 한다. 사용자가 전달한 데이터나 LLM 점수를 reviewed로 신뢰하지 않는다. 7단계에서 동일 지표의 충분한 표본과 비교 범위를 확인한다.

## 초기 작업별 필수 지표 (primary) 및 보조 지표
각 행의 primary가 확보되어야 해당 CPU/외장 GPU를 신규 자동 추천에 포함한다. secondary는 있으면 제공하되 없다고 제외하지 않는다. 모든 지표가 반드시 존재할 필요는 없다. 동일 metric의 동일 active series에서만 성능 비교. 아래 연결은 초기 정책, 해당 작업의 실측 성능 예측으로 검증되지 않았다.

|작업|CPU primary|GPU primary|
|---|---|---|
|기본 사무|CPU Profile 1|Night Raid Graphics|
|멀티태스킹|CPU Profile 16|Night Raid Graphics|
|복잡한 사무|CPU Profile Max|Night Raid Graphics|
|FHD|CPU Profile 8|Fire Strike Graphics|
|경쟁 게임|CPU Profile 4|Time Spy Graphics|
|QHD|CPU Profile 8|Time Spy Graphics|
|4K|CPU Profile 8|Steel Nomad Graphics|
|사진·2D 디자인|Photoshop 통제 CPU 비교|Photoshop 통제 GPU 비교|
|FHD 영상 편집|Premiere 통제 CPU 비교|Premiere 통제 GPU 비교|
|4K 영상 편집|Premiere 통제 CPU 비교|Premiere 통제 GPU 비교|
|3D 모델링|CPU Profile 1|뷰포트 통제 GPU 비교|
|GPU 렌더링|CPU Profile 8|Blender GPU|
|CPU 렌더링|Blender CPU|뷰포트 통제 GPU 비교|
|복잡한 3D 장면|CPU Profile 8|Blender GPU|

CPU Profile은 CPU 작업의 대리 지표이고 FPS나 병목률을 의미하지 않는다. 3DMark는 그래픽 처리/게임 성능 대리 지표, Blender는 Cycles 렌더링 속도, 실제 모델링/영상/사진 편집과 구분한다. PugetBench 공개 전체 시스템 점수를 CPU 또는 GPU에 붙이지 않는다. 통제된 비교 데이터 확보가 안 되면 해당 지표/작업의 자동 추천이 제한될 수 있다. 이때 정책을 수정할 경우 별도 버전 및 검토가 필요하며 런타임에서 임의로 대체하지 않는다. 외장 GPU를 실제로 생략할 때 가짜 GPU 점수를 요구/생성하지 않는다. 기존 내장 GPU 탑재 확인 및 영상 출력/작업 적합성 미확인 상태는 유지. 내장 GPU 성능 확인과 작업별 외장 그래픽 필요성은 조합 단계의 별도 정책으로 남긴다.

## 논문용 알고리즘 흐름 (이번 구현 범위)
```mermaid
flowchart TD
 A[정규화 v2 사용자 설문] --> B[기존 candidate 및 필수조건·예산 필터]
 B --> C{CPU 또는 외장 GPU?}
 C -- 아니오 --> H[적격 후보 유지]
 C -- 예 --> D[정확한 데스크톱 모델 및 변형 확인]
 D --> E{목적별 primary 활성 시리즈 점수 존재?}
 E -- 예 --> F[모델 대표 점수 및 보조 지표·출처 연결]
 F --> H
 D -- 실패 --> G[추천 후보 제외·사유 집계]
 E -- 아니오 --> G
 H --> I[후속 5-E-4 성능·가격 기반 후보 비교]
 I --> J[후속 5-E-5 조합 탐색]
 J --> K[신규 최종 검증에서 benchmark 재검사]
```
- 5-E-3은 B~H 및 최종 검사 연결용 함수까지 구현. I/J 및 AI·UI 연결은 후속 단계.
- CPU/GPU 모델 매칭률, primary 데이터 충족률, 필터 제외 사유, datasetVersion, benchmarkPolicyVersion은 연구 기록에 활용. 검증 결과와 예상 성능을 구분한다.

## 오프라인 감사
`node scripts/step5/audit-benchmark-evidence.mjs --fixture` 또는 `node scripts/step5/audit-benchmark-evidence.mjs --output C:\computerzone\step5e3-benchmark-audit.json`.
기본값은 로컬의 최신 검증된 step3 백업. `--backup`으로 기존 특정 백업, `--dataset`으로 검토된 JSON 지정 가능. 출력은 신규 파일만 생성하고 덮어쓰지 않는다. 실DB 읽기/쓰기 없음. 과거 백업에 screening 정보가 없으면 candidate 집계가 0이 될 수 있으므로 운영 DB의 추천 가능 수로 해석하면 안 된다. 모델 키 목록은 7단계 수집 대상 검토용이며 상품명·ID·가격은 포함하지 않는다. 익명화 표본의 CPU 이름은 모델이 삭제된 상태라 매칭률 검증에 부적합하다.

## 참고자료 (2026-12-10 확인; 시험 정의 근거, 점수 수집 아님)
- UL Solutions, Which 3DMark benchmark should I use? https://support.benchmarks.ul.com/support/solutions/articles/44002132650-which-3dmark-benchmark-should-i-use-
- UL Solutions, How is the 3DMark Time Spy score calculated? https://support.benchmarks.ul.com/support/solutions/articles/44002136143-how-is-the-3dmark-time-spy-score-calculated-
- UL Solutions, How is the 3DMark Time Spy Extreme score calculated? https://support.benchmarks.ul.com/support/solutions/articles/44002136129-how-is-the-3dmark-time-spy-exteme-score-calculated-
- UL Solutions, How are the 3DMark CPU Profile scores calculated? https://support.benchmarks.ul.com/support/solutions/articles/44002223778
- Blender Open Data, About https://opendata.blender.org/about/ (samples per minute)
- PugetBench public results https://benchmarks.pugetsystems.com/benchmarks/index.php/view.php (system specs/benchmark/application version; controlled component studies separately required)
수집/재배포 라이선스는 별도로 검토한다. 위 링크는 점수 재사용 허가를 의미하지 않는다.
