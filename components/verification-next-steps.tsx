import {getBuildNextSteps, type VerificationView} from '@/lib/build-verification-guidance'
import type {ReportVerification} from '@/lib/build-verification-presentation'

/** 추천/견적서에서 동일한 서버 검증을 사용자 행동으로 설명한다. */
export function VerificationNextSteps({verification,view}:{verification:ReportVerification;view:VerificationView}){
  const guidance=getBuildNextSteps(verification,view)
  const color=guidance.status==='fail'?'border-red-500/40 bg-red-500/10 text-red-100':
    guidance.status==='pass'?'border-green-500/30 bg-green-500/10 text-green-100':
    'border-amber-400/40 bg-amber-400/10 text-amber-100'
  return (
    <section aria-label="견적 사용 안내" className={`rounded-lg border p-4 space-y-3 ${color}`}>
      <p className="font-semibold text-base">{guidance.title}</p>
      <p className="text-sm leading-relaxed">{guidance.description}</p>
      {guidance.steps.length>0&&(
        <div className="space-y-2">
          <p className="font-semibold text-sm">구매·조립 전 확인할 항목 ({guidance.steps.length}건)</p>
          <ol className="list-decimal list-inside space-y-3 text-sm">
            {guidance.steps.map(step=>(
              <li key={step.id}>
                <strong>{step.title}</strong>
                <p className="ml-5 mt-1 leading-relaxed opacity-90">{step.action}</p>
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  )
}
