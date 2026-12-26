import { describe, expect, it } from 'vitest'
import { serve } from './api'
import { selectDraft } from './assisted'
import { prepareDrafts } from './drafting'
import { publish } from './publication'
import { MemoryStore } from './storage'
import { demoTopics } from './topics-demo'

const now = Date.parse('2026-12-17T17:00:00Z')
const expiresAt = '2026-12-18T00:00:00Z'
const grants = { tv: true, redistribute: true, retain: true, variation: true, stories: true, assisted: true }
const permit = {
  sourceId: 'desk', name: 'Test', coverage: 'Test', url: 'https://news.example/',
  enabled: true, reviewedOn: '2026-12-17', expiresAt, grants, channel: 'economy',
}
const bulletin = {
  id: 'tax', title: 'Tarifa', summary: 'El anuncio no cambia los 12 euros de diciembre.',
  status: 'Anunciada', url: 'https://news.example/change', placeId: 'place:es', revision: 1,
  reviewed: true, unresolved: false, occurredAt: '2026-12-17T15:00:00Z', updatedAt: '2026-12-17T15:00:00Z',
  effectiveOn: '2027-01-01', expiresAt,
}
const draft = {
  eventId: 'topic:desk:tax', revision: 1, sourceId: 'desk', issuer: 'Test', approved: true,
  url: bulletin.url, claims: [bulletin.summary, bulletin.status],
}
const quote = {
  id: 'firm', name: 'Test', symbol: 'ABC', venue: 'TEST', calendar: 'TEST', timezone: 'Europe/Madrid',
  session: 'closed', priceType: 'close', delayMinutes: 0, comparable: true, kind: 'equity', unit: 'EUR',
  url: 'https://news.example/abc', expiresAt, observedAt: '2026-12-17T13:00:00Z',
  observations: ['15', '16', '17'].map(d => ({ observedOn: '2026-12-' + d, value: '10.00' })),
}
const config = (...sources: unknown[]) => ({ MERIDIAN_IMPORT: JSON.stringify({ schemaVersion: 1, sources }) })
const news = (items: unknown[]) => ({ ...permit, items })
const market = (items: unknown[]) => ({ ...permit, sourceId: 'exchange', channel: 'market', items })

describe('P06 · licensed snapshots', () => {
  it('keeps imports separate from the demo and checks every grant at read time', async () => {
    const read = (input: unknown[]) => serve(new Request('https://tv.example/v1/extensions'),
      new MemoryStore(), { usgs: false, ecb: false }, now, config(...input))
    const none = await read([])
    expect(none.headers.get('Cache-Control')).toBe('no-store')
    expect(await none.json()).toEqual({ schemaVersion: 1, events: [], instruments: [], sources: [] })
    const response = await read([news([bulletin]), { ...market([quote]), grants: { ...grants, redistribute: false } }])
    const result = await response.json() as { events: unknown[]; instruments: unknown[] }
    expect(result.events).toHaveLength(1)
    expect(result.instruments).toHaveLength(0)
    expect(publish(config(news([bulletin])), Date.parse(expiresAt)).events).toEqual([])
    expect(publish({ MERIDIAN_IMPORT: '{' }, now).sources).toEqual([])
    expect(publish(config(news([bulletin]), news([bulletin])), now).events).toEqual([])
  })

  it('imports all five editorial states, retains dated positions and requires sensitive review', () => {
    const channels = demoTopics.map((topic, i) => ({
      ...permit, sourceId: 'source' + i, channel: topic.category, items: [{
        ...topic, id: 'event', reviewed: true, url: 'https://news.example/event' + i,
      }],
    }))
    const { events } = publish(config(...channels), now)
    expect(events).toHaveLength(5)
    expect(events[0].positions).toEqual(demoTopics[0].positions)
    expect(events[0].geometry).toEqual(demoTopics[0].geometry)
    expect(events[1].status).toBe('Aplazada')
    expect(events[2].studyUrl).toBeUndefined()
    expect(events[3].status).toBe('Declaración disputada')
    expect(events[4].effectiveOn).toBe('2027-01-01')
    channels[3].items[0].reviewed = false
    expect(publish(config(channels[3]), now).events).toHaveLength(0)
  })

  it('deduplicates originals and isolates malformed, expired or withdrawn rows', () => {
    const revision = { ...bulletin, revision: 2, url: bulletin.url + '#detail' }
    const result = publish(config(news([revision, bulletin, { ...bulletin, url: 'https://other.example/x' }])), now)
    expect(result.sources[0].status).toBe('partial')
    expect(result.events).toHaveLength(1)
    expect(result.events[0].revision).toBe(2)
    expect(publish(config(news([revision, { id: 'tax', withdrawn: true }])), now).events).toEqual([])
    expect(publish(config(news([{ ...bulletin, expiresAt: bulletin.updatedAt }])), now).events).toEqual([])
  })
})

describe('T05 · licensed equity and index imports', () => {
  it('separates venues and applies distinct chart, alert, adjustment and calendar limits', () => {
    const items = [quote, { ...quote, venue: 'OTHER', session: 'open', calendar: 'unknown', comparable: false }]
    const { instruments } = publish(config(market(items)), now)
    expect(instruments.map(i => i.instrumentId)).toEqual(['market:exchange:TEST:firm', 'market:exchange:OTHER:firm'])
    expect(instruments[0].session).toBe('closed')
    expect(instruments[0].observations).toHaveLength(2)
    expect(instruments[0].charts).toBe(false)
    expect(instruments[0].alerts).toBe(false)
    expect(instruments[1].observations).toHaveLength(1)
    expect(instruments[1].session).toBe('unknown')
    const revoked = [...items, { withdrawn: true, venue: 'TEST', id: 'firm' }]
    expect(publish(config(market(revoked)), now).instruments.map(i => i.venue)).toEqual(['OTHER'])
    expect(publish(config({ ...market(items), enabled: false }), now).instruments).toEqual([])
  })

  it('keeps the venue civil date over midnight and seasonal clock changes', () => {
    const row = { ...quote, timezone: 'Pacific/Auckland', observations: [{ observedOn: '2026-12-18', value: '12' }] }
    const result = publish(config(market([row])), now)
    expect(result.instruments[0].observations[0].observedOn).toBe('2026-12-18')
    const invalid = { ...row, timezone: 'Europe/Madrid' }
    expect(publish(config(market([invalid])), now).instruments).toHaveLength(0)
  })

  it('keeps suspended, delayed and closed quotes distinct', () => {
    const items = [
      { ...quote, priceType: 'delayed', delayMinutes: 15, session: 'suspended', kind: 'index', unit: 'pts' },
      { ...quote, id: 'invalid', priceType: 'delayed', delayMinutes: 0 },
    ]
    const snapshot = { ...market(items), grants: { ...grants, charts: true } }
    const { instruments } = publish(config(snapshot), now)
    expect(instruments).toHaveLength(1)
    expect(instruments[0]).toMatchObject({ priceType: 'delayed', delayMinutes: 15, session: 'suspended', unit: 'pts' })
    expect(instruments[0].observations).toHaveLength(3)
  })
})

describe('P09 · assisted summaries', () => {
  it('requires explicit selection, current revision, authorization and complete editorial review', () => {
    const loaded = config(news([{ ...bulletin, draft }]))
    expect(publish(loaded, now).events[0].assisted).toBeUndefined()
    const { events } = publish({ ...loaded, ENABLE_ASSISTED: 'true' }, now)
    expect(events[0].assisted).toEqual(draft.claims)
    expect(events[0].voice).toBe(false)
    expect(selectDraft(events[0], draft, false, false).rejected).toBe('review')
    expect(selectDraft(events[0], draft, true, true).rejected).toBe('review')
    const withdrawn = news([{ ...bulletin, draft, withdrawn: true }])
    expect(publish({ ...config(withdrawn), ENABLE_ASSISTED: 'true' }, now).events).toHaveLength(0)
  })

  it('rejects invented numbers, dates, units, negations, claims, references and obsolete versions', () => {
    const event = publish(config(news([bulletin])), now).events[0]
    for (const claim of ['13 euros', '12 yenes', '12 euros en enero', 'El anuncio cambia la tarifa.',
      'La cotización subió por el anuncio.', 'La tarifa entró en vigor el 18 de diciembre.']) {
      const altered = { ...draft, claims: [claim, bulletin.status] }
      expect(selectDraft(event, altered, true, false).rejected).toBe('unsupported')
    }
    expect(selectDraft(event, { ...draft, url: 'https://bad.example/x' }, true, false).rejected).toBe('citation')
    expect(selectDraft(event, { ...draft, revision: 0 }, true, false).rejected).toBe('revision')
  })
})

describe('P09 · local operator draft generation', () => {
  it('passes only the three fragments to a fake ranker and requires a separate approval', () => {
    const input = config(news([bulletin])).MERIDIAN_IMPORT
    let received: unknown
    const { candidates, rejected } = prepareDrafts(input, now, fragments => {
      received = JSON.parse(fragments)
      return '["status","summary"]'
    })
    expect(received).toEqual({ fragments: {
      title: bulletin.title, summary: bulletin.summary, status: bulletin.status,
    } })
    expect(rejected).toEqual([])
    expect(candidates).toEqual([{ ...draft, approved: false, claims: [bulletin.status, bulletin.summary] }])
    const review = (candidate: unknown) => publish({
      ...config(news([{ ...bulletin, draft: candidate }])), ENABLE_ASSISTED: 'true',
    }, now).events[0]
    expect(review(candidates[0]).assisted).toBeUndefined()
    expect(review({ ...candidates[0], approved: true }).assisted).toEqual(candidates[0].claims)
  })

  it('never sends ineligible, withdrawn, superseded or previously drafted facts to the ranker', () => {
    let calls = 0
    const rank = () => { calls++; return '["status","summary"]' }
    const source = news([bulletin])
    for (const blocked of [
      { ...source, enabled: false }, { ...source, grants: { ...grants, assisted: false } },
      { ...source, grants: { ...grants, stories: false } },
      news([{ ...bulletin, reviewed: false }]), news([{ ...bulletin, unresolved: true }]),
      news([{ ...bulletin, expiresAt: bulletin.updatedAt }]), news([{ ...bulletin, draft }]),
      news([bulletin, { withdrawn: true, id: 'tax' }]),
      news([bulletin, { ...bulletin, revision: 3, reviewed: false }]),
      { ...source, channel: 'geopolitics', items: [{ ...bulletin, status: 'Declaración disputada' }] },
      market([quote]),
    ]) {
      expect(prepareDrafts(config(blocked).MERIDIAN_IMPORT, now, rank).candidates).toHaveLength(0)
    }
    expect(calls).toBe(0)
  })

  it('rejects broken processes, prose, duplicate or omitted facts, injection and excess length', () => {
    const input = config(news([bulletin])).MERIDIAN_IMPORT
    for (const output of ['text', '["status"]', '["summary","title"]', '["summary","status","status"]',
      '["summary","status","new text"]', '["summary","status","constructor"]', '{"approved":true}']) {
      const result = prepareDrafts(input, now, () => output)
      expect(result.candidates).toHaveLength(0)
      expect(result.rejected).toHaveLength(1)
    }
    const failed = prepareDrafts(input, now, () => { throw new Error('model stderr must stay private') })
    expect(failed.rejected).toEqual([{ eventId: draft.eventId, revision: 1, reason: 'ranker' }])
    const long = config(news([{ ...bulletin, summary: 'hecho '.repeat(60) }])).MERIDIAN_IMPORT
    expect(prepareDrafts(long, now, () => '["status","summary"]').rejected[0].reason).toBe('duration')
  })
})
