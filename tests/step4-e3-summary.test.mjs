import test from 'node:test'
import assert from 'node:assert/strict'
import {summarizePreview} from '../scripts/step4/summarize-e3-readiness.mjs'
test('오프라인 보고서의 필드별 전후 충족 수를 계산',()=>{
 const categories=Object.fromEntries(['Vga','Power','M.B','SSD','Case'].map(c=>[c,{eligible:3,readyBefore:{},readyAfter:{}}]))
 categories.Power.readyAfter.psuIndependentGpuCables=2
 const result=summarizePreview({format:'computerzone-step4e-crawl-extraction-preview-v1',inspected:15,categories,summary:{wouldUpdate:5,review:2,invalid:0}})
 assert.equal(result.rows.find(x=>x.category==='Power'&&x.field==='psuIndependentGpuCables').coverage,'66.7%')
 assert.equal(result.review,2)
})
test('이상한 입력 및 적격 후보 초과 카운트는 거부',()=>{
 assert.throws(()=>summarizePreview({format:'invalid',categories:{}}))
 const categories=Object.fromEntries(['Vga','Power','M.B','SSD','Case'].map(c=>[c,{eligible:1,readyBefore:{},readyAfter:{}}]))
 categories.Power.readyAfter.psuIndependentGpuCables=2
 assert.throws(()=>summarizePreview({format:'computerzone-step4e-crawl-extraction-preview-v1',categories}))
})
