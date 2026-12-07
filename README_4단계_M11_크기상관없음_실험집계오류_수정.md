# Computerzone 4단계 M1.1 — 실제 화면 관찰에 따른 오판정·집계 입력 오류 수정

## 현장 관찰 (2026-12-08)

- M1 전체 신규 테스트 11개 및 기존 공학적 검증 39개 통과, TypeScript 검사 및 Next.js 14.2.16 빌드 통과(사용자 환경에서 보고).
- 실제 설문에서 `size = no-preference`는 '상관없음'이라는 **유효한 중립 선택지**이나, `lib/engineering-compatibility.ts`가 이를 `requested-size: unverified`(`지원되지 않는 크기 요청: no-preference`)으로 잘못 기록함. 설문 결과에 실제 없는 미확인 항목 1개가 증가.
- 게이밍 225만 8,210원 표본: 표시상 20개 확인, 미확인 4개, 충돌 0개. 본 수정으로 동일 입력·DB 상태에서는 중립 크기 경고만 사라져 **20개 확인, 미확인 3개, 충돌 0개로 예상**. 이는 실제 DB 재실행 결과가 아닌 소스 분석 기반 예상이다.
- 직접 견적 199만 4,000원 표본: 20개 확인, 미확인 3개, 충돌 0개로 표시. 의미 있는 GPU 두께·보조전원·M.2 슬롯 정보 부족 경고 유지.
- CPU LGA1851/메인보드 AM5 및 보드 ATX/케이스 MATX·ITX의 확정 충돌 표시는 정상이며 차단 유지. GPU 제조사 권장 PSU 650W/선택 PSU 600W는 현재 규칙에서 `fail`이지만, 권장 기준 미달과 물리적 장착 불가를 구분해야 하는 **별도 정책 검토 과제**로 남김; 이번 수정에서 규칙 변경하지 않음.
- `summarize-build-experiments.mjs`: 예시 입력 폴더 `C:\computerzone\step4-m1-experiments` 부재로 ENOENT. 논문 집계 데이터가 없는 상태이며 빌드 오류가 아님.

## 변경 파일

- `lib/engineering-compatibility.ts`: 'no-preference' 및 'dont-care'는 **크기 제약 없이** 검사하며 관련 `requested-size` 검사를 만들지 않음. 명시된 `mid-tower`, `full-tower`, `mini-itx` 등의 엄격한 검사는 그대로 유지. 알 수 없는 비중립 값은 `unverified`로 유지.
- `scripts/step4/summarize-build-experiments.mjs`: 입력이 없거나 폴더가 비어 있으면 이해 가능한 안내 후 종료(성공 처리 금지), 입력 파일을 출력으로 덮어쓰려는 시도 차단. 기존 유효 JSON 집계 로직은 변경하지 않음.
- `tests/step4-m11-runtime-fixes.test.cjs`: 현장 오류 회귀검증 9개 추가.
- `docs/4단계_M11_논문실험_현장검증_기록.md`: 관찰/실험 한계/후속 조치 정리.

## 적용 및 시험

ZIP을 **웹 저장소 루트** `C:\computerzone\computerzone-app`에 직접 압축 해제합니다. 크롤러 저장소에는 적용하지 않습니다. 기존 M1 및 K/L1/L2.1 기록과 `.env.local`은 건드리지 않습니다.

```powershell
cd C:\computerzone\computerzone-app
node --test tests/step4-m11-runtime-fixes.test.cjs `
  tests/step4-m1-user-report.test.cjs `
  tests/step4-engineering-compatibility.test.cjs `
  tests/step4-verifier-policy.test.cjs
npx tsc --noEmit
npm run build
npm run dev
```

패치 테스트 환경에서 **M1.1 9개 + M1 11개 + 기존 39개 = 59/59개 통과**. 실제 Firestore는 조회 또는 수정하지 않았으며, 실제 프로젝트 Next.js 빌드는 적용 후 사용자 환경에서 확인해야 합니다.

## 논문 실험 기록 집계 — 실제 JSON 준비 후 실행

추천 결과 또는 직접 견적 분석의 **'논문 실험용 검증 기록 JSON 저장' 버튼**을 눌러 각각 브라우저 다운로드에 `step4-m1-experiment-*.json` 파일을 생성해야 합니다. 단순히 검증 화면이 보인다고 자동으로 해당 폴더에 저장되는 것은 아닙니다.

```powershell
$folder = 'C:\computerzone\step4-m1-experiments'
New-Item -ItemType Directory -Force -Path $folder | Out-Null
Get-ChildItem "$HOME\Downloads" -Filter 'step4-m1-experiment-*.json' | Copy-Item -Destination $folder
Get-ChildItem $folder -Filter 'step4-m1-experiment-*.json'
node scripts/step4/summarize-build-experiments.mjs `
  --input $folder `
  --output 'reports\step4\m1-experiment-summary.json'
```

다운로드 파일이 아직 없다면 화면에서 먼저 저장해야 합니다. **중립 크기 오경고가 포함된 과거 JSON은 사후 조작하지 말고**, 패치 후 새로 추천을 실행해 새 결과를 수집하세요. 필요하면 이전 파일은 '패치 전' 별도 비교 자료로 구분 보관합니다.

## 위험·범위

- Firestore DB 데이터 변경 **0건**, 크롤러 변경 **0건**.
- 케이스 물리 조건·GPU 독립 케이블·M.2 슬롯 규격 부족은 여전히 미확인으로 표시.
- PSU 제조사 권장 전력 기준 미달에 대한 `fail` 정책은 이번 패치에서 유지하고 향후 기준 개편 시 별도 실험을 시행.
- 오프라인 테스트는 사전 검사 규칙의 회귀검증이지 실제 PC 조립의 호환성 실측이 아닙니다.
