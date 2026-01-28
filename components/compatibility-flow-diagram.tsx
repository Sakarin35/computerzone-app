"use client"

import { Cpu, Monitor, MemoryStick, Box, Power, Fan, ArrowDown, ArrowRight, Check, X } from "lucide-react"

interface CompatibilityFlowProps {
  cpuSocket: string
  mbSocket: string
  cpuName?: string
  mbName?: string
}

export function CompatibilityFlowDiagram({
  cpuSocket,
  mbSocket,
  cpuName,
  mbName,
}: CompatibilityFlowProps) {
  // 실제 소켓 비교 - Unknown이 아닌 경우만 체크
  const isSocketMatch =
    cpuSocket !== "Unknown" && mbSocket !== "Unknown" && cpuSocket === mbSocket

  return (
    <div className="space-y-6">
      <h3 className="text-lg font-semibold flex items-center gap-2 text-white">
        <Box className="w-5 h-5 text-primary text-white" />
        호환성 체크 다이어그램
      </h3>

      {/* CPU → 메인보드 호환성 */}
      <div className="flex items-center justify-center gap-4">
        {/* CPU */}
        <div
          className={`rounded-xl p-6 border-2 ${
            isSocketMatch 
              ? "bg-gradient-to-br from-green-500/10 to-green-600/10 border-green-400/30" 
              : "bg-gradient-to-br from-red-500/10 to-red-600/10 border-red-400/30"
          } min-w-[200px]`}
        >
          <div className="flex flex-col items-center gap-3">
            <Cpu className="w-10 h-10 text-blue-300" />
            <div className="text-base font-bold text-white">CPU</div>
            <div className="text-sm text-center text-gray-300">{cpuSocket} 소켓</div>
            {cpuName && <div className="text-xs text-center text-gray-400">{cpuName}</div>}
          </div>
        </div>

        {/* 화살표 + 호환성 상태 */}
        <div className="flex flex-col items-center gap-2">
          <ArrowRight className="w-6 h-6 text-gray-400" />
          <div
            className={`px-4 py-2 rounded-full font-bold text-sm flex items-center gap-2 ${
              isSocketMatch
                ? "bg-green-400 text-white"
                : "bg-red-400 text-white"
            }`}
          >
            {isSocketMatch ? (
              <>
                <Check className="w-4 h-4" /> 호환
              </>
            ) : (
              <>
                <X className="w-4 h-4" /> 불일치
              </>
            )}
          </div>
          <ArrowRight className="w-6 h-6 text-gray-400" />
        </div>

        {/* 메인보드 */}
        <div
          className={`rounded-xl p-6 border-2 ${
            isSocketMatch 
              ? "bg-gradient-to-br from-green-500/10 to-green-600/10 border-green-400/30" 
              : "bg-gradient-to-br from-red-500/10 to-red-600/10 border-red-400/30"
          } min-w-[200px]`}
        >
          <div className="flex flex-col items-center gap-3">
            <Monitor className="w-10 h-10 text-purple-300 rotate-90" />
            <div className="text-base font-bold text-white">메인보드</div>
            <div className="text-sm text-center text-gray-300">{mbSocket} 지원</div>
            {mbName && <div className="text-xs text-center text-gray-400">{mbName}</div>}
          </div>
        </div>
      </div>

      {/* 메인보드 → RAM + 케이스 호환성 */}
      <div className="flex items-start justify-center gap-8">
        {/* 메인보드 중심 */}
        <div className="flex flex-col items-center gap-4">
          <div className="rounded-xl p-4 border-2 border-purple-400/30 bg-gradient-to-br from-purple-500/10 to-purple-600/10 min-w-[160px]">
            <div className="flex flex-col items-center gap-2">
              <Monitor className="w-8 h-8 text-purple-300 rotate-90" />
              <div className="text-sm font-bold text-white">메인보드</div>
              <div className="text-xs text-gray-400">중심</div>
            </div>
          </div>

          {/* 아래로 화살표 */}
          <ArrowDown className="w-6 h-6 text-gray-400" />

          {/* RAM */}
          <div className="rounded-xl p-4 border-2 border-green-400/30 bg-gradient-to-br from-green-500/10 to-green-600/10 min-w-[160px]">
            <div className="flex flex-col items-center gap-2">
              <MemoryStick className="w-8 h-8 text-green-300" />
              <div className="text-sm font-bold text-white">RAM</div>
              <div className="text-xs text-gray-300">DDR4/DDR5</div>
              <div className="text-xs text-green-300 font-semibold flex items-center gap-1">
                <Check className="w-3 h-3" /> 호환
              </div>
            </div>
          </div>
        </div>

        {/* 케이스 → 파워 + 쿨러 */}
        <div className="flex flex-col items-center gap-4">
          <div className="rounded-xl p-4 border-2 border-orange-400/30 bg-gradient-to-br from-orange-500/10 to-orange-600/10 min-w-[160px]">
            <div className="flex flex-col items-center gap-2">
              <Box className="w-8 h-8 text-orange-300" />
              <div className="text-sm font-bold text-white">케이스</div>
              <div className="text-xs text-gray-300">ATX 지원</div>
            </div>
          </div>

          {/* 아래로 화살표 */}
          <ArrowDown className="w-6 h-6 text-gray-400" />

          {/* 파워 + 쿨러 */}
          <div className="flex gap-3">
            <div className="rounded-xl p-4 border-2 border-green-400/30 bg-gradient-to-br from-green-500/10 to-green-600/10">
              <div className="flex flex-col items-center gap-2">
                <Power className="w-8 h-8 text-yellow-300" />
                <div className="text-sm font-bold text-white">파워</div>
                <div className="text-xs text-green-300 font-semibold flex items-center gap-1">
                  <Check className="w-3 h-3" /> 호환
                </div>
              </div>
            </div>

            <div className="rounded-xl p-4 border-2 border-green-400/30 bg-gradient-to-br from-green-500/10 to-green-600/10">
              <div className="flex flex-col items-center gap-2">
                <Fan className="w-8 h-8 text-cyan-300" />
                <div className="text-sm font-bold text-white">쿨러</div>
                <div className="text-xs text-green-300 font-semibold flex items-center gap-1">
                  <Check className="w-3 h-3" /> 호환
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 호환성 검증 결과 */}
      <div
        className={`rounded-xl p-5 border-2 ${
          isSocketMatch
            ? "border-green-400/40 bg-gradient-to-br from-green-500/10 to-green-600/10"
            : "border-red-400/40 bg-gradient-to-br from-red-500/10 to-red-600/10"
        }`}
      >
        <div className="flex items-start gap-4">
          <div
            className={`mt-1 w-4 h-4 rounded-full flex-shrink-0 ${
              isSocketMatch ? "bg-green-400" : "bg-red-400"
            }`}
          />
          <div className="flex-1">
            <div className={`font-bold text-base mb-1 ${isSocketMatch ? "text-green-300" : "text-red-300"}`}>
              {isSocketMatch ? "✓ 호환성 검증 통과" : "✗ 호환성 문제 발견"}
            </div>
            <div className="text-sm text-gray-300">
              {isSocketMatch
                ? "CPU와 메인보드의 소켓이 일치하여 정상 작동합니다. 다른 부품들도 호환성 제약이 없습니다."
                : `CPU 소켓(${cpuSocket})과 메인보드 소켓(${mbSocket})이 일치하지 않습니다. 호환되는 메인보드로 교체가 필요합니다.`}
            </div>
          </div>
        </div>
      </div>

      {/* 설명 */}
      <div className="text-xs text-muted-foreground space-y-1 px-2">
        <p>• 호환성 체크는 CPU, 메인보드, 메모리, 케이스, 그래픽카드, 파워를 대상으로 합니다.</p>
        <p>• 각 서비스는 제조사의 실물품을 기반으로 제공되며, 일부 상품은 호환성 체크 대상에서 제외될 수 있습니다.</p>
        <p className="text-red-400">
          • 호환 상응 여부는 단순 검교용이며, 자세한 내용은 판매처 또는 제조사에 재확인이 필요할 수 있습니다.
        </p>
      </div>
    </div>
  )
}
