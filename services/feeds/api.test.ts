import { describe, expect, it } from 'vitest'
import { serve } from './api'
import { DAY, MINUTE } from './calendar'
import { csv, feed, quake, sampleTime as now } from './samples'
import { MemoryStore } from './storage'
import { sync } from './sync'
import type { QuakesResult } from './types'

const enabled = { usgs: true, ecb: true }
const events = '/v1/events?channel=quakes'
const rates = '/v1/series/eur-usd'
function get(store: MemoryStore, path: string, time = now, headers: HeadersInit = {}) {
  return serve(new Request('https://meridian.test' + path, { headers }), store, enabled, time)
}
function providers(rows: unknown[] = [quake('foo')], history = csv): typeof fetch {
  return async url => String(url).includes('usgs.gov') ? Response.json(feed(rows)) : new Response(history)
}

describe('Q06–11 · HTTP service', () => {
  it('coalesces overlapping refreshes, supports conditional requests, validates parameters', async () => {
    const store = new MemoryStore()
    let calls = 0
    const load: typeof fetch = async (url, init) => { calls++; return providers()(url, init) }
    await Promise.all([sync(store, enabled, now, load), sync(store, enabled, now, load)])
    expect(calls).toBe(2)
    const result = await get(store, events)
    expect(result.status).toBe(200)
    expect(result.headers.get('Access-Control-Allow-Origin')).toBe('*')
    const tag = result.headers.get('ETag')!
    expect((await get(store, events, now, { 'If-None-Match': tag })).status).toBe(304)
    expect((await get(store, events, now + 5 * MINUTE, { 'If-None-Match': tag })).status).toBe(200)
    expect((await get(store, '/v1/events/usgs%3Afoo')).status).toBe(200)
    expect((await get(store, '/v1/events/usgs:unknown')).status).toBe(404)
    expect((await get(store, rates + '?days=8')).status).toBe(400)
    expect((await get(store, rates + '?days=7&days=30')).status).toBe(400)
    expect((await get(store, '/v1/events?channel=demo')).status).toBe(400)
    expect((await get(store, '/v1/series/demo:eur-jpy')).status).toBe(404)
    expect(calls).toBe(2)
  })

  it('pages a stable list and trims the rolling window even when a refresh fails', async () => {
    const store = new MemoryStore()
    const rows = Array.from({ length: 205 }, (_, i) => quake('row' + i))
    await sync(store, enabled, now, providers(rows))
    const first = await (await get(store, events)).json() as QuakesResult
    expect(first.events).toHaveLength(200)
    const page = await get(store, events + '&cursor=' + first.nextCursor)
    const second = await page.json() as QuakesResult
    expect(second.events).toHaveLength(5)
    expect(new Set([...first.events, ...second.events].map(e => e.eventId)).size).toBe(205)
    expect(await (await get(store, events, now + DAY)).json()).toMatchObject({
      source: { status: 'stale' }, events: [],
    })
  })

  it('distinguishes empty, invalid and partial batches, keeps the two channels independent', async () => {
    const store = new MemoryStore()
    await sync(store, enabled, now, providers([null]))
    expect((await get(store, events)).status).toBe(503)
    expect(await (await get(store, rates)).json()).toMatchObject({ source: { status: 'ok' } })
    await sync(store, enabled, now + 2 * MINUTE, providers([]))
    expect(await (await get(store, events)).json()).toMatchObject({ source: { status: 'ok' }, events: [] })
    await sync(store, enabled, now + 3 * MINUTE, providers([null, quake('a')]))
    expect(await (await get(store, events)).json()).toMatchObject({ source: { status: 'partial' } })
    const before = await store.get('usgs')
    await sync(store, enabled, now + 4 * MINUTE, async () => new Response('{'))
    expect(await (await get(store, events)).json()).toMatchObject({ source: { status: 'stale', error: 'invalid' } })
    expect((await store.get('usgs'))?.fetchedAt).toBe(before?.fetchedAt)
  })

  it('respects Retry-After, retains the last valid data and immediately disables unlicensed sources', async () => {
    const store = new MemoryStore()
    await sync(store, enabled, now, providers())
    await sync(store, enabled, now + MINUTE, async () =>
      new Response('', { status: 429, headers: { 'Retry-After': '3600' } }))
    const before = await store.get('usgs')
    expect(before?.nextAt).toBe(now + 61 * MINUTE)
    expect(before?.fetchedAt).toBe(now)
    await sync(store, enabled, now + 10 * MINUTE, providers([]))
    expect(await (await get(store, events)).json()).toMatchObject({ source: { status: 'offline' } })
    const disabled = { ...enabled, usgs: false }
    const blocked = await serve(new Request('https://meridian.test' + events), store, disabled, now)
    expect(blocked.status).toBe(503)
    expect(await blocked.json()).toMatchObject({ source: { status: 'disabled', fetchedAt: null } })
    await sync(store, disabled, now + 10 * MINUTE, providers())
    expect(await store.get('usgs')).toBeUndefined()
    expect(await (await get(store, rates)).json()).toMatchObject({ source: { status: 'ok' } })
  })

  it('returns 410 only for a confirmed tombstone', async () => {
    const store = new MemoryStore()
    await sync(store, enabled, now, providers())
    const deletion = { id: 'foo', properties: { status: 'deleted', updated: now } }
    await sync(store, enabled, now + MINUTE, providers([deletion]))
    expect((await get(store, '/v1/events/usgs:foo')).status).toBe(410)
    expect(await (await get(store, events)).json()).toMatchObject({ withdrawn: ['usgs:foo'], events: [] })
    await sync(store, enabled, now + 2 * MINUTE, providers())
    expect((await get(store, '/v1/events/usgs:foo')).status).toBe(410)
  })
})
