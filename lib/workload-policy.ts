/** Step 5-C: workload guidance, not a hard-coded model ranking or budget split. */
export const PURPOSES = {
  office: { label: '사무·학습', description: '문서 작성, 인터넷, 온라인 강의' },
  gaming: { label: '게이밍', description: '온라인 게임과 고사양 게임' },
  creative: { label: '2D 디자인·영상 편집', description: 'Photoshop, Premiere Pro 등' },
  rendering: { label: '3D 모델링·렌더링', description: 'Blender 등' },
} as const
export type Purpose = keyof typeof PURPOSES
export type WorkloadPolicy = {
  label: string
  description: string
  priorities: readonly string[]
  compare: readonly string[]
  guidance: string
  graphicsPreference: 'integrated-first' | 'balanced' | 'discrete-preferred'
}
const policy = (label: string, description: string, priorities: string[], compare: string[], guidance: string, graphicsPreference: WorkloadPolicy['graphicsPreference']): WorkloadPolicy => ({label, description, priorities, compare, guidance, graphicsPreference})
export const WORKLOAD_POLICIES = {
  office: {
    'basic-office': policy('기본 사무','문서·인터넷·온라인 강의',['CPU','RAM','SSD'],['cpu.hasIntegratedGpu','cpu.coreCount','memory.capacityGb','ssd.capacityGb'],'충분한 일상 처리 능력을 갖추되 불필요한 외장 GPU나 고가 부품은 지양.','integrated-first'),
    'multitasking': policy('멀티태스킹','화상회의와 여러 프로그램 동시 실행',['RAM','CPU','SSD'],['memory.capacityGb','cpu.coreCount','cpu.threadCount','cpu.hasIntegratedGpu'],'동시 실행에 필요한 메모리와 CPU 처리 능력을 비교.','integrated-first'),
    'advanced-office': policy('복잡한 사무 작업','대용량 엑셀·데이터 처리',['CPU','RAM','SSD'],['cpu.coreCount','cpu.threadCount','memory.capacityGb','ssd.capacityGb'],'연산과 메모리 사용량을 함께 고려하되 코어 수만으로 성능을 확정하지 않음.','integrated-first'),
  },
  gaming: {
    fhd: policy('FHD 게임','일반적인 1080p 게임 환경',['CPU','GPU'],['cpu.model','vga.gpuModel','vga.vramGb','memory.capacityGb'],'일반 FHD 게임에 적합한 CPU·GPU 균형과 가격을 비교.','discrete-preferred'),
    competitive: policy('경쟁 게임·높은 FPS','높은 프레임 유지가 중요한 게임',['CPU','GPU'],['cpu.model','vga.gpuModel','memory.capacityGb'],'CPU 게임 성능과 프레임 유지에 중점을 두되 GPU 성능도 확보. 해상도나 목표 FPS를 임의로 확정하지 않음.','discrete-preferred'),
    qhd: policy('QHD 게임','1440p 해상도의 게임',['GPU','CPU'],['vga.gpuModel','vga.vramGb','cpu.model'],'GPU 성능을 중시하면서 CPU가 과도한 제약이 되지 않도록 비교.','discrete-preferred'),
    '4k': policy('4K 게임','고해상도·고사양 게임',['GPU','VRAM','CPU'],['vga.gpuModel','vga.vramGb','cpu.model','vga.gpuPowerW'],'고해상도 처리와 VRAM을 우선 고려. 예산이 부족하면 목표 성능의 한계를 설명.','discrete-preferred'),
  },
  creative: {
    'photo-design': policy('사진·2D 디자인','Photoshop·Illustrator 등',['CPU','RAM','SSD'],['cpu.model','memory.capacityGb','ssd.advertisedReadMBps','ssd.advertisedWriteMBps'],'CPU 반응성과 작업 메모리 중심. 고가 GPU를 강제하지 않음.','balanced'),
    'fhd-editing': policy('FHD 영상 편집','1080p 영상 제작 (Premiere Pro·DaVinci Resolve 등)',['CPU','RAM','GPU','SSD'],['cpu.model','vga.gpuModel','memory.capacityGb','ssd.capacityGb'],'영상 처리와 가속 기능을 고려하되 지원 여부가 확인되지 않으면 추측을 사실로 표시하지 않음.','balanced'),
    '4k-editing': policy('4K 영상 편집','고해상도 영상과 효과 작업 (Premiere Pro·After Effects·DaVinci Resolve 등)',['RAM','GPU','CPU','SSD'],['memory.capacityGb','vga.gpuModel','vga.vramGb','cpu.model','ssd.capacityGb'],'메모리와 영상 처리 능력 및 저장 공간을 함께 비교.','discrete-preferred'),
  },
  rendering: {
    modeling: policy('3D 모델링','Blender 뷰포트·모델 제작',['CPU','GPU','RAM'],['cpu.model','vga.gpuModel','vga.vramGb','memory.capacityGb'],'뷰포트 표시와 작업 반응성의 균형을 고려.','discrete-preferred'),
    'gpu-rendering': policy('GPU 렌더링','Blender Cycles GPU 렌더링',['GPU','VRAM','RAM'],['vga.gpuModel','vga.vramGb','memory.capacityGb','vga.gpuPowerW'],'GPU 렌더러 지원 여부 및 연산 성능을 중시. VRAM만으로 렌더링 속도를 확정하지 않음.','discrete-preferred'),
    'cpu-rendering': policy('CPU 렌더링','프로세서 기반 렌더링',['CPU','RAM','냉각'],['cpu.model','cpu.coreCount','cpu.threadCount','cpu.cpuMaxPowerW','cpu.cpuTdpW','memory.capacityGb'],'CPU 멀티코어 처리와 냉각 및 메모리의 균형. 뷰포트에 필요한 그래픽 성능도 고려.','balanced'),
    'complex-scene': policy('복잡한 3D 장면','고용량 텍스처·복잡한 프로젝트',['RAM','VRAM','GPU','CPU'],['memory.capacityGb','vga.vramGb','vga.gpuModel','cpu.model'],'장면 규모에 맞는 RAM·VRAM과 GPU 처리 능력 확보.','discrete-preferred'),
  },
} as const
export type Workload = { [P in Purpose]: keyof typeof WORKLOAD_POLICIES[P] }[Purpose]
export function isPurpose(value: unknown): value is Purpose {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(PURPOSES, value)
}
export function getWorkloadPolicy(purpose: unknown, workload: unknown): WorkloadPolicy | null {
  if (!isPurpose(purpose) || typeof workload !== 'string') return null
  const group: Record<string, WorkloadPolicy> = WORKLOAD_POLICIES[purpose]
  return Object.prototype.hasOwnProperty.call(group, workload) ? group[workload] : null
}
export function listWorkloads(purpose: Purpose) {
  return Object.entries(WORKLOAD_POLICIES[purpose]).map(([id, p]) => ({id: id as Workload, ...p}))
}
/** Actual numeric scores and price percentages are deliberately absent. compare entries are evidence requests,
 * not a promise that the current DB contains each field. cpu.model means the canonical product name/model. */
export const WORKLOAD_POLICY_VERSION = 2
