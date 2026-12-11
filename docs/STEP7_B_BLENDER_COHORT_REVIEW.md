# 7-B-1 Blender 대표값 및 비교 조건 검토 (2026-12-12 KST)

## 범위 및 근거
- [실DB/사용자 실행] 2026-12-11T15:15:58.356Z~15:16:06.148Z CPU/GPU 읽기 전용 거래의 대상 목록 `targets.json`: CPU 366, VGA 723 문서, 식별 모델 292/60, 적격 모델 267/43, 적격 판매 상품 271/578. 전체 8개 카테고리의 감사 또는 호환성 검증이 아니다.
- [실데이터/오프라인] 첨부 `opendata-latest.zip` CC0-1.0, 440,787개 제출 기록. 원본 SHA-256 `6a7dcb26f7f8cc30bb05bf665f103f22c18dbf8913bc1736e9613b82095132ef`. 7-A 집계 파일 및 사용자 `blender-review.json`과 해시, 모델별 후보 재생성 결과를 대조. 원본 스냅샷과 입력 해시는 검토 JSON에 보존.
- [실데이터/오프라인] 9개 버전에서 Windows, 3개 장면, 기존 7-A 조건, 최소 5개 제출을 비교. 기존 버전 집계와 재집계의 객체 내용 일치. 서로 다른 버전, 스크립트, 장면 체크섬, 연산 백엔드 점수는 합치지 않음.

| Version | 유효 제출 | 적격 CPU 명칭/표본 후보 | 적격 GPU 명칭/표본 후보 |
|---|---:|---:|---:|
| 3.6.0 | 25059 | 147 | 32 |
| 4.0.0 | 26105 | 147 | 29 |
| 4.2.0 | 23871 | 138 | 31 |
| 4.3.0 | 22266 | 150 | 36 |
| 4.4.0 | 22064 | 137 | 40 |
| 4.5.0 | 34545 | 160 | 40 |
| 5.1.1 | 8355 | 87 | 38 |
| 5.2.0 LTS | 9079 | 83 | 39 |
| 5.3.0 | 2305 | 33 | 30 |

## 검토 정책과 결과
조사한 9개 중 4.5.0을 유지. CPU/OptiX/HIP의 시험 버전, OS, Blender 바이너리, 스크립트, 장면 체크섬, 측정 시간, bitness가 백엔드 외 동일한 세 비교 그룹을 고정한다. CPU는 DB threadCounts 단일 값과 원본 스레드 수, 정확 모델 키, 선택 코호트 내 유일 후보가 일치해야 한다. 160개 모델(162개 적격 상품)이 검토 준비 완료, 43개 모델 명칭 미확보, 64개 표본 또는 코호트 부족. 25개 모델은 적격 상품 없음.

GPU 원본의 device_info.compute_devices 및 system_info.devices에서 확인된 GPU 필드는 name/type/is_display뿐이며 VRAM/메모리 종류가 없다(조사한 9개 버전의 유효 GPU 제출). NVIDIA 공식 데스크톱 비교표, AMD 공식 제품 사양에서 확인한 표준 사양은 **조건부 가설**로만 추가. 실제 측정 카드의 VRAM을 증명하지 못하므로 자동 승인하지 않는다. 24개 모델(374개 적격 상품) 조건부, 15개 모델(191개 상품) 변형 모호, RX 7800 XT 1개(4개 상품)는 표기 별칭 집계 2개로 별도 검토, 1개(4개 상품) 명칭 없음, 2개(5개 상품) 표본 부족. 17개 모델 적격 상품 없음. RTX 3080 및 RTX 4070은 DB 내 단일 모델이라도 외부 표준 변형 존재로 차단. RTX 5060 Ti/4060 Ti, RTX 3050/3060, RX 9060 XT, GTX 1650, RTX 3060 Ti 등의 변형 점수를 복제하지 않음.

참조 사양 (벤치마크 점수 수집처 아님): https://www.nvidia.com/en-us/geforce/graphics-cards/compare/ ; https://www.amd.com/en/products/graphics/desktops/radeon/6000-series.html ; https://www.amd.com/en/products/graphics/gaming/vram.html ; https://www.amd.com/en/products/specifications/graphics.html ; https://www.amd.com/en/products/graphics/desktops/radeon.html . 사양 링크는 모델별 조건부 검토 JSON에도 기록한다. 제조사 표준 사양과 실제 제출 장치 구성은 구분한다. 비표준 개조, 드라이버, 전력/온도, 동일 사용자 반복 제출 등의 한계가 남는다.

## 계약 검사
- [실데이터/오프라인] `blender-cohort-review-20261211.json`은 검토 전용 wrapper, `activationAllowed:false`. CPU 160 + GPU 조건부 24 = 184개 후보를 기존 `parseBenchmarkDataset`/`productionBenchmarkDataset` 계약과 `createBenchmarkCatalog`로 메모리 내 스키마/lookup 검증. 저장된 activeSeries 없음. GPU HIP/OptiX 사이 compareBenchmarkEvidence는 null. 기존 엔진의 activeSeries는 metric당 단일 series이므로 자동 결합하지 않음. 기존 production parser는 wrapper를 거절함.
- [모의/오프라인] Node 신규 9개, 누적 677개 통과. Python 기존 6개 + 신규 2개 통과. 실제 견적 생성 및 실제 상품 호환성, 운영 성능, UI는 검증하지 않음. 기존 API, 정책, 3DMark 이용 차단, 데이터 활성화 파일은 변경 없음. DB 읽기/쓰기, 실제 OpenAI 호출 0회(이번 작업).
- [계획] GPU 표준 사양 기반 추론 허용 여부 및 HIP/OptiX의 동일 작업 처리량 비교 정책 결정; 변형 모델은 별도 권한 확인된 자료 또는 자체 통제 측정 필요. CPU/GPU 렌더링의 보조 부품 성능 지표 변경은 7-C/D. PassMark 및 2D 전문 데이터 이용권 확인. Blender로 게임, 2D, 전체 시스템 성능을 대체하지 않음.
