# 7-D7·D8 — 용도별 통합 평가와 제한된 전체 시스템 탐색 (2026-12-13)

## 목적과 범위
D6까지 구축한 필드, RAM 구매 수량, SSD 분류 및 링크 참조, 지원 부품 적합성 검사를 유지한다. 기존 CPU/GPU 우선 및 쌍별 최저 비용 검색은 후보 생성기로 재사용하고, 다양한 원본 카탈로그 부분집합에서 완성 견적을 생성하여 동일 설문 아래 비교한다. 로컬 연구 전용이며 운영 API, 크롤러, DB, OpenAI, UI, 저장 계약은 변경하지 않는다. 단계 9 제외.

## D6 실제 결과 확인
`support-research-20261213-001450.json` 및 D5 결과는 동일 snapshot/dataset digest, 45개 설문 동일. 42개 생성, 3개 modeling benchmark-not-ready, 예산 초과 0, 8개 완성 견적 변경, 4개 core evidence 변경. Ryzen 5 1600+A520 세 건은 ASRock B450M-HDV R4.0으로 바뀌었으나 CPU는 동일(25,900원). DeskMini 쿨러 0건. 모든 42개는 unverified/purchaseReady=false. D6 요약의 제거 횟수는 중복 프로필/조합 검사 횟수, 고유 상품이 아님. 전체 상품 원본 스냅샷 미수신으로 재실행 자체는 사용자 환경에서 필요하다.

## 평가 정책 (`lib/recommendation-system-utility.ts`)
- 기존 14개 workload의 `importance` 값 재사용. CPU/GPU 지표는 동일 활성 시리즈·동일 graphics branch 내부에서 최선 후보 대비 비율(시간 지표는 역수), 서로 다른 원점수 직접 합산 금지. 후보 포트폴리오 기준 정규화이므로 서로 다른 실행/예산 간 utility 숫자 직접 비교 금지. iGPU와 외장 GPU의 점수 동등성 가정 금지. GPU 렌더링 CPU 보조 지표는 정확한 모델 및 스레드 일치한 x264 FHD만 사용(Blender 실측 아님), 미확인 시 credit 0(실제 성능 0이 아님).
- CPU 만족 포화: 사무 .85, GPU 렌더링 .70, 기타 .95. GPU 포화: CPU 렌더링 .70(점수 없는 보조 외장 GPU는 VRAM 최대 4GB까지 긍정적 규격 credit), 기타 1. 사무 GPU 중요도 기존 0 유지. 사용자 최소는 유지. 목표 RAM 일반 사무 16GB, 기타 32GB, 4K 편집/복잡 장면 64GB. SSD 일반 1TB, 영상 편집/복잡 장면 2TB, 읽기/쓰기 표기 3500/2000 또는 7000/5000 MB/s. 용량과 성능은 목표에서 포화, 목표는 필수조건 아님. RAM 2개 모듈 우선, 총 가격/용량/모듈수; 표기 동작 상한과 단일 키트 근거 보조 반영. SSD는 확인된 링크 상한 사용, 없으면 제품 표기 상한 credit 65%, 미확인 속도 점수 임의 생성 금지. Gen5를 무조건 우대하지 않음.
- 지원 부품 가중치 (기존 CPU/GPU/RAM/SSD 중요도 0~5와 같은 스케일): MB 1.1, PSU 1.0, cooler 1.2, case .6. MB RAM/M.2/USB/fan slots 및 명시 GPU PCIe 이론 상한/검토된 CPU/전력 근거. 칩셋 서열을 실제 성능 또는 W로 환산 금지. PSU 등급/보호회로/보증 표기, 냉각 표기 여유(최대전력 미확인 시 credit 감소), 팬 수의 목표 포화. 검토된 사실과 실측 보장을 구분한다.
- `utility = weighted_mean(dimensions) - costPenalty * spent / maxBudget`. 사무 비용 페널티 .25, 기타 .075. 부족한 정보에는 긍정 credit을 주지 않으나 실제 성능 0 또는 호환 실패라고 표시하지 않음. 수치는 연구 설계 선택이며 전문가 실험/실측 검증된 수치가 아니다. 실제 실험 후 민감도 분석 필요.

## 탐색 및 A/B
1. D6 기존 규칙으로 baseline NVMe, 2개 모듈 탐색. 완료된 실패일 때만 4개 후보 포함, 완료된 NVMe 실패에 한해 SATA. 탐색 한도는 infeasible 아님.
2. 원래 설문과 직접 배분 상한을 그대로 둔 상태에서 CPU 가격 여유, 절약형 CPU/GPU, 표기 SSD Gen4+/Gen5, RAM 목표, 보드 확장성, PSU 효율, 케이스 팬, 냉각 근거, 통합 예약 및 용량, GPU 렌더 CPU proxy 등 부분집합을 독립 탐색. 가격 비율은 후보 생성 seed이며 최종 제한이 아니다. 비어 있거나 동일한 프로필은 별도 기록 또는 건너뜀. 동일 완성 견적 중복 제거. 각 프로필 최대 20개 기존 frontier 반환, 탐색은 기존 제한 적용. 기존 최소 비용 쌍별 결과 및 성공한 첫 window 제한 유지. 따라서 global optimum 아님. 제한된 baseline에서 후보가 없으면 임의 저하하지 않고 미선정 보고.
3. 동일 그래픽 분기 내부의 포트폴리오 순위 계산. A는 최선 utility 대비 .025 이내, 최선의 비교 가능한 CPU/GPU 지표 비율 대비 5% 이상 하락하지 않는 가장 저렴한 후보(기존 baseline utility보다 낮지 않아야 함). B는 A보다 .0125 이상 utility 개선, core ratio 5% 이상 하락하지 않고 5% 이상 비교 가능한 core 지표 증가, 50% 이상 RAM/SSD 용량 증가 또는 지원/용량/표기 품질 dimension .15 이상 개선 중 하나. B가 없으면 utility 최고를 A로 선택. 개선은 정책/표기 근거이지 실제 시스템 성능 보장 아님.
4. A/B/baseline에 `verifyRamBuild` 원본 상품 일치, RAM 수량/가격, 기존 hard constraint, 원본 plan budget, D6 full check를 재실행. 결과에 listing hash, 각 dimension, weight, 동일 시리즈 reference, proxy 여부, SSD 상한과 unverified, support checks, profile, 탐색 노드/제한을 포함한다. raw listing ID, DB 인증정보, 외부 API 호출 없음.

## 실행 (PowerShell)
```powershell
$snapshot = Get-ChildItem C:\computerzone\step7-data -Filter "quality-catalog-*.json" -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1 -ExpandProperty FullName
$dataset = "C:\computerzone\step7c2\research\research-dataset.json"
$report = "C:\computerzone\step7-data\system-research-$(Get-Date -Format yyyyMMdd-HHmmss).json"
node scripts/step7/run-system-research.mjs --replay $snapshot --dataset $dataset --output $report
```
D3 digest 및 C2 dataset 파일 digest 고정, 출력은 repo 외부의 신규 경로. 기존 45개 조건을 유지. 다수 profile 실행 때문에 기존 D6보다 비용이 증가할 수 있다. 결과의 `limited` 확인. 추가 9단계 없음. 기존 D6 코드와 운영 추천 경로 변경 없음.

## 후속 단계
D9: 실제 결과의 정책 민감도, 예산·부품 품질·벤치마크 근거·실패 및 제한 분석, 편향 보완; 브랜드/냉각/케이스 크기 및 수량/가격 등 추가 케이스 실험. 실제 데이터의 지원부품 근거 부족은 계속 미확인. D10: 데이터 변경 계획, 사용자 승인 이후 DB/크롤링 통합. 7-E: 설문/API/결과 UI/수량 교체/AI/저장공유출력/전환. 8: 전문가·일반 LLM·시스템 동일 조건 비교와 논문. 전체 Next.js tsc/build는 사용자 환경에서 검증 필요.
