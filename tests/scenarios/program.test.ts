import { describe, expect, it } from 'vitest'
import { places } from '../../packages/atlas/catalog'
import { demo, demoTime } from '../../packages/domain'
import { available, ExtraFeeds, offlineNews, offlineSeries } from '../../packages/domain/extensions'
import { clipKey, currentPart, digest, eventClip, marketClip, placeClip } from '../../packages/domain/program'
import type { Extensions } from '../../services/feeds/extensions'
import { demoTopics } from '../../services/feeds/topics-demo'

const fmt=(stamp:string)=>stamp
const source={sourceId:'desk',name:'Desk',url:'https://desk.example',coverage:'Test',status:'ok' as const,expiresAt:'2026-12-19T17:00:00Z'}
const event={...demoTopics[0],sourceId:source.sourceId,url:source.url,eventId:'topic:desk:cyclone'}
const input:Extensions={schemaVersion:1,sources:[source],events:[event],instruments:[]}

describe('Q13 · thematic coverage and withdrawal',()=>{
  it('falls back to the original record when assisted text changes a claim in transit',()=>{
    const claims=[event.summary,event.status]
    const read=(assisted:string[])=>available({...input,events:[{...event,assisted}]},demoTime).events[0]
    expect(read(claims).assisted).toEqual(claims)
    const failed=read([event.status,event.summary+' Cifra inventada.'])
    expect(failed.assisted).toBeUndefined()
    expect(failed.title).toBe(event.title)
  })
  it('discards revoked, expired, malformed and demo data in live mode',()=>{
    expect(available(input,demoTime).events).toEqual([event])
    expect(available(input,Date.parse(event.expiresAt)).events).toEqual([])
    expect(available({...input,sources:[{...source,status:'disabled'}]},demoTime).events).toEqual([])
    expect(available({...input,events:[...demoTopics,{...event,positions:[{at:event.updatedAt,coordinates:[0,91]}]},
      {...event,eventId:'usgs:imposter'},{...event,geometry:{type:'Point',coordinates:[-181,0]}}]},demoTime).events).toEqual([])
  })
  it('waits for revalidation on return, including 304, and clears imports on error',async()=>{
    const original=globalThis.fetch
    const expiresAt=new Date(Date.now()+3600000).toISOString()
    const batch={...input,events:[{...event,expiresAt}],sources:[{...source,expiresAt}]}
    let done!:()=>void
    const client=new ExtraFeeds('https://test.example',()=>done())
    const resume=()=>new Promise<void>(resolve=>{done=resolve;client.start()})
    try{
      globalThis.fetch=async()=>Response.json(batch,{headers:{ETag:'"batch"'}})
      await resume()
      expect(client.data.events).toHaveLength(1)
      client.stop()
      expect(client.data.events).toHaveLength(0)
      globalThis.fetch=async()=>new Response(null,{status:304})
      const pending=resume()
      expect(client.data.events).toHaveLength(0)
      await pending
      expect(client.data.events).toHaveLength(1)
      globalThis.fetch=async()=>{throw Error('offline')}
      await client.refresh()
      expect(client.data.events).toHaveLength(0)
      expect(client.failed).toBe(true)
    }finally{client.stop();globalThis.fetch=original}
  })
})

describe('Q16 · timed programs',()=>{
  it('preserves the four phases, uncertainty and revision for a complete story',()=>{
    const quake=demo.events[1], clip=eventClip(quake,undefined,fmt)
    expect(clip.parts.map(x=>x.start)).toEqual([0,6,18,25])
    expect(currentPart(clip,5.9).text).toContain('Sismos')
    expect(currentPart(clip,6).text).toContain('Preliminar')
    expect(currentPart(clip,18).text).toContain('5,2')
    expect(currentPart(clip,25).text).toContain(quake.updatedAt)
    expect(clip.duration).toBe(30)
    expect(clipKey({...quake,revision:2})).not.toBe(clip.key)
  })
  it('closes early when context is missing and keeps the effective date separate',()=>{
    const launch=eventClip(demo.events[2],undefined,fmt)
    expect(launch.duration).toBe(23)
    expect(currentPart(launch,18).text).toContain('Previsto')
    expect(currentPart(eventClip(demoTopics[4],undefined,fmt),18).text).toContain('2027-01-01')
    for(const e of offlineNews){
      const clip=eventClip(e,undefined,fmt)
      for(let s=0;s<clip.duration;s++)expect(currentPart(clip,s).start<=s&&currentPart(clip,s).end>s).toBe(true)
    }
  })
  it('does not narrate a variation when the series is no longer comparable',()=>{
    const series=offlineSeries[2]
    const clip=marketClip({...series,comparable:false},fmt)
    expect(clip.parts[1].text).not.toContain('%')
    const corrected={...series,observations:[{...series.observations[1],value:'52.50'}]}
    expect(clipKey(corrected)).not.toBe(clip.key)
  })
  it('mixes up to five unique items, skipping missing types without synthetic padding',()=>{
    const news=offlineNews.map(e=>eventClip(e,undefined,fmt))
    const market=marketClip(offlineSeries[0],fmt), place=placeClip(places[0])
    expect(digest([],[],[])).toEqual([])
    const short=digest([news[0],news[0]],[market],[place])
    expect(short.map(c=>c.key)).toEqual([news[0].key,place.key,market.key])
    expect(short.reduce((n,item)=>n+item.duration,0)<=90).toBe(true)
    expect(digest(news,[market],[place])).toHaveLength(5)
  })
})
