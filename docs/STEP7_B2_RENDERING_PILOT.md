# 7-B-2 / 7-B-3 선행 오프라인 렌더링 검증

## 범위와 정책 (2026-12-12)
- 7-B-1의 고정 검토 파일 SHA-256 (LF) `b12bf1e7d041dd53f5b8ff5dc16325380218eddbd78081bf534e1ccd97aa2bc2`. 160 CPU 정확 모델 후보 + 24 GPU 표준 사양 조건부 후보 (OptiX 12, HIP 12). GPU 용량 및 메모리 종류가 원본에 없으므로 확정된 측정 SKU라고 주장하지 않는다. 복수 변형은 성능 관측치에 포함하지 않는다.
- Blender 공식 점수: https://opendata.blender.org/about/ . Cycles의 동일 시험 장면 samples/min 합산값을 활용한다. 4.5.0 Windows, 동일 Blender/script/scene checksums, 30s, 64-bit, 중앙값, 5개 이상 제출 기록. 제출 기록은 독립 사용자 수가 아니다.
- 실험 전용 비교 정책: NVIDIA OptiX, AMD HIP의 동일 장면 처리량은 작업 단위 비교로만 합친 파생 비교 series를 만들 수 있다. 각 모델의 원래 cohort, backend, label, 표본 수, reference URL은 별도 provenance에 그대로 기록한다. 백엔드 자체가 다르므로 아키텍처만 통제한 비교가 아니다. `nvidia` / `amd` 별도 모드도 제공하며 서로 다른 비교 series를 직접 비교하지 않는다. 혼합 정책은 운영 승인 전 검토 대상이다.
- CPU 렌더링: CPU Blender 필수, GPU 보조(외장일 경우 VRAM >=2GB 확인), 사용자 그래픽 요구를 유지하며 허용 시 내장 우선. GPU 렌더링: 외장 GPU Blender 필수, CPU 보조(>=4코어 확인). 이 보조 사양은 실험용 잠정 하한으로 전체 Blender 드라이버/뷰포트/장면 요구 충족을 보증하지 않는다. 보조 점수 없음(null), 임의 점수 부여 금지. 모델 식별, 추천 적격성, 예산, 전력, 냉각 및 호환성 검사는 계속 적용한다. 게임/사무/2D/영상/3D 모델링/복잡한 장면에는 이 실험 정책을 사용하지 않는다.
- 5-E 기존 추천 비교 구조에 오프라인 전용 profile을 추가했다. 보조 모델은 성능 동률(비교할 점수가 없다는 뜻)로 취급하고 비용 및 기존 조건으로 정렬한다. 기존 성능 모델 비교는 변경하지 않는다. 점수 없는 부품에 대한 성능 순위/근거 생성 차단. 대체 부품도 같은 정책으로 검증.
- `kind:fixture`는 실험 격리 표식이다. 벤치마크 수치는 실제 자료이나 상품 가격/규격은 합성 fixture다. 파일은 기존 staging에서 실행 시 메모리로만 변환하며 운영용 reviewed 데이터셋을 쓰지 않는다. 고정 pilot ID의 production gate 추가. 기존 empty API dataset, 3DMark 차단, 운영 조회 게이트 및 v1 유지. 실제 OpenAI 호출, DB 조회/수정 0회.

## 재현
```
node scripts/step7/run-blender-rendering-pilot.mjs --output C:/computerzone/step7-data/blender-rendering-pilot.json
node --test tests/step7-blender-rendering-pilot.test.mjs
```
출력 파일은 신규 경로여야 한다. 파일 지정 없이 실행 시 요약만 출력. raw ZIP/백업/인증 필요 없음. 7-B-1 검토 파일의 변경 시 새 검토 및 해시 갱신 필요.

## 결과 [실제 벤치마크 + 모의 상품, 운영 실험 아님]
- 2개 작업 × 2개 배분 모드 × 3개 예산 = 12개 시나리오. 10개 선택, 2개 100만원 custom에서 GPU 상한 20만원이 합성 후보 최소가 26만원보다 낮아 missing-eligible-pool. 이를 시장에서 견적 불가능하다는 결과로 해석하지 않는다. 모두 한도 미도달, 선택 견적은 전체 및 그룹별 예산 준수. 노드 최대 74, LLM 0회. 250만원에서도 동일 모의 최고 부품을 선택하므로 예산 전액 사용을 강제하지 않는다. 실제 운영 추천 품질/속도·완성 시스템 성능의 증거 아님.
- Node 692/692 (신규 15). 순수 TS strict 검사 통과. 전체 프로젝트 Next 빌드 미실행 (의존성 없음).
- 남은 작업: GPU 조건부 매핑/비교 정책 및 보조 부품 하한 승인, 최신 실제 8개 카테고리 상품의 검증된 스냅샷 확보(별도 조회 승인), 실제 CPU/GPU 렌더링 품질 검증, 허용된 생산 데이터셋/서버 정책 및 API readiness/권리별 노출·LLM 전달 연결, PassMark 등 대체 지표, 운영 전환. 기존 5-I 저장 및 운영 안정성 보완도 남음.
