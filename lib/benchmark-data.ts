// 실제 벤치마크 데이터 (PassMark 기준)

// CPU 벤치마크 데이터: { 모델명(소문자): { cpuMark, value, priceUSD } }
export const cpuBenchmarks: Record<string, { cpuMark: number; value: number; priceUSD: number }> = {
  "amd ryzen threadripper 9980x": { cpuMark: 142585, value: 28.5, priceUSD: 4999 },
  "amd ryzen 9 9950x3d": { cpuMark: 70169, value: 103.9, priceUSD: 675.59 },
  "intel core ultra 9 285k": { cpuMark: 67423, value: 130.7, priceUSD: 516 },
  "amd ryzen 9 9950x": { cpuMark: 65843, value: 126.9, priceUSD: 519 },
  "amd ryzen 9 7950x3d": { cpuMark: 62316, value: 114.7, priceUSD: 543.16 },
  "amd ryzen 9 7950x": { cpuMark: 62248, value: 120, priceUSD: 518.71 },
  "intel core i9-13900ks": { cpuMark: 60544, value: 119.2, priceUSD: 507.91 },
  "intel core i9-14900ks": { cpuMark: 60369, value: 100.6, priceUSD: 599.95 },
  "intel core ultra 7 265k": { cpuMark: 58719, value: 203.2, priceUSD: 289 },
  "intel core i9-14900k": { cpuMark: 58485, value: 130.3, priceUSD: 449 },
  "intel core i9-14900kf": { cpuMark: 58348, value: 124.2, priceUSD: 469.97 },
  "intel core i9-13900k": { cpuMark: 58329, value: 108, priceUSD: 539.99 },
  "intel core i9-13900kf": { cpuMark: 57730, value: 124.8, priceUSD: 462.76 },
  "amd ryzen 9 9900x3d": { cpuMark: 56277, value: 98.9, priceUSD: 569 },
  "amd ryzen 9 9900x": { cpuMark: 54456, value: 139.6, priceUSD: 389.99 },
  "intel core i7-14700kf": { cpuMark: 52254, value: 142.5, priceUSD: 366.61 },
  "intel core i7-14700k": { cpuMark: 52149, value: 144.9, priceUSD: 359.98 },
  "amd ryzen 9 7900x": { cpuMark: 51298, value: 161.3, priceUSD: 318 },
  "amd ryzen 9 7900x3d": { cpuMark: 50225, value: 94.4, priceUSD: 532.08 },
  "amd ryzen 9 7900": { cpuMark: 48124, value: 123.1, priceUSD: 391 },
  "intel core i7-13700kf": { cpuMark: 45707, value: 116, priceUSD: 394 },
  "intel core i7-13700k": { cpuMark: 45762, value: 40.7, priceUSD: 1123.91 },
  "intel core ultra 5 245k": { cpuMark: 43415, value: 196.3, priceUSD: 221.12 },
  "intel core i9-12900k": { cpuMark: 41158, value: 135, priceUSD: 304.95 },
  "intel core i7-14700f": { cpuMark: 41466, value: 121.6, priceUSD: 340.99 },
  "amd ryzen 7 9800x3d": { cpuMark: 39972, value: 85.2, priceUSD: 469 },
  "intel core i5-14600kf": { cpuMark: 38630, value: 168.7, priceUSD: 228.99 },
  "intel core i5-14600k": { cpuMark: 38504, value: 128.8, priceUSD: 299 },
  "intel core i5-13600k": { cpuMark: 37582, value: 133.3, priceUSD: 282 },
  "intel core i5-13600kf": { cpuMark: 37408, value: 152.7, priceUSD: 245 },
  "amd ryzen 7 9700x": { cpuMark: 37107, value: 122.1, priceUSD: 303.9 },
  "amd ryzen 7 7700x": { cpuMark: 35589, value: 142.4, priceUSD: 250 },
  "amd ryzen 7 7700": { cpuMark: 34396, value: 98.8, priceUSD: 348 },
  "amd ryzen 7 7800x3d": { cpuMark: 34287, value: 95.2, priceUSD: 359.98 },
  "intel core i7-12700kf": { cpuMark: 34047, value: 131.5, priceUSD: 258.99 },
  "amd ryzen 7 8700g": { cpuMark: 31671, value: 117.3, priceUSD: 270 },
  "amd ryzen 7 8700f": { cpuMark: 31218, value: 130.6, priceUSD: 238.95 },
  "intel core i5-14500": { cpuMark: 31111, value: 71, priceUSD: 437.99 },
  "intel core i5-13500": { cpuMark: 31031, value: 117.2, priceUSD: 264.87 },
  "intel core i7-12700f": { cpuMark: 30305, value: 108.8, priceUSD: 278.51 },
  "amd ryzen 5 9600x": { cpuMark: 29999, value: 154.6, priceUSD: 194 },
  "amd ryzen 5 9600": { cpuMark: 29292, value: 109.3, priceUSD: 267.96 },
  "amd ryzen 5 7600x": { cpuMark: 28324, value: 160, priceUSD: 176.99 },
  "intel core i5-12600k": { cpuMark: 27566, value: 148.6, priceUSD: 185.49 },
  "intel core i5-12600kf": { cpuMark: 27549, value: 162.1, priceUSD: 169.99 },
  "amd ryzen 5 7600": { cpuMark: 27018, value: 131.8, priceUSD: 205 },
  "amd ryzen 5 7500f": { cpuMark: 26646, value: 149.3, priceUSD: 178.52 },
  "amd ryzen 7 5700x": { cpuMark: 26600, value: 156.5, priceUSD: 169.99 },
  "intel core i5-14400f": { cpuMark: 25615, value: 114.9, priceUSD: 222.99 },
  "intel core i5-14400": { cpuMark: 25239, value: 122.3, priceUSD: 206.42 },
  "amd ryzen 5 8600g": { cpuMark: 25217, value: 126.7, priceUSD: 199 },
  "intel core i5-13400f": { cpuMark: 25008, value: 138.9, priceUSD: 179.99 },
  "amd ryzen 5 8400f": { cpuMark: 24504, value: 170.2, priceUSD: 143.95 },
  "amd ryzen 7 5700g": { cpuMark: 24333, value: 163.2, priceUSD: 149.12 },
  "amd ryzen 7 5700": { cpuMark: 24281, value: 144.5, priceUSD: 168 },
  "amd ryzen 5 5600": { cpuMark: 21544, value: 171, priceUSD: 125.99 },
  "intel core i5-12400f": { cpuMark: 19569, value: 122.3, priceUSD: 159.99 },
  "amd ryzen 5 5500": { cpuMark: 19298, value: 235.4, priceUSD: 81.98 },
  
  "amd ryzen 5 4500": { cpuMark: 16026, value: 274.7, priceUSD: 58.33 },
  "intel core i3-14100f": { cpuMark: 15380, value: 139.2, priceUSD: 110.52 },
  "intel core i3-13100f": { cpuMark: 14664, value: 122.2, priceUSD: 119.99 },
  "intel core i3-12100f": { cpuMark: 13977, value: 155.3, priceUSD: 89.98 },
  // 11세대 CPU
  "intel core i9-11900k": { cpuMark: 24976, value: 65.4, priceUSD: 381.98 },
  "intel core i9-11900kf": { cpuMark: 24556, value: 55.9, priceUSD: 439 },
  "intel core i7-11700kf": { cpuMark: 23828, value: 79.7, priceUSD: 299 },
  "intel core i7-11700f": { cpuMark: 20781, value: 86.2, priceUSD: 240.99 },
  "intel core i7-11700": { cpuMark: 20641, value: 77.6, priceUSD: 266.06 },
  "intel core i5-11600k": { cpuMark: 19512, value: 98, priceUSD: 199 },
  "intel core i5-11600kf": { cpuMark: 19454, value: 142.6, priceUSD: 136.44 },
  "intel core i5-11500": { cpuMark: 17056, value: 85.7, priceUSD: 199 },
  "intel core i5-11400f": { cpuMark: 16894, value: 163.2, priceUSD: 103.49 },
  "intel core i5-11400": { cpuMark: 16662, value: 134.8, priceUSD: 123.64 },
}

// GPU 벤치마크 데이터: { 모델명(소문자): { g3dMark, value, priceUSD } }
export const gpuBenchmarks: Record<string, { g3dMark: number; value: number; priceUSD: number }> = {
  "geforce rtx 5090": { g3dMark: 45000, value: 22.5, priceUSD: 1999 },
  "geforce rtx 5080": { g3dMark: 35763, value: 25.9, priceUSD: 1381.48 },
  "geforce rtx 5070 ti": { g3dMark: 32462, value: 32.5, priceUSD: 999.99 },
  "geforce rtx 4090": { g3dMark: 38929, value: 19.5, priceUSD: 1999 },
  "geforce rtx 4080 super": { g3dMark: 34847, value: 34.8, priceUSD: 999.99 },
  "geforce rtx 4080": { g3dMark: 34292, value: 28.6, priceUSD: 1199.99 },
  "geforce rtx 4070 ti super": { g3dMark: 32158, value: 40.2, priceUSD: 799.99 },
  "geforce rtx 4070 ti": { g3dMark: 31579, value: 37.2, priceUSD: 849.99 },
  "radeon rx 7900 xtx": { g3dMark: 31326, value: 34.8, priceUSD: 899.99 },
  "radeon rx 7900 xt": { g3dMark: 28965, value: 42, priceUSD: 689.98 },
  "geforce rtx 5070": { g3dMark: 28804, value: 52.4, priceUSD: 549.99 },
  "geforce rtx 4070 super": { g3dMark: 27884, value: 46.5, priceUSD: 599.99 },
  "radeon rx 9070 xt": { g3dMark: 26867, value: 37.3, priceUSD: 719.99 },
  "geforce rtx 3080 ti": { g3dMark: 26802, value: 24.6, priceUSD: 1088.77 },
  "radeon rx 9070": { g3dMark: 25427, value: 40.3, priceUSD: 630.33 },
  "geforce rtx 3080": { g3dMark: 25042, value: 21.1, priceUSD: 1189 },
  "geforce rtx 4070": { g3dMark: 24786, value: 41.3, priceUSD: 599.99 },
  "radeon rx 7800 xt": { g3dMark: 24297, value: 40.5, priceUSD: 599.99 },
  "geforce rtx 3070 ti": { g3dMark: 23292, value: 33.3, priceUSD: 699.99 },
  "geforce rtx 5060 ti 16gb": { g3dMark: 22711, value: 50.5, priceUSD: 449.99 },
  "geforce rtx 5060 ti 8gb": { g3dMark: 22527, value: 64.4, priceUSD: 349.99 },
  "geforce rtx 4060 ti": { g3dMark: 22284, value: 55.7, priceUSD: 399.99 },
  "geforce rtx 3070": { g3dMark: 22150, value: 54, priceUSD: 410.05 },
  "radeon rx 7700 xt": { g3dMark: 21815, value: 48.5, priceUSD: 449.99 },
  "geforce rtx 5060": { g3dMark: 20785, value: 71.7, priceUSD: 289.99 },
  "geforce rtx 3060 ti": { g3dMark: 20294, value: 29.6, priceUSD: 684.87 },
  "radeon rx 9060 xt 16gb": { g3dMark: 20027, value: 50.1, priceUSD: 399.99 },
  "radeon rx 6700 xt": { g3dMark: 19745, value: 20.6, priceUSD: 959.99 },
  "geforce rtx 4060": { g3dMark: 19575, value: 65.2, priceUSD: 299.99 },
  "radeon rx 7600 xt": { g3dMark: 18234, value: 60.8, priceUSD: 299.99 },
  "geforce rtx 5050": { g3dMark: 17316, value: 69.3, priceUSD: 249.99 },
  "geforce rtx 3060 12gb": { g3dMark: 16761, value: 53.4, priceUSD: 313.82 },
  "radeon rx 7600": { g3dMark: 16555, value: 60.2, priceUSD: 274.99 },
  "radeon rx 6650 xt": { g3dMark: 16028, value: 64.1, priceUSD: 249.99 },
  "radeon rx 6600 xt": { g3dMark: 15048, value: 60.2, priceUSD: 249.99 },
  "geforce rtx 2060": { g3dMark: 14113, value: 43.9, priceUSD: 321.75 },
  "geforce rtx 3050": { g3dMark: 12511, value: 59.6, priceUSD: 209.99 },
  "geforce gtx 1660 super": { g3dMark: 12776, value: 51, priceUSD: 250.49 },
  "geforce gtx 1660 ti": { g3dMark: 12704, value: 56.5, priceUSD: 224.69 },
  "geforce gtx 1660": { g3dMark: 11636, value: 50.6, priceUSD: 229.99 },
  "radeon rx 6500 xt": { g3dMark: 9625, value: 51.4, priceUSD: 187.43 },
  "geforce gtx 1650": { g3dMark: 7852, value: 52.3, priceUSD: 149.99 },
  "geforce gtx 1050 ti": { g3dMark: 6354, value: 16.2, priceUSD: 391.63 },
}

// SSD 벤치마크 데이터: { 모델명(소문자): { readSpeed, writeSpeed, value, priceUSD } }
export const ssdBenchmarks: Record<string, { readSpeed: number; writeSpeed: number; value: number; priceUSD: number }> = {
  "samsung 9100 pro 4tb": { readSpeed: 14000, writeSpeed: 12000, value: 145.9, priceUSD: 599.99 },
  "samsung 9100 pro 2tb": { readSpeed: 14000, writeSpeed: 12000, value: 273.2, priceUSD: 314.99 },
  "crucial t705 4tb": { readSpeed: 14500, writeSpeed: 12700, value: 167.5, priceUSD: 459.99 },
  "crucial t700 1tb": { readSpeed: 12400, writeSpeed: 11800, value: 303.8, priceUSD: 194.8 },
  "wd black sn7100 2tb": { readSpeed: 12500, writeSpeed: 11000, value: 138.6, priceUSD: 399.99 },
  "kingston fury renegade 2tb": { readSpeed: 7300, writeSpeed: 7000, value: 144.7, priceUSD: 340.8 },
  "crucial t500 2tb": { readSpeed: 7400, writeSpeed: 7000, value: 182.4, priceUSD: 244.99 },
  "crucial t500 1tb": { readSpeed: 7300, writeSpeed: 6800, value: 273.5, priceUSD: 154.99 },
  "samsung 980 pro 2tb": { readSpeed: 7000, writeSpeed: 5100, value: 148.1, priceUSD: 279.99 },
  "samsung 980 pro 1tb": { readSpeed: 7000, writeSpeed: 5000, value: 192.5, priceUSD: 199.99 },
  "kingston nv3 2tb": { readSpeed: 6000, writeSpeed: 5000, value: 136.5, priceUSD: 300 },
  "kingston nv3 1tb": { readSpeed: 6000, writeSpeed: 5000, value: 232.6, priceUSD: 158.27 },
  "kingston nv2 1tb": { readSpeed: 3500, writeSpeed: 2800, value: 320, priceUSD: 99.99 },
  "crucial p5 plus 1tb": { readSpeed: 6600, writeSpeed: 5000, value: 168.3, priceUSD: 217.99 },
  "samsung 980 pro 500gb": { readSpeed: 6900, writeSpeed: 5000, value: 269.5, priceUSD: 129.95 },
  "wd blue sn580 1tb": { readSpeed: 4150, writeSpeed: 4150, value: 280, priceUSD: 99.99 },
  "wd blue sn580 500gb": { readSpeed: 4150, writeSpeed: 4150, value: 325, priceUSD: 79.99 },
  "crucial p3 1tb": { readSpeed: 3500, writeSpeed: 3000, value: 149.6, priceUSD: 149 },
  "intel 670p 1tb": { readSpeed: 3500, writeSpeed: 2700, value: 136.6, priceUSD: 149.99 },
}

// Memory 벤치마크 데이터: { 모델명(소문자): { transferSpeed } } (MB/s)
export const memoryBenchmarks: Record<string, { transferSpeed: number }> = {
  "ddr5-9000": { transferSpeed: 117928 },
  "ddr5-8200": { transferSpeed: 108083 },
  "ddr5-8000": { transferSpeed: 101955 },
  "ddr5-7800": { transferSpeed: 96712 },
  "ddr5-7600": { transferSpeed: 95044 },
  "ddr5-7200": { transferSpeed: 92066 },
  "ddr5-7000": { transferSpeed: 89894 },
  "ddr5-6800": { transferSpeed: 89494 },
  "ddr5-6600": { transferSpeed: 87556 },
  "ddr5-6400": { transferSpeed: 86209 },
  "ddr5-6200": { transferSpeed: 84000 },
  "ddr5-6000": { transferSpeed: 82000 },
  "ddr5-5600": { transferSpeed: 78000 },
  "ddr5-5200": { transferSpeed: 74000 },
  "ddr5-4800": { transferSpeed: 70000 },
  "ddr4-3600": { transferSpeed: 52000 },
  "ddr4-3200": { transferSpeed: 46000 },
  "ddr4-2666": { transferSpeed: 38000 },
}

// CPU TDP 데이터 (실제 또는 추정값)
export const cpuTdpData: Record<string, number> = {
  // Intel 14세대
  "intel core i9-14900k": 253,
  "intel core i9-14900kf": 253,
  "intel core i9-14900ks": 253,
  "intel core i7-14700k": 253,
  "intel core i7-14700kf": 253,
  "intel core i5-14600k": 181,
  "intel core i5-14600kf": 181,
  "intel core i5-14400f": 148,
  "intel core i5-14400": 148,
  // Intel 13세대
  "intel core i9-13900k": 253,
  "intel core i9-13900kf": 253,
  "intel core i9-13900ks": 253,
  "intel core i7-13700k": 253,
  "intel core i7-13700kf": 253,
  "intel core i5-13600k": 181,
  "intel core i5-13600kf": 181,
  "intel core i5-13400f": 148,
  "intel core i5-13500": 154,
  // Intel 12세대
  "intel core i9-12900k": 241,
  "intel core i9-12900kf": 241,
  "intel core i7-12700k": 190,
  "intel core i7-12700kf": 190,
  "intel core i5-12600k": 150,
  "intel core i5-12600kf": 150,
  "intel core i5-12400f": 117,
  // Intel 11세대
  "intel core i9-11900k": 125,
  "intel core i9-11900kf": 125,
  "intel core i7-11700k": 125,
  "intel core i7-11700kf": 125,
  "intel core i5-11600k": 125,
  "intel core i5-11400f": 65,
  // Intel Ultra
  "intel core ultra 9 285k": 250,
  "intel core ultra 7 265k": 125,
  "intel core ultra 5 245k": 125,
  // AMD Ryzen 9000
  "amd ryzen 9 9950x": 170,
  "amd ryzen 9 9950x3d": 170,
  "amd ryzen 9 9900x": 120,
  "amd ryzen 9 9900x3d": 120,
  "amd ryzen 7 9700x": 65,
  "amd ryzen 5 9600x": 65,
  // AMD Ryzen 7000
  "amd ryzen 9 7950x": 170,
  "amd ryzen 9 7950x3d": 120,
  "amd ryzen 9 7900x": 170,
  "amd ryzen 9 7900x3d": 120,
  "amd ryzen 7 7800x3d": 120,
  "amd ryzen 7 7700x": 105,
  "amd ryzen 7 7700": 65,
  "amd ryzen 5 7600x": 105,
  "amd ryzen 5 7600": 65,
  "amd ryzen 5 7500f": 65,
  // AMD Ryzen 5000
  "amd ryzen 9 5950x": 105,
  "amd ryzen 9 5900x": 105,
  "amd ryzen 7 5800x3d": 105,
  "amd ryzen 7 5800x": 105,
  "amd ryzen 7 5700x": 65,
  "amd ryzen 5 5600x": 65,
  "amd ryzen 5 5600": 65,
  "amd ryzen 5 5500": 65,
  // AMD APU
  "amd ryzen 7 8700g": 65,
  "amd ryzen 5 8600g": 65,
  "amd ryzen 5 8500g": 65,
  "amd ryzen 7 5700g": 65,
  "amd ryzen 5 5600g": 65,
}

// GPU TBP (Total Board Power) 데이터
export const gpuTbpData: Record<string, number> = {
  // NVIDIA RTX 50 시리즈
  "geforce rtx 5090": 575,
  "geforce rtx 5080": 360,
  "geforce rtx 5070 ti": 300,
  "geforce rtx 5070": 220,
  "geforce rtx 5060 ti": 180,
  "geforce rtx 5060": 150,
  // NVIDIA RTX 40 시리즈
  "geforce rtx 4090": 450,
  "geforce rtx 4080 super": 320,
  "geforce rtx 4080": 320,
  "geforce rtx 4070 ti super": 285,
  "geforce rtx 4070 ti": 285,
  "geforce rtx 4070 super": 220,
  "geforce rtx 4070": 200,
  "geforce rtx 4060 ti": 165,
  "geforce rtx 4060": 115,
  // NVIDIA RTX 30 시리즈
  "geforce rtx 3090 ti": 450,
  "geforce rtx 3090": 350,
  "geforce rtx 3080 ti": 350,
  "geforce rtx 3080": 320,
  "geforce rtx 3070 ti": 290,
  "geforce rtx 3070": 220,
  "geforce rtx 3060 ti": 200,
  "geforce rtx 3060": 170,
  "geforce rtx 3050": 130,
  // NVIDIA GTX 16 시리즈
  "geforce gtx 1660 super": 125,
  "geforce gtx 1660 ti": 120,
  "geforce gtx 1660": 120,
  "geforce gtx 1650": 75,
  "geforce gtx 1050 ti": 75,
  // AMD RX 7000 시리즈
  "radeon rx 7900 xtx": 355,
  "radeon rx 7900 xt": 315,
  "radeon rx 7900 gre": 260,
  "radeon rx 7800 xt": 263,
  "radeon rx 7700 xt": 245,
  "radeon rx 7600 xt": 190,
  "radeon rx 7600": 165,
  // AMD RX 6000 시리즈
  "radeon rx 6950 xt": 335,
  "radeon rx 6900 xt": 300,
  "radeon rx 6800 xt": 300,
  "radeon rx 6800": 250,
  "radeon rx 6700 xt": 230,
  "radeon rx 6650 xt": 180,
  "radeon rx 6600 xt": 160,
  "radeon rx 6500 xt": 107,
}

// CPU 소켓 정보
export const cpuSocketData: Record<string, string> = {
  // Intel
  "lga1700": "Intel 12/13/14세대",
  "lga1200": "Intel 10/11세대",
  "lga1151": "Intel 8/9세대",
  // AMD
  "am5": "AMD Ryzen 7000/9000",
  "am4": "AMD Ryzen 1000~5000",
}

// 쿨러 추천 기준 (CPU TDP 기반)
export const coolerRecommendations: Record<string, { minTDP: number; maxTDP: number; type: string; examples: string[]; reason: string }> = {
  basic: {
    minTDP: 0,
    maxTDP: 65,
    type: "기본 공랭",
    examples: ["AMD 기본 쿨러", "Intel 기본 쿨러", "DeepCool AK400", "ID-COOLING SE-214-XT"],
    reason: "저전력 CPU로 기본 쿨러로 충분히 발열 해소 가능"
  },
  mid: {
    minTDP: 65,
    maxTDP: 125,
    type: "타워형 공랭",
    examples: ["DeepCool AK620", "Thermalright Peerless Assassin 120", "Noctua NH-U12S", "be quiet! Dark Rock 4"],
    reason: "중급 성능 CPU로 타워형 공랭 쿨러 권장"
  },
  high: {
    minTDP: 125,
    maxTDP: 200,
    type: "고성능 공랭/수랭 240mm",
    examples: ["Noctua NH-D15", "DeepCool Assassin IV", "NZXT Kraken X53", "Corsair H100i"],
    reason: "고성능 CPU로 대형 공랭 또는 240mm 수랭 쿨러 필수"
  },
  extreme: {
    minTDP: 200,
    maxTDP: 999,
    type: "수랭 280mm/360mm+",
    examples: ["NZXT Kraken X63/X73", "Corsair H150i", "ASUS ROG RYUJIN III", "Arctic Liquid Freezer II 360"],
    reason: "최상위 CPU로 280mm 이상 수랭 쿨러 강력 권장"
  }
}

// 이름으로 CPU 벤치마크 검색 (퍼지 매칭)
export function findCpuBenchmark(name: string): { cpuMark: number; value: number; priceUSD: number } | null {
  const normalizedName = name.toLowerCase().trim()
  
  // 정확한 매칭 시도
  if (cpuBenchmarks[normalizedName]) {
    return cpuBenchmarks[normalizedName]
  }
  
  // 부분 매칭 시도
  for (const [key, value] of Object.entries(cpuBenchmarks)) {
    if (normalizedName.includes(key) || key.includes(normalizedName)) {
      return value
    }
    // 모델명 핵심 부분 추출 (예: "i9-14900k", "ryzen 9 9950x")
    const corePattern = normalizedName.match(/(?:i[3579]-\d{4,5}[a-z]*|ryzen\s*[3579]\s*\d{4}[a-z0-9]*|core\s*ultra\s*[579]\s*\d{3}[a-z]*)/i)
    const keyPattern = key.match(/(?:i[3579]-\d{4,5}[a-z]*|ryzen\s*[3579]\s*\d{4}[a-z0-9]*|core\s*ultra\s*[579]\s*\d{3}[a-z]*)/i)
    if (corePattern && keyPattern && corePattern[0].toLowerCase() === keyPattern[0].toLowerCase()) {
      return value
    }
  }
  
  return null
}

// 이름으로 GPU 벤치마크 검색 (퍼지 매칭)
export function findGpuBenchmark(name: string): { g3dMark: number; value: number; priceUSD: number } | null {
  const normalizedName = name.toLowerCase().trim()
  
  // 정확한 매칭 시도
  if (gpuBenchmarks[normalizedName]) {
    return gpuBenchmarks[normalizedName]
  }
  
  // 부분 매칭 시도
  for (const [key, value] of Object.entries(gpuBenchmarks)) {
    if (normalizedName.includes(key) || key.includes(normalizedName)) {
      return value
    }
    // 모델명 핵심 부분 추출 (예: "rtx 4060", "rx 7600")
    const corePattern = normalizedName.match(/(?:rtx\s*\d{4}(?:\s*ti)?(?:\s*super)?|gtx\s*\d{4}(?:\s*ti)?|rx\s*\d{4}(?:\s*xt)?)/i)
    const keyPattern = key.match(/(?:rtx\s*\d{4}(?:\s*ti)?(?:\s*super)?|gtx\s*\d{4}(?:\s*ti)?|rx\s*\d{4}(?:\s*xt)?)/i)
    if (corePattern && keyPattern && corePattern[0].replace(/\s/g, '').toLowerCase() === keyPattern[0].replace(/\s/g, '').toLowerCase()) {
      return value
    }
  }
  
  return null
}

// 이름으로 CPU TDP 검색
export function findCpuTdp(name: string): number | null {
  const normalizedName = name.toLowerCase().trim()
  
  for (const [key, value] of Object.entries(cpuTdpData)) {
    if (normalizedName.includes(key) || key.includes(normalizedName)) {
      return value
    }
  }
  
  // 기본값 추정
  if (normalizedName.includes("i9") || normalizedName.includes("ryzen 9")) return 170
  if (normalizedName.includes("i7") || normalizedName.includes("ryzen 7")) return 125
  if (normalizedName.includes("i5") || normalizedName.includes("ryzen 5")) return 105
  if (normalizedName.includes("i3") || normalizedName.includes("ryzen 3")) return 65
  
  return null
}

// 이름으로 GPU TBP 검색
export function findGpuTbp(name: string): number | null {
  const normalizedName = name.toLowerCase().trim()
  
  for (const [key, value] of Object.entries(gpuTbpData)) {
    if (normalizedName.includes(key) || key.includes(normalizedName)) {
      return value
    }
  }
  
  // 기본값 추정
  if (normalizedName.includes("4090") || normalizedName.includes("7900 xtx")) return 400
  if (normalizedName.includes("4080") || normalizedName.includes("7900 xt")) return 320
  if (normalizedName.includes("4070 ti") || normalizedName.includes("7800 xt")) return 285
  if (normalizedName.includes("4070") || normalizedName.includes("7700 xt")) return 220
  if (normalizedName.includes("4060 ti") || normalizedName.includes("7600")) return 165
  if (normalizedName.includes("4060") || normalizedName.includes("3060")) return 150
  
  return null
}

// 권장 파워 계산: (CPU TDP + GPU TBP + 150W) × 1.2
export function calculateRecommendedPower(cpuName: string, gpuName: string): { totalPower: number; recommendedPsu: number; calculation: string } {
  const cpuTdp = findCpuTdp(cpuName) || 125
  const gpuTbp = findGpuTbp(gpuName) || 200
  const basePower = 150 // 기타 부품 (메인보드, RAM, SSD, 팬 등)
  
  const totalPower = cpuTdp + gpuTbp + basePower
  const recommendedPsu = Math.ceil((totalPower * 1.2) / 50) * 50 // 50W 단위로 올림
  
  return {
    totalPower,
    recommendedPsu,
    calculation: `(CPU ${cpuTdp}W + GPU ${gpuTbp}W + 기타 ${basePower}W) × 1.2 = ${Math.round(totalPower * 1.2)}W → ${recommendedPsu}W 권장`
  }
}

// CPU 등급에 따른 쿨러 추천
export function recommendCooler(cpuName: string): { type: string; examples: string[]; reason: string } {
  const tdp = findCpuTdp(cpuName)
  
  if (!tdp) {
    return {
      type: "타워형 공랭",
      examples: ["DeepCool AK620", "Thermalright Peerless Assassin 120"],
      reason: "CPU TDP를 확인할 수 없어 중급 쿨러를 권장합니다."
    }
  }
  
  for (const [, config] of Object.entries(coolerRecommendations)) {
    if (tdp >= config.minTDP && tdp < config.maxTDP) {
      return {
        type: config.type,
        examples: config.examples,
        reason: `CPU TDP ${tdp}W 기준으로 ${config.type}을 권장합니다.`
      }
    }
  }
  
  return coolerRecommendations.extreme
}

// 메모리 속도로 벤치마크 검색
export function findMemoryBenchmark(spec: string): { transferSpeed: number; score?: number } | null {
  const normalizedSpec = spec.toLowerCase()
  
  // DDR5-6000 형식 추출
  const match = normalizedSpec.match(/ddr[45]-(\d{4})/)
  if (match) {
    const speed = `ddr${normalizedSpec.includes("ddr5") ? "5" : "4"}-${match[1]}`
    if (memoryBenchmarks[speed]) {
      const data = memoryBenchmarks[speed]
      return { ...data, score: data.transferSpeed }
    }
  }
  
  // DDR5, DDR4 일반 매칭
  if (normalizedSpec.includes("ddr5")) {
    return { transferSpeed: 5600, score: 5600 }
  } else if (normalizedSpec.includes("ddr4")) {
    return { transferSpeed: 3200, score: 3200 }
  }
  
  return null
}

// SSD 벤치마크 검색
export function findSsdBenchmark(name: string): { readSpeed: number; writeSpeed: number; score?: number } | null {
  const normalizedName = name.toLowerCase()
  
  for (const [key, value] of Object.entries(ssdBenchmarks)) {
    if (normalizedName.includes(key) || key.includes(normalizedName)) {
      return { readSpeed: value.readSpeed, writeSpeed: value.writeSpeed, score: value.readSpeed }
    }
  }
  
  // NVMe/SATA 추정
  if (normalizedName.includes("nvme") || normalizedName.includes("m.2")) {
    return { readSpeed: 3500, writeSpeed: 3000, score: 3500 }
  } else if (normalizedName.includes("sata") || normalizedName.includes("ssd")) {
    return { readSpeed: 550, writeSpeed: 500, score: 550 }
  }
  
  return null
}

// CPU 소켓 판별 (강화 버전)
export function getCpuSocket(cpuName: string): string {
  const name = cpuName.toLowerCase()
  
  // Intel 12/13/14세대 (LGA1700) - 더 정확한 패턴 매칭
  if (name.match(/12\d00|13\d00|14\d00/) || 
      (name.includes("-12") || name.includes("-13") || name.includes("-14")) ||
      (name.includes("12세대") || name.includes("13세대") || name.includes("14세대"))) {
    return "LGA1700"
  }
  if (name.includes("i3") && (name.includes("12") || name.includes("13") || name.includes("14"))) {
    return "LGA1700"
  }
  if (name.includes("i5") && (name.includes("12") || name.includes("13") || name.includes("14"))) {
    return "LGA1700"
  }
  if (name.includes("i7") && (name.includes("12") || name.includes("13") || name.includes("14"))) {
    return "LGA1700"
  }
  if (name.includes("i9") && (name.includes("12") || name.includes("13") || name.includes("14"))) {
    return "LGA1700"
  }
  
  // Intel 10/11세대 (LGA1200) - 더 정확한 패턴 매칭
  if (name.match(/10\d00|11\d00/) || 
      (name.includes("-10") || name.includes("-11")) ||
      (name.includes("10세대") || name.includes("11세대"))) {
    return "LGA1200"
  }
  if (name.includes("10400") || name.includes("10500") || name.includes("10600") || 
      name.includes("10700") || name.includes("10850") || name.includes("10900")) {
    return "LGA1200"
  }
  if (name.includes("11400") || name.includes("11500") || name.includes("11600") || 
      name.includes("11700") || name.includes("11900")) {
    return "LGA1200"
  }
  
  // AMD Ryzen 7000/9000 시리즈 (AM5) - 더 정확한 패턴 매칭
  if (name.includes("7700x") || name.includes("7800x") || name.includes("7900x") || name.includes("7950x")) {
    return "AM5"
  }
  if (name.includes("9700x") || name.includes("9800x") || name.includes("9900x") || name.includes("9950x")) {
    return "AM5"
  }
  if (name.includes("ryzen") && name.match(/7\d00|9\d00/)) {
    return "AM5"
  }
  
  // AMD Ryzen 5000 이하 시리즈 (AM4) - 더 정확한 패턴 매칭
  if (name.includes("5600x") || name.includes("5700x") || name.includes("5800x") || 
      name.includes("5900x") || name.includes("5950x")) {
    return "AM4"
  }
  if (name.includes("3600") || name.includes("3700") || name.includes("3800") || name.includes("3900")) {
    return "AM4"
  }
  if (name.includes("ryzen") && name.match(/5\d00|3\d00/)) {
    return "AM4"
  }
  
  // 기본값 (최신 세대로 추정)
  if (name.includes("intel") || name.includes("core") || name.includes("코어")) {
    return "LGA1700"
  }
  if (name.includes("ryzen") || name.includes("amd") || name.includes("라이젠")) {
    return "AM5"
  }
  
  console.log("[v0] CPU 소켓 판별 실패:", cpuName)
  return "Unknown"
}
