/**
 * Firestore 원문(specs/description) 읽기 전용 정규화.
 * 불명확한 상품은 자동 추천 후보에 포함하지 않는다. 기존 문서는 변경하지 않는다.
 * 제품 타입 결정 시 '구성품 써멀컴파운드'처럼 주변 액세서리 문구는 제품 종류로 쓰지 않는다.
 */
export type BuildCategory = 'cpu' | 'mb' | 'memory' | 'ssd' | 'vga' | 'power' | 'case' | 'cooler'
export type ProductEligibility = { eligible: boolean; type: string; reason: string }
export interface ExtractedSpecs {
  socket?: string
  sockets?: string[]
  ddr?: string
  formFactor?: string
  supportedMotherboards?: string[]
  caseSize?: string
  gpuLengthMm?: number
  maxGpuLengthMm?: number
  coolerHeightMm?: number
  maxCoolerHeightMm?: number
  psuLengthMm?: number
  maxPsuLengthMm?: number
  psuFormFactor?: string
  supportedPsuFormFactors?: string[]
  psuWatt?: number
  gpuRecommendedPsuW?: number
  gpuPowerW?: number
  cpuTdpW?: number
  radiatorClassMm?: number
  radiatorLengthMm?: number
  supportedRadiatorClassesMm?: number[]
  capacityGb?: number
  interfaceType?: string
  pcieGeneration?: number
}
export type NormalizedComponent = { eligibility: ProductEligibility; specs: ExtractedSpecs }
export interface ComponentLike { name?: string; specs?: string; description?: string }

function raw(c: ComponentLike): string {
  // specs와 description이 대체로 중복된다. specs를 우선해 문자열 중복을 피한다.
  return String(c.specs || c.description || '').replace(/\r/g, '')
}
function near(s: string, re: RegExp): number | undefined {
  const m = s.match(re)
  if (!m) return undefined
  const n = Number(m[1].replace(/,/g, ''))
  return Number.isFinite(n) ? n : undefined
}
function phrase(s: string, re: RegExp): string | undefined { return s.match(re)?.[1]?.trim() }
function socketList(s: string): string[] {
  // LGA115x는 LGA1151 등 구형 소켓 묶음으로 보존한다.
  return [...new Set([...s.matchAll(/\b(?:LGA\s*[- ]?\d{3,4}x?|AM[345]|FM[12])\b/gi)]
    .map(m=>m[0].replace(/[\s-]/g,'').toUpperCase()))]
}
function factor(v: string): string | undefined {
  const f = v.toUpperCase().replace(/\s/g,'').replace(/_/g,'-')
  if (/^(?:M-?ITX|MINI-?ITX|ITX)$/.test(f)) return 'ITX'
  if (/^(?:M-?ATX|MICRO-?ATX|MATX)$/.test(f)) return 'MATX'
  if (/^(?:E-?ATX|EATX)$/.test(f)) return 'EATX'
  if (f === 'ATX') return 'ATX'
  return undefined
}
const factorToken = /E-?ATX|M-?ATX|MICRO-?ATX|MINI-?ITX|M-?ITX|\bATX\b|\bITX\b/gi
function supportedBoards(s: string): string[] {
  // '제품 분류 ATX 케이스'는 지원 ATX 보드라는 의미가 아니다.
  const m = s.match(/지원\s*보드\s*규격\s*([\s\S]*?)(?=VGA\s*길이|CPU\s*쿨러\s*높이|케이스\s*크기|파워\s*포함|지원\s*파워|내부\s*확장|\[|$)/i)
  if (!m) return []
  const found = [...m[1].matchAll(factorToken)].map(x=>factor(x[0])).filter((x):x is string=>Boolean(x))
  // 후면 커넥터 방식은 별도 메타데이터로 취급; 기본 보드와 혼동하지 않는다.
  return [...new Set(found)]
}
function typeEligibility(category: BuildCategory, c: ComponentLike, s: string): ProductEligibility {
  const name = String(c.name || '')
  const deny = (type:string,reason:string):ProductEligibility=>({eligible:false,type,reason})
  const allow = (type:string):ProductEligibility=>({eligible:true,type,reason:'명시된 제품 규격으로 유형 확인'})
  const uncertain = (reason:string)=>deny('unknown',reason)
  if (category === 'cooler') {
    const kind = phrase(s, /제품\s*종류\s*([^\n]{1,70}?)(?=\s+(?:색상|A\/S|가로|써멀유형|용량|팬\s*크기|부가기능)|\n|$)/i) || ''
    const group = phrase(s, /분류\s*([^\n]{1,45}?)(?=\s+제품\s*종류|\n|$)/i) || ''
    if (/시스템\s*\/\s*케이스용|시스템\s*쿨러|케이스\s*(?:팬|쿨러)|case\s*fan/i.test(kind+' '+group)) return deny('case-fan','시스템/케이스 팬은 CPU 쿨러 슬롯에 사용 불가')
    if (/RAM\s*쿨러|메모리\s*쿨러/i.test(kind)) return deny('ram-cooler','RAM 쿨러는 CPU 쿨러가 아님')
    if (/써멀|서멀|그리스|구리스|페이스트|compound|thermal\s*(?:pad|paste|grease)/i.test(kind)) return deny('thermal-material','써멀 소모품은 CPU 쿨러가 아님')
    if (/방열판|히트싱크|heatsink/i.test(kind)) return deny('heatsink','방열판 단품은 CPU 쿨러가 아님')
    if (/M\.2\s*호환규격|M\.2\s*방열판\s*타입/i.test(s)) return deny('m2-heatsink','SSD M.2 방열판은 CPU 쿨러가 아님')
    if (/^(?:시스템|케이스|ram|메모리)\s*(?:팬|쿨러)/i.test(name) || /써멀패드|써멀구리스|써멀컴파운드|열전도\s*패드|라이저|브라켓/i.test(name)) return deny('accessory','부품명에 액세서리 유형이 명시됨')
    if (/냉각\s*방식\s*수랭/i.test(s) && socketList(s).length) return allow('cpu-liquid-cooler')
    if (/냉각\s*방식\s*공랭/i.test(s) && socketList(s).length) return allow('cpu-air-cooler')
    // 사양에 CPU 쿨러 유형이 직접 적힌 경우에만 보조 허용; 소켓 미기재 시 호환성은 미확인.
    if (/제품\s*종류\s*CPU\s*쿨러|분류\s*CPU\s*쿨러/i.test(s)) return allow('cpu-cooler')
    if (/cpu\s*(?:air|liquid|water)?\s*cooler|\bpeerless\s*assassin\b|\bphantom\s*spirit\b|\bassassin\s*x\b|\bnh-d\d+\b|\bmasterliquid\b/i.test(name) && !/제품\s*종류|분류\s*시스템/i.test(s)) return allow('cpu-cooler-name-fallback')
    return uncertain('CPU 냉각 제품임을 확인할 명시적 근거 없음')
  }
  if (category === 'case') {
    if (/제품\s*분류\s*액세서리|제품\s*상세\s*분류\s*(?:라이저|케이블|브라켓)/i.test(s)) return deny('case-accessory','케이스 액세서리는 케이스 본체가 아님')
    if (/제품\s*분류\s*랙마운트|케이스\s*크기\s*랙마운트/i.test(s)) return deny('rackmount-case','일반 데스크톱 추천에서 랙마운트 제외')
    if (/제품\s*분류\s*[^\n]{0,25}케이스/i.test(s) || /케이스\s*크기\s*(?:미들타워|미니타워|빅타워|슬림|ITX)/i.test(s)) return allow('pc-case')
    return uncertain('PC 케이스 본체임을 확인할 분류 정보 없음')
  }
  if (category === 'power') {
    if (/제품\s*분류\s*(?:UPS|무정전|배터리|어댑터|충전기)/i.test(s)) return deny('ups-or-accessory','PC 내부 파워서플라이가 아닌 전원 장치')
    if (/제품\s*분류\s*[^\n]{0,24}(?:ATX|SFX|FLEX|TFX)\s*(?:파워|전원)/i.test(s) && /정격\s*출력\s*\d+\s*W/i.test(s)) return allow('pc-psu')
    if (/\b(?:ATX|SFX|TFX)\b/i.test(name) && /정격\s*출력\s*\d+\s*W/i.test(s)) return allow('pc-psu')
    return uncertain('정격출력과 PC 파워 규격을 확인할 수 없음')
  }
  if (category === 'ssd') {
    if (/제품\s*분류\s*외장형|제품분류\s*외장형|외장\s*SSD/i.test(s)) return deny('external-ssd','외장 SSD는 내부 시스템 드라이브와 구분')
    if (/제품\s*분류\s*내장형\s*SSD|제품분류\s*내장형\s*SSD|\bM\.2\s*\(?2280\)?/i.test(s)) return allow('internal-ssd')
    return uncertain('내장 SSD 여부 확인 불가')
  }
  if (category === 'memory') {
    if (/사용\s*장치\s*(?:노트북|서버)/i.test(s)) return deny('non-desktop-memory','데스크톱 일반 DIMM이 아님')
    if (/사용\s*장치\s*데스크탑용|메모리\s*규격\s*(?:DIMM|UDIMM)/i.test(s)) return allow('desktop-memory')
    return uncertain('데스크톱 메모리 여부 확인 불가')
  }
  if (category === 'mb') {
    if (/CPU\s*소켓\s*|폼팩터\s*|메모리\s*종류/i.test(s)) return allow('motherboard')
    return uncertain('메인보드 상세 규격 없음')
  }
  if (category === 'cpu') {
    if (/소켓\s*구분|CPU\s*종류/i.test(s)) return allow('cpu')
    return uncertain('CPU 정보 부족')
  }
  if (category === 'vga') {
    if (/칩셋\s*제조사|(?:NVIDIA|AMD)\s*칩셋|메모리\s*종류\s*GDDR/i.test(s)) return allow('graphics-card')
    return uncertain('그래픽카드 여부 확인 불가')
  }
  return uncertain('미지원 카테고리')
}
export function normalizeComponent(category: BuildCategory, c: ComponentLike): NormalizedComponent {
  const s=raw(c), o:ExtractedSpecs={}
  const eligibility=typeEligibility(category,c,s)
  if (category==='cpu' || category==='mb') {
    o.socket=phrase(s, category==='cpu' ? /소켓\s*구분\s*(?:인텔|AMD)?\s*\(?소켓\s*([\w\d]+)\)?/i : /CPU\s*소켓\s*(?:인텔|AMD)?\s*\(?소켓\s*([\w\d]+)\)?/i)?.toUpperCase()
    if (o.socket && /^\d{4}(?:V\d+)?$/.test(o.socket)) o.socket='LGA'+o.socket
    if (!o.socket) o.socket=socketList(s)[0]
    const d=phrase(s,category==='cpu' ? /메모리\s*규격\s*(DDR[345])/i : /메모리\s*종류\s*(DDR[345])/i)
    if(d) o.ddr=d.toUpperCase()
  }
  if (category==='mb') {
    const f=phrase(s,/폼팩터\s*(E-?ATX|M-?ATX|M-?iTX|mini-?ITX|micro-?ATX|ATX|ITX)/i)
    if(f) o.formFactor=factor(f)
  }
  if (category==='memory') {
    const d=phrase(s,/제품\s*분류\s*(DDR[345])/i); if(d)o.ddr=d.toUpperCase()
    o.capacityGb=near(s,/메모리\s*용량\s*(\d+)\s*GB/i)
  }
  if (category==='case') {
    o.supportedMotherboards=supportedBoards(s)
    o.maxGpuLengthMm=near(s,/VGA\s*길이\s*(\d+(?:\.\d+)?)\s*mm/i)
    o.maxCoolerHeightMm=near(s,/CPU\s*쿨러\s*높이\s*(\d+(?:\.\d+)?)\s*mm/i)
    o.maxPsuLengthMm=near(s,/파워\s*장착\s*길이\s*(\d+(?:\.\d+)?)\s*mm/i)
    o.caseSize=phrase(s,/케이스\s*크기\s*(미들타워|미니타워|빅타워|슬림|랙마운트[^\s]*)/i)
    const psu=phrase(s,/지원\s*파워\s*규격\s*(표준-?ATX|ATX|SFX-L|SFX|FLEX|TFX)/i)
    if(psu) o.supportedPsuFormFactors=[psu.toUpperCase().replace('표준-','')]
    // 케이스별 라디 장착 위치의 제한을 별도로 보존할 필요가 있으므로
    // 단일 길이만으로 '호환' 판정하지 않는다. 지원 클래스만 추출한다.
    const rs: number[]=[]
    for(const line of s.split('\n')) {
      // 라디에이터(상단) 최대360mm, 280mm 처럼 같은 위치에서 지원하는 규격들.
      for(const match of line.matchAll(/라디에이터\([^)]*\)\s*최대\s*(\d{3}\s*mm(?:\s*,\s*\d{3}\s*mm)*)/gi)) {
        for(const size of match[1].matchAll(/(\d{3})\s*mm/gi)) rs.push(Number(size[1]))
      }
    }
    o.supportedRadiatorClassesMm=[...new Set(rs)]
  }
  if(category==='vga') {
    o.gpuLengthMm=near(s,/가로\s*\(\s*길이\s*\)\s*(\d+(?:\.\d+)?)\s*mm/i)
    o.gpuRecommendedPsuW=near(s,/권장\s*파워\s*용량\s*정격\s*파워\s*(\d+)\s*W/i)
    o.gpuPowerW=near(s,/사용\s*전력\s*(\d+)\s*W/i)
  }
  if(category==='power') {
    o.psuWatt=near(s,/정격\s*출력\s*(\d{3,4})\s*W/i)
    o.psuLengthMm=near(s,/깊이\s*(\d+(?:\.\d+)?)\s*mm/i)
    const p=phrase(s,/제품\s*분류\s*(ATX|SFX-L|SFX|FLEX|TFX)\s*파워/i)
    if(p)o.psuFormFactor=p.toUpperCase()
  }
  if(category==='cooler') {
    o.sockets=socketList(s)
    if(eligibility.type==='cpu-air-cooler'||eligibility.type==='cpu-cooler'||eligibility.type==='cpu-cooler-name-fallback')
      o.coolerHeightMm=near(s,/(?:^|\n|\s)높이\s*(\d+(?:\.\d+)?)\s*mm/i)
    if(eligibility.type==='cpu-liquid-cooler') {
      const row=near(s,/라디에이터\s*(\d)\s*열/i)
      if(row)o.radiatorClassMm=row*120
      o.radiatorLengthMm=near(s,/라디에이터\s*길이\s*(\d+(?:\.\d+)?)\s*mm/i)
    }
  }
  if(category==='ssd') {
    const cap=s.match(/(?:^|\s)용량\s*([\d.]+)\s*(TB|GB)/i)
    if(cap) o.capacityGb=Math.round(Number(cap[1])*(cap[2].toUpperCase()==='TB'?1024:1))
    const gen=near(s,/인터페이스\s*PCIe\s*(\d)(?:\.\d)?/i);if(gen)o.pcieGeneration=gen
    o.interfaceType=phrase(s,/폼팩터\s*(M\.2\s*\(?\d+\)?|2\.5인치|SATA)/i)
  }
  if(category==='cpu') {
    o.cpuTdpW=near(s,/\bTDP\s*(\d+)\s*W/i)
    if(o.cpuTdpW===undefined) o.cpuTdpW=near(s,/PBP\s*[-–]\s*MTP\s*\d+\s*[-–]\s*(\d+)\s*W/i)
  }
  return {eligibility,specs:o}
}
export function isEligibleComponent(category: BuildCategory, c: ComponentLike): boolean { return normalizeComponent(category,c).eligibility.eligible }
