# Computerzone 4단계 L2.1 — 시간 제한 없는 스냅샷 재검증 + 로컬 검토 목록

## 목적

이 패치는 **48시간이 지나면 K 전체 검사와 L1 백업을 처음부터 다시 실행하도록 강제하던 정책을 제거**합니다. 실제 DB를 수정하려는 순간에는 예전 K 계획의 추출 결과, 원본·가격·수동 정정·기타 정규화 필드, `catalogScreening`, Firestore `updateTime`, **L1 전체 문서 스냅샷**이 현재 문서와 모두 일치하는지 다시 확인하므로, 시간이 오래 지났다는 이유만으로 데이터를 다시 수집하거나 백업할 필요가 없습니다.

- `danawa-crawler`: **수정 없음**, 다나와 접속 **없음**.
- `computerzone-app`: 아래 파일을 **웹 저장소 루트에 바로** 압축 해제합니다.
- 기존 K 계획 및 L1 스냅샷 형식을 그대로 사용합니다. 기존 L2 `prepare`로 만든 **9개 `PENDING` 승인 파일을 새로 만들 필요가 없습니다.**
- 공식 제조사 근거를 직접 확인하기 전에는 쓰기를 시도하지 마세요.

## 설치 및 테스트

```powershell
cd C:\computerzone\computerzone-app
node --test tests/step4-j-case-psu-mount.test.mjs tests/step4-k-case-psu-pilot.test.mjs tests/step4-l-target-snapshot.test.mjs tests/step4-l2-single-field-pilot.test.mjs tests/step4-l21-time-independent.test.mjs
npx tsc --noEmit
npm run build
```

개발 환경에서 새 기능과 기존 J~L2 테스트 **67/67개 통과**. 사용자의 PC에서 `npx tsc` 및 Next.js 프로덕션 빌드는 별도로 확인해야 합니다.

## 1. 기존 K 계획 + L1 백업을 묶어 보관 (오프라인)

**지금 보유 중인 K 계획이 원래의 L1 백업에 대응하는 상태**에서 다음 명령을 1회 실행합니다. 현재 사용자 로그의 실제 L1 백업 폴더 경로를 아래에 사용했습니다.

```powershell
$snapshot = 'C:\computerzone\computerzone-app\reports\step4\local-evidence\step4-l-2026-12-07T16-32-24-830Z-206d4c67'
node scripts/step4/l2-case-psu-pilot.mjs --mode bundle --snapshot $snapshot
```

이 명령은 L1 백업 폴더 안에 `k-plan.json`, `k-summary.json`, `k-context-lock.json`을 생성합니다. 새 파일을 생성할 때 기존 파일을 덮어쓰지 않으며 SHA-256과 L1 스냅샷 연결을 검사합니다. **DB 접속/읽기/쓰기/삭제가 없습니다.**

이후 `L2 prepare/check/apply/review`는 묶인 K 계획을 우선 사용합니다. K 전체 검사를 새로 실행해 최신 계획이 바뀌더라도 기존 L1+L2 작업을 유지할 수 있습니다. 묶음이 없는 기존 L1 백업은 기존 경로의 K 계획·요약을 읽는 **하위 호환 방식**으로 계속 동작합니다.

주의: 이미 K 계획이 다른 실행 결과로 덮어써졌다면 옛 L1 스냅샷과 일치하지 않으므로 `bundle`이 중단됩니다. 이 경우 임의로 다른 계획을 연결해서는 안 됩니다.

## 2. 9개 대상의 제조사 검토 목록 생성 (오프라인)

```powershell
node scripts/step4/l2-case-psu-pilot.mjs --mode review --snapshot $snapshot
```

`reports/step4/local-evidence/l2-manufacturer-review-....json`에 **제품명, 문서 경로, 기대 PSU 길이(mm), 수집 당시 단서 문구, 원본 상품 URL(있을 경우)**을 로컬로 기록합니다. 이 파일로 정확한 모델명을 확인하고 공식 제조사 제품 사양을 찾아볼 수 있습니다.

**원문은 제조사 공식 사양이 아닙니다.** `review`는 명시적 규격 승인이나 DB 변경을 수행하지 않고, 모든 행을 `PENDING`으로 유지합니다. 로컬 결과에는 제품 ID/이름 등이 들어 있으므로 GitHub 및 공개 장소에 업로드하지 않습니다.

## 3. 기존 L2 수동 승인 파일 유지

기존에 생성한 다음 파일은 계속 사용할 수 있습니다(파일이 실제로 있는지 확인):

```powershell
$approval = 'C:\computerzone\computerzone-app\reports\step4\local-evidence\l2-manual-evidence-2026-12-07T16-38-51-844Z-57b8d5.json'
```

검토자가 실제 제조사 공식 HTTPS 자료에서 **정확한 모델, 장착 PSU 길이 수치(mm), 장착 조건**을 직접 확인했다면 해당 제품 1개에 한해 승인 상태, 제조사 공식 URL, 모델, 근거 문구, 검토자, 모델 확인 여부를 기록합니다. 원문에 조건부 수치만 있거나 제조사 공식 자료로 확인되지 않으면 `PENDING` 또는 `REJECT`로 유지합니다.

아직 9개 모두 `PENDING`이라면 정상입니다. **PENDING 상태로는 체크 및 실제 반영이 진행되지 않습니다.**

## 4. 실제 DB 변경 직전 다시 조회 (제조사 승인 제품만)

```powershell
node scripts/step4/l2-case-psu-pilot.mjs `
  --mode check `
  --snapshot $snapshot `
  --approval $approval `
  --confirm-read READ_ONLY
```

제조사 승인 제품이 최소 1개 있어야 실행됩니다. 현재 Firestore 문서의 갱신 시각과 전체 값 및 새 정규화 결과를 옛 K/L1 데이터와 비교합니다. **완전히 일치하면 유효하고**, 가격·원문·수동값·규격·상품 상태나 타인이 수정한 필드 등 어떤 변화가 발견되면 중단합니다. 이 경우 **해당 문서에 대해 검토와 새로운 안전 계획을 다시 수립**해야 하지만 다른 미변경 제품의 기존 백업까지 무조건 폐기할 필요는 없습니다.

기존 L2 단일 필드 `apply` 명령은 그대로 유지하되, 공식 근거와 백업·복구 대응 절차가 아직 확인되지 않은 경우 실행하지 마세요. 실제 실행 시 **1회 최대 1개 문서의 `specsData.maxPsuLengthMm` 필드만** Firestore 트랜잭션으로 추가하며 `catalogScreening`은 변경하지 않습니다. 쓰기 직후 전체 문서를 다시 조회해 일치 여부를 검사합니다. **자동 롤백은 구현되어 있지 않습니다.**

## 5. PC 또는 작업 환경 변경

- GitHub에서 웹 프로젝트 코드만 Pull: 코드가 준비됩니다. **로컬 승인 파일과 스냅샷은 GitHub에 없습니다.**
- 새 PC로 이어서 작업: `L1 스냅샷 폴더(묶음 K 포함)`와 해당 `l2-manual-evidence-...json`을 안전하게 옮기면 됩니다.
- `bundle`이 완료된 경우 구형 `case-psu-pilot-plan.json`과 공개 요약 파일은 새로운 PC의 기본 경로에 없어도 됩니다.
- 작업 중단, PC 재부팅, 48시간 이상 경과: **그 자체로 K 전체 재검사 불필요**.
- Firestore 제품 변경, 파서 변경으로 추출 결과 변화: 실제 `check/apply`의 재검증 단계에서 중단합니다. 변경된 대상에만 후속 재검토가 필요합니다.

## 테스트 및 한계

- 관련 J~L2.1 오프라인 테스트 67개 통과. **실제 사용자 DB 쓰기 테스트는 수행하지 않음**.
- 기존 9건의 L1 백업은 실DB 성공 로그가 있지만, 새로운 패치로 실DB `bundle/review/check/apply`까지 실행한 것은 아닙니다.
- 공식 제조사 자료는 컴퓨터가 확인하지 않으며, 제품별 수동 검토가 필요합니다.
- 백업 파일에 대한 SHA-256은 **우발적 손상·단순 변조 탐지**를 위한 것이며 서명된 외부 백업이나 자동 복원 기능은 아닙니다.
- 기존 K/L1 파일은 여전히 필요한 기록입니다. **삭제하지 마세요.**
