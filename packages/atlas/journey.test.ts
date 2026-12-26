import { describe, expect, it } from 'vitest'
import { ambientCards, archive, categoryKeys, editorial, journey, notes, readRoutes, reorder } from './journey'
import { demo, demoTime } from '../domain'
import { places } from './catalog'

describe('Q12 · parada y preferencias',()=>{
  it('reorders, removes, restores and skips unavailable identifiers',()=>{
    const initial=readRoutes()
    initial.stars=['place:tokyo','place:tokyo','place:removed']
    initial.stops=['place:removed',...editorial]
    initial.stops=reorder(initial.stops,1,-1)
    initial.stops.splice(2,1)
    initial.zoom=2
    const saved=readRoutes(JSON.stringify(initial))
    expect(saved.zoom).toBe(2)
    expect(saved.stars).toEqual(['place:tokyo'])
    expect(saved.stops).toEqual(['place:tokyo','place:removed','place:auckland'])
    expect(journey(saved.stops).map(p=>p.name)).toEqual(['Tokio','Auckland'])
    expect(reorder(saved.stops,0,-1)).toEqual(saved.stops)
    expect(journey(editorial).every(p=>!!notes[p.placeId])).toBe(true)
  })
  it('bounds local routes and rejects corrupt settings',()=>{
    const saved=readRoutes(JSON.stringify({version:1,stops:places.map(p=>p.placeId),zoom:4,seconds:-10}))
    expect(saved.stops).toHaveLength(8)
    expect(saved.zoom).toBe(1)
    expect(saved.seconds).toBe(30)
    expect(readRoutes('{')).toEqual(readRoutes())
    expect(readRoutes('{"version":2,"stars":["place:jp"]}').stars).toEqual([])
  })
})

describe('Q16 · recorrido automático',()=>{
  it('alternates public content and excludes scheduled stories',()=>{
    const cards=ambientCards(categoryKeys,demo.events,demo.instruments,()=>true,demoTime)
    expect(cards.slice(0,3).map(c=>c.id)).toEqual(['place:jp','demo:yen','demo:eur-jpy'])
    expect(cards.some(c=>c.id==='demo:launch')).toBe(false)
    expect(cards.slice(3,6).map(c=>c.id)).toEqual(['place:tokyo','demo:quake','demo:faro'])
  })
  it('falls back to places when every chosen provider is stale',()=>{
    const cards=ambientCards(['events','markets'],demo.events,demo.instruments,()=>false,demoTime)
    expect(cards.map(c=>c.id)).toEqual(places.map(p=>p.placeId))
    expect(ambientCards(['events'],[],[],()=>true,demoTime)).toEqual(cards)
  })
})

describe('Q17 · archivo del NHC',()=>{
  it('isolates two dated tracks and never substitutes observations for a missing date',()=>{
    const current=archive('2005-08-27',false)
    expect(current).toHaveLength(1)
    expect(current[0].points[3]).toEqual({hour:'18',lat:24.5,lon:-85.3,mb:948})
    const comparison=archive('2005-08-27',true)
    expect(comparison).toHaveLength(2)
    expect(comparison[1].points[3]).toEqual({hour:'18',lat:26.3,lon:-88.6,mb:902})
    expect(archive('2005-08-30',true)).toEqual([])
    expect(archive(demo.asOf,false)).toEqual([])
  })
})
