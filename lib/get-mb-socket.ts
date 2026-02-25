/**
 * 메인보드 이름, 스펙, 설명에서 소켓 타입을 추출하는 함수
 */
export function getMbSocket(name: string, specs?: string, description?: string): string {
  const text = `${name} ${specs || ""} ${description || ""}`.toLowerCase()
  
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
  if (text.includes("am5") || text.includes("x670") || text.includes("b650") || text.includes("a620")) {
    return "AM5"
  }
  if (text.includes("am4") || text.includes("x570") || text.includes("b550") || text.includes("b450")) {
    return "AM4"
  }
  
  return "Unknown"
}