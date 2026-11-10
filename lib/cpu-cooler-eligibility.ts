/**
 * 임시 추천 견적용 CPU 쿨러 식별 규칙.
 * 외부 DB의 Cooler 카테고리에는 써멀패드/그리스/팬/장착 부속품이 섞여 있다.
 * 제품명만으로 명백한 부속품을 우선 제거하고, 실제 쿨러임을 암시하는
 * 적극적인 근거가 있는 제품만 자동 추천한다.
 * 오탐 가능성이 있는 제품은 추천에서 제외하되 DB 문서는 삭제하지 않는다.
 */

const accessoryName = /(?:thermal\s*pad|thermal\s*(?:paste|grease|compound)|써\s*멀\s*(?:패드|그리스|구리스|페이스트|컴파운드)|서멀\s*(?:패드|그리스|구리스|페이스트)|방열\s*(?:패드|시트|테이프)|열전도\s*(?:패드|시트)|(?:cpu|gpu|vga)\s*(?:thermal\s*)?pad|cpu\s*(?:그리스|구리스)|\bpad\b|히트싱크\s*(?:단품|패드)|써멀테이프|팬\s*(?:허브|컨트롤러|그릴|가드)|(?:fan\s*(?:hub|controller|grill))|gpu\s*(?:support|bracket)|지지대|브라켓|브래킷|변환\s*(?:키트|브라켓)|장착\s*(?:키트|브라켓)|마운팅\s*키트|mounting\s*kit|radiator\s*(?:bracket|mount)|\b(?:adapter|riser|extension\s*cable)\b)/i
const standaloneFan = /(?:케이스\s*팬|시스템\s*팬|case\s*fan|system\s*fan|fan\s*only|팬\s*단품|쿨링\s*팬\s*단품)/i
const coolerEvidence = /(?:cpu\s*(?:공랭|수랭)?\s*(?:쿨러|cooler)|(?:공랭|수랭|일체형\s*수냉|일체형\s*수랭)\s*(?:쿨러|냉각기)?|(?:air|liquid|water)\s*(?:cpu\s*)?cooler|\baio\b|\bmasterliquid\b|\bliquid\s*freezer\b|\bpeerless\s*assassin\b|\bphantom\s*spirit\b|\bassassin\s*x\b|\b(?:ak|ag|as)\s*[- ]?\d{3}\b|\bnh[- ]?d\d{1,2}\b|\bpa\s*[- ]?120\b|\bfc\s*[- ]?140\b|\bse[- ]?214[- ]?xt\b|\bfrozn\s*[a-z0-9-]+\b|(?:tower|타워)\s*(?:cpu\s*)?(?:쿨러|cooler))/i

export function isCpuCoolerProduct(name: string): boolean {
  if (!name || accessoryName.test(name) || standaloneFan.test(name)) return false
  return coolerEvidence.test(name)
}
