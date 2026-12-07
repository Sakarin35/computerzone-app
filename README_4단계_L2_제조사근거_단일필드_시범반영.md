# 4단계 L2 — 제조사 근거를 요구하는 케이스 PSU 길이 단일 필드 시범 반영

## 0. 현황과 범위
- 이전 K 실DB 감사: Case 773건, PSU 최대 장착 길이 미확인 178건 → 승인 전 준비 9건, 추가 검토 91건, 여전히 미확인 78건.
- L1 실DB 대상 **9/9건 백업 및 SHA-256 확인 성공**(사용자 출력 기준). **DB 쓰기 0건.**
- 이번 L2: L1 스냅샷·K 계획·제조사 근거·현재 Firestore 문서가 모두 일치하는 제품 **한 개에 `specsData.maxPsuLengthMm`만 반영할 수 있는 선택적 도구**.
- **`catalogScreening.status`, `catalogScreening.reasons`, `catalogScreening.autoRecommendationCandidate`는 절대 바꾸지 않는다.** 따라서 적용하더라도 제품은 계속 `unverified`이며 자동 추천에 포함되지 않는다.
- 테스트는 오프라인 mock 트랜잭션에서만 수행했다. 실제 Firestore 반영과 제조사 자료의 공식성 확인은 아직 하지 않았다.
- 크롤러 저장소는 수정하지 않는다. 컴퓨존 웹 저장소 내부 파일만 추가한다.

## 1. 설치
ZIP 파일을 `C:\computerzone\computerzone-app` 폴더 안에 바로 압축 해제한다. `scripts/`, `tests/`, `docs/`가 프로젝트 루트에 오게 한다. L1, K, J 적용본이 이미 있어야 하며 **기존 정규화 코드 파일을 덮어쓰지 않는다**.

```powershell
cd C:\computerzone\computerzone-app
node --test tests/step4-l2-single-field-pilot.test.mjs
```

## 2. 첫 실행은 로컬 승인 서식 생성만 수행 (DB 접속 없음)
K/L1 실행 때 출력된 **실제 백업 폴더**를 `$snapshot`에 지정한다. 아래 경로는 예시가 아니라 앞서 사용자가 공유한 실제 백업 경로이며, PC에서 해당 폴더가 존재하는지 확인한다.

```powershell
$snapshot = 'C:\computerzone\computerzone-app\reports\step4\local-evidence\step4-l-2026-12-07T16-32-24-830Z-206d4c67'
node scripts/step4/l2-case-psu-pilot.mjs --mode prepare --snapshot $snapshot
```

성공하면 `reports/step4/local-evidence/l2-manual-evidence-...json`이 만들어지며, 모든 `decision`은 `PENDING`이다. 프로젝트 경로와 K 파일이 바뀌었거나 **K 계획이 48시간 이상 지나면 진행되지 않는다.** 그때는 **K full → L1 full → L2 prepare**를 다시 실행한다. 예전 승인 서식을 새 스냅샷에 재사용해서는 안 된다.

## 3. 제조사 근거 직접 확인
승인 파일은 제품별로 아래 필드가 들어 있다.

```json
{
  "documentPath": "crawled_components/Case/items/가상_제품_ID",
  "expectedLengthMm": 200,
  "decision": "PENDING",
  "manufacturerOfficialUrl": "",
  "manufacturerProductName": "",
  "evidenceExcerpt": "",
  "reviewedBy": "",
  "productModelConfirmed": false
}
```

**수동 검토자가 실제 공식 제조사 자료에서 제품 모델과 PSU 최대 장착 길이의 일치 여부를 확인한 경우에만** `decision`을 `APPROVE_SINGLE_FIELD`로 바꾸고 `manufacturerOfficialUrl`(HTTPS), `manufacturerProductName`, 실제 숫자와 **mm 단위**가 포함된 `evidenceExcerpt`, `reviewedBy`, `productModelConfirmed:true`를 입력한다. 확인할 수 없는 제품은 `PENDING` 또는 `REJECT`로 둔다. HTTPS URL의 존재가 해당 사이트의 제조사 공식성을 자동으로 보증하지는 않는다.

길이 범위(`160~185mm`), 조립 조건별 최대치, 제품 리비전 불명, 공식 모델 불일치, 불명확한 단위는 승인하지 않는다. **공식 자료를 확인하지 않았다면 L2 prepare에서 멈추는 것이 정상이다.**

## 4. 필요 시 읽기 전용 재검증
수동 근거 기록을 완성한 후에도 먼저 **DB 읽기 전용** 검사로 K/L1 이후 변화 여부를 확인한다.

```powershell
$approval = 'C:\computerzone\computerzone-app\reports\step4\local-evidence\l2-manual-evidence-실제파일명.json'
node scripts/step4/l2-case-psu-pilot.mjs --mode check --snapshot $snapshot --approval $approval --confirm-read READ_ONLY
```

여러 개를 승인한 상태에서 하나만 조사하려면 `--document-path 'crawled_components/Case/items/해당문서ID'`를 추가할 수 있다. 승인 제품이 0개면 검사하지 않고 중단한다. Firestore 조회 비용은 발생할 수 있지만 쓰기는 하지 않는다.

## 5. 실DB 소량 반영 (최대 한 문서씩; 추가 검토가 끝난 경우에만)
**아래 명령은 실제 Firestore의 한 문서에 쓰기를 수행한다.** 제조사 정보의 제품 모델/길이/조건이 정확히 일치하고, 백업 보관과 복구 절차를 별도로 확인한 경우에만 실행한다. 단순히 테스트가 통과했다고 실행하지 않는다.

```powershell
$docPath = 'crawled_components/Case/items/실제승인된문서ID'
node scripts/step4/l2-case-psu-pilot.mjs `
  --mode apply `
  --snapshot $snapshot `
  --approval $approval `
  --document-path $docPath `
  --confirm-project computerzone-176e4 `
  --confirm-write SINGLE_FIELD_ONLY `
  --confirm-manufacturer MANUALLY_VERIFIED
```

L2는 트랜잭션 내부에서 문서 전체를 K/L1 백업 및 현재 파서 결과와 대조한다. 다르면 **쓰기 0건으로 중단**한다. 같다면 `specsData.maxPsuLengthMm` 한 필드에만 `transaction.update`를 호출한다. 쓰기 성공 후 문서를 다시 읽어 다른 필드(추천 상태 포함)가 변경되지 않았는지 검사한다. 실패한 경우 자동 재시도 명령을 반복하지 말고 DB와 스냅샷을 직접 비교한다. **이 도구에는 롤백/복원 기능이 없다.**

## 6. 로컬 파일과 GitHub 관리
- 승인 서식, 사후 영수증, L1 스냅샷, K 계획은 `reports/step4/local-evidence/`에 저장되며 `.gitignore`로 제외한다.
- 백업 파일에는 제품 전체 원문/식별자가 들어 있다. GitHub·공개 채팅으로 공유하지 않는다.
- 기존에 Git이 추적했던 파일은 `.gitignore`만으로 제외되지 않으므로 GitHub Desktop에서 커밋 목록을 확인한다.
- 새 패키지에 인증 키나 실제 DB 제품 자료를 포함하지 않는다.

## 7. L2 이후 남은 작업
1. 제조사 공식 자료에 따른 제품별 승인(아직 미완료).
2. 승인된 제품 한 건의 실제 DB 반영과 사후 비교(아직 미실행).
3. 안전한 `catalogScreening` 재평가·후보 승격은 **별도 단계**로 분리.
4. 남아 있는 케이스 169건, GPU 보조전원/PSU 독립 케이블/M.2 슬롯/두께 등 필수 규격 보완.
5. 실데이터 8부품 견적의 `PASS`·`FAIL`·`UNVERIFIED` 재현성 검사.
