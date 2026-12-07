# 4단계 K — 케이스 PSU 최대 장착 길이의 안전 반영 전 사전검사

## 범위
웹 `computerzone-app` 저장소 전용입니다. 크롤러는 수정하지 않습니다. J의 실 DB 읽기 전용 결과에서 `newlyExtractable=9`, `screenWouldBeCandidate=9`, `stillMissing=169`가 확인됐습니다. K는 이 9개가 **실제로 어떤 저장 값과 충돌하는지** 재검증하는 **읽기 전용** 작업입니다. K는 새 파서를 수정하지도, Firestore를 갱신하지도 않습니다.

## 적용
ZIP을 `computerzone-app` Git 저장소 루트에 압축 해제하세요. ZIP 내부 최상단에 `scripts`, `tests`, `reports`, `docs` 등이 있습니다. 다른 저장소 경로를 사용하지 않습니다.

## 실행
```powershell
cd C:\computerzone\computerzone-app
node --test tests/step4-k-case-psu-pilot.test.mjs
node scripts/step4/preflight-case-psu-pilot.mjs --fixture tests/fixtures/step4-k/cases.json
node scripts/step4/preflight-case-psu-pilot.mjs --full --confirm-full-read FULL_SCAN
```

## 분류
- `readyForManualApproval`: 동일 Firestore 문서의 기존 자동 규격이 새 파서 규격과 일치하고, PSU 장착 길이만 새로 확인 가능하며, 단일 미확인 사유가 해소될 것으로 판단된 제품. **제조사 근거 승인 전이며 DB 반영 허가가 아닙니다.**
- `review`: 이미 사람이 정정한 필드가 있거나, 현재 상태/필드/원문/정규화 정보가 충돌하는 제품. 자동 반영 금지.
- `stillMissing`: 새 파서로도 길이 규격이 없는 제품.
- `alreadyPresent`: 목표 필드가 기존 DB에 이미 있어 덮지 않는 제품.

## 보안 및 한계
- 집계 `reports/step4/case-psu-pilot-preflight-summary.json`에는 제품 이름, ID, URL, 규격 원문을 넣지 않습니다.
- 로컬 실행계획 `reports/step4/local-evidence/case-psu-pilot-plan.json`에는 Firestore 문서 ID, 예상 변경, 현재 데이터 지문이 포함됩니다. **이 파일은 GitHub에 커밋하지 마세요.** 동봉 `.gitignore`에 의해 무시됩니다. 그러나 과거에 강제로 이미 추적했다면 별도 조치가 필요합니다.
- Plan에는 수동 근거 승인 `false` 및 쓰기 권한 `false`, 백업 `false`가 명시됩니다. **이 파일은 DB 백업이 아닙니다.**
- 계획 작성 후 다른 운영자가 DB를 수정할 수 있으므로 실제 반영 도구는 최신 문서 재조회, 변경 시각과 원본/규격 지문 재검증, 전체 백업, 수동 승인과 롤백 검증이 필요합니다.
- 특히 `maxPsuLengthMm`는 `supportedPsuFormFactors`나 GPU 슬롯 두께를 증명하지 않으며, `catalogScreening.candidate`는 8부품 견적 PASS가 아닙니다.

## 논문 기록
`docs/4단계_K_논문수정_실험기록.md` 참조. H의 형식 단서 수는 그 자체로 새 추출 성공 수가 아닙니다. J의 실DB에서 추가 추출 가능 수만 9건이었고, K의 제조사 규격 확인과 실제 DB 반영 성과는 별도로 검증해야 합니다.
