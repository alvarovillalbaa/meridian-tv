import type {Channel, Quake, Source, Instrument, QuakesResult, SeriesResult} from '../../services/feeds/types'
import { DAY, MINUTE } from '../../services/feeds/calendar'
import { decimal } from './index'

export const statusLabel = {
  ok:'Al día', offline:'Sin conexión', stale:'Datos antiguos', pending:'Pendiente de actualización',
  partial:'Cobertura parcial', unavailable:'Sin datos', disabled:'Fuente desactivada'
}
export function status(source:Source, now:number) {
  if(source.status==='offline'||source.status==='unavailable'||source.status==='disabled') return source.status
  if (source.expiresAt && Date.parse(source.expiresAt)<=now) return source.sourceId==='ecb'?'pending':'stale'
  return source.status
}
export function validQuake(e:Quake) {
  const pos=e?.geometry?.coordinates
  return e?.sourceId==='usgs' && typeof e.title==='string' && typeof e.eventId==='string' &&
    e.category==='earthquake' && Array.isArray(pos) && Number.isFinite(pos[0]) && Number.isFinite(pos[1]) &&
    Math.abs(pos[0])<=180 && Math.abs(pos[1])<=90 && Number.isFinite(e.depthKm) &&
    e.magnitude>=4.5 && Number.isFinite(e.magnitude) && Number.isFinite(Date.parse(e.occurredAt))
}
export function validSeries(s:Instrument) {
  return s?.sourceId==='ecb' && s.instrumentId==='eur-usd' && s.unit==='USD/EUR' &&
    Array.isArray(s.observations) && s.observations.length<=90 && s.observations.every((o,i,rows)=>
      /^\d{4}-\d\d-\d\d$/.test(o.observedOn) && Number.isFinite(Date.parse(o.observedOn)) &&
      typeof o.value==='string' && !!decimal(o.value)?.n && (!i||o.observedOn>rows[i-1].observedOn))
}
type Batch = QuakesResult | SeriesResult
export class Live {
  readonly verified=new Set<Channel>()
  sources:Partial<Record<Channel,Source>>={}
  events:Quake[]=[]
  withdrawn=new Set<string>()
  instrument?:Instrument
  private timers:Partial<Record<Channel,ReturnType<typeof setTimeout>>>={}
  private requests:Partial<Record<Channel,AbortController>>={}
  private tags:Partial<Record<Channel,string>>={}
  private failures={usgs:0,ecb:0}
  private after={usgs:0,ecb:0}
  private running=false
  constructor(private origin:string, private render:()=>void) {}

  stop() {
    this.running=false
    this.verified.clear()
    for(const timer of Object.values(this.timers)) clearTimeout(timer)
    for(const req of Object.values(this.requests)) req.abort()
    this.requests={}
  }
  start() {
    if(this.running) return
    this.running=true
    void this.refresh('usgs')
    void this.refresh('ecb')
  }
  recent(now:number) {
    return this.events.filter(e=>now-Date.parse(e.occurredAt)<DAY && Date.parse(e.occurredAt)<=now)
  }
  private clear(id:Channel) {
    if(id==='usgs') { this.events=[]; this.withdrawn.clear() }
    else this.instrument=undefined
    delete this.tags[id]
  }
  private async request(path:string,id:Channel,signal:AbortSignal,tag?:string) {
    const res=await fetch(this.origin+path,{signal,headers:tag?{'If-None-Match':tag}:{},credentials:'omit'})
    if(res.status===304 && tag) return
    const retry=res.headers.get('Retry-After')
    if(this.requests[id]?.signal!==signal) return
    if(retry) this.after[id]=Number.isFinite(+retry)?Date.now()+1000*Number(retry):Date.parse(retry)||0
    if(!res.ok && res.status!==503) throw Error('HTTP '+res.status)
    const data:Batch=await res.json()
    if(data?.schemaVersion!==1 || data.source?.sourceId!==id || !Object.hasOwnProperty.call(statusLabel,data.source.status))
      throw Error('Contrato incompatible')
    return {data,tag:res.headers.get('ETag')||undefined}
  }
  async refresh(id:Channel) {
    if(!this.running || this.requests[id]) return
    clearTimeout(this.timers[id])
    const wait=this.after[id]-Date.now()
    if(wait>0) {
      this.timers[id]=setTimeout(()=>this.refresh(id),Math.min(wait,DAY))
      return
    }
    const controller=new AbortController()
    this.requests[id]=controller
    const timeout=setTimeout(()=>controller.abort(),15000)
    try {
      const first=await this.request(id==='usgs'?'/v1/events?channel=quakes':'/v1/series/eur-usd?days=90',id,controller.signal,this.tags[id])
      if(this.requests[id]!==controller) return
      if(first) {
        const batch=first.data, source=batch.source
        let tag=first.tag
        if(source.status==='disabled'||source.status==='unavailable') {
          this.clear(id)
          tag=undefined
        } else if(id==='usgs' && 'events' in batch) {
          let page=batch
          const all=page.events.slice()
          const seen=new Set<string>()
          while(page.nextCursor) {
            const cursor=page.nextCursor
            if(seen.has(cursor)||seen.size>=20) throw Error('Paginación no válida')
            seen.add(cursor)
            const next=await this.request('/v1/events?channel=quakes&cursor='+encodeURIComponent(cursor),id,controller.signal)
            if(!next || !('events' in next.data) || next.data.source.generatedAt!==source.generatedAt) throw Error('Lote modificado')
            page=next.data
            all.push(...page.events)
            tag=undefined
          }
          if(this.requests[id]!==controller) return
          const valid=all.filter(validQuake)
          if(all.length && !valid.length) throw Error('Lote no válido')
          if(valid.length<all.length) source.status='partial'
          this.withdrawn=new Set(batch.withdrawn || [])
          this.events=valid.filter(e=>!this.withdrawn.has(e.eventId))
        } else if(id==='ecb' && 'instrument' in batch && validSeries(batch.instrument)) {
          this.instrument=batch.instrument
        } else throw Error('Respuesta no válida')
        this.tags[id]=tag
        this.sources[id]=source
        if(source.retryAt) this.after[id]=Math.max(this.after[id],Date.parse(source.retryAt)||0)
      }
      this.verified.add(id)
      this.failures[id]=0
    } catch {
      if(this.requests[id]!==controller) return
      this.verified.delete(id)
      this.failures[id]++
      const existing=this.sources[id]
      if(existing && existing.status!=='disabled') {
        this.sources[id]={...existing,status:'offline'}
        delete this.tags[id]
      } else if(!existing) this.sources[id]={sourceId:id,name:id==='usgs'?'USGS':'BCE',status:'offline',
        url:'',coverage:'',fetchedAt:null,expiresAt:null,generatedAt:null}
    } finally {
      clearTimeout(timeout)
      if(this.requests[id]===controller) {
        delete this.requests[id]
        const expiry=Date.parse(this.sources[id]?.expiresAt??'')-Date.now()
        const standard=id==='usgs'?MINUTE:expiry>0?Math.min(DAY,expiry):30*MINUTE
        const retryIn=this.after[id]-Date.now()
        const delay=this.failures[id]?Math.min(15*MINUTE,5000*2**this.failures[id]*(.75+.5*Math.random())):standard
        this.timers[id]=setTimeout(()=>this.refresh(id),retryIn>0?Math.min(retryIn,DAY):delay)
        this.render()
      }
    }
  }
}
