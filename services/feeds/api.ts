import { publish, type PublicationConfig } from './publication'
import { windowOf } from './ecb'
import type { Store } from './storage'
import { describe, ids, type Channels } from './sync'
import type { Instrument, QuakesResult } from './types'
import { inScope } from './usgs'

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'If-None-Match',
  'Access-Control-Expose-Headers': 'ETag, Retry-After',
  'Cache-Control': 'no-cache',
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
}

async function reply(request: Request, body: object, status = 200, retry?: number) {
  const serialized = JSON.stringify({ schemaVersion: 1, ...body })
  const output = new Headers(headers)
  if (status === 200) {
    const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(serialized))
    const etag = '"' + Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, '0')).join('') + '"'
    output.set('ETag', etag)
    if (request.headers.get('If-None-Match') === etag) return new Response(null, { status: 304, headers: output })
  }
  if (retry) output.set('Retry-After', String(retry))
  return new Response(serialized, { status, headers: output })
}

export async function serve(request: Request, store: Store, enabled: Channels, now = Date.now(), publications: PublicationConfig = {}): Promise<Response> {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  if (request.method !== 'GET') return reply(request, { error: 'method' }, 405)
  const { pathname, searchParams } = new URL(request.url)
  const valid = (...keys: string[]) => [...searchParams.keys()].every(k => keys.includes(k) && searchParams.getAll(k).length === 1)
  const bad = () => reply(request, { error: 'invalid-parameters' }, 400)
  const missing = () => reply(request, { error: 'not-found' }, 404)
  if (pathname === '/v1/extensions') {
    if (!valid()) return bad()
    return new Response(JSON.stringify(publish(publications, now)), {
      headers: { ...headers, 'Cache-Control': 'no-store' },
    })
  }
  if (pathname === '/v1/sources') {
    if (!valid()) return bad()
    const sources = await Promise.all(ids.map(async id => {
      const cache = enabled[id] ? await store.get(id).catch(() => undefined) : undefined
      return describe(id, enabled[id], cache, now)
    }))
    return reply(request, { sources })
  }
  const list = pathname === '/v1/events'
  const detail = pathname.match(/^\/v1\/events\/usgs(?::|%3[aA])([a-zA-Z0-9_-]{1,64})$/)
  const series = pathname === '/v1/series/eur-usd'
  if (!(list || detail || series)) return missing()
  const days = searchParams.get('days') ?? '30'
  if (series && (!valid('days') || !['7', '30', '90'].includes(days))) return bad()
  if (list && (!valid('channel', 'cursor') || searchParams.get('channel') !== 'quakes')) return bad()
  if (detail && !valid()) return bad()
  const id = series ? 'ecb' : 'usgs'
  const cache = enabled[id] ? await store.get(id).catch(() => undefined) : undefined
  const source = describe(id, enabled[id], cache, now)
  if (!cache?.fetchedAt) {
    const retry = Math.max(1, Math.ceil(((cache?.nextAt ?? now + 60_000) - now) / 1000))
    return reply(request, { source, error: source.status }, 503, enabled[id] ? retry : undefined)
  }
  if (series) {
    const instrument: Instrument = {
      instrumentId: 'eur-usd', sourceId: 'ecb', kind: 'fx', name: 'EUR / USD', unit: 'USD/EUR',
      observations: windowOf(cache.observations ?? [], Number(days)),
    }
    return reply(request, { source, instrument })
  }
  const records = cache.quakes?.records ?? []
  if (detail) {
    const record = records.find(r => r.aliases.includes(detail[1]))
    if (!record) return missing()
    if (!record.event) return reply(request, { source, error: 'withdrawn', revision: record.revision }, 410)
    if (!record.visible || !inScope(record.event, now)) return missing()
    return reply(request, { source, event: record.event })
  }
  const events = records.flatMap(r => r.visible && r.event && inScope(r.event, now) ? [r.event] : [])
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt) || a.eventId.localeCompare(b.eventId))
  const cursor = searchParams.get('cursor')
  let start = 0
  if (cursor !== null) {
    if (!/^\d{13}-\d{1,4}$/.test(cursor)) return bad()
    const [snapshot, index] = cursor.split('-').map(Number)
    if (snapshot !== cache.fetchedAt) return reply(request, { source, error: 'restart' }, 409)
    if (index >= events.length || index % 200 !== 0) return bad()
    start = index
  }
  const result: QuakesResult = { schemaVersion: 1, source, events: events.slice(start, start + 200) }
  if (start === 0) result.withdrawn = records.filter(r => !r.event).map(r => r.key)
  if (start + 200 < events.length) result.nextCursor = String(cache.fetchedAt) + '-' + (start + 200)
  return reply(request, result)
}
