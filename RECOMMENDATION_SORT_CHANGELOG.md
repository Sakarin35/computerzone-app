# 부품 DB 추천순 추가 — v1

## 변경 파일

- `app/parts-db/page.tsx`: 정렬 목록에 **추천순** 추가 및 기본값 변경. 기존 스마트 밸런스순, AI 기술 트렌드순, 실사용자 평점순, 가격순 유지. 추천 상태 배지와 근거 표시.
- `lib/recommendation-ranking.ts`: 신규 추천순 알고리즘(순수 함수). 기존 Firestore 우선순위 점수는 변경하지 않음.
- `tests/recommendation-ranking.test.cjs`: 추천 제외, CPU/GPU 벤치마크 매칭, 결정적 정렬 등의 테스트 10개.

## 추천순의 원칙

1. **추천 제외**: 명백한 변환기/어댑터/라이저/컨트롤러, 중고·리퍼·불량 상품, 가격이 없는 상품. 부품 DB에서는 삭제하지 않고 추천순의 맨 뒤에 배치.
2. **확인 필요**: 카테고리 또는 핵심 사양이 불확실한 상품. 데이터가 없는 것을 성능이 낮다고 단정하지 않으며 추천 대상 뒤에 배치.
3. **추천 후보**: CPU/GPU는 프로젝트 내 정적 벤치마크 점수와 현재 DB 가격의 균형을 비교. 메모리/SSD는 동일 규격군에서 용량 대비 가격과 실용적인 용량대를 비교.
4. 메인보드/케이스/쿨러/파워는 신뢰할 품질·내구성 데이터가 부족하므로 제품 유형 및 확인 가능한 제한적 지표만 사용. **안전성, 품질, 호환성 보증이 아님.**
5. 추천순은 **판매량·매출·실제 인기순이 아님**. OpenAI 호출, Firestore 쓰기, 별도 관리자 업데이트가 필요 없음.

## 적용 방법

1. `app/parts-db/page.tsx`를 프로젝트의 같은 경로에 덮어쓰기.
2. `lib/recommendation-ranking.ts`를 프로젝트의 같은 경로에 추가.
3. `/parts-db`에서 정렬을 `추천순`으로 설정(기본 선택됨).
4. 카테고리별 상위 20개 제품을 실제 DB 데이터와 대조해 검증.

## 로컬 단위 테스트

프로젝트 루트에서 TypeScript와 Node.js가 준비되어 있을 때:

```bash
npx tsc --target ES2020 --module commonjs --moduleResolution node --skipLibCheck \
  --outDir .ranking-test-build \
  lib/recommendation-ranking.ts lib/benchmark-data.ts lib/benchmark-data-updated.ts
node --test tests/recommendation-ranking.test.cjs
```

`.ranking-test-build/`는 테스트 중 생성되는 임시 출력 폴더이며 ZIP에 포함되지 않습니다.

## 검증 및 한계

- TypeScript 추천 모듈 컴파일 통과, 10개 샘플 테스트 통과, 수정 페이지 TSX 구문 검사 통과.
- 실제 Firestore 데이터 전체를 확보하지 못했으므로 **실제 제품 순위의 적절성 및 실행 중 UI는 검증되지 않음**.
- 벤치마크 목록에 없는 신제품은 '확인 필요'로 내려갈 수 있으므로 모델 매칭/벤치마크 업데이트가 필요.
- 제품명 기반 규칙은 오분류할 수 있으며, SSD/메모리 용량 표기가 없는 상품은 '확인 필요'로 내려갈 수 있음.
- PSU의 정격 출력, 케이스의 가격 등의 신호는 품질 보증 근거가 아님. 추후 제품별 구조화된 사양·전문가 검수 데이터 도입 권장.
- Firestore 보안 규칙, 계정별 접근 제어 등은 이번 수정 범위에 포함되지 않았으므로 이 버전을 바로 공개/비공개 운영 서버에 배포하지 마세요.
