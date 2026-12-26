import { DAY, MINUTE } from './calendar'
import type { Quake } from './types'

export const USGS_FEED = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson'
export function catalogueUrl(id: string) {
  return 'https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&includedeleted=true&eventid=' + encodeURIComponent(id)
}

export interface RecordState {
  key: string
  aliases: string[]
  preferredId: string
  revision: number
  // A null event with a revision is a confirmed tombstone.
  event: Quake | null
  visible: boolean
  checkedAt?: number
}

export interface Quakes {
  generatedAt: number
  records: RecordState[]
  partial: boolean
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function short(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max
}

function timestamp(value: unknown, now: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0 && value <= now + 5 * MINUTE
}

function numberIn(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && value >= min && value <= max
}

function feature(row: unknown, now: number): RecordState | undefined {
  if (!object(row) || !object(row.properties) || !short(row.id, 64)) return
  const p = row.properties
  const ids = typeof p.ids === 'string' ? p.ids.split(',').filter(Boolean) : []
  const aliases = [...new Set([row.id, ...ids])].sort()
  if (aliases.length > 32 || !aliases.every(id => /^[A-Za-z0-9_-]{1,64}$/.test(id)) ||
      !timestamp(p.updated, now)) return
  const record: RecordState = {
    key: 'usgs:' + row.id, aliases, preferredId: row.id, revision: p.updated, event: null, visible: false,
  }
  if (p.status === 'deleted') return record
  if (p.type !== 'earthquake' || !short(p.place, 256) || !short(p.net, 32) ||
      !short(p.magType, 16) || !numberIn(p.mag, -5, 11) ||
      (p.status !== 'automatic' && p.status !== 'reviewed') ||
      !timestamp(p.time, now) || p.time > p.updated ||
      !object(row.geometry) || row.geometry.type !== 'Point' ||
      !Array.isArray(row.geometry.coordinates) || row.geometry.coordinates.length !== 3 ||
      !short(p.url, 512) || !p.url.startsWith('https://earthquake.usgs.gov/earthquakes/eventpage/')) return
  const [lon, lat, depth] = row.geometry.coordinates
  if (!numberIn(lon, -180, 180) || !numberIn(lat, -90, 90) || !numberIn(depth, -100, 1000)) return

  const magnitude = String(p.mag).replace('.', ',')
  record.event = {
    eventId: record.key, revision: p.updated, sourceId: 'usgs', category: 'earthquake', placeId: null,
    title: 'M ' + magnitude + ' · ' + p.place,
    summary: 'Magnitud ' + magnitude + ' (' + p.magType + ') a ' + String(depth).replace('.', ',') + ' km de profundidad.',
    geometry: { type: 'Point', coordinates: [lon, lat] },
    magnitude: p.mag, depthKm: depth, review: p.status, magType: p.magType, network: p.net,
    occurredAt: new Date(p.time).toISOString(), updatedAt: new Date(p.updated).toISOString(), url: p.url,
  }
  return record
}

export function inScope(event: Quake, now: number) {
  const age = now - Date.parse(event.occurredAt)
  return event.magnitude >= 4.5 && age >= 0 && age < DAY
}

function applyRevision(current: RecordState, next: RecordState) {
  if (next.revision <= current.revision) return
  if (next.event) {
    next.event.eventId = current.key
    if (current.event && current.event.magnitude !== next.event.magnitude) {
      next.event.previousMagnitude = current.event.magnitude
    }
  }
  current.revision = next.revision
  current.preferredId = next.preferredId
  current.event = next.event
}

/** Reconcile a complete day window. Missing entries leave the list without implying withdrawal. */
export function parseQuakes(input: unknown, now: number, previous?: Quakes): Quakes {
  if (!object(input) || input.type !== 'FeatureCollection' || !Array.isArray(input.features) ||
      input.features.length > 1000 || !object(input.metadata) || !timestamp(input.metadata.generated, now) ||
      (previous && input.metadata.generated < previous.generatedAt)) throw new Error('Invalid USGS feed')

  const records = (previous?.records ?? [])
    .filter(r => r.event ? Date.parse(r.event.occurredAt) > now - DAY : r.revision > now - 2 * DAY)
    .map(r => ({ ...r, visible: false }))
  const byAlias = new Map<string, RecordState>()
  for (const r of records) for (const id of r.aliases) byAlias.set(id, r)
  const rows = input.features.map(raw => feature(raw, now)).filter((r): r is RecordState => !!r)
  rows.sort((a, b) => a.revision - b.revision || a.key.localeCompare(b.key))
  let accepted = 0
  for (const row of rows) {
    const matches = new Set(row.aliases.map(id => byAlias.get(id)).filter((r): r is RecordState => !!r))
    if (matches.size > 1) continue
    const existing = [...matches][0]
    const record = existing ?? row
    if (existing) {
      const known = [...new Set([...record.aliases, ...row.aliases])].sort()
      if (known.length > 64) continue
      record.aliases = known
      applyRevision(record, row)
    } else records.push(record)
    for (const alias of record.aliases) byAlias.set(alias, record)
    record.visible = !!record.event && inScope(record.event, now)
    if (record.visible) delete record.checkedAt
    accepted++
  }
  if (input.features.length && !accepted) throw new Error('No valid USGS records')
  return {
    records, generatedAt: input.metadata.generated,
    partial: accepted < input.features.length || (typeof input.metadata.count === 'number' && input.metadata.count !== input.features.length),
  }
}

/** Limit catalogue work per poll and never turn a lookup error into a deletion. */
export async function checkMissing(
  snapshot: Quakes, now: number, lookup: (url: string) => Promise<string>,
) {
  const missing = snapshot.records.filter(r => !r.visible && r.event && inScope(r.event, now) &&
    (!r.checkedAt || r.checkedAt <= now - 5 * MINUTE))
  missing.sort((a, b) => (a.checkedAt ?? 0) - (b.checkedAt ?? 0))
  await Promise.all(missing.slice(0, 3).map(async record => {
    record.checkedAt = now
    try {
      const candidate = feature(JSON.parse(await lookup(catalogueUrl(record.preferredId))), now)
      if (!candidate || !candidate.aliases.some(alias => record.aliases.includes(alias))) return
      if (snapshot.records.some(other => other !== record &&
        other.aliases.some(alias => candidate.aliases.includes(alias)))) return
      const known = [...new Set([...record.aliases, ...candidate.aliases])].sort()
      if (known.length > 64) return
      record.aliases = known
      applyRevision(record, candidate)
    } catch { /* Recheck later. Absence, 404 and transport errors are inconclusive. */ }
  }))
}
