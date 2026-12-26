import { describe, expect, it } from 'vitest'
import { DAY, MINUTE, ecbSchedule, targetOpen } from './calendar'
import { parseSeries, windowOf } from './ecb'
import { csv, feed, header, quake, rate, sampleTime as now } from './samples'
import { checkMissing, inScope, parseQuakes } from './usgs'

describe('Q06 and Q08 · USGS', () => {
  it('distinguishes coordinates, depth, time, magnitude and review', () => {
    const { records } = parseQuakes(feed([quake('jp')]), now)
    const event = records[0].event!
    expect(event.geometry.coordinates).toEqual([140, 35])
    expect(event.depthKm).toBe(12)
    expect(event.review).toBe('automatic')
    expect(inScope(event, now + DAY)).toBe(false)
    expect(inScope({ ...event, magnitude: 4.49 }, now)).toBe(false)
  })

  it('checks published USGS fields against the Yunjin bulletin', () => {
    // USGS · https://earthquake.usgs.gov/earthquakes/eventpage/us7000u8mq
    // Selected fields from https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_day.geojson
    const event = {
      id: 'us7000u8mq',
      properties: {
        place: '0 km WNW of Yunjin, China', mag: 5.1, magType: 'mb', time: 1798275487116,
        updated: 1798292062047, status: 'reviewed', net: 'us', ids: ',us7000u8mq,',
        url: 'https://earthquake.usgs.gov/earthquakes/eventpage/us7000u8mq', type: 'earthquake',
      },
      geometry: { type: 'Point', coordinates: [105.6369, 29.0843, 10] },
    }
    const { records } = parseQuakes(feed([event], 1798292442000), 1798292442000)
    expect(records[0].event?.magnitude).toBe(5.1)
    expect(records[0].event?.geometry.coordinates).toEqual([105.6369, 29.0843])
    expect(records[0].event?.review).toBe('reviewed')
  })

  it('merges aliases and applies only the latest revision, regardless of arrival order', () => {
    const initial = quake('v1')
    const revised = quake('v2', 5.0, now - MINUTE, ['v1', 'v2'])
    revised.properties.status = 'reviewed'
    for (const order of [[initial, revised], [revised, initial], [initial, initial, revised, initial]]) {
      const current = parseQuakes(feed(order), now)
      const delayed = parseQuakes(feed([initial]), now, current)
      expect(delayed.records.length).toBe(1)
      const event = delayed.records[0].event!
      expect(event.eventId).toBe('usgs:v1')
      expect(event.previousMagnitude).toBe(5.2)
      expect(event.magnitude).toBe(5.0)
      expect(event.review).toBe('reviewed')
    }
  })

  it('separates co-located events, rejects conflicting aliases and quarantines bad rows', () => {
    const a = quake('a'), b = quake('b')
    const collision = quake('c', 5.0, now, ['a', 'b', 'c'])
    const badUrl = quake('bad')
    badUrl.properties.url = 'https://example.net/'
    const partial = parseQuakes(feed([a, b, collision, badUrl, null]), now)
    expect(partial.partial).toBe(true)
    expect(partial.records.length).toBe(2)
    expect(() => parseQuakes(feed([badUrl]), now)).toThrow()
    expect(() => parseQuakes(feed([], now - MINUTE), now, partial)).toThrow()
    expect(parseQuakes(feed([]), now).records.length).toBe(0)
  })

  it('requires explicit deletion, then blocks resurrection by obsolete versions', async () => {
    const initial = quake('a')
    const first = parseQuakes(feed([initial]), now)
    const missing = parseQuakes(feed([]), now, first)
    await checkMissing(missing, now, async () => { throw new Error('404') })
    expect(missing.records[0].visible).toBe(false)
    expect(missing.records[0].event?.magnitude).toBe(5.2)
    await checkMissing(missing, now + 5 * MINUTE, async url => {
      expect(url.includes('includedeleted=true')).toBe(true)
      return JSON.stringify({ id: 'a', properties: { status: 'deleted', updated: now } })
    })
    expect(missing.records[0].event).toBe(null)
    expect(parseQuakes(feed([initial]), now, missing).records[0].event).toBe(null)
  })
})

describe('Q09 · ECB', () => {
  it('checks two published observations, preserves decimals and replaces corrections', () => {
    expect(parseSeries(csv, now).observations).toEqual([
      { observedOn: '2026-12-23', value: '1.0678' },
      { observedOn: '2026-12-24', value: '1.0695' },
    ])
    const revised = parseSeries(csv + '\n' + rate('2026-12-23', '1.1000'), now)
    expect(revised.observations[0].value).toBe('1.1000')
    expect(revised.observations.length).toBe(2)
  })

  it('filters invalid dates, currencies and values without filling holidays', () => {
    const invalid = [
      rate('2026-02-30', '1.1'), rate('2026-12-25', '-1'), rate('2026-12-27', '1.3'),
      rate('2026-12-22', '1.4').replace(',USD,', ',JPY,'),
    ]
    const partial = parseSeries([csv, ...invalid].join('\n'), now)
    expect(partial.partial).toBe(true)
    expect(partial.observations.length).toBe(2)
    expect(() => parseSeries([header, ...invalid].join('\n'), now)).toThrow()
    expect(parseSeries(header, now).observations).toEqual([])
    const days = ['2026-09-11', '2026-10-12', '2026-12-03', '2026-12-24']
    const points = days.map(observedOn => ({ observedOn, value: '1.1000' }))
    for (const [window, count] of [[7, 1], [30, 2], [90, 3]]) {
      expect(windowOf(points, window).length).toBe(count)
    }
  })

  it('uses TARGET holidays, DST, grace period and pending publication checks', () => {
    for (const closed of ['2026-04-03', '2026-04-06', '2026-05-01', '2026-12-25', '2026-12-27']) {
      expect(targetOpen(closed)).toBe(false)
    }
    expect(targetOpen('2026-12-24')).toBe(true)
    const holiday = ecbSchedule(now, '2026-12-24')
    expect(holiday.nextAt).toBe(Date.parse('2026-12-28T15:00:00Z'))
    expect(holiday.expiresAt).toBe(Date.parse('2026-12-28T16:00:00Z'))
    const summer = ecbSchedule(Date.parse('2026-07-07T14:00:00Z'), '2026-07-06')
    expect(summer.nextAt).toBe(Date.parse('2026-07-07T14:30:00Z'))
    expect(summer.expiresAt).toBe(Date.parse('2026-07-07T15:00:00Z'))
  })
})
