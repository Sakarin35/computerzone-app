# Computerzone 4단계 연구개발 기록: G 실DB 감사 결과와 H 원문 단서 분석

기록일: 2026-12-08 (KST)

## 연구 배경·문제 정의

기존 Firestore 상품에는 이미 `specsData`, `specsMeta`, `catalogScreening`이 저장되어 있으나, 일부 제품이 공학적 검증에 필요한 명시적 규격을 충족하지 못해 `unverified`로 보류된다. 단순히 파서를 재실행하는 방식이 아니라, 미확인의 원인이 **원문 내 규격 형식의 미인식인지** 또는 **원문·외부 근거의 부족인지**를 구분하는 진단 과정이 필요하다.

크롤러와 웹 서버의 역할은 분리했다. 크롤러는 원본 상품 수집과 JSONL 누적 보존만 수행하고, 웹 서버는 수집 데이터의 검증·정규화·Firestore 반영 및 호환성 검증을 담당한다. 최대 약 5시간이 걸릴 수 있는 수집 작업을 파서 또는 DB 오류로 반복하지 않도록 원본 재사용성을 확보했다. 다나와 장애로 실제 라이브 수집과 정기 스케줄 운영 검증은 미완료이다.

## 4G 전체 Firestore 감사: 실측 결과

출처: `unverified-reasons-audit.json`, Firestore live, full. 생성 시간 2026-12-07 15:54:48.668 UTC.

| 구분 | 문서 수 | 전체 대비 |
|---|---:|---:|
| 전체 | 5,536 | 100% |
| 후보(candidate) | 3,962 | 71.6% |
| 규격 미확인(unverified) | 684 | 12.4% |
| 제외(excluded) | 890 | 16.1% |

카테고리별 미확인: Case 385, Vga 129, Cooler 105, M.B 25, Power 25, Cpu 7, SSD 5, Memory 3. Case/Vga/Cooler의 합계 619개는 전체 미확인 684개 중 약 90.5%이다.

우선 미확인 사유(사유별 건수, 동일 제품 중복 가능):

- Case `maxPsuLengthMm` 178, `supportedPsuFormFactors` 161, `conditional-dimension-range` 83.
- Vga `powerConnectors` 116, `gpuPowerBasis` 48.
- Cooler `radiatorLengthMm` 97, `radiatorThicknessMm` 97.

재파싱 비교: `potentiallyResolved=0`, `partiallyResolved=0`, `stillUnverified=684`, `sourceMissing=0`, `parserError=0`.

**해석:** 현재 파서로 재처리해도 기존 미확인 사례의 후보 적격성을 개선하지 못한다. 다만 `sourceMissing=0`은 원문 기본값이 유효하다는 뜻이지, 미확인 규격의 수치·타입 정보가 원문에 충분히 제공된다는 증거가 아니다.

## 4H 보완 분석 설계

연구 질문: `unverified` 사유별로 원문에 해당 규격의 **명시적 형식 단서**, **관련 키워드**, **description 단독 단서**가 얼마나 존재하는가?

입력 데이터는 이미 존재하는 Firestore 제품의 `catalogScreening.reasons`, `specs`, `description`이다. 보수적인 휴리스틱 정규식으로 미확인 사유별 신호를 분류하고 카테고리 단위 집계만 출력한다. 이 분석은 **새로운 정확도 지표가 아니라 후속 파서 개선의 후보 탐색 지표**이다.

- `explicitClue`: 라벨·수치·단위 등 정해진 패턴 탐지, 여전히 정량적 규격의 의미 확인 필요.
- `relatedClue`: 단순 키워드 감지, 조건/수치 불명.
- `descriptionOnlyClue`: 기존 `specs`에서 찾지 못했지만 `description`에서 관련 단서 탐지.
- `noRecognizedClue`: 탐지 규칙에 해당하지 않을 뿐, 실제 규격 정보 부재를 증명하지 않음.

테스트에서 PSU 장착 길이와 폼팩터를 혼동하지 않는지, 라디에이터 3차원 치수를 무리하게 속성에 배분하지 않는지, 제품 식별 정보가 결과에 기록되지 않는지 검사했다. 오프라인 신규 테스트 16개가 통과했다. **H 실 DB 전수 결과는 사용자 실행 이후에만 확정한다.**

## 다른 4단계 측정과의 구분

- G의 `catalogScreening.status`는 **단일 부품의 1차 추천 적격성**이다.
- 4D/4E의 공학적 검증 필드 준비도는 **서로 다른 8부품의 호환성 PASS**와 다르다.
- 이전 E-3 미리보기에서 후보 GPU 590개에 보조전원 요구사항 추출이 예상됐지만, G에서 `unverified:powerConnectors`가 있는 GPU 116건의 문제는 별개이다.
- E-3 SSD `m2ProtocolAndLength` 41/622도 실제 정확도나 DB 적용 건수를 뜻하지 않는다.
- PSU 독립 GPU 케이블 목록, 메인보드 각 M.2 슬롯 지원 정보, GPU 두께 및 케이스 허용 두께 등의 공학적 증거는 여전히 추가 확보가 필요하다.

## 다음 검증 실험 및 논문 수정 시 활용법

1. H 실DB 원문 단서 감사로 `explicitClue`, `relatedClue`, `descriptionOnlyClue`, `noRecognizedClue` 빈도 측정.
2. 단서가 발견된 상품을 대상으로 제조사 자료와의 표본 수동 대조(정확한 추출 규칙 확정).
3. 새 규격 추출 파서에 회귀 테스트와 수동 교정 충돌 방지 테스트 추가.
4. 실제 변경 필드만 추출하는 안전 갱신 계획 생성 → 백업 → 소규모 Firestore 반영 → 사후 감사.
5. 실제 Firestore 제품 8부품 조합으로 `PASS/FAIL/UNVERIFIED`의 근거 및 재현성 평가.

논문에는 본 단계의 측정 지표와 제한을 명확히 구분해 기술한다. '미확인 사유 탐지'는 '호환성 판정 정확도 향상' 또는 '상품 스펙의 제조사 검증 완료'를 뜻하지 않는다. 시스템 개선이 실제로 추천 오류 감소에 기여했는지는 별도 평가 실험이 필요하다.
