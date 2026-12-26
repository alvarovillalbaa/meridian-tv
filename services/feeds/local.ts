import { createServer } from 'node:http'
import { serve } from './api'
import { openCache } from './sqlite'
import { sync } from './sync'

const port = Number(process.env.PORT ?? '8787')
const store = openCache(process.env.MERIDIAN_DB ?? ':memory:')
const enabled = { usgs: process.env.ENABLE_USGS !== 'false', ecb: process.env.ENABLE_ECB !== 'false' }
const publications = { MERIDIAN_IMPORT: process.env.MERIDIAN_IMPORT, ENABLE_ASSISTED: process.env.ENABLE_ASSISTED }
const refresh = () => sync(store, enabled).catch(() => console.error('Error de actualización del servicio'))
const server = createServer(async (req, res) => {
  try {
    const headers = new Headers()
    if (req.headers['if-none-match']) headers.set('If-None-Match', req.headers['if-none-match'])
    const request = new Request('http://127.0.0.1:' + port + (req.url || '/'), { method: req.method, headers })
    const response = await serve(request, store, enabled, Date.now(), publications)
    res.writeHead(response.status, Object.fromEntries(response.headers.entries()))
    res.end(await response.text())
  } catch {
    res.writeHead(400).end()
  }
})
await refresh()
server.listen(port, '127.0.0.1', () => {
  console.log('Meridian TV · http://127.0.0.1:' + port + '/v1/sources')
  setInterval(refresh, 15_000).unref()
})
