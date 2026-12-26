// Emergency offline bundle for a Mac with JavaScriptCore and a cached TypeScript
// compiler. Compile only the application graph. Reject unresolved dependencies.
const files = new Set(JSON.parse(arguments[0]))
const modules = new Map()
function compile(name) {
  const path = [name, name + '.ts', name + '/index.ts'].find(p => files.has(p))
  if (!path) throw Error('Cannot resolve ' + name)
  if (modules.has(path)) return path
  modules.set(path, '')
  if (path.endsWith('.json')) {
    modules.set(path, 'module.exports=' + JSON.stringify(JSON.parse(read(path))))
    return path
  }
  const result = ts.transpileModule(read(path), {
    fileName: path, reportDiagnostics: true,
    compilerOptions: {esModuleInterop:true, target:ts.ScriptTarget.ES2020, module:ts.ModuleKind.CommonJS}
  })
  if (result.diagnostics.length) throw Error(path + ': ' + result.diagnostics[0].messageText)
  const code = result.outputText.replace(/require\("([^"]+)"\)/g, (_, ref) => {
    if (!ref.startsWith('.')) throw Error('External dependency: ' + ref)
    const bits = path.split('/').slice(0, -1)
    for (const bit of ref.split('/')) {
      if (bit === '..') bits.pop()
      else if (bit !== '.') bits.push(bit)
    }
    return 'require(' + JSON.stringify(compile(bits.join('/'))) + ')'
  })
  modules.set(path, code)
  return path
}
const entry = compile('apps/tv/src/main')
print('(function(){const __API_ORIGIN__="",modules=Object.create(null),cache=Object.create(null);')
for (const [name,js] of modules) print('modules[' + JSON.stringify(name) + ']=function(module,exports,require){\n' + js + '\n}')
print('function require(id){if(!cache[id]){const m=cache[id]={exports:{}};modules[id](m,m.exports,require)}return cache[id].exports}require("' + entry + '")})();')
