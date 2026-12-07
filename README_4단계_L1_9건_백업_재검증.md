# 4단계 L1 — 9건 후보의 변경 전 문서 스냅샷·재검증 (웹 프로젝트 전용)

## 목적
K 단계 전체 Firestore 읽기 전용 사전검사 결과: Case 773건 중 `unverified:maxPsuLengthMm` 대상 178건, `readyForManualApproval` 9건, 복수 미확인 사유 등으로 `review` 91건, `stillMissing` 78건. **9건은 수동 승인 전 대상일 뿐 DB 변경 승인이 아니다.**

이번 L1은 9건(실제 K 출력에 따라 최대 10건)에 대해 **최신 Firestore 문서를 읽어 K의 문서 업데이트 시각/원본 지문/수동 정정/추천 상태/정규화 결과를 다시 검사한 뒤, 문서 전체 원본을 로컬 JSONL로 보관**한다. 백업에는 Firestore Timestamp 등 타입 메타데이터를 명시적으로 기록하고 SHA-256 무결성을 검사한다.

**중요: L1에는 Firestore 쓰기/삭제, 추천 후보 승격, 승인, 자동 복원 기능이 없다.** 전체 5,536건 DB 백업이 아닌 **K 대상 문서의 로컬 스냅샷**이다. 제조사 자료로 규격을 확인하지 않은 상태에서 `candidate`로 바꾸면 안 된다.

## 적용
- ZIP은 `computerzone-app` 저장소 루트에 바로 압축 해제한다. `danawa-crawler`에는 아무 파일도 넣지 않는다.
- ZIP 안의 경로는 `scripts/step4`, `tests`, `docs`, `reports/step4/local-evidence/.gitignore`이며 상위 프로젝트 폴더가 없다.
- 기존 K/J 파서 및 `scripts/step4/load-crawler-normalizer.mjs`를 사용하므로 기존 패키지를 적용한 상태여야 한다.
- K가 생성한 `reports/step4/case-psu-pilot-preflight-summary.json` 및 `reports/step4/local-evidence/case-psu-pilot-plan.json`을 삭제하거나 덮어쓰지 않는다.

## 실행 순서 (PowerShell)

```powershell
cd C:\computerzone\computerzone-app

# 1. 오프라인 테스트 및 가상 제품의 로컬 스냅샷
node --test tests/step4-l-target-snapshot.test.mjs
node scripts/step4/backup-case-psu-pilot.mjs --fixture tests/fixtures/step4-k/cases.json

# 2. 실제 K 전체 사전검사가 최근 48시간 이내에 완료되었는지 확인.
#    오래됐거나 DB가 변경된 경우 다음 명령을 먼저 다시 실행.
node scripts/step4/preflight-case-psu-pilot.mjs --full --confirm-full-read FULL_SCAN

# 3. 실제 9개 대상만 최신 버전 재조회 → 로컬 문서 원본 스냅샷 → SHA-256 확인
node scripts/step4/backup-case-psu-pilot.mjs --full --confirm-full-read FULL_SCAN --confirm-backup LOCAL_SNAPSHOT
```

명령 3은 K `full` 보고서를 입력으로 하며 **Firestore를 읽기만 한다**. `--full`은 K 계획이 전체 검사에서 생성됐음을 확인하는 용도로, 이 스크립트가 **다시 5,536개를 모두 읽는다는 뜻은 아니다**. 실제로는 K의 1~10개 대상 문서만 재조회한다.

실행 성공 출력의 폴더 예시:
```
reports/step4/local-evidence/step4-l-<타임스탬프>-<무작위값>/
  case-psu-target-documents.jsonl
  manifest.json
```

검증만 다시 실행할 때:
```powershell
node scripts/step4/backup-case-psu-pilot.mjs --verify "C:\computerzone\computerzone-app\reports\step4\local-evidence\step4-l-실제폴더명"
```

추가로 공유 가능한 건수 요약 `reports/step4/case-psu-l1-snapshot-summary.json`이 생성된다. 원본 스냅샷에는 문서 전체 데이터와 식별자가 포함되어 있으므로 GitHub, 채팅, 공개 파일 공유 서비스에 올리지 않는다. `reports/step4/local-evidence/.gitignore`가 자동 제외하지만 이미 추적한 파일에는 적용되지 않으므로 `git ls-files`로 다시 확인한다. 작업 PC와 별개로 암호화된 안전한 저장소에도 보관한다.

## 실패 시
- `K 계획이 오래되었거나 ...`: K의 전체 read-only 사전검사를 재실행한다.
- `...문서 업데이트가 감지...`: 다른 작업이 DB를 바꾼 것이므로 K부터 재실행한다. 기존 계획을 임의로 수정하지 않는다.
- `K 계획 이후 ... 변경`: 원문, 기존 specsData, overrides, catalogScreening 등이 달라졌으므로 자동 진행하지 않는다.
- `지원하지 않는 Firestore 데이터 형식`: 변형된/인식 못 하는 원본을 손실 없는 백업으로 주장할 수 없어 실패로 종료한다.

## L1 이후 남은 작업
1. 실제 9개 제품의 제조사 문서 등 근거를 검토하고 수동 승인 이력을 관리.
2. 전체 DB의 독립 백업/복구 절차 확인. 본 L1 대상 문서 스냅샷만으로 전체 Firestore 복원이 보장되지는 않음.
3. L2 변경 전 트랜잭션 재검증 → 명시적 승인된 소량 **최대 1~3개** 시험 반영 → 저장 후 읽기 검증 및 롤백 리허설.
4. 계속 미확인 상태인 91+78건 중 추가 원문 패턴/제조사 규격 확보.
5. 기존 추천 가능 부품의 GPU 두께, PSU 독립 케이블, M.2 슬롯 정보 확보 및 실데이터 8부품 조합 PASS 테스트.

## 테스트 범위
- 자동 단위/오프라인 회귀 테스트는 제공된 가상 문서로 실행됨. 사용자 운영 Firestore에 대한 L1 실행은 아직 수행되지 않았음.
- 스냅샷은 개별 문서를 순차적으로 읽으므로 Firestore 전체에 대한 원자적 동일 시점 스냅샷은 아님.
- 백업 파일의 SHA-256은 무결성만 검증하고, 백업을 실제로 복원할 수 있는지 검증한 결과는 아님.
