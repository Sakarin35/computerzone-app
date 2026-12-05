/** Load the repository's trusted TypeScript normalization source for Node CLI usage. */
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(path.join(process.cwd(),'package.json'))
export function loadCrawlerPipeline() {
  const ts = require('typescript')
  const cache = new Map()
  function compile(filename) {
    const absolute = path.resolve('lib',filename+'.ts')
    if (cache.has(absolute)) return cache.get(absolute).exports
    const code = fs.readFileSync(absolute,'utf8')
    const compiled = ts.transpileModule(code,{fileName:absolute,reportDiagnostics:true,compilerOptions:{
      module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,
    }})
    const errors=(compiled.diagnostics || []).filter(d=>d.category===ts.DiagnosticCategory.Error)
    if (errors.length) throw new Error(`TypeScript 변환 오류: ${filename}`)
    const mod={exports:{}}
    cache.set(absolute,mod)
    const localRequire=(id) => {
      if (!id.startsWith('./')) throw new Error(`외부 모듈을 포함한 파서 실행 차단: ${id}`)
      if (!/^[.\/a-z0-9-]+$/i.test(id) || id.includes('..')) throw new Error('파서 경로 오류')
      return compile(id.slice(2))
    }
    // Executes only TRUSTED source files from this local repository (not crawler data).
    new Function('require','module','exports',compiled.outputText)(localRequire,mod,mod.exports)
    return mod.exports
  }
  return compile('crawler-normalization-pipeline')
}
