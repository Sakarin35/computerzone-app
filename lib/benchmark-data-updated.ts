// 2026년 최신 벤치마크 데이터 (PassMark 기준)

// CPU 벤치마크 데이터
export const cpuBenchmarks: Record<string, { cpuMark: number; value: number; priceUSD: number; socket?: string }> = {
  // Intel Core Ultra (최신)
  "intel core ultra 9 285k": { cpuMark: 67423, value: 130.7, priceUSD: 516 },
  "intel core ultra 9 285": { cpuMark: 57344, value: 106.8, priceUSD: 536.99 },
  "intel core ultra 7 265k": { cpuMark: 58719, value: 203.2, priceUSD: 289 },
  "intel core ultra 7 265kf": { cpuMark: 58615, value: 209.4, priceUSD: 279.94 },
  "intel core ultra 7 265": { cpuMark: 49619, value: 151.8, priceUSD: 326.81 },
  "intel core ultra 7 265f": { cpuMark: 49565, value: 179.6, priceUSD: 276 },
  "intel core ultra 5 245k": { cpuMark: 43415, value: 196.3, priceUSD: 221.12 },
  "intel core ultra 5 245kf": { cpuMark: 43263, value: 227.7, priceUSD: 189.99 },
  "intel core ultra 5 235": { cpuMark: 39994, value: 148.1, priceUSD: 269.99 },
  "intel core ultra 5 225f": { cpuMark: 31344, value: 198.4, priceUSD: 157.98 },
  "intel core ultra 5 225": { cpuMark: 30343, value: 163.5, priceUSD: 185.53 },
  
  // Intel 14세대
  "intel core i9-14900ks": { cpuMark: 60369, value: 100.6, priceUSD: 599.95 },
  "intel core i9-14900k": { cpuMark: 58485, value: 130.3, priceUSD: 449 },
  "intel core i9-14900kf": { cpuMark: 58348, value: 124.2, priceUSD: 469.97 },
  "intel core i9-14900f": { cpuMark: 46751, value: 78.3, priceUSD: 596.94 },
  "intel core i9-14900": { cpuMark: 45195, value: 76.6, priceUSD: 589.97 },
  "intel core i9-14900t": { cpuMark: 38351, value: 27.9, priceUSD: 1374.03 },
  "intel core i7-14700kf": { cpuMark: 52254, value: 142.5, priceUSD: 366.61 },
  "intel core i7-14700k": { cpuMark: 52149, value: 144.9, priceUSD: 359.98 },
  "intel core i7-14700f": { cpuMark: 41466, value: 121.6, priceUSD: 340.99 },
  "intel core i7-14700": { cpuMark: 40869, value: 84.3, priceUSD: 485 },
  "intel core i5-14600kf": { cpuMark: 38630, value: 168.7, priceUSD: 228.99 },
  "intel core i5-14600k": { cpuMark: 38504, value: 128.8, priceUSD: 299 },
  "intel core i5-14500": { cpuMark: 31111, value: 71, priceUSD: 437.99 },
  "intel core i5-14400f": { cpuMark: 25615, value: 114.9, priceUSD: 222.99 },
  "intel core i5-14400": { cpuMark: 25239, value: 122.3, priceUSD: 206.42 },
  "intel core i3-14100f": { cpuMark: 15380, value: 139.2, priceUSD: 110.52 },
  "intel core i3-14100": { cpuMark: 15192, value: 79.1, priceUSD: 191.99 },
  
  // Intel 13세대
  "intel core i9-13900ks": { cpuMark: 60544, value: 119.2, priceUSD: 507.91 },
  "intel core i9-13900k": { cpuMark: 58329, value: 108, priceUSD: 539.99 },
  "intel core i9-13900kf": { cpuMark: 57730, value: 124.8, priceUSD: 462.76 },
  "intel core i9-13900f": { cpuMark: 48635, value: 99.3, priceUSD: 489.85 },
  "intel core i9-13900": { cpuMark: 45129, value: 90.3, priceUSD: 499.99 },
  "intel core i7-13700kf": { cpuMark: 45707, value: 116, priceUSD: 394 },
  "intel core i7-13700k": { cpuMark: 45762, value: 40.7, priceUSD: 1123.91 },
  "intel core i7-13790f": { cpuMark: 42202, value: 125.3, priceUSD: 336.86 },
  "intel core i7-13700": { cpuMark: 36181, value: 79.4, priceUSD: 455.76 },
  "intel core i5-13600k": { cpuMark: 37582, value: 133.3, priceUSD: 282 },
  "intel core i5-13600kf": { cpuMark: 37408, value: 152.7, priceUSD: 245 },
  "intel core i5-13500": { cpuMark: 31031, value: 117.2, priceUSD: 264.87 },
  "intel core i5-13490f": { cpuMark: 26583, value: 163, priceUSD: 163.12 },
  "intel core i5-13400f": { cpuMark: 25008, value: 138.9, priceUSD: 179.99 },
  "intel core i5-13400": { cpuMark: 23823, value: 83.6, priceUSD: 285 },
  "intel core i3-13100f": { cpuMark: 14664, value: 122.2, priceUSD: 119.99 },
  "intel core i3-13100": { cpuMark: 14075, value: 89.7, priceUSD: 156.99 },
  
  // Intel 12세대
  "intel core i9-12900ks": { cpuMark: 43534, value: 115.4, priceUSD: 377.1 },
  "intel core i9-12900k": { cpuMark: 41158, value: 135, priceUSD: 304.95 },
  "intel core i9-12900kf": { cpuMark: 40764, value: 145.6, priceUSD: 279.98 },
  "intel core i9-12900f": { cpuMark: 35832, value: 96.8, priceUSD: 369.99 },
  "intel core i9-12900": { cpuMark: 33675, value: 84.4, priceUSD: 399 },
  "intel core i7-12700kf": { cpuMark: 34047, value: 131.5, priceUSD: 258.99 },
  "intel core i7-12700f": { cpuMark: 30305, value: 108.8, priceUSD: 278.51 },
  "intel core i7-12700": { cpuMark: 30000, value: 76.9, priceUSD: 389.99 },
  "intel core i5-12600k": { cpuMark: 27566, value: 148.6, priceUSD: 185.49 },
  "intel core i5-12600kf": { cpuMark: 27549, value: 162.1, priceUSD: 169.99 },
  "intel core i5-12600": { cpuMark: 21382, value: 77.8, priceUSD: 274.99 },
  "intel core i5-12490f": { cpuMark: 20365, value: 133.1, priceUSD: 152.95 },
  "intel core i5-12400f": { cpuMark: 19569, value: 122.3, priceUSD: 159.99 },
  "intel core i3-12100f": { cpuMark: 13977, value: 155.3, priceUSD: 89.98 },
  
  // AMD Ryzen 9000 시리즈 (최신)
  "amd ryzen 9 9950x3d": { cpuMark: 70169, value: 103.9, priceUSD: 675.59 },
  "amd ryzen 9 9950x": { cpuMark: 65843, value: 126.9, priceUSD: 519 },
  "amd ryzen 9 9900x3d": { cpuMark: 56277, value: 98.9, priceUSD: 569 },
  "amd ryzen 9 9900x": { cpuMark: 54456, value: 139.6, priceUSD: 389.99 },
  "amd ryzen 7 9800x3d": { cpuMark: 39972, value: 85.2, priceUSD: 469 },
  "amd ryzen 7 9700x": { cpuMark: 37107, value: 122.1, priceUSD: 303.9 },
  "amd ryzen 5 9600x": { cpuMark: 29999, value: 154.6, priceUSD: 194 },
  "amd ryzen 5 9600": { cpuMark: 29292, value: 109.3, priceUSD: 267.96 },
  
  // AMD Ryzen 7000 시리즈
  "amd ryzen 9 7950x3d": { cpuMark: 62316, value: 114.7, priceUSD: 543.16 },
  "amd ryzen 9 7950x": { cpuMark: 62248, value: 120, priceUSD: 518.71 },
  "amd ryzen 9 7900x": { cpuMark: 51298, value: 161.3, priceUSD: 318 },
  "amd ryzen 9 7900x3d": { cpuMark: 50225, value: 94.4, priceUSD: 532.08 },
  "amd ryzen 9 7900": { cpuMark: 48124, value: 123.1, priceUSD: 391 },
  "amd ryzen 7 7800x3d": { cpuMark: 34287, value: 95.2, priceUSD: 359.98 },
  "amd ryzen 7 7700x": { cpuMark: 35589, value: 142.4, priceUSD: 250 },
  "amd ryzen 7 7700": { cpuMark: 34396, value: 98.8, priceUSD: 348 },
  "amd ryzen 5 7600x": { cpuMark: 28324, value: 160, priceUSD: 176.99 },
  "amd ryzen 5 7600": { cpuMark: 27018, value: 131.8, priceUSD: 205 },
  "amd ryzen 5 7500f": { cpuMark: 26646, value: 149.3, priceUSD: 178.52 },
  
  // AMD Ryzen 5000 시리즈
  "amd ryzen 9 5900xt": { cpuMark: 44021, value: 134.4, priceUSD: 327.57 },
  "amd ryzen 7 5800xt": { cpuMark: 28014, value: 127.9, priceUSD: 219 },
  "amd ryzen 7 5700x": { cpuMark: 26600, value: 156.5, priceUSD: 169.99 },
  "amd ryzen 7 5700g": { cpuMark: 24333, value: 163.2, priceUSD: 149.12 },
  "amd ryzen 7 5700": { cpuMark: 24281, value: 144.5, priceUSD: 168 },
  "amd ryzen 5 5600": { cpuMark: 21544, value: 171, priceUSD: 125.99 },
  "amd ryzen 5 5600gt": { cpuMark: 20295, value: 131.8, priceUSD: 153.99 },
  "amd ryzen 5 5600g": { cpuMark: 19689, value: 100.5, priceUSD: 195.9 },
  "amd ryzen 5 5500": { cpuMark: 19298, value: 235.4, priceUSD: 81.98 },
}

// GPU 벤치마크 데이터
export const gpuBenchmarks: Record<string, { g3dMark: number; value: number; priceUSD: number }> = {
  // NVIDIA RTX 50 시리즈 (최신)
  "geforce rtx 5080": { g3dMark: 35763, value: 25.9, priceUSD: 1381.48 },
  "geforce rtx 5070 ti": { g3dMark: 32462, value: 32.5, priceUSD: 999.99 },
  "geforce rtx 5070": { g3dMark: 28804, value: 52.4, priceUSD: 549.99 },
  "geforce rtx 5060 ti 16gb": { g3dMark: 22711, value: 50.5, priceUSD: 449.99 },
  "geforce rtx 5060 ti 8gb": { g3dMark: 22527, value: 64.4, priceUSD: 349.99 },
  "geforce rtx 5060": { g3dMark: 20785, value: 71.7, priceUSD: 289.99 },
  "geforce rtx 5050": { g3dMark: 17316, value: 69.3, priceUSD: 249.99 },
  
  // AMD Radeon RX 9000 시리즈 (최신)
  "radeon rx 9070 xt": { g3dMark: 26867, value: 37.3, priceUSD: 719.99 },
  "radeon rx 9070": { g3dMark: 25427, value: 40.3, priceUSD: 630.33 },
  "radeon rx 9060 xt 16gb": { g3dMark: 20027, value: 50.1, priceUSD: 399.99 },
  "radeon rx 9060 xt 8gb": { g3dMark: 19889, value: 64.2, priceUSD: 309.99 },
  
  // AMD Radeon RX 7000 시리즈
  "radeon rx 7900 xtx": { g3dMark: 31326, value: 34.8, priceUSD: 899.99 },
  "radeon rx 7900 xt": { g3dMark: 28965, value: 42, priceUSD: 689.98 },
  "radeon rx 7800 xt": { g3dMark: 24297, value: 40.5, priceUSD: 599.99 },
  "radeon rx 7600": { g3dMark: 16555, value: 60.2, priceUSD: 274.99 },
  
  // NVIDIA RTX 40 시리즈
  "geforce rtx 4070 ti": { g3dMark: 31579, value: 37.2, priceUSD: 849.99 },
  
  // NVIDIA RTX 30 시리즈
  "geforce rtx 3080 ti": { g3dMark: 26802, value: 24.6, priceUSD: 1088.77 },
  "geforce rtx 3080": { g3dMark: 25042, value: 21.1, priceUSD: 1189 },
  "geforce rtx 3070 ti": { g3dMark: 23292, value: 33.3, priceUSD: 699.99 },
  "geforce rtx 3070": { g3dMark: 22150, value: 54, priceUSD: 410.05 },
  "geforce rtx 3060 ti": { g3dMark: 20294, value: 29.6, priceUSD: 684.87 },
  "geforce rtx 3060 12gb": { g3dMark: 16761, value: 53.4, priceUSD: 313.82 },
  "geforce rtx 3050 8gb": { g3dMark: 12511, value: 59.6, priceUSD: 209.99 },
  "geforce rtx 3050 6gb": { g3dMark: 10753, value: 55.1, priceUSD: 194.99 },
  
  // AMD Radeon RX 6000 시리즈
  "radeon rx 6700 xt": { g3dMark: 19745, value: 20.6, priceUSD: 959.99 },
  "radeon rx 6500 xt": { g3dMark: 9625, value: 51.4, priceUSD: 187.43 },
  
  // NVIDIA RTX 20 시리즈
  "geforce rtx 2060": { g3dMark: 14113, value: 43.9, priceUSD: 321.75 },
  
  // Intel Arc
  "intel arc a770": { g3dMark: 13335, value: 31.7, priceUSD: 420.2 },
  "intel arc a380": { g3dMark: 6296, value: 42, priceUSD: 149.99 },
  "intel arc a310": { g3dMark: 5440, value: 45.5, priceUSD: 119.63 },
}

// SSD 벤치마크 데이터
export const ssdBenchmarks: Record<string, { diskRating: number; value: number; priceUSD: number; readSpeed?: number }> = {
  "samsung 9100 pro 4tb": { diskRating: 87541, value: 145.9, priceUSD: 599.99 },
  "samsung 9100 pro 2tb": { diskRating: 86065, value: 273.2, priceUSD: 314.99 },
  "crucial t705 4tb": { diskRating: 77065, value: 167.5, priceUSD: 459.99 },
  "gigabyte aorus 14000 2tb": { diskRating: 75044, value: 231.6, priceUSD: 323.99 },
  "gigabyte aorus 14000 1tb": { diskRating: 66958, value: 393.9, priceUSD: 169.99 },
  "corsair mp700 2tb": { diskRating: 61942, value: 206.5, priceUSD: 299.99 },
  "crucial t700 1tb": { diskRating: 59179, value: 303.8, priceUSD: 194.8 },
  "wd black sn7100 2tb": { diskRating: 55424, value: 138.6, priceUSD: 399.99 },
  "corsair mp700 1tb": { diskRating: 53378, value: 282.4, priceUSD: 188.99 },
  "kingston fury renegade 2tb": { diskRating: 49314, value: 144.7, priceUSD: 340.8 },
  "aorus gen4 7300 1tb": { diskRating: 47819, value: 295.2, priceUSD: 161.99 },
  "crucial t500 2tb": { diskRating: 44677, value: 182.4, priceUSD: 244.99 },
  "crucial t500 1tb": { diskRating: 42397, value: 273.5, priceUSD: 154.99 },
  "samsung 980 pro 2tb": { diskRating: 41464, value: 148.1, priceUSD: 279.99 },
  "kingston nv3 2tb": { diskRating: 40961, value: 136.5, priceUSD: 300 },
  "samsung pm9a1 2tb": { diskRating: 40203, value: 155.2, priceUSD: 259 },
  "kingston nv3 1tb": { diskRating: 36821, value: 232.6, priceUSD: 158.27 },
  "crucial p5 plus 1tb": { diskRating: 36683, value: 168.3, priceUSD: 217.99 },
  "samsung 980 pro 500gb": { diskRating: 35021, value: 269.5, priceUSD: 129.95 },
}

// Memory 벤치마크 데이터
export const memoryBenchmarks: Record<string, { memMark: number; value: number; priceUSD: number; score?: number }> = {
  "corsair vengeance rgb ddr5-6400": { memMark: 4285, value: 35.9, priceUSD: 119.45 },
  "g.skill trident z5 ddr5-6400": { memMark: 4230, value: 37.8, priceUSD: 111.99 },
  "kingston fury beast ddr5-6000": { memMark: 3980, value: 42.1, priceUSD: 94.52 },
  "crucial ddr5-5600": { memMark: 3720, value: 53.2, priceUSD: 69.99 },
  "samsung ddr5-4800": { memMark: 3210, value: 71.4, priceUSD: 44.97 },
  "corsair vengeance rgb ddr4-3600": { memMark: 2845, value: 58.9, priceUSD: 48.29 },
  "g.skill ripjaws v ddr4-3200": { memMark: 2680, value: 89.3, priceUSD: 30.01 },
  "kingston fury beast ddr4-3200": { memMark: 2650, value: 92.6, priceUSD: 28.62 },
  "crucial ballistix ddr4-3200": { memMark: 2620, value: 95.3, priceUSD: 27.49 },
}

// 벤치마크 데이터 조회 함수
export function findCpuBenchmark(cpuName: string) {
  const normalized = cpuName.toLowerCase()
  
  for (const [key, value] of Object.entries(cpuBenchmarks)) {
    if (normalized.includes(key) || key.includes(normalized)) {
      return value
    }
  }
  
  return null
}

export function findGpuBenchmark(gpuName: string) {
  const normalized = gpuName.toLowerCase()
  
  for (const [key, value] of Object.entries(gpuBenchmarks)) {
    if (normalized.includes(key) || key.includes(normalized)) {
      return value
    }
  }
  
  return null
}

export function findSsdBenchmark(ssdName: string) {
  const normalized = ssdName.toLowerCase()
  
  for (const [key, value] of Object.entries(ssdBenchmarks)) {
    if (normalized.includes(key) || key.includes(normalized)) {
      return value
    }
  }
  
  return null
}

export function findMemoryBenchmark(memoryName: string) {
  const normalized = memoryName.toLowerCase()
  
  for (const [key, value] of Object.entries(memoryBenchmarks)) {
    if (normalized.includes(key) || key.includes(normalized)) {
      return value
    }
  }
  
  return null
}

// CPU 소켓 판별 함수
export function getCpuSocket(cpuName: string): string {
  const name = cpuName.toLowerCase()
  console.log(`[v0] getCpuSocket 입력: "${cpuName}" -> 소문자: "${name}"`)
  
  // Intel Ultra 시리즈 (LGA1851)
  if (name.includes("ultra")) {
    console.log(`[v0] → LGA1851 (Ultra 감지)`)
    return "LGA1851"
  }
  
  // Intel 14/13/12세대 (LGA1700)
  if (name.includes("14") || name.includes("13") || name.includes("12")) {
    if (name.includes("i9") || name.includes("i7") || name.includes("i5") || name.includes("i3")) {
      console.log(`[v0] → LGA1700 (Intel 12-14세대)`)
      return "LGA1700"
    }
  }
  
  // Intel 11/10세대 (LGA1200)
  if (name.includes("11") || name.includes("10")) {
    if (name.includes("i9") || name.includes("i7") || name.includes("i5") || name.includes("i3")) {
      console.log(`[v0] → LGA1200 (Intel 10-11세대)`)
      return "LGA1200"
    }
  }
  
  // AMD Ryzen 9000/7000 (AM5) - X3D 모델 우선 확인
  if (name.includes("x3d")) {
    if (name.includes("9") || name.includes("7")) {
      console.log(`[v0] → AM5 (Ryzen X3D 감지: 9xxx/7xxx)`)
      return "AM5"
    }
  }
  
  // AMD Ryzen 9000 시리즈 (AM5)
  if (name.includes("9950") || name.includes("9900") || name.includes("9800") || name.includes("9700") || name.includes("9600")) {
    console.log(`[v0] → AM5 (Ryzen 9000 시리즈)`)
    return "AM5"
  }
  
  // AMD Ryzen 7000 시리즈 (AM5)
  if (name.includes("7950") || name.includes("7900") || name.includes("7800") || name.includes("7700") || 
      name.includes("7600") || name.includes("7500")) {
    console.log(`[v0] → AM5 (Ryzen 7000 시리즈)`)
    return "AM5"
  }
  
  // AM5 세대 키워드 체크
  if ((name.includes("라이젠") || name.includes("ryzen")) && 
      (name.includes("5세대") || name.includes("7세대"))) {
    console.log(`[v0] → AM5 (세대 키워드)`)
    return "AM5"
  }
  
  // AMD Ryzen 5000/3000 시리즈 (AM4)
  if (name.includes("5950") || name.includes("5900") || name.includes("5800") || name.includes("5700") || name.includes("5600") || name.includes("5500")) {
    console.log(`[v0] → AM4 (Ryzen 5000)`)
    return "AM4"
  }
  if (name.includes("3900") || name.includes("3800") || name.includes("3700") || name.includes("3600")) {
    console.log(`[v0] → AM4 (Ryzen 3000)`)
    return "AM4"
  }
  
  console.log(`[v0] → Unknown (매칭 실패)`)
  return "Unknown"
}
