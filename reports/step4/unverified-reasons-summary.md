# 4단계 G: 미확인 규격 원인 분석 보고서

- 집계 시각(UTC): 2026-12-07T15:54:48.668Z
- 모드: full (데이터 원천: firestore-live)
- 분석 문서: 5,536건
- 후보(candidate): 3,962건, 미확인(unverified): 684건, 제외(excluded): 890건

## 카테고리별 상태

| 카테고리 | 조회 | 미확인 | 최다 사유 |
|---|---:|---:|---|
| Case | 773 | 385 | unverified:maxPsuLengthMm |
| Vga | 723 | 129 | unverified:powerConnectors |
| Cooler | 1,073 | 105 | unverified:radiatorLengthMm |
| M.B | 635 | 25 | unverified:formFactor |
| Power | 649 | 25 | unverified:psuLengthMm |
| Cpu | 366 | 7 | unverified:ddr |
| SSD | 743 | 5 | unverified:interfaceType |
| Memory | 574 | 3 | unverified:ddr |

## 미확인 사유 빈도

| 사유 | 문서 건수 |
|---|---:|
| `unverified:maxPsuLengthMm` | 178 |
| `unverified:supportedPsuFormFactors` | 161 |
| `unverified:powerConnectors` | 116 |
| `unverified:radiatorLengthMm` | 97 |
| `unverified:radiatorThicknessMm` | 97 |
| `unverified:conditional-dimension-range` | 83 |
| `unverified:caseSize` | 55 |
| `unverified:maxGpuLengthMm` | 50 |
| `unverified:supportedMotherboards` | 49 |
| `unverified:gpuPowerBasis` | 48 |
| `unverified:gpuLengthMm` | 25 |
| `unverified:psuLengthMm` | 24 |
| `unverified:formFactor` | 23 |
| `unverified:ddr` | 20 |
| `unverified:maxCoolerHeightMm` | 17 |
| `unverified:coolerHeightMm` | 7 |
| `unverified:interfaceType` | 5 |
| `unverified:psuWatt` | 3 |
| `unverified:vramGb` | 2 |
| `unverified:chipsetBrand` | 1 |
| `unverified:psuFormFactor` | 1 |
| `unverified:radiatorClassMm` | 1 |

## 새 파서와 비교한 분류

- 기존 원문 재파싱 시 후보로 바뀔 **가능성**: 0건
- 기존 사유 일부가 해소될 **가능성**: 0건
- 현 파서로 여전히 미확인: 684건
- 재파싱 시 제외 판정으로 바뀌어 검토 필요: 0건
- 유효한 원문 부족: 0건
- 파서 오류 또는 결과 불량: 0건
- 저장된 미확인 이유 누락: 0건

## 논문 작성 시 주의사항

1. 이 수치는 **현재 저장된 catalogScreening 필드**의 분포이며, 추천 견적의 호환성 PASS 비율이 아닙니다.
2. 동일 제품에 여러 미확인 사유가 존재할 수 있어 사유별 건수 합계는 미확인 제품 수보다 클 수 있습니다.
3. 원문 재파싱 개선 가능성은 실제 DB 반영을 수행하지 않은 예측치입니다.
4. 현재 파서가 못 읽는 필드는 원문에 데이터가 없는지, 파서가 누락했는지 추가 검토해야 합니다.
5. 제조사와 원문 대조 및 실제 견적 검증 없이 성능·정확도 개선을 확정하지 않습니다.
6. 이 도구는 Firestore 쓰기/삭제를 하지 않았습니다.
