/**
 * 4단계 — 판정값을 바꾸지 않는 구매 전 안내.
 * AI가 만든 문장이 아니라 결정론적 서버 검사 결과(check.id)를 사용자 행동으로 변환한다.
 */
import {summarizeBuildVerification, type ReportVerification} from './build-verification-presentation'

export type VerificationView = 'recommend' | 'quote'
export interface NextStep { id:string; title:string; action:string }
export interface BuildNextSteps {
  status:'pass'|'unverified'|'fail'
  title:string
  description:string
  steps:NextStep[]
}

const knownChecks: Record<string,{title:string; action:string}> = {
  'ram-separate-kit-validation': {title:'메모리 구매 구성',action:'별도로 구매한 메모리의 동일 규격 및 함께 장착했을 때의 동작을 확인하세요.'},
  'ram-four-module-speed': {title:'메모리 4개 장착',action:'4개 장착 시 메인보드 지원 속도와 메모리 설정을 확인하세요.'},
  'gpu-case-thickness': {
    title:'그래픽카드 두께와 케이스 슬롯 공간',
    action:'그래픽카드의 점유 슬롯 수와 케이스의 확장 슬롯·내부 간섭 여부를 제품 상세 규격이나 조립 업체를 통해 확인하세요.',
  },
  'gpu-psu-connectors': {
    title:'그래픽카드 보조전원 케이블',
    action:'그래픽카드의 보조전원 커넥터 종류·개수와 파워서플라이의 기본 제공 커넥터·독립 케이블 구성을 확인하세요.',
  },
  'ssd-mb-interface': {
    title:'SSD와 메인보드 M.2 슬롯',
    action:'해당 SSD의 NVMe/SATA 방식·물리 길이·방열판 크기가 메인보드 M.2 슬롯에서 지원되는지 확인하세요.',
  },
  'gpu-case-length': {
    title:'그래픽카드와 케이스의 길이',
    action:'그래픽카드 실제 길이와 케이스 장착 한계를 확인하고, 전면 팬·라디에이터 설치 시 공간이 달라지는지도 확인하세요.',
  },
  'psu-case-depth': {
    title:'파워서플라이 장착 깊이',
    action:'파워 길이와 케이스 허용 길이, 케이블 및 HDD 케이지 공간을 확인하세요.',
  },
  'cooler-case-height': {
    title:'CPU 쿨러 높이',
    action:'쿨러 높이와 케이스 허용 높이, 측면 패널 간섭 여부를 확인하세요.',
  },
  'cpu-cooler-socket': {
    title:'CPU 쿨러 장착 키트',
    action:'정확한 CPU 소켓용 장착 브래킷이 제품에 포함돼 있는지 확인하세요.',
  },
}

export function getBuildNextSteps(data:ReportVerification, view:VerificationView):BuildNextSteps {
  const result=summarizeBuildVerification(data)
  if(result.status==='fail') return {
    status:'fail',
    title:'이 견적은 현재 구성 그대로 사용하지 마세요',
    description:'규격 충돌 또는 DB 정보 불일치가 확인됐습니다. 문제 부품을 변경하고 전체 견적을 다시 검사해야 합니다.',
    steps:[],
  }
  if(result.status==='pass') return {
    status:'pass',
    title:'확인한 규격에서 충돌이 발견되지 않았습니다',
    description:'견적 검사를 통과했습니다. 다만 공개 규격 검사는 실제 조립 성공을 보장하지 않으므로 구매 전 모델과 설치 조건을 확인하세요.',
    steps:[],
  }
  const seen=new Set<string>()
  const steps:NextStep[]=[]
  for(const check of result.unverifiedChecks){
    if(seen.has(check.id))continue
    seen.add(check.id)
    const known=knownChecks[check.id]
    steps.push(known
      ? {id:check.id,title:known.title,action:known.action}
      : {id:check.id,title:'추가 확인이 필요한 규격',action:`${check.detail} — 해당 제품의 공식 사양 또는 조립 업체에 확인하세요.`})
  }
  // 구형 API 등 compatibility.checks가 없는 기록은 미확인 근거를 버리지 않는다.
  if(steps.length===0){
    for(const [i,detail] of (data.unverified||[]).entries()){
      steps.push({id:`legacy-${i}`,title:'추가 확인이 필요한 사항',action:`${detail} — 제조사 제품 사양 또는 조립 업체에 확인하세요.`})
    }
  }
  return {
    status:'unverified',
    title:view==='recommend' ? '추천 견적으로 검토할 수 있습니다 — 구매 전 확인 사항이 있습니다' : '이 견적은 검토할 수 있습니다 — 구매 전 확인 사항이 있습니다',
    description:'확인된 검사 항목에서 충돌은 발견되지 않았습니다. 아래 미확인 사항을 확인한 뒤 구매·조립 여부를 결정하세요. 미확인을 호환성 통과로 간주하지 않습니다.',
    steps,
  }
}
