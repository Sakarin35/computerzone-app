/** Step 5-E-3: conservative desktop model identity for performance evidence only.
 * No substring, generation inference, VRAM fallback, or legacy benchmark lookup. */
import {readRecommendationEvidence,type EvidencePart} from './recommendation-spec-evidence'
export type BenchmarkSlot='cpu'|'vga'
export type ModelIdentity={slot:'cpu';brand:'amd'|'intel';model:string;key:string}|{slot:'vga';brand:'amd'|'nvidia'|'intel';model:string;vramGb:number;key:string}
export const BENCHMARK_MODEL_IDENTITY_VERSION='step5e-identity-v3' as const
export type IdentityResult={ok:true;identity:ModelIdentity}|{ok:false;reason:'model-missing-or-unsupported'|'model-conflict'|'mobile-or-sample'|'brand-missing-or-conflict'|'vram-missing-or-conflict'|'variant-missing-or-conflict'}
const text=(v:unknown)=>typeof v==='string'?v.normalize('NFKC').toLowerCase().replace(/[‐‑‒–—−]/g,'-').replace(/_/g,' ').trim():''
const unsupported=/\b(?:laptop|mobile|notebook|engineering\s+sample|es|qs)\b|노트북|모바일|엔지니어링\s*샘플/i
const cpuPatterns=[
 {brand:'amd' as const,prefix:'ryzen',re:/(?:^|[^a-z0-9])(?:ryzen|라이젠)\s*([3579])(?:\s*-?\s*\d{1,2}\s*세대)?[\s-]+(\d{4}(?:x3d|xt|gt|ge|x|g|f|t|pro)?)(?![a-z0-9-])/gi},
 {brand:'intel' as const,prefix:'core-i',re:/(?:^|[^a-z0-9])i\s*([3579])(?:\s*-?\s*\d{1,2}\s*세대)?[\s-]+(\d{3,5}(?:ks|kf|k|f|t|s)?)(?![a-z0-9-])/gi},
 {brand:'intel' as const,prefix:'core-ultra',re:/(?:^|[^a-z0-9])(?:ultra|울트라)\s*([3579])(?:\s*-?\s*(?:\d{1,2}\s*세대|(?:시리즈|series)\s*\d{1,2}|\(s\d{1,2}\)))?[\s-]+(\d{3}(?:kf|k|f|t)?(?:\s+plus)?)(?![a-z0-9-])/gi},
]
function cpuTokens(n:string){
 const tokens:{brand:'amd'|'intel';model:string}[]=[]
 for(const p of cpuPatterns)for(const m of n.matchAll(p.re))tokens.push({brand:p.brand,model:`${p.prefix}-${m[1]}-${m[2].replace(/\s+/g,'-')}`})
 // Explicit consumer product families. The model number is never guessed from socket/core count.
 for(const m of n.matchAll(/(?:ryzen|라이젠)\s*([3579])\s+pro\s+(\d{4}(?:ge|g|x|f)?)(?![a-z0-9-])/gi))tokens.push({brand:'amd',model:`ryzen-${m[1]}-pro-${m[2]}`})
 for(const m of n.matchAll(/(?:celeron|셀러론)\s+(g\d{3,4})(?![a-z0-9-])/gi))tokens.push({brand:'intel',model:`celeron-${m[1]}`})
 for(const m of n.matchAll(/(?:pentium|펜티엄)\s+(?:(gold|골드)\s+)?([ge]\d{3,4})(?![a-z0-9-])/gi))tokens.push({brand:'intel',model:`pentium-${m[1]?'gold-':''}${m[2]}`})
 for(const m of n.matchAll(/(?:intel|인텔)\s+(?:processor|프로세서)\s+(\d{3}t?)(?![a-z0-9-])/gi))tokens.push({brand:'intel',model:`processor-${m[1]}`})
 for(const m of n.matchAll(/(?:core|코어)\s*2\s*(duo|quad|듀오|쿼드)\s+([eq]\d{4})(?![a-z0-9-])/gi))tokens.push({brand:'intel',model:`core-2-${/duo|듀오/.test(m[1])?'duo':'quad'}-${m[2]}`})
 for(const m of n.matchAll(/(?:athlon|애슬론)\s+(\d{3,4}(?:ge|g))(?![a-z0-9-])/gi))tokens.push({brand:'amd',model:`athlon-${m[1]}`})
 for(const m of n.matchAll(/(?:phenom|페넘)\s*ii[\s-]*x([246])\s+(\d{3,4}t?)(?![a-z0-9-])/gi))tokens.push({brand:'amd',model:`phenom-ii-x${m[1]}-${m[2]}`})
 for(const m of n.matchAll(/(?:amd)\s+fx[\s-]+(\d{4})(?![a-z0-9-])/gi))tokens.push({brand:'amd',model:`fx-${m[1]}`})
 for(const m of n.matchAll(/(?:threadripper|스레드리퍼)\s*(pro\s*)?(\d{4}(?:wx|x))(?![a-z0-9-])/gi))tokens.push({brand:'amd',model:`threadripper-${m[1]?'pro-':''}${m[2]}`})
 return [...new Map(tokens.map(t=>[`${t.brand}:${t.model}`,t])).values()]
}
// A structured GPU field may have only a model label, not a product title.
// Strict whole-field grammar keeps unknown variants out. Explicit VRAM is separate.
function gpuLabel(n:string):{brand:'amd'|'nvidia'|'intel';model:string}|null{
 const s=n.replace(/^(?:(?:nvidia|amd|intel|geforce|radeon|지포스|라데온)\s+)+/,'').trim()
 const r=s.match(/^(rtx|gtx)\s*(\d{3,4})\s*(ti\s*super|ti|super|d\s*v2|d)?$/)
 if(r)return {brand:'nvidia',model:`${r[1]}-${r[2]}${r[3]?'-'+r[3].replace(/\s+/g,'').replace(/^tisuper$/,'ti-super').replace(/^dv2$/,'d-v2'):''}`}
 const a=s.match(/^rx\s*(\d{3,4})\s*(2048sp|xtx|xt|gre)?$/)
 if(a&&(!a[2]||a[2]!=='2048sp'||a[1]==='580'))return {brand:'amd',model:`rx-${a[1]}${a[2]?'-'+a[2]:''}`}
 const legacy=s.match(/^(gt|g)\s*(\d{3,4})$/);if(legacy)return {brand:'nvidia',model:`${legacy[1]}-${legacy[2]}`}
 const w=s.match(/^w\s*(\d{4})$/);if(w)return {brand:'amd',model:`w-${w[1]}`}
 const i=n.match(/^(?:intel\s+)?arc\s*([ab])\s*(\d{3})$/);if(i)return {brand:'intel',model:`arc-${i[1]}${i[2]}`}
 return null
}
function gpuTitleTokens(n:string){
 const out:string[]=[]
 // Full suffix token, not "RTX 5070" within "RTX 5070 Ti". Unknown suffix attached to number won't match.
 for(const m of n.matchAll(/(?:^|[^a-z0-9])(?:rtx|gtx|rx)\s*\d{3,4}(?:\s*(?:ti\s*super|ti|super|d\s*v2|d|2048sp|xtx|xt|gre))?(?![a-z0-9-])/gi)){
  const r=gpuLabel(m[0].replace(/^[^a-z0-9]+/,''));if(r)out.push(`${r.brand}:${r.model}`)
 }
 for(const m of n.matchAll(/(?:^|[^a-z0-9])(?:w\s*\d{4}|arc\s*[ab]\s*\d{3}|gt\s*\d{3,4}|g\s*210)(?![a-z0-9-])/gi)){const r=gpuLabel(m[0].replace(/^[^a-z0-9]+/,''));if(r)out.push(`${r.brand}:${r.model}`)}
 return [...new Set(out)]
}
/** Scope of the consumer desktop recommendation engine; identity remains independent. */
export function benchmarkScopeExclusion(slot:BenchmarkSlot,part:EvidencePart):string|null{
 const n=text(part.name),raw=text(part.specs)
 if(slot==='cpu'){
  if(/(?:제온|\bxeon\b|\bepyc\b|에픽|threadripper|스레드리퍼|(?:core|코어)\s*x[\s-]*(?:series|시리즈)|\bi[79][\s-]+\d{4,5}xe?\b)/i.test(n)||/cpu\s*종류\s*[^\n]{0,25}(?:제온|xeon|epyc|스레드리퍼|threadripper)/.test(raw))return 'specialist-cpu'
  return null
 }
 const e=readRecommendationEvidence(slot,part).evidence
 const label=text(e.gpuModel.value),brand=text(e.chipsetBrand.value)
 if(/\b(?:egpu|ai\s*box|sli\s*hb|nvlink|sxm\d*|furiosaai)\b|브릿지|워보이|\bgpd\s*g1\b/.test(n+' '+label))return 'non-desktop-gpu'
 if(/\b(?:laptop|mobile|notebook)\b|노트북|모바일|\brx\s*\d{4}m\b/.test(n+' '+label))return 'non-desktop-gpu'
 if(brand==='intel'||/\barc\s*[ab]\s*\d{3}\b/.test(n+' '+label))return 'intel-gpu-out-of-scope'
 if(/\b(?:quadro|tesla|rtx\s+pro|radeon\s+(?:ai\s+)?pro|rtx\s+a\d{3,4}|rtx\s+(?:2000|4000|4500|5000|6000)(?:\s+ada)?|w\s*\d{4}|r9700|max[\s-]*q)\b|쿼드로|테슬라|워크스테이션|라데온\s+(?:ai\s+)?pro/.test(n+' '+label)||/^(?:a\d{1,3}|t\d{3,4}|p\d{3,4})$/.test(label)||/제품\s*시리즈\s*(?:테슬라|쿼드로)/.test(raw)||/\bnvidia\s+(?:a\d{1,3}|t\d{3,4})\b/.test(n))return 'specialist-gpu'
 return null
}
function uniqueMatches(s:string,re:RegExp):string[]{return [...new Set([...s.matchAll(re)].map(m=>m[1].toLowerCase()))]}
/** Legacy GT variants need positive evidence; same model and VRAM alone are not enough. */
function legacyVariant(model:string,name:string,raw:string):string|null{
 const types=uniqueMatches(raw,/메모리\s*종류\s*[:：]?\s*(gddr[345]|ddr[2345])(?![a-z0-9])/gi)
 if(types.length!==1)return null
 const t=types[0],title=uniqueMatches(name,/(?:^|\s)(d[345])(?=\s|$)/gi)
 if(title.length>1||title.some(x=>x[1]!==t.slice(-1)))return null
 if(model==='gt-1030')return ['ddr4','gddr5'].includes(t)?t:null
 const cores=uniqueMatches(raw,/쿠다\s*프로세서\s*[:：]?\s*(\d+)\s*개/gi),bus=uniqueMatches(raw,/메모리\s*버스\s*[:：]?\s*(\d+)\s*[- ]?bit/gi)
 if(cores.length!==1||bus.length!==1||Number(cores[0])<=0||Number(bus[0])<=0)return null
 if(model==='gt-730'&&!((cores[0]==='96'&&bus[0]==='128')||(cores[0]==='384'&&bus[0]==='64')))return null
 return `${t}:c${cores[0]}:b${bus[0]}`
}
// Known materially different memory variants. Require explicit raw memory type;
// title abbreviations cross-check it but are not a substitute for missing specs.
function modernMemoryVariant(model:string,name:string,raw:string):string|null{
 const types=uniqueMatches(raw,/메모리\s*종류\s*[:：]?\s*(gddr[56]x?)(?![a-z0-9])/gi)
 if(types.length!==1)return null
 const t=types[0],title=uniqueMatches(name,/(?:^|[^a-z0-9])(gddr[56]x?|d[56]x?)(?=\s|$|[()])/gi).map(x=>x.startsWith('gddr')?x:'gddr'+x.slice(1))
 if(title.some(x=>x!==t))return null
 return (model==='gtx-1650'?['gddr5','gddr6']:['gddr6','gddr6x']).includes(t)?t:null
}
export function identifyBenchmarkModel(slot:BenchmarkSlot,part:EvidencePart):IdentityResult{
 const name=text(part.name)
 if(unsupported.test(name))return {ok:false,reason:'mobile-or-sample'}
 const e=readRecommendationEvidence(slot,part).evidence
 if(slot==='cpu'){
  const matches=cpuTokens(name)
  if(matches.length!==1)return {ok:false,reason:matches.length?'model-conflict':'model-missing-or-unsupported'}
  const {brand,model}=matches[0]
  if(text(e.cpuBrand.value)!==brand)return {ok:false,reason:'brand-missing-or-conflict'}
  return {ok:true,identity:{slot,brand,model,key:`cpu:${brand}:${model}`}}
 }
 const label=text(e.gpuModel.value)
 if(unsupported.test(label))return {ok:false,reason:'mobile-or-sample'}
 const title=gpuTitleTokens(name)
 const m=gpuLabel(label)
 if(!m)return {ok:false,reason:'model-missing-or-unsupported'}
 if(text(e.chipsetBrand.value)!==m.brand)return {ok:false,reason:'brand-missing-or-conflict'}
 if(title.some(t=>t!==`${m.brand}:${m.model}`)||(!title.length&&/\b(?:rtx|gtx|rx|arc|gt)\s*[ab]?\d/i.test(name)))return {ok:false,reason:'model-conflict'}
 const v=e.vramGb.value
 const titleV=[...name.matchAll(/(?:^|[^a-z0-9])([1-9]\d{0,2})\s*gb\b/gi)].map(x=>Number(x[1]))
 if(typeof v!=='number'||!Number.isInteger(v)||v<=0||v>256||titleV.some(x=>x!==v))return {ok:false,reason:'vram-missing-or-conflict'}
 const legacy=/^(?:gt|g)-/.test(m.model)
 const modern=['gtx-1650','rtx-3060-ti'].includes(m.model)
 const variant=legacy?legacyVariant(m.model,name,text(part.specs)):modern?modernMemoryVariant(m.model,name,text(part.specs)):null
 if(modern&&v!==(m.model==='gtx-1650'?4:8))return {ok:false,reason:'vram-missing-or-conflict'}
 if((legacy||modern)&&!variant)return {ok:false,reason:'variant-missing-or-conflict'}
 return {ok:true,identity:{slot,brand:m.brand,model:m.model,vramGb:v,key:`vga:${m.brand}:${m.model}:${v}gb${variant?':'+variant:''}`}}
}
/** Canonical dataset keys must also obey the model grammar; no arbitrary fuzzy aliases. */
export function validBenchmarkModelKey(key:unknown,slot:BenchmarkSlot):key is string{
 if(typeof key!=='string')return false
 if(slot==='cpu')return /^cpu:(?:amd:ryzen-[3579]-\d{4}(?:x3d|xt|gt|ge|x|g|f|t|pro)?|amd:threadripper-(?:pro-)?\d{4}(?:wx|x)|amd:ryzen-[3579]-pro-\d{4}(?:ge|g|x|f)?|amd:athlon-\d{3,4}(?:ge|g)|amd:phenom-ii-x[246]-\d{3,4}t?|amd:fx-\d{4}|intel:celeron-g\d{3,4}|intel:pentium-(?:gold-)?[ge]\d{3,4}|intel:processor-\d{3}t?|intel:core-2-(?:duo|quad)-[eq]\d{4}|intel:core-i-[3579]-\d{3,5}(?:ks|kf|k|f|t|s)?|intel:core-ultra-[3579]-\d{3}(?:kf|k|f|t)?(?:-plus)?)$/.test(key)
 const m=key.match(/^vga:(nvidia|amd|intel):([a-z0-9-]+):([1-9]\d{0,2})gb(?::(gddr[3456]x?|ddr[2345])(?::c([1-9]\d*):b([1-9]\d*))?)?$/)
 if(!m||Number(m[3])>256)return false
 const model=gpuLabel(m[2].replace(/-/g,' '));if(!model||model.brand!==m[1]||model.model!==m[2])return false
 if(model.model==='gtx-1650')return m[3]==='4'&&['gddr5','gddr6'].includes(m[4])&&!m[5]
 if(model.model==='rtx-3060-ti')return m[3]==='8'&&['gddr6','gddr6x'].includes(m[4])&&!m[5]
 if(m[4]&&!/^(?:gddr[345]|ddr[2345])$/.test(m[4]))return false
 if(model.model==='gt-1030')return !!m[4]&&['ddr4','gddr5'].includes(m[4])&&!m[5]
 if(model.model==='gt-730')return !!m[4]&&((m[5]==='96'&&m[6]==='128')||(m[5]==='384'&&m[6]==='64'))
 if(/^(?:gt|g)-/.test(model.model))return !!m[4]&&!!m[5]&&!!m[6]
 return !m[4]
}
