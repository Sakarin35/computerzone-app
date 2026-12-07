# 컴퓨존 4단계 I — 미확인 규격의 원문 표본 확인 (웹 프로젝트 전용)

## 왜 필요한가?

4단계 G의 운영 DB 감사: 5,536개 중 candidate 3,962, unverified 684, excluded 890. 현재 정규화 파서로 unverified 684개 재해소 가능성은 0건으로 판정됨.
4단계 H의 읽기 전용 원문 탐지: 케이스 최대 PSU 장착 길이 178사유 중 형식 단서 9, 관련 키워드 164, 미탐지 5. 케이스 PSU 폼팩터 161사유 중 형식 1, 관련 3, 미탐지 157. GPU 커넥터 116 중 키워드 9. 라디에이터 길이/두께 각 97 중 현 탐지 규칙으로는 미탐지 각 97.

**목표:** 정규화 코드를 임의로 바꾸지 말고, 실제 Firestore 원본의 표기 차이를 제한된 문맥으로 확인하여 안전한 규칙 개선 대상만 추려 낸다.

## 설치

제공 ZIP의 `scripts/`, `tests/`, `docs/`, `reports/`를 **웹 프로젝트의 GitHub 저장소 루트 `computerzone-app/`에 바로 압축 해제**합니다. ZIP에 외부 `computerzone-app/` 디렉터리는 없습니다. 기존 파일은 덮어쓰지 않고 새 파일만 추가합니다.

다음 파일은 앞선 H 적용으로 웹 저장소에 이미 있어야 합니다.

- `scripts/step4/live-pass-audit-core.mjs`
- `scripts/step4/unverified-source-signals-core.mjs`
- 웹 앱의 로컬 Firebase 인증 환경(실DB 읽기 시만 필요)

크롤러 저장소는 수정하지 않습니다. 수집용 JSONL 처리에도 영향이 없습니다.

## 실행 (PowerShell)

```powershell
cd C:\computerzone\computerzone-app

# 1. 신규 오프라인 테스트
node --test tests/step4-i-source-samples.test.mjs

# 2. 실DB에 접속하지 않는 테스트용 사례
node scripts/step4/audit-unverified-source-samples.mjs `
  --fixture tests/fixtures/step4-i/source-sample.json

# 3. PSU 최대 장착 길이만 실DB 대상 소량 검사 (기본 25건/관심 카테고리)
node scripts/step4/audit-unverified-source-samples.mjs `
  --reason unverified:maxPsuLengthMm

# 4. 전체 DB 중 관심 카테고리(Case/Vga/Power/Cooler)만 읽어 원문 표본 선정
node scripts/step4/audit-unverified-source-samples.mjs `
  --full `
  --confirm-full-read FULL_SCAN
```

추가 옵션:
- `--reason unverified:powerConnectors`: GPU 보조전원 원인만 분석 (해당 카테고리만 조회)
- `--reason unverified:radiatorLengthMm`: 라디에이터 길이 누락 원인만 분석
- `--sample-limit 4`: 사유별·신호 종류별 보관할 원문 조각 수 (1~8, 기본 4)
- `--sample-per-category 25`: 일부 조회 시 카테고리별 문서 ID 순 앞부분만 읽기 (1~250)

**중요:** `--full`은 데이터 조회 비용이 발생할 수 있으나 DB 쓰기/삭제는 전혀 하지 않습니다. 관심 카테고리만 조회하므로 `4단계 G/H`의 5,536건 전체 조회 건수와 달라질 수 있습니다. 또한 실DB 조회가 기존과 같은 Firebase 인증 정보를 사용하므로 크롤러에 별도 인증을 넣을 필요가 없습니다.

## 출력 파일 및 보안

`reports/step4/local-evidence/unverified-source-samples.json` 한 개를 생성합니다. **이 디렉터리에 포함한 `.gitignore`가 JSON 출력을 Git에서 무시**합니다. 출력에는 관련 키워드 주변의 짧은 원문 조각이 포함될 수 있으므로, **GitHub에 커밋하거나 공개적으로 그대로 게시하지 마세요.** 모델명은 원칙적으로 제거하며 URL, 이메일, 긴 숫자열 등도 가리지만 *모든 식별성 문자열을 완벽하게 제거한다고 보장할 수 없습니다.* 공개 정보라도 직접 내용을 확인한 뒤 필요한 부분만 공유해야 합니다.

출력 JSON 구성 예:

```json
{
  "reasons": {
    "unverified:maxPsuLengthMm": {
      "category": "Case",
      "total": 178,
      "signals": {
        "explicitClue": 9,
        "relatedClue": 164
      },
      "samples": {
        "relatedClue": [
          { "sourceField": "specs", "exploratory": false, "excerpt": "…" }
        ]
      }
    }
  }
}
```

위 숫자는 **앞선 H 실DB 보고서의 예시**이며 I 단계 실행 결과가 아닙니다.

## 표본 해석 및 다음 작업

- `explicitClue`: 문장·단위의 형태를 찾아 냄. 제조사 규격 정확성이나 숫자의 유효성은 확정 불가.
- `relatedClue`: 키워드 존재. 길이·폼팩터·커넥터 개수 해석 불가.
- `noRecognizedClue`: H의 패턴은 찾지 못함. I는 독립적인 **탐색용 약한 키워드**로 원문 일부를 예외적으로 발췌할 수 있지만 `exploratory: true`이며 규격 존재를 입증하지 않음.
- 긴 치수 범위는 옵션에 따라 변하는 장착 치수일 수 있으므로 단일 최대 길이 숫자로 자동 변환 금지.
- `라디에이터 규격 397 x 120 x 27mm`처럼 세 치수가 있더라도 원문/제조사 단서 없이 축별 값 단정 금지.
- PSU 장착 *길이* 180mm가 PSU *폼팩터* ATX/SFX를 증명하지 않음.
- `GPU powerConnectors`의 카탈로그 후보 미확인과 `gpuAuxRequirements` 신규 추출 590건은 서로 다른 집계로 구분.

보고서의 표본을 확인한 후 명확한 단위·문맥의 사례만 **정규화 함수 회귀 테스트로 고정**하고, 규격 확정 가능성 확인 → 파서 개선 → 안전 계획 → 별도 DB 백업과 소량 반영 순으로 진행합니다.

## 논문 적용용

`docs/4단계_I_논문수정_실험기록.md`에 실 DB 결과, 정량적 판단과 한계를 분리해 기록했습니다.
