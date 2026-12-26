import { describe, expect, it } from 'vitest'
import { chart, demo, demoTime, links, order, quote, variation, windowOf } from '../../packages/domain'
import { Live, validSeries, status } from '../../packages/domain/live'
import { Navigation, neighbor } from '../../packages/navigation'
import { defaults, persist, restore } from '../../packages/webos'
import { categoryLabel, quote as localQuote, setLanguage, sourceLabel } from '../../apps/tv/src/language'
import type { Instrument, Source } from '../../services/feeds/types'
import { MemoryStore } from '../../services/feeds/storage'
import { sync } from '../../services/feeds/sync'
import { serve } from '../../services/feeds/api'
import { feed, quake, csv, sampleTime } from '../../services/feeds/samples'

describe('Q01–05 · controller and offline scenario',()=>{
  it('moves through uneven rows and respects the edges',()=>{
    const rows=[['places','explore'],['view'],['settings','sources']]
    expect(neighbor(rows,'explore',0,1)).toBe('view')
    expect(neighbor(rows,'view',0,-1)).toBe('places')
    expect(neighbor(rows,'places',0,-1)).toBeUndefined()
    expect(neighbor(rows,'settings',1,0)).toBe('sources')
  })
  it('restores a camera and the button that opened a story',()=>{
    const nav=new Navigation()
    nav.open('place',{placeId:'place:jp',focus:'feature'})
    nav.current.camera.lon=139
    nav.open('event',{eventId:'demo:yen',section:'Pulse',focus:'toTicker'})
    nav.current.camera.lon=140
    nav.open('series',{instrumentId:'demo:eur-jpy',section:'Ticker'})
    nav.back()
    expect(nav.current.focus).toBe('toTicker')
    nav.back()
    expect(nav.current.focus).toBe('feature')
    expect(nav.current.camera.lon).toBe(139)
    for(let i=0;i<100;i++) nav.open('place')
    expect(nav.depth).toBe(20)
    nav.tab('Pulse')
    expect(nav.depth).toBe(0)
    expect(nav.current.placeId).toBe('place:jp')
  })
  it('requires an active relationship, valid endpoints and evidence in both directions',()=>{
    const {events,instruments,relationships}=demo
    expect(links('demo:quake',events,instruments,demoTime)).toHaveLength(0)
    expect(links('demo:yen',events,instruments,demoTime)[0].target).toBe('demo:eur-jpy')
    expect(links('demo:eur-jpy',events,instruments,demoTime)).toHaveLength(2)
    expect(links('demo:yen',events,[],demoTime)).toHaveLength(0)
    for(const override of [{expiresAt:demo.asOf},{evidence:''},{revision:2}]) {
      expect(links('demo:yen',events,instruments,demoTime,[{...relationships[1],...override}])).toHaveLength(0)
    }
  })
  it('orders scheduled events separately and skips unsourced stories',()=>{
    const ordered=order([...demo.events,{...demo.events[0],sourceId:''}].reverse(),e=>e.category==='earthquake')
    expect(ordered.map(e=>e.eventId)).toEqual(['demo:quake','demo:yen','demo:launch'])
    expect(ordered[2].geometry).toBeNull()
  })
  it('keeps decimal values and never manufactures a reference or a zero',()=>{
    expect(demo.instruments.map(i=>quote(i).change)).toEqual(['+1,25 %','−0,50 %','+2,00 %'])
    const i=demo.instruments[0]
    expect(quote({...i,observations:i.observations.slice(1)})).toMatchObject({value:'162,00',change:''})
    expect(quote({...i,observations:[]})).toEqual({value:'Sin datos',date:'',change:''})
    expect(variation('0','1')).toBe('')
    expect(variation('1.1000','1.1110')).toBe('+1,00 %')
  })
})
describe('Q09–11 · chart, consent and independent channels',()=>{
  it('skips TARGET holidays and breaks the line on an unexpected missing day',()=>{
    const data=['2026-12-17','2026-12-22','2026-12-24','2026-12-28'].map(observedOn=>({observedOn,value:'1.23'}))
    const points=chart(windowOf(data,7))
    expect(points.map(p=>p.gap)).toEqual([false,true,false])
    expect(points.map(p=>p.y)).toEqual([86,86,86])
    expect(chart([data[0]])[0].x).toBe(360)
    expect(chart([])).toHaveLength(0)
  })
  it('uses only explicitly remembered settings and survives corrupt or unavailable storage',()=>{
    const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
    let raw=''
    const store={getItem:()=>raw,setItem:(_:string,s:string)=>{raw=s},removeItem:()=>{raw=''}}
    try {
      Object.defineProperty(globalThis,'localStorage',{configurable:true,value:store})
      const prefs={...defaults(),large:true,language:'en' as const}
      persist(prefs)
      expect(restore().large).toBe(false)
      expect(restore().language).toBe('es')
      prefs.remember=true
      persist(prefs)
      expect(restore().large).toBe(true)
      expect(restore().language).toBe('en')
      raw=JSON.stringify({...prefs,language:'unknown'})
      expect(restore().language).toBe('es')
      persist(defaults())
      expect(raw).toBe('')
      raw='{'
      expect(restore()).toEqual(defaults())
      store.setItem=()=>{throw Error('quota')}
      expect(persist(prefs)).toBe(false)
    } finally {
      if(previous) Object.defineProperty(globalThis,'localStorage',previous)
      else Reflect.deleteProperty(globalThis,'localStorage')
    }
  })
  it('switches interface labels and decimal separators without changing provider records',()=>{
    const yen=demo.instruments[0]
    try {
      setLanguage('en')
      expect(localQuote(yen)).toMatchObject({value:'162.00',change:'+1.25 %'})
      expect(categoryLabel('climate')).toBe('Climate')
      expect(sourceLabel('stale')).toBe('Out of date')
      expect(quote(yen).value).toBe('162,00')
    } finally {setLanguage('es')}
    expect(categoryLabel('climate')).toBe('Clima')
    expect(localQuote(yen).value).toBe('162,00')
  })
  it('validates daily units and does not advance source clocks on a stale copy',()=>{
    const s:Instrument={name:'EUR / USD',sourceId:'ecb',kind:'fx',unit:'USD/EUR',instrumentId:'eur-usd',
      observations:[{observedOn:'2026-12-17',value:'1.1000'}]}
    expect(validSeries(s)).toBe(true)
    expect(validSeries({...s,observations:[...s.observations,...s.observations]})).toBe(false)
    const source:Source={sourceId:'ecb',name:'BCE',url:'',coverage:'',fetchedAt:null,generatedAt:null,expiresAt:demo.asOf,status:'ok'}
    expect(status(source,demoTime)).toBe('pending')
    expect(status({...source,sourceId:'usgs'},demoTime)).toBe('stale')
  })
  it('connects the app to the HTTP contract, retains allowed data on failure and isolates providers',async()=>{
    const original=globalThis.fetch
    const store=new MemoryStore(),enabled={usgs:true,ecb:true}
    await sync(store,enabled,sampleTime,async url=>String(url).includes('usgs.gov')?Response.json(feed([quake('test')])):new Response(csv))
    let complete!:()=>void
    let callbacks=0
    const ready=new Promise<void>(resolve=>{complete=resolve})
    const client=new Live('https://meridian.test',()=>{if(++callbacks===2)complete()})
    try{
      globalThis.fetch=async (url,options)=>serve(new Request(String(url),options),store,enabled,sampleTime)
      client.start()
      client.start()
      await ready
      expect(callbacks).toBe(2)
      expect(client.verified.size).toBe(2)
      expect(client.events).toHaveLength(1)
      expect(client.instrument?.observations.length).toBeGreaterThan(0)
      const stamp=client.sources.usgs?.fetchedAt
      globalThis.fetch=async()=>{throw Error('offline')}
      await client.refresh('usgs')
      expect(client.sources.usgs?.status).toBe('offline')
      expect(client.sources.usgs?.fetchedAt).toBe(stamp)
      expect(client.sources.ecb?.status).not.toBe('offline')
      expect(client.verified.has('usgs')).toBe(false)
      expect(client.verified.has('ecb')).toBe(true)
      expect(client.events).toHaveLength(1)
      globalThis.fetch=async url=>serve(new Request(String(url)),store,{...enabled,usgs:false},sampleTime)
      await client.refresh('usgs')
      expect(client.events).toHaveLength(0)
      expect(client.sources.usgs?.status).toBe('disabled')
      client.stop()
      expect(client.verified.size).toBe(0)
    } finally {client.stop();globalThis.fetch=original}
  })
})
