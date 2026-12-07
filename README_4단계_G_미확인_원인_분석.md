# 4단계 G — Firestore 미확인 사유 분석 (웹 저장소 전용)

## 목적
기존 5,536개 부품 중 `catalogScreening.status=unverified` 제품의 사유를 카테고리/규격별로 집계한다. 웹 정규화 파서로 원문을 다시 파싱해 **해소 가능성**을 표시하지만, 자동 재분류·DB 쓰기·다나와 접속은 하지 않는다.

## 설치
ZIP을 **`computerzone-app` GitHub 저장소 폴더에 바로** 압축 해제한다. 아카이브의 최상위는 `scripts/`, `tests/`, `docs/`, `README_4단계_G_미확인_원인_분석.md`이다. 웹 저장소 외부나 크롤러 저장소에 복사하지 않는다. 기존 `scripts/step4/load-crawler-normalizer.mjs`, `live-pass-audit-core.mjs`, `lib/crawler-normalization-pipeline.ts`가 필요하다.

## 실행 (PowerShell)

```powershell
cd C:\computerzone\computerzone-app
node --test tests/step4-g-unverified-reasons.test.mjs
node scripts/step4/audit-unverified-reasons.mjs --fixture tests/fixtures/step4-g/screening-sample.json
node scripts/step4/audit-unverified-reasons.mjs --sample-per-category 25
node scripts/step4/audit-unverified-reasons.mjs --full --confirm-full-read FULL_SCAN
```

1. `--fixture`: 네트워크/DB 연결 없이 2개 예제 제품만 검사.
2. `--sample-per-category 25`: 실DB의 카테고리별 문서 ID 정렬 앞 25개까지 **읽기만** 한다. 대표 표본이 아니다.
3. `--full`: 실DB 약 5,536개 조회, Firestore 읽기 비용이 발생할 수 있다. 전체 읽기 확인 문자열이 반드시 필요하다.

최초에는 `fixture`와 `sample` 실행 결과를 보고 `full`을 실행하는 것이 안전하다. Firebase Admin 인증은 웹 저장소의 기존 4D/E 읽기 전용 감사와 같은 방식으로 설정돼 있어야 한다. 환경변수와 인증 키를 공개하거나 GitHub에 커밋하지 않는다.

## 출력

- `reports/step4/unverified-reasons-audit.json`: 카테고리 상태, 사유별 건수, 재파싱 예상 판정 집계. **제품 ID, 상품명, URL, 원본 텍스트 없음.**
- `reports/step4/unverified-reasons-summary.md`: 수치와 한계를 논문 작성용으로 요약한 자료.
- `docs/4단계_연구개발_기록_논문수정용.md`: 지금까지의 구현/실험/미완료 상태를 정리한 장기 참조 문서. GitHub에 커밋 권장.

## 재파싱 분류 의미

- `potentiallyResolved`: 현재 파서가 원본으로부터 candidate로 재평가할 수 있음. **자동 승격 금지**.
- `partiallyResolved`: 기존 이유 일부가 사라졌지만 여전히 unverified.
- `stillUnverified`: 현 파서로 여전히 기존 이유가 해결되지 않음.
- `recomputedExcluded`: 새로운 유형/후보 적격성 판정 충돌. 수동 검토 필요.
- `sourceMissing`: 기존 원문/가격 필수값 부족.
- `parserError`: 파서 에러 또는 결과 형식 문제.
- `reasonMissing`: 과거에 unverified였지만 그 이유가 저장되어 있지 않음.

`stillUnverified`는 '제조사 규격 없음'을 확정하지 않는다. 현재 파서가 원문의 다른 형태의 정보를 읽지 못할 수도 있어 추가 분석이 필요하다. 제외된 제품의 추천 상태는 이 도구에서 절대 변경하지 않는다.

## 완료 기준과 후속 작업

4G의 결과는 누락 사유의 **실제 분포**를 확인해 4단계 공학 검증의 장애 항목을 우선순위화하는 것이다. 이후 실제 `specsData` 변경 필드만 산출하는 안전 저장 계획과 백업/소규모 DB 반영, 제조사 사양 확인, 실DB 견적 PASS 검증이 남는다. **4G는 4단계 전체 완료가 아니다.**
