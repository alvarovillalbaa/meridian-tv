import { defineConfig } from 'vite'
import { readFileSync, writeFileSync } from 'node:fs'

// Installed applications load from file:. A single classic script also keeps the
// demo catalog usable when local fetch and cross-origin modules are unavailable.
export default defineConfig(({command}) => {
  const api = process.env.MERIDIAN_API || (command === 'serve' ? 'http://127.0.0.1:8787' : '')
  if (api && !/^https:\/\/[^/]+$|^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(api)) {
    throw Error('MERIDIAN_API must be an HTTPS origin or localhost without a trailing slash')
  }
  return {
    root: 'apps/tv',
    define: { __API_ORIGIN__: JSON.stringify(api) },
    build: {
      target: 'chrome87', outDir: '../../dist/webos', emptyOutDir: true,
      lib: {entry: 'src/main.ts', name: 'Meridian', formats: ['iife'], fileName: () => 'app.js'}
    },
    plugins: [{
      name: 'webos-shell', apply: 'build',
      closeBundle() {
        const html = readFileSync('apps/tv/index.html','utf8')
        writeFileSync('dist/webos/index.html',html.replace('type="module" src="./src/main.ts"', 'defer src="./app.js"'))
      }
    }]
  }
})
