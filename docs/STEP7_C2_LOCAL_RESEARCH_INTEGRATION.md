# 7-C2 실제 벤치마크 추천 연결 (2026-12-12)

## 범위
- 7-B-4C(738개 테스트) 이후, 승인 근거가 있는 Blender/Photoshop/Premiere/OpenBenchmarking 수동 수집 자료를 신규 v2 API의 비공개 로컬 개발 프로필에서만 이용한다. 기존 추천 경로, 빈 데이터셋 기본값, Firestore 상품과 정책은 유지. 9단계 제외.
- 연구용 파일은 패치 외부 `research/research-dataset.json`에 배치하며 프로젝트 안으로 복사/커밋하지 않는다. SHA256 `0b9dcf01825256b51b54b2c985cf785a3187f29208f1df40860f89058bce6834`. `research-review.json`에는 출처/원본 파일 해시/집계 표본 및 매핑 근거가 포함된다. 원본 허가 이메일과 원시 HTML은 사용자 로컬에 별도 보존.
- `prepare-local-research.mjs <intake.json> <targets.json> <new output dir>`: 기존 7-C 정제 JSON 및 12/11 targets 원본 해시 확인 후 생성. 오프라인, 원본 점수 변경 없음. 524 observations/12 active series (Blender 184, 신규 340).
- CPU: 하나의 정확한 모델 키 후보 + 적격 카탈로그 + 단일 스레드 수 근거. 현재 상품별 스레드 수 불일치/미확인 시 해당 상품 제외. Blender 외 원본 측정 시스템의 스레드 수까지 확인된 것은 아님. GPU: 기존 Blender 제조사 표준 사양 참조가 있는 24개 키의 범위 안에서 단일 이름 후보만 조건부 연결. 변형 GPU 동일 점수 일괄 적용 금지. 서로 다른 별칭 집계는 가장 많은 표본의 하나만 선택(동률은 라벨 순서), 점수/표본 합산 금지. n>=5는 잠정 연구 기준이며 독립 사용자 수/대표성 보증 아님.
- 공개 시스템 그룹 평균(`system-by-component`, `public-system-group-aggregate`)은 통제된 개별 부품 성능과 구분. PyBench 밀리초는 낮을수록 우수, 다른 연결 지표는 높을수록 우수. 값 그대로 비교, 서로 다른 지표 합산 금지. 7-Zip 25.00 압축/해제와 x264 4K 등은 보조 근거이며 현재 순위에서 임의 가중 합산하지 않는다.
- OpenBenchmarking: 비상업적 출처 표시 재사용 허가, bulk/API 없음. Puget: Photoshop/Premiere 명시 문의의 긍정 회신. AE/Resolve 별도 권한 확인 전 보류. 3DMark/CS2 제외. GMPbench 방향 미확인, Stockfish/GravityMark/Cyberpunk 부족한 확보율로 현재 활성 지표 제외. 전체 기존 7-C staging은 보존.
- 14개 작업 중 13개 데이터 준비(성공률 아님): 사무 PyBench/x264 + 보조 GPU, 게이밍 PyBench/Superposition QHD High 공통 proxy(외장 GPU, 해상도별 실제 FPS 예측 아님), 디자인 Photoshop, 영상 Premiere, CPU/GPU 렌더링 Blender, 복잡 장면 x264/Blender. 모델링은 뷰포트 데이터 부족으로 DB 조회 전 benchmark-not-ready. 렌더링 보조 부품 4코어/2GB 잠정 하한, 8코어/8GB 강제하지 않음. 해당 하한은 응용 프로그램 최소 지원 여부의 보증 아님.
- 서버 route: `COMPUTERZONE_V2_BENCHMARK_PROFILE=local-research-v1` 및 외부 파일 절대 경로, 개발 모드에서만, 해시 확인, 기존 로그인/UID allowlist/read-only gate 유지, indexed 탐색. 기본값 기존 빈 자료. 공개 배포 금지. 외부 OpenAI 전송은 로컬 프로필에서 무조건 차단. 선정 이유에 출처/표본/원본 점수/제한을 표시. Handoff 및 교체는 동일 데이터 해시/정책 유지. 물리적 호환성·예산 검사는 기존 그대로, 칩셋/BIOS 지원 및 발열 보완은 별도 남아 있음. 실제 구매 가능 판정 아님.

## 검증 절차 (사용자 PC, PowerShell)
```
cd C:\computerzone\computerzone-app
node C:\computerzone\step7c2\apply-step7c2.cjs --check
node C:\computerzone\step7c2\apply-step7c2.cjs --apply
node C:\computerzone\step7c2\apply-step7c2.cjs --check
$snapshot = 'C:\computerzone\step7-data\catalog-20261212-032245.json'
$dataset = 'C:\computerzone\step7c2\research\research-dataset.json'
$report = "C:\computerzone\step7-data\local-research-$(Get-Date -Format yyyyMMdd-HHmmss).json"
node scripts/step7/run-local-research.mjs --replay $snapshot --dataset $dataset --output $report
$tests = Get-ChildItem tests -File | Where-Object { $_.Name -match '\.test\.(cjs|mjs)$' } | ForEach-Object { $_.FullName }
node --test $tests 2>&1 | Tee-Object -FilePath C:\computerzone\step7c2-test-results.txt
npx tsc --noEmit
npm run build
```
실제 상품 보존 파일은 기존 사용자 로컬에 있고 작업 컨테이너에는 없음. 위 replay는 API와 같은 코드, 스냅샷으로 모의 reader를 구성하여 14x3=42개 균형 배분(100/150/250만원), 사무 16GB, 기타 32GB, SSD 1TB, 고정 그래픽 설정을 평가. DB/AI 호출 없음. CLI는 정확한 파일 해시 검증 및 별도 결과 파일 생성. 보고서에 제품명/가격, 지표, 표본, 진단, 모델링 준비 부족 등을 기록. 개인 상품 스냅샷이나 환경변수/키를 공유할 필요 없음. 연구용 보고서만 공유.

브라우저 실험(오프라인 결과 확인 후에만): 기존 로그인 UID allowlist와 ADC 프로젝트 설정을 갖추고 아래 서버 환경변수 사용. `npm run dev -- --hostname 127.0.0.1` 후 `/recommend-survey/v2`. 프로필이 개발 모드에서만 활성화되며 외부 공유/배포 금지. 실제 Firestore read-only 조회 발생, 기존 정책에 따라 최종 선정 상품 별도 조회. 현재 코드에서 공학적 미확인 및 칩셋 문제는 해결된 것으로 간주하지 않는다.
```
$env:COMPUTERZONE_V2_BENCHMARK_PROFILE = 'local-research-v1'
$env:COMPUTERZONE_V2_BENCHMARK_FILE = 'C:\computerzone\step7c2\research\research-dataset.json'
$env:COMPUTERZONE_V2_LIVE_READS = 'true'
$env:COMPUTERZONE_V2_PROJECT_ID = 'computerzone-176e4'
$env:COMPUTERZONE_V2_ALLOWED_UIDS = '<본인 Firebase Authentication UID>'
npm run dev -- --hostname 127.0.0.1
```
종료 후 PowerShell 환경변수 제거 또는 새 창. 실제 UID/키 제출 불필요. 현재는 기본 모드로 기존 서비스 유지.

## 제한 및 검증
- 745개 회귀 테스트, 주요 순수 TS strict 검사. 42개 모의 상품+실제 점수 API 시나리오 35개 생성(모델링 3건 준비 부족, 게이밍 100만원 4건 구성 미발견), 실제 시장 성공률 아님. 모의 CPU 라벨 7600X/9700X로 실제 데이터셋에 포함되도록 변경했으며 모의 가격과 규격은 검증용. 전체 Next.js build 및 SDK 포함 tsc는 사용자 환경 필요.
- 실제 Firestore 읽기/쓰기, API/외부 네트워크 호출 없음. 기존 7-B-4C2 칩셋 검증 문제 및 전력·냉각 근거 개선, 사용권 범위 확장, 실제 서비스 통합, 비교 실험은 남음. 9단계 제외.
