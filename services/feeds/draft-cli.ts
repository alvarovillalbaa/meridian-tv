import { spawnSync } from 'node:child_process'
import { isAbsolute } from 'node:path'
import { prepareDrafts } from './drafting'

async function run() {
  const program = process.env.MERIDIAN_RANKER
  if (!program || !isAbsolute(program)) {
    throw new Error('Configura MERIDIAN_RANKER con la ruta absoluta del ejecutable local.')
  }
  let input = ''
  process.stdin.setEncoding('utf8')
  for await (const chunk of process.stdin) {
    input += chunk
    if (input.length > 64_000) throw new Error('La instantánea supera los 64 000 caracteres.')
  }
  const data = JSON.parse(input)
  if (data?.schemaVersion !== 1 || !Array.isArray(data.sources) || data.sources.length > 24) {
    throw new Error('Se requiere una instantánea de importación de versión 1 con hasta 24 fuentes.')
  }
  const { candidates, rejected } = prepareDrafts(input, Date.now(), fragments => {
    const result = spawnSync(program, [], {
      input: fragments, encoding: 'utf8', shell: false,
      env: { PATH: '/usr/bin:/bin', LANG: 'C' },
      maxBuffer: 4096, timeout: 5000, killSignal: 'SIGKILL',
    })
    if (result.error || result.status !== 0) throw new Error('ranker')
    return result.stdout
  })
  for (const r of rejected) console.error('P09', r.eventId, r.revision, r.reason)
  if (rejected.length) process.exitCode = 1
  console.log(JSON.stringify({ schemaVersion: 1, candidates }, null, 2))
}

run().catch((error: unknown) => {
  // JSON syntax errors can contain private excerpts of the operator's snapshot.
  console.error(error instanceof SyntaxError ? 'La instantánea no contiene JSON válido.' :
    error instanceof Error ? error.message : 'Error al preparar las propuestas.')
  process.exitCode = 1
})
