import { places } from '../../packages/atlas/catalog'
import { selectDraft } from './assisted'
import { isoDay } from './calendar'
import { topics, type ExtensionSource, type Extensions, type Market, type Position, type Topic, type TopicEvent } from './extensions'
import type { Observation } from './types'

export interface PublicationConfig {
  MERIDIAN_IMPORT?: string
  ENABLE_ASSISTED?: string
}

type Row = Record<string, unknown>
type Permit = {
  sourceId: string
  name: string
  channel: Topic | 'market'
  origin: string
  expiresAt: string
  grants: Row
}

function object(value: unknown): value is Row {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
function text(value: unknown, limit: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= limit &&
    !/[\x00-\x1f\x7f]/.test(value)
}
function key(value: unknown): value is string {
  return text(value, 48) && /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(value)
}
function day(value: unknown): value is string {
  return text(value, 10) && /^\d{4}-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) && isoDay(Date.parse(value)) === value
}
function instant(value: unknown): value is string {
  return text(value, 24) && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(value) &&
    day(value.slice(0, 10)) && Number.isFinite(Date.parse(value))
}
function origin(value: unknown) {
  if (!text(value, 400) || /[\s\\]/.test(value)) return
  const host = /^https:\/\/([a-z0-9.-]+)\//i.exec(value)?.[1]
  return host?.toLowerCase()
}
function place(value: unknown): value is string | null {
  return value === null || places.some(p => p.placeId === value)
}
function validPoint(value: unknown): value is [number, number] {
  return Array.isArray(value) && value.length === 2 && value.every(Number.isFinite) &&
    Math.abs(value[0]) <= 180 && Math.abs(value[1]) <= 90
}
function position(value: unknown): value is Position {
  return object(value) && instant(value.at) && validPoint(value.coordinates)
}
function observation(value: unknown): value is Observation {
  return object(value) && day(value.observedOn) && text(value.value, 28) &&
    /^\d{1,15}(?:\.\d{1,12})?$/.test(value.value) && Number(value.value) > 0
}

const statuses = {
  climate: ['Observación', 'Pronóstico', 'Cierre aproximado'],
  space: ['Prevista', 'Aplazada', 'Cancelada', 'Confirmada'],
  science: ['Estudio publicado', 'Comunicado sin estudio publicado'],
  geopolitics: ['Declaración', 'Declaración disputada', 'Acuerdo', 'En vigor'],
  economy: ['Anunciada', 'En vigor', 'Rectificación'],
}

function attribution(row: Row, permit: Permit, now: number) {
  if (!text(row.url, 400) || origin(row.url) !== permit.origin || !instant(row.expiresAt) ||
      Date.parse(row.expiresAt) <= now) return
  const expiresAt = Date.parse(row.expiresAt) < Date.parse(permit.expiresAt) ? row.expiresAt : permit.expiresAt
  const { sourceId, name, grants } = permit
  return {
    sourceId, issuer: name, url: row.url, expiresAt,
    alerts: grants.alerts === true, voice: grants.voice === true, stories: grants.stories === true,
  }
}

function topicEvent(row: Row, permit: Permit, now: number, assisted: boolean): TopicEvent | undefined {
  const author = attribution(row, permit, now)
  const category = permit.channel
  if (!author || category === 'market' || !key(row.id) || !text(row.title, 150) || !text(row.summary, 800) ||
      !text(row.status, 64) || !statuses[category].includes(row.status) || !place(row.placeId) ||
      typeof row.revision !== 'number' || !Number.isSafeInteger(row.revision) || row.revision < 1 ||
      !instant(row.updatedAt) || Date.parse(row.updatedAt) > now ||
      (category === 'geopolitics' && row.reviewed !== true)) return
  const event: TopicEvent = {
    ...author, eventId: 'topic:' + permit.sourceId + ':' + row.id, revision: row.revision,
    title: row.title, summary: row.summary, category, status: row.status, updatedAt: row.updatedAt,
    placeId: row.placeId, geometry: null,
  }
  if (instant(row.occurredAt) && Date.parse(row.occurredAt) <= now && row.scheduledAt === undefined) {
    if (row.status === 'Prevista' || row.status === 'Pronóstico') return
    event.occurredAt = row.occurredAt
  } else if (instant(row.scheduledAt) && row.occurredAt === undefined &&
             (row.status === 'Prevista' || row.status === 'Pronóstico')) {
    event.scheduledAt = row.scheduledAt
  } else return
  if (row.positions !== undefined) {
    if (!Array.isArray(row.positions) || !row.positions.length || row.positions.length > 30 ||
        !row.positions.every(position)) return
    const points = row.positions.map(({ at, coordinates }) => ({ at, coordinates }))
      .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    if (points.some((p, i) => (i > 0 && Date.parse(points[i - 1].at) === Date.parse(p.at)) ||
      (row.status !== 'Pronóstico' && Date.parse(p.at) > now))) return
    event.positions = points
    event.geometry = { type: 'Point', coordinates: points[points.length - 1].coordinates }
  }
  if (row.effectiveOn !== undefined) {
    if (!day(row.effectiveOn) || (row.status === 'En vigor' && row.effectiveOn > isoDay(now))) return
    event.effectiveOn = row.effectiveOn
  }
  if (row.referencePeriod !== undefined) {
    if (!text(row.referencePeriod, 80)) return
    event.referencePeriod = row.referencePeriod
  }
  if (row.status === 'Estudio publicado') {
    if (!text(row.studyUrl, 400) || !origin(row.studyUrl) ||
        (origin(row.studyUrl) !== permit.origin && origin(row.studyUrl) !== 'doi.org')) return
    event.studyUrl = row.studyUrl
  }
  if (assisted && permit.grants.assisted === true && row.draft !== undefined) {
    const selection = selectDraft(event, row.draft, row.reviewed === true,
      row.unresolved !== false || row.status === 'Declaración disputada')
    if (selection.claims) event.assisted = selection.claims
    else console.warn('P09', event.eventId, event.revision, selection.rejected)
  }
  return event
}

function market(row: Row, permit: Permit, now: number): Market | undefined {
  const author = attribution(row, permit, now)
  if (!author || !key(row.id) || !key(row.venue) || !text(row.name, 96) || !text(row.symbol, 20) ||
      (row.kind !== 'equity' && row.kind !== 'index') || !text(row.unit, 8) ||
      (row.kind === 'index' ? row.unit !== 'pts' : !/^[A-Z]{3}$/.test(row.unit)) ||
      !text(row.timezone, 64) || !text(row.calendar, 80) ||
      !instant(row.observedAt) || Date.parse(row.observedAt) > now ||
      (row.session !== 'open' && row.session !== 'closed' && row.session !== 'suspended' && row.session !== 'unknown') ||
      (row.priceType !== 'close' && row.priceType !== 'realtime' && row.priceType !== 'delayed') ||
      typeof row.delayMinutes !== 'number' || !Number.isInteger(row.delayMinutes) || row.delayMinutes > 1440 ||
      (row.priceType === 'delayed' ? row.delayMinutes < 1 : row.delayMinutes !== 0) ||
      !Array.isArray(row.observations) || row.observations.length > 90 || !row.observations.every(observation)) return
  let marketDay: string
  try {
    const formatter = new Intl.DateTimeFormat('sv-SE', {
      timeZone: row.timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    })
    const date = Object.fromEntries(formatter.formatToParts(Date.parse(row.observedAt)).map(p => [p.type, p.value]))
    marketDay = [date.year, date.month, date.day].join('-')
  } catch { return }
  const observations = row.observations.map(({ observedOn, value }) => ({ observedOn, value }))
    .sort((a, b) => a.observedOn.localeCompare(b.observedOn))
  if (observations.some((o, i) => o.observedOn > marketDay || (i > 0 && observations[i - 1].observedOn === o.observedOn))) return
  const comparable = row.comparable === true && permit.grants.variation === true
  const charts = permit.grants.charts === true && comparable
  return {
    ...author, instrumentId: ['market', permit.sourceId, row.venue, row.id].join(':'),
    venue: row.venue, symbol: row.symbol, name: row.name, unit: row.unit, kind: row.kind,
    calendar: row.calendar, timezone: row.timezone, session: row.calendar === 'unknown' ? 'unknown' : row.session,
    priceType: row.priceType, delayMinutes: row.delayMinutes, observedAt: row.observedAt,
    charts, comparable, observations: charts ? observations : observations.slice(comparable ? -2 : -1),
  }
}

/** Only an operator may provide a snapshot. Re-evaluate the grant and expiry on every request.
 * No provider data, private contract details or draft text is cached between requests. */
export function publish(config: PublicationConfig, now: number): Extensions {
  return readSnapshot(config, now)
}

/** A local operator can request ranking only for approved facts. Check eligibility on
 * the exact winning object, so a newer or withdrawn revision cannot leak to the ranker. */
export function eligibleForRanking(input: string, now: number): TopicEvent[] {
  const eligible = new Set<TopicEvent>()
  const snapshot = readSnapshot({ MERIDIAN_IMPORT: input }, now, eligible)
  return snapshot.events.filter(event => eligible.has(event))
}

function readSnapshot(config: PublicationConfig, now: number, eligible?: Set<TopicEvent>): Extensions {
  const result: Extensions = { schemaVersion: 1, events: [], instruments: [], sources: [] }
  const input = config.MERIDIAN_IMPORT
  if (!input || input.length > 64_000) return result
  let payload: unknown
  try { payload = JSON.parse(input) } catch { return result }
  if (!object(payload) || payload.schemaVersion !== 1 || !Array.isArray(payload.sources) || payload.sources.length > 24) return result
  const originals = new Map<string, TopicEvent>()
  const withdrawals = new Set<string>()
  const repeated = new Set(payload.sources.filter((s, i, all) =>
    object(s) && all.findIndex(x => object(x) && x.sourceId === s.sourceId) !== i).map(s => s.sourceId))
  for (const raw of payload.sources) {
    if (!object(raw) || !key(raw.sourceId) || ['usgs', 'ecb', 'demo'].includes(raw.sourceId) ||
        repeated.has(raw.sourceId) || !text(raw.name, 96) || !text(raw.coverage, 120) || !text(raw.url, 400)) continue
    const host = origin(raw.url)
    if (!host) continue
    const source: ExtensionSource = {
      sourceId: raw.sourceId, name: raw.name, coverage: raw.coverage, url: raw.url,
      status: 'disabled', expiresAt: null,
    }
    result.sources.push(source)
    if (raw.enabled !== true || !day(raw.reviewedOn) || raw.reviewedOn > isoDay(now) ||
        !instant(raw.expiresAt) || Date.parse(raw.expiresAt) <= now ||
        !object(raw.grants) || raw.grants.tv !== true || raw.grants.redistribute !== true || raw.grants.retain !== true ||
        (raw.channel !== 'market' && !topics.some(t => t === raw.channel))) continue
    source.expiresAt = raw.expiresAt
    source.status = 'unavailable'
    if (!Array.isArray(raw.items) || raw.items.length > 100) continue
    const permit: Permit = {
      sourceId: raw.sourceId, name: raw.name, channel: raw.channel as Permit['channel'],
      origin: host, expiresAt: raw.expiresAt, grants: raw.grants,
    }
    const revoked = new Set<string>()
    for (const row of raw.items) {
      if (!object(row) || row.withdrawn !== true || !key(row.id)) continue
      if (permit.channel === 'market' && key(row.venue)) revoked.add(row.venue + ':' + row.id)
      else revoked.add(row.id)
      if (permit.channel !== 'market' && text(row.url, 400) && origin(row.url) === host) {
        withdrawals.add(row.url.split('#')[0])
      }
    }
    let accepted = 0
    for (const row of raw.items) {
      if (!object(row) || !key(row.id)) continue
      if (revoked.has(row.id) || (key(row.venue) && revoked.has(row.venue + ':' + row.id))) {
        accepted++
        continue
      }
      if (permit.channel === 'market') {
        const instrument = market(row, permit, now)
        if (!instrument || result.instruments.some(m => m.instrumentId === instrument.instrumentId)) continue
        result.instruments.push(instrument)
      } else {
        const event = topicEvent(row, permit, now, config.ENABLE_ASSISTED === 'true')
        if (!event) continue
        if (eligible && permit.grants.assisted === true && event.stories && row.reviewed === true &&
            row.unresolved === false && row.status !== 'Declaración disputada' && row.draft === undefined) {
          eligible.add(event)
        }
        const url = event.url.split('#')[0]
        const current = originals.get(url)
        if (!current || event.revision > current.revision) originals.set(url, event)
      }
      accepted++
    }
    source.status = accepted === raw.items.length ? 'ok' : accepted ? 'partial' : 'unavailable'
  }
  const current = new Map<string, TopicEvent>()
  for (const [url, event] of originals) {
    if (withdrawals.has(url)) continue
    const previous = current.get(event.eventId)
    if (!previous || event.revision > previous.revision) current.set(event.eventId, event)
  }
  result.events = [...current.values()]
  return result
}
