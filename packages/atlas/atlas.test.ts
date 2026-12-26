import { describe, expect, it } from 'vitest'
import { places, searchPlaces } from './catalog'
import { FrameBudget, groupMarkers, project, stressMarkers, sunlight, wrap, type Camera, type Marker } from './geography'

const camera: Camera = {lon: 140, lat: 35, zoom: 0}
const marker: Marker = {id: 'quake', label: 'Sismo', kind: 'event', lon: 140, lat: 35}

describe('Atlas • Q02', () => {
  it('covers six continents with unique identifiers and a searchable catalog', () => {
    expect(new Set(places.map(p => p.region)).size).toBe(6)
    expect(new Set(places.map(p => p.placeId)).size).toBe(places.length)
    expect(searchPlaces('TOKYO')).toEqual(searchPlaces('tokio'))
    expect(searchPlaces('JapON')[0].placeId).toBe('place:jp')
    expect(searchPlaces('cartagena').map(p => p.country)).toEqual(['España', 'Colombia'])
    expect(searchPlaces('---')).toHaveLength(0)
  })

  it('takes the short route across the antimeridian and rejects invisible markers', () => {
    expect(wrap(-179 - 179)).toBe(2)
    expect(wrap(179 - -179)).toBe(-2)
    expect(project({...marker, lon: -40, lat: -35}, camera, '3d', 860, 800)).toBe(undefined)
    expect(project({...marker, lat: 91}, camera, '2d', 860, 800)).toBe(undefined)
    expect(project(marker, camera, 'list', 860, 800)).toBe(undefined)
    const p = project({...marker, lon: -179}, {...camera, lon: 179}, '2d', 750, 800)
    expect(p?.x).toBeCloseTo(379)
  })

  it('aligns the camera target and reticle through zoom, poles and fallback', () => {
    for (const zoom of [0, 1, 2] as const) {
      for (const lat of [-89.99, 35, 89.99]) {
        for (const profile of ['3d', '2d'] as const) {
          const p = project({...marker, lat}, {...camera, lat, zoom}, profile, 860, 800)
          expect(p?.x).toBeCloseTo(430)
          expect(p?.y).toBeCloseTo(400)
        }
      }
    }
  })
})

describe('Atlas • Q06, Q07', () => {
  it('preserves every visible identity and prioritizes selection when grouping', () => {
    const markers = stressMarkers()
    expect(markers).toHaveLength(200)
    for (const profile of ['3d', '2d'] as const) {
      const scene = {camera, markers, selectedId: 'stress:13'}
      const grouped = groupMarkers(scene, profile, 1024, 800)
      const visible = markers.filter(m => project(m, camera, profile, 1024, 800))
      expect(grouped.flatMap(g => g.ids).sort()).toEqual(visible.map(m => m.id).sort())
      expect(grouped[0].ids[0]).toBe('stress:13')
      expect(grouped[0].ids.slice(0, 20).every(id => Number(id.split(':')[1]) < 20)).toBe(true)
      expect(groupMarkers({...scene, moving: true}, profile, 1024, 800)).toHaveLength(visible.length)
    }
  })

  it('lights opposite sides after twelve hours and tilts north in June', () => {
    const t = Date.UTC(2026, 2, 20, 12)
    expect(sunlight(t)[2]).toBeCloseTo(1, 2)
    expect(sunlight(t + 12 * 3600000)[2]).toBeCloseTo(-1, 2)
    expect(sunlight(Date.UTC(2026, 5, 21))[1]).toBeCloseTo(0.398, 2)
    expect(sunlight(Date.UTC(2026, 11, 21))[1]).toBeCloseTo(-0.398, 2)
  })
})

describe('Atlas • LG03', () => {
  it('degrades only after two consecutive slow windows, without oscillation', () => {
    const budget = new FrameBudget()
    let time = 0
    budget.record(0, true)
    function window(ms: number) {
      for (let i = 0; i < 5000 / ms; i++) budget.record(time += ms, true)
    }
    window(50)
    expect(budget.p95).toBe(50)
    expect(budget.level).toBe(0)
    window(40)
    window(50)
    expect(budget.level).toBe(0)
    window(50)
    expect(budget.level).toBe(1)
    window(20)
    expect(budget.level).toBe(1)
    window(50)
    budget.pause()
    budget.record(time += 60000, true)
    window(50)
    expect(budget.level).toBe(1)
    window(50)
    expect(budget.level).toBe(2)
    window(50)
    window(50)
    expect(budget.level).toBe(3)
  })
})
