import { MINUTE, ecbSchedule } from './calendar'
import { ecbUrl, parseSeries } from './ecb'
import type { Store } from './storage'
import type { Channel, Observation, Source } from './types'
import { checkMissing, parseQuakes, USGS_FEED, type Quakes } from './usgs'

export type Channels = Record<Channel, boolean>
export const ids: Channel[] = ['usgs', 'ecb']

export interface Cache {
  fetchedAt?: number
  expiresAt?: number
  nextAt: number
  failures?: number
  error?: Source['error']
  partial?: boolean
  quakes?: Quakes
  observations?: Observation[]
}

const descriptions = {
  usgs: { name: 'USGS', url: USGS_FEED, coverage: 'Sismos · magnitud 4,5 o superior · últimas 24 h' },
  ecb: {
    name: 'Banco Central Europeo',
    url: 'https://data.ecb.europa.eu/data/datasets/EXR/EXR.D.USD.EUR.SP00.A',
    coverage: 'Referencia diaria BCE · USD por EUR · hasta 90 días',
  },
}

export function describe(id: Channel, enabled: boolean, cache: Cache | undefined, now: number): Source {
  const snapshot = enabled ? cache : undefined
  const iso = (ms?: number) => ms ? new Date(ms).toISOString() : null
  let status: Source['status'] = 'ok'
  if (!enabled) status = 'disabled'
  else if (!snapshot?.fetchedAt) status = 'unavailable'
  else if (snapshot.error === 'transport') status = 'offline'
  else if (snapshot.error) status = 'stale'
  else if (now >= (snapshot.expiresAt ?? 0)) status = id === 'ecb' ? 'pending' : 'stale'
  else if (snapshot.partial) status = 'partial'
  return {
    ...descriptions[id], sourceId: id, status, fetchedAt: iso(snapshot?.fetchedAt),
    expiresAt: iso(snapshot?.expiresAt), generatedAt: iso(snapshot?.quakes?.generatedAt),
    ...(snapshot?.error ? { error: snapshot.error, retryAt: new Date(snapshot.nextAt).toISOString() } : {}),
  }
}

class TransportError extends Error {
  constructor(public readonly retryAt = 0) { super('Provider unavailable') }
}

async function download(url: string, now: number, request: typeof fetch) {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 8_000)
  try {
    let response: Response
    try { response = await request(url, { signal: ctl.signal, redirect: 'error' }) }
    catch { throw new TransportError() }
    if (!response.ok) {
      const after = response.headers.get('Retry-After') || ''
      const retryAt = /^\d{1,8}$/.test(after) ? now + Number(after) * 1000 : Date.parse(after)
      throw new TransportError(Number.isFinite(retryAt) ? retryAt : 0)
    }
    const reader = response.body?.getReader()
    if (!reader) throw new Error('Empty payload')
    const decoder = new TextDecoder()
    let bytes = 0, text = ''
    while (true) {
      const chunk = await reader.read().catch(() => { throw new TransportError() })
      if (chunk.done) break
      bytes += chunk.value.length
      if (bytes > 1_500_000) {
        await reader.cancel()
        throw new Error('Provider payload too large')
      }
      text += decoder.decode(chunk.value, { stream: true })
    }
    return text + decoder.decode()
  } finally { clearTimeout(timer) }
}

async function collect(id: Channel, now: number, prior: Cache | undefined, request: typeof fetch): Promise<Cache> {
  const load = (url: string) => download(url, now, request)
  if (id === 'usgs') {
    const body = await load(USGS_FEED)
    const quakes = parseQuakes(JSON.parse(body), now, prior?.quakes)
    await checkMissing(quakes, now, load)
    return {
      quakes, partial: quakes.partial, fetchedAt: now, nextAt: now + MINUTE,
      expiresAt: Math.min(now, quakes.generatedAt) + 5 * MINUTE,
    }
  }
  const parsed = parseSeries(await load(ecbUrl(now)), now)
  const lastDay = parsed.observations[parsed.observations.length - 1]?.observedOn
  const { nextAt, expiresAt } = ecbSchedule(now, lastDay)
  return { ...parsed, fetchedAt: now, expiresAt, nextAt }
}

async function refresh(store: Store, id: Channel, now: number, request: typeof fetch) {
  const owner = crypto.randomUUID()
  if (!(await store.claim(id, now, owner))) return
  const prior = await store.get(id)
  let result: Cache
  try {
    result = await collect(id, now, prior, request)
    if (JSON.stringify(result).length > 1_200_000) throw new Error('Oversized cache')
  } catch (error) {
    const failures = (prior?.failures ?? 0) + 1
    const delay = Math.min(15, (2 ** Math.min(failures - 1, 4)) * (1 + Math.random() / 4)) * MINUTE
    const retryAt = error instanceof TransportError ? error.retryAt : 0
    result = {
      ...prior, failures, nextAt: Math.max(now + Math.round(delay), retryAt),
      error: error instanceof TransportError ? 'transport' : 'invalid',
    }
  }
  await store.save(id, owner, result)
}

/** Called by cron or the local scheduler, never by a TV request. */
export async function sync(store: Store, enabled: Channels, now = Date.now(), request: typeof fetch = fetch) {
  await Promise.all(ids.map(id => enabled[id] ? refresh(store, id, now, request) : store.purge(id)))
}
