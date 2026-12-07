# Computerzone 4단계 H — 미확인 규격의 원문 단서 조사 (웹 프로젝트 전용)

## 목적

G 단계의 Firestore 전체 감사에서 `unverified` 제품 684개 모두 현재 파서 재적용만으로 해소되지 않았습니다. H 단계는 **원문에 현재 파서가 인식하지 못한 단서가 있는지** 읽기 전용으로 분류해, 이후 규격 추출 개선과 제조사 원문 수집의 우선순위를 결정합니다.

- 대상: 기존 `catalogScreening.status=unverified` 제품의 원본 `specs`와 `description`.
- `explicitClue`: 정해진 단위/항목이 함께 등장하는 패턴. **진위 검증 또는 실제 정규화 성공이 아닙니다**.
- `relatedClue`: 관련 키워드는 있으나 규격 값의 해석 근거가 부족함.
- `descriptionOnlyClue`: `specs`에는 없지만 `description`에 단서가 있음. 현재 파서가 `specs` 우선인 특성상 별도 검토 가치가 있음.
- `noRecognizedClue`: 현재 단서용 정규식으로 탐지되지 않음. 제조사 정보가 없는 것으로 단정 금지.
- `sourceEmpty`: 비교할 수 있는 원문 자체가 없음.
- `unsupportedReason`: H의 패턴 분류 대상에서 제외된 사유.

## 설치

ZIP을 **웹 GitHub 저장소 `computerzone-app` 루트에 바로** 풉니다. 압축에 바깥 `computerzone-app/` 폴더는 없습니다. 새로 추가되는 파일만 포함하며 기존 파일을 덮어쓰지 않습니다. 크롤러 저장소는 수정하지 않습니다.

다음 파일은 이미 웹 저장소에 존재해야 합니다.

- `scripts/step4/live-pass-audit-core.mjs`
- Firebase Admin SDK(`firebase-admin` 패키지) — 실제 DB 조회할 때만 사용.

## 실행 (PowerShell)

```powershell
cd C:\computerzone\computerzone-app

# 1. 신규 오프라인 테스트
node --test tests/step4-h-unverified-source-signals.test.mjs

# 2. 오프라인 fixture: 실제 Firestore 접속 없음
node scripts/step4/audit-unverified-source-signals.mjs `
  --fixture tests/fixtures/step4-h/mini.json

# 3. 실DB 카테고리당 25개씩 확인: 읽기 전용
node scripts/step4/audit-unverified-source-signals.mjs

# 4. 모든 5,536개 문서 조사: DB 조회 사용량 발생 가능
node scripts/step4/audit-unverified-source-signals.mjs `
  --full `
  --confirm-full-read FULL_SCAN
```

## 결과물

- `reports/step4/unverified-source-signals-audit.json`: 분류별/항목별 집계.
- `reports/step4/unverified-source-signals-summary.md`: 수치 요약, 한계, 논문 활용 주의사항.
- `docs/4단계_H_G결과와_후속실험_논문기록.md`: 2026-12-07 실 DB G 결과 및 다음 실험의 설계 근거.

두 보고서는 상품 ID, 이름, URL, 실제 원문을 포함하지 않으며 **Firestore 읽기 전용**입니다. 기존 DB 제품의 `specsData`, `specsOverrides`, `catalogScreening`, `specsMeta`를 변경하지 않습니다.

## 중요한 제한 및 정확한 해석

- `파워 장착 길이 180mm`는 **파워 최대 길이의 단서**이지 ATX/SFX 지원 폼팩터의 단서가 아닙니다.
- 케이스의 메인보드 `ATX` 지원 표시가 PSU `ATX` 폼팩터를 보장하지 않습니다.
- 수랭 쿨러의 `397 x 120 x 27mm`와 같은 치수는 어떤 숫자가 길이/폭/두께인지 문맥 확인 전 자동으로 배정하지 않습니다.
- `unverified`인 GPU의 `powerConnectors`와, 기존 후보 GPU 590개의 `gpuAuxRequirements` 추출 예상은 **서로 다른 판정 기준/제품군**입니다.
- 기존 후보의 엔지니어링 PASS 필수 항목(PSU 독립 케이블, 각 M.2 슬롯, GPU 두께, 케이스 GPU 허용 두께)은 이번 H 감사로 채워지지 않습니다.
- 5,536건 일괄 Firestore 갱신 또는 자동 후보 승격은 이 도구에 없습니다.

## 다음 진행

H 실DB 결과에서 단서 패턴이 많은 이유를 우선 선정한 뒤, **해당 제품의 원문/공식 제조사 스펙을 수작업으로 표본 대조**하여 정확한 추출 규칙을 도입합니다. 정규화 파서 변경에는 회귀 테스트와 수동값 보호가 선행되어야 하며, 이후 백업 → 문서 버전 검증 → 소량 반영 → 8부품 실DB PASS/FAIL/UNVERIFIED 검증 순서로 진행합니다.
