# 4단계 H: 미확인 규격 원문의 단서 탐지 (읽기 전용)

- 생성 UTC: 2026-12-07T16:05:36.090Z
- 데이터 원천: firestore-live, 모드: full
- 조회 문서: 5,536개, 미확인 제품: 684개

## 카테고리별 통계

| 카테고리 | 조회 | 미확인 | 명시적 형식 단서 수 | 관련 키워드 단서 수 |
|---|---:|---:|---:|---:|
| Cpu | 366 | 7 | 0 | 0 |
| M.B | 635 | 25 | 0 | 14 |
| Memory | 574 | 3 | 0 | 3 |
| Vga | 723 | 129 | 0 | 29 |
| SSD | 743 | 5 | 2 | 3 |
| Power | 649 | 25 | 0 | 25 |
| Case | 773 | 385 | 93 | 212 |
| Cooler | 1,073 | 105 | 0 | 1 |

## 이유별 원문 패턴

| 기존 사유 | 미확인 원인 건수 | 명시적 형식 | 관련 키워드 | description에만 있음 | 패턴 탐지 안 됨 |
|---|---:|---:|---:|---:|---:|
| `unverified:maxPsuLengthMm` | 178 | 9 | 164 | 0 | 5 |
| `unverified:supportedPsuFormFactors` | 161 | 1 | 3 | 0 | 157 |
| `unverified:powerConnectors` | 116 | 0 | 9 | 0 | 107 |
| `unverified:radiatorLengthMm` | 97 | 0 | 0 | 0 | 97 |
| `unverified:radiatorThicknessMm` | 97 | 0 | 0 | 0 | 97 |
| `unverified:conditional-dimension-range` | 83 | 83 | 0 | 0 | 0 |
| `unverified:caseSize` | 55 | 0 | 0 | 0 | 55 |
| `unverified:maxGpuLengthMm` | 50 | 0 | 41 | 0 | 9 |
| `unverified:supportedMotherboards` | 49 | 0 | 0 | 0 | 49 |
| `unverified:gpuPowerBasis` | 48 | 0 | 18 | 0 | 30 |
| `unverified:gpuLengthMm` | 25 | 0 | 0 | 0 | 25 |
| `unverified:psuLengthMm` | 24 | 0 | 24 | 0 | 0 |
| `unverified:formFactor` | 23 | 0 | 14 | 0 | 9 |
| `unverified:ddr` | 20 | 0 | 3 | 0 | 17 |
| `unverified:maxCoolerHeightMm` | 17 | 0 | 4 | 0 | 13 |
| `unverified:coolerHeightMm` | 7 | 0 | 0 | 0 | 7 |
| `unverified:interfaceType` | 5 | 2 | 3 | 0 | 0 |
| `unverified:psuWatt` | 3 | 0 | 0 | 0 | 3 |
| `unverified:vramGb` | 2 | 0 | 2 | 0 | 0 |
| `unverified:chipsetBrand` | 1 | 0 | 0 | 0 | 1 |
| `unverified:psuFormFactor` | 1 | 0 | 1 | 0 | 0 |
| `unverified:radiatorClassMm` | 1 | 0 | 1 | 0 | 0 |

## 해석 및 한계

- 이 결과는 **기존 필드값의 정확도나 수리 호환성 PASS**가 아닙니다.
- 명시적 형식 단서가 발견되어도 문맥·조건·모델 정보 확인 없이 자동 추출/DB 반영하면 안 됩니다.
- 키워드나 단서가 없다고 제품에 해당 규격이 없다는 사실이 증명되지 않습니다.
- 기존 G 감사와 다르게 원문의 단서 유무를 분석하지만 실제 파서 업데이트나 상태 변경을 수행하지 않습니다.
- 사유별 건수는 중복되므로 합계와 미확인 제품 수를 혼동하면 안 됩니다.
- Firestore는 읽기만 했으며 생성/수정/삭제 기능은 없습니다.
