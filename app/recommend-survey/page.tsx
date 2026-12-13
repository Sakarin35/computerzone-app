import {RecommendationSurveyV2} from '@/components/recommendation-survey-v2'
import {readPlanQuery} from '@/lib/recommendation-survey-ui'
export default function SurveyV2Page({searchParams}:{searchParams:{plan?:string|string[]}}){
 const p=readPlanQuery(searchParams.plan)
 return <RecommendationSurveyV2 initialPlan={p.ok===true?p.value:undefined} systemEnabled={process.env.NODE_ENV==='development'&&process.env.COMPUTERZONE_V2_SYSTEM_RESEARCH==='true'} invalidQuery={searchParams.plan!==undefined&&p.ok===false}/>
}
