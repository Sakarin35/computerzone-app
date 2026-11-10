/**
 * 메인보드 이름, 스펙, 설명에서 소켓 타입을 추출하는 함수
 */
export function getMbSocket(name: string, specs?: string, description?: string): string {
  const text = `${name} ${specs || ""} ${description || ""}`.toLowerCase()
  
  // 최신 칩셋도 포함하고, 단순 텍스트 검색보다 소켓 명시를 먼저 확인한다.
  if (text.includes("lga1851") || /\b(?:z890|b860|h810|h870)(?:m|e)?\b/.test(text)) return "LGA1851"
  if (text.includes("am5") || /\b(?:x870|b850|b840|b650|x670|a620)(?:m|e)?\b/.test(text)) return "AM5"

  // Intel 소켓
  if (text.includes("lga1851")) return "LGA1851"
  if (text.includes("lga1700") || text.includes("z790") || text.includes("b760") || 
      text.includes("h770") || text.includes("z690") || text.includes("b660")) {
    return "LGA1700"
  }
  if (text.includes("lga1200") || text.includes("z590") || text.includes("b560") || text.includes("h510")) {
    return "LGA1200"
  }
  
  // AMD 소켓

  if (text.includes("am4") || text.includes("x570") || text.includes("b550") || text.includes("b450") || text.includes("a520")) {
    return "AM4"
  }
  
  return "Unknown"
}