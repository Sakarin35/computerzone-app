/** Step 5-E-3: conservative desktop model identity for performance evidence only.
 * No substring, generation inference, VRAM fallback, or legacy benchmark lookup. */
import {readRecommendationEvidence,type EvidencePart} from './recommendation-spec-evidence'
export type BenchmarkSlot='cpu'|'vga'
export type ModelIdentity={slot:'cpu';brand:'amd'|'intel';model:string;key:string}|{slot:'vga';brand:'amd'|'nvidia'|'intel';model:string;vramGb:number;key:string}
export type IdentityResult={ok:true;identity:ModelIdentity}|{ok:false;reason:'model-missing-or-unsupported'|'model-conflict'|'mobile-or-sample'|'brand-missing-or-conflict'|'vram-missing-or-conflict'}
const text=(v:unknown)=>typeof v==='string'?v.normalize('NFKC').toLowerCase().replace(/[‐‑‒–—−]/g,'-').trim():''
const unsupported=/\b(?:laptop|mobile|notebook|engineering\s+sample|es|qs)\b|노트북|모바일|엔지니어링\s*샘플/i
const cpuPatterns=[
 {brand:'amd' as const,prefix:'ryzen',re:/(?:^|[^a-z0-9])(?:ryzen|라이젠)\s*([3579])(?:\s*-?\s*\d{1,2}\s*세대)?[\s-]+(\d{4}(?:x3d|xt|gt|ge|x|g|f|t|pro)?)(?![a-z0-9-])/gi},
 {brand:'intel' as const,prefix:'core-i',re:/(?:^|[^a-z0-9])i\s*([3579])(?:\s*-?\s*\d{1,2}\s*세대)?[\s-]+(\d{4,5}(?:ks|kf|k|f|t|s)?)(?![a-z0-9-])/gi},
 {brand:'intel' as const,prefix:'core-ultra',re:/(?:^|[^a-z0-9])(?:ultra|울트라)\s*([3579])(?:\s*-?\s*\d{1,2}\s*세대)?[\s-]+(\d{3}(?:kf|k|f|t)?(?:\s+plus)?)(?![a-z0-9-])/gi},
]
function cpuTokens(n:string){
 const tokens:{brand:'amd'|'intel';model:string}[]=[]
 for(const p of cpuPatterns)for(const m of n.matchAll(p.re))tokens.push({brand:p.brand,model:`${p.prefix}-${m[1]}-${m[2].replace(/\s+/g,'-')}`})
 for(const m of n.matchAll(/(?:threadripper|스레드리퍼)\s*(pro\s*)?(\d{4}(?:wx|x))(?![a-z0-9-])/gi))tokens.push({brand:'amd',model:`threadripper-${m[1]?'pro-':''}${m[2]}`})
 return [...new Map(tokens.map(t=>[`${t.brand}:${t.model}`,t])).values()]
}
// A structured GPU field may have only a model label, not a product title.
// Strict whole-field grammar keeps unknown variants out. Explicit VRAM is separate.
function gpuLabel(n:string):{brand:'amd'|'nvidia'|'intel';model:string}|null{
 const s=n.replace(/^(?:(?:nvidia|amd|intel|geforce|radeon|지포스|라데온)\s+)+/,'').trim()
 const r=s.match(/^(rtx|gtx)\s*(\d{3,4})\s*(ti\s*super|ti|super|d\s*v2|d)?$/)
 if(r)return {brand:'nvidia',model:`${r[1]}-${r[2]}${r[3]?'-'+r[3].replace(/\s+/g,'').replace(/^tisuper$/,'ti-super').replace(/^dv2$/,'d-v2'):''}`}
 const a=s.match(/^rx\s*(\d{3,4})\s*(xtx|xt|gre)?$/)
 if(a)return {brand:'amd',model:`rx-${a[1]}${a[2]?'-'+a[2]:''}`}
 const w=s.match(/^w\s*(\d{4})$/);if(w)return {brand:'amd',model:`w-${w[1]}`}
 const i=n.match(/^(?:intel\s+)?arc\s*([ab])\s*(\d{3})$/);if(i)return {brand:'intel',model:`arc-${i[1]}${i[2]}`}
 return null
}
function gpuTitleTokens(n:string){
 const out:string[]=[]
 // Full suffix token, not "RTX 5070" within "RTX 5070 Ti". Unknown suffix attached to number won't match.
 for(const m of n.matchAll(/(?:^|[^a-z0-9])(?:rtx|gtx|rx)\s*\d{3,4}(?:\s*(?:ti\s*super|ti|super|d\s*v2|d|xtx|xt|gre))?(?![a-z0-9-])/gi)){
  const r=gpuLabel(m[0].replace(/^[^a-z0-9]+/,''));if(r)out.push(`${r.brand}:${r.model}`)
 }
 for(const m of n.matchAll(/(?:^|[^a-z0-9])(?:w\s*\d{4}|arc\s*[ab]\s*\d{3})(?![a-z0-9-])/gi)){const r=gpuLabel(m[0].replace(/^[^a-z0-9]+/,''));if(r)out.push(`${r.brand}:${r.model}`)}
 return [...new Set(out)]
}
export function identifyBenchmarkModel(slot:BenchmarkSlot,part:EvidencePart):IdentityResult{
 const name=text(part.name)
 if(unsupported.test(name))return {ok:false,reason:'mobile-or-sample'}
 const e=readRecommendationEvidence(slot,part).evidence
 if(slot==='cpu'){
  if(/(?:ryzen|라이젠)\s*[3579]\s*pro\b|\bpro\s*\d{4}/i.test(name))return {ok:false,reason:'model-missing-or-unsupported'}
  const matches=cpuTokens(name)
  if(matches.length!==1)return {ok:false,reason:matches.length?'model-conflict':'model-missing-or-unsupported'}
  const {brand,model}=matches[0]
  if(text(e.cpuBrand.value)!==brand)return {ok:false,reason:'brand-missing-or-conflict'}
  return {ok:true,identity:{slot,brand,model,key:`cpu:${brand}:${model}`}}
 }
 const label=text(e.gpuModel.value)
 if(unsupported.test(label))return {ok:false,reason:'mobile-or-sample'}
 const m=gpuLabel(label)
 if(!m)return {ok:false,reason:'model-missing-or-unsupported'}
 if(text(e.chipsetBrand.value)!==m.brand)return {ok:false,reason:'brand-missing-or-conflict'}
 const title=gpuTitleTokens(name)
 if(title.some(t=>t!==`${m.brand}:${m.model}`)||(!title.length&&/\b(?:rtx|gtx|rx|arc)\s*[ab]?\d/i.test(name)))return {ok:false,reason:'model-conflict'}
 const v=e.vramGb.value
 const titleV=[...name.matchAll(/(?:^|[^a-z0-9])([1-9]\d{0,2})\s*gb\b/gi)].map(x=>Number(x[1]))
 if(typeof v!=='number'||!Number.isInteger(v)||v<=0||titleV.some(x=>x!==v))return {ok:false,reason:'vram-missing-or-conflict'}
 return {ok:true,identity:{slot,brand:m.brand,model:m.model,vramGb:v,key:`vga:${m.brand}:${m.model}:${v}gb`}}
}
/** Canonical dataset keys must also obey the model grammar; no arbitrary fuzzy aliases. */
export function validBenchmarkModelKey(key:unknown,slot:BenchmarkSlot):key is string{
 if(typeof key!=='string')return false
 if(slot==='cpu')return /^cpu:(?:amd:ryzen-[3579]-\d{4}(?:x3d|xt|gt|ge|x|g|f|t|pro)?|amd:threadripper-(?:pro-)?\d{4}(?:wx|x)|intel:core-i-[3579]-\d{4,5}(?:ks|kf|k|f|t|s)?|intel:core-ultra-[3579]-\d{3}(?:kf|k|f|t)?(?:-plus)?)$/.test(key)
 const m=key.match(/^vga:(nvidia|amd|intel):([a-z0-9-]+):([1-9]\d{0,2})gb$/)
 if(!m||Number(m[3])>256)return false
 const model=gpuLabel(m[2].replace(/-/g,' '));return !!model&&model.brand===m[1]&&model.model===m[2]
}
