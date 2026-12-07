# Computerzone 4단계 J — 케이스 PSU 최대 장착 길이의 보수적 추출 보완

## 적용 대상
- **computerzone-app GitHub 저장소만 수정**합니다. `danawa-crawler`는 원문 수집 및 JSONL 저장 전용으로 유지합니다.
- ZIP을 **computerzone-app 저장소의 루트에 바로 압축 해제**합니다. 압축 내부에 `computerzone-app/` 최상위 폴더가 없습니다.
- 기존 `lib/component-normalization.ts`를 덮어씁니다. 사용자의 Git 로컬 변경을 백업하거나 커밋한 다음 적용하세요.

## 근거
4단계 G/H/I의 운영 DB 읽기 전용 조사에서 Case 773개 중 `unverified` 385개, 그중 `unverified:maxPsuLengthMm` 178개입니다. 178개 중 H가 `명시적 형식 단서`로 분류한 것은 9개, `관련 키워드` 164개, `탐지 없음` 5개입니다. 하지만 I 표본에서는 명시적 형식 단서에 **지원 PSU 폼팩터만 있는 사례**도 포함되어 있으므로 이를 확정된 9개 값으로 해석하지 않습니다.

표본에 실제로 확인된 다음 형식을 보완했습니다.
- `파워 장착 길이 최대 200mm` → 200
- `파워 장착 길이 최대 175mm` → 175
- 기존 `파워 장착 길이 180mm` → 180 유지
- `파워 장착 길이 160~185mm` → 미확인, 값 자동 생성 금지
- `파워 장착 길이 200mm (HDD 장착 시 160mm)` → 미확인
- `지원파워규격 표준-ATX` → PSU **폼팩터**이며 PSU **길이**로 사용 금지

파서 변경 후에도 `supportedPsuFormFactors`, 다른 보류 이유 및 `catalogScreening` 규칙을 완화하지 않습니다. 현재 제품의 `specsOverrides`를 변경하지 않습니다.

## 실행
PowerShell에서 웹 프로젝트 폴더로 이동한 후:

```powershell
cd C:\computerzone\computerzone-app
node --test tests/step4-j-case-psu-mount.test.mjs
node scripts/step4/preview-case-psu-length.mjs --fixture tests/fixtures/step4-j/mini.json

# 실DB Case 773건 대상 READ-ONLY 예상 효과 확인
node scripts/step4/preview-case-psu-length.mjs --full --confirm-full-read FULL_SCAN

# 로컬 전체 타입·빌드 재검증 권장
npx tsc --noEmit
npm run build
```

보고서: `reports/step4/case-psu-length-preview.json` (`newlyExtractable`, `stillMissing` 등의 **집계값만** 저장; 상품명/원문/URL/ID 없음).

## 안전 한계
- 실DB `UPDATE`, `DELETE`, 추천 후보 승격 **없음**. Firebase 읽기 비용은 발생할 수 있습니다.
- `newlyExtractable`은 **원문 텍스트 패턴이 검출된 수**이지 제조사 검증이나 실제 장착/호환성 PASS 보증이 아닙니다.
- 설치 조건/장착 상태에 따라 PSU 공간이 바뀌는 제품은 제조사 도면과 사양서를 추가 확인해야 합니다.
- 기존 Firestore 5,536개 일괄 DB 쓰기 작업은 하지 않습니다. 실제 반영은 백업/충돌 검증/소량 반영 단계 이후로 분리합니다.
- `lib/component-normalization.ts`는 두 저장소에 과거 동일한 사본이 있었지만 현재 크롤러는 이 코드를 실행하지 않는 수집 전용 구조입니다. 새 변경은 **웹에서만 사용**하며 크롤러 실행 코드는 수정하지 않습니다.

## 테스트 근거
- 새 J 테스트와 기존 4단계 E/G/H/I 오프라인 테스트 합산 107/107 통과.
- 로컬 코드에서 TypeScript transpile과 대상 파서 테스트 성공; 사용자 PC의 `npx tsc --noEmit` 및 `npm run build`, 실DB 조회는 별도 확인 필요.
