import type { Extensions, ExtensionSource, Market, TopicEvent } from '../../services/feeds/extensions'
import { topics } from '../../services/feeds/extensions'
import { validateDraft } from '../../services/feeds/assisted'
import { demoTopics } from '../../services/feeds/topics-demo'
import { demo, decimal, type Series, type Story } from './index'

export const offlineNews: Story[] = [...demo.events, ...demoTopics]

const sample = {
  sourceId:'demo:local', issuer:'Meridian · Escenario ficticio', url:'', alerts:false, voice:true, stories:true,
  expiresAt:'2026-12-19T17:00:00Z', observedAt:'2026-12-17T16:30:00Z',
  calendar:'Simulado', timezone:'UTC', session:'closed', priceType:'close', delayMinutes:0,
  charts:true, comparable:true
} as const
const [yen, faro, nube] = demo.instruments
export const offlineSeries: Series[] = [
  yen, {...sample,...faro,symbol:'FARO',venue:'Meridian'},
  {...sample,...nube,symbol:'NUBE',venue:'XPRI'},
  {...sample, instrumentId:'demo:nube-us',name:'Nube USA',symbol:'NUBE',venue:'XSEG',kind:'equity',unit:'USD',
    observations:[{observedOn:'2026-12-16',value:'100.00'},{observedOn:'2026-12-17',value:'102.00'}]}
]

const blank = ():Extensions=>({schemaVersion:1,sources:[],events:[],instruments:[]})
function label(s:unknown):s is string {return typeof s==='string' && !!s.trim() && s.length<=2048}
const validID=(s:string)=>label(s)&&/^[a-z0-9._:-]{1,160}$/i.test(s)&&!/^(demo:|usgs:|eur-usd$|place:)/i.test(s)
const point=(p:number[])=>Array.isArray(p)&&p.length===2&&Number.isFinite(p[0])&&Number.isFinite(p[1])&&Math.abs(p[0])<=180&&Math.abs(p[1])<=90
function safeScript(e:TopicEvent):TopicEvent {
  if(e.assisted===undefined)return e
  if(e.stories===true&&e.status!=='Declaración disputada'&&validateDraft(e,{...e,claims:e.assisted}).claims)return e
  return {...e,assisted:undefined}
}
export function available(data:Extensions,now:number) {
  const sources=data.sources.filter(s=>s && validID(s.sourceId)&&s.sourceId!=='usgs'&&s.sourceId!=='ecb'&&label(s.name)&&label(s.url))
  const allowed=new Set(sources.filter(s=>(s.status==='ok'||s.status==='partial')&&(!s.expiresAt||Date.parse(s.expiresAt)>now)).map(s=>s.sourceId))
  const current=(r:TopicEvent|Market)=>r && allowed.has(r.sourceId)&&Date.parse(r.expiresAt)>now && label(r.issuer)&&label(r.url)
  const events=data.events.filter(e=>current(e)&&validID(e.eventId)&&label(e.title)&&label(e.summary)&&label(e.status)&&
    topics.includes(e.category)&&Number.isSafeInteger(e.revision)&&e.revision>0&&Number.isFinite(Date.parse(e.updatedAt))&&
    Number.isFinite(Date.parse(e.occurredAt||e.scheduledAt||''))&&(!e.geometry||point(e.geometry.coordinates))&&
    (!e.positions||Array.isArray(e.positions)&&e.positions.every(p=>p&&point(p.coordinates)&&Number.isFinite(Date.parse(p.at))))).map(safeScript)
  const instruments=data.instruments.filter(i=>current(i)&&validID(i.instrumentId)&&label(i.name)&&label(i.unit)&&label(i.symbol)&&label(i.venue)&&
    (i.kind==='index'||i.kind==='equity')&&Array.isArray(i.observations)&&i.observations.length<=90&&
    i.observations.every((o,n,rows)=>o&&typeof o.value==='string'&&decimal(o.value)?.n&&/^\d{4}-\d\d-\d\d$/.test(o.observedOn)&&
      Number.isFinite(Date.parse(o.observedOn))&&(!n||o.observedOn>rows[n-1].observedOn)))
  return {sources,events,instruments,schemaVersion:1 as const}
}

// A missing optional endpoint on an older server must not affect core feeds.
// Drop licensed records on uncertainty. Their last-known permission may have changed.
export class ExtraFeeds {
  private snapshot=blank()
  private nextExpiry=Infinity
  private expiryTimer?:ReturnType<typeof setTimeout>
  private request?:AbortController
  private timer?:ReturnType<typeof setTimeout>
  private retry=0
  private running=false
  private tag?:string
  private verified=false
  failed=false
  constructor(private origin:string,private update:()=>void) {}
  private replace(data:Extensions,now:number) {
    this.snapshot=available(data,now)
    const records=[...this.snapshot.sources,...this.snapshot.events,...this.snapshot.instruments]
    this.nextExpiry=records.reduce((next,r)=>{
      const expiry=Date.parse(r.expiresAt||'')
      return expiry>now?Math.min(next,expiry):next
    },Infinity)
    this.watchExpiry()
  }
  private watchExpiry(){
    clearTimeout(this.expiryTimer)
    if(!this.running||!Number.isFinite(this.nextExpiry))return
    // Revoke rows even while a network request is pending or rate limited.
    this.expiryTimer=setTimeout(()=>{
      if(!this.running||!this.verified)return
      this.replace(this.snapshot,Date.now())
      this.update()
    },Math.min(86400000,Math.max(1,this.nextExpiry-Date.now())))
  }
  get data(){
    if(!this.verified)return blank()
    const now=Date.now()
    if(now>=this.nextExpiry)this.replace(this.snapshot,now)
    return this.snapshot
  }
  start(){
    if(this.running) return
    this.running=true
    void this.refresh()
  }
  stop(){
    this.running=false
    this.verified=false
    clearTimeout(this.expiryTimer)
    clearTimeout(this.timer)
    this.request?.abort()
    this.request=undefined
  }
  async refresh(){
    if(!this.running||this.request) return
    clearTimeout(this.timer)
    if(this.retry>Date.now()){
      this.timer=setTimeout(()=>this.refresh(),Math.min(86400000,this.retry-Date.now()))
      return
    }
    const ctl=this.request=new AbortController()
    const timeout=setTimeout(()=>ctl.abort(),12000)
    try{
      const res=await fetch(this.origin+'/v1/extensions',{signal:ctl.signal,credentials:'omit',
        headers:this.tag?{'If-None-Match':this.tag}:{}})
      if(this.request!==ctl) return
      if(res.status===304&&this.tag){
        this.verified=true
        this.replace(this.snapshot,Date.now())
        return
      }
      const delay=res.headers.get('Retry-After')
      if(delay)this.retry=Number.isFinite(+delay)?Date.now()+1000*Number(delay):Date.parse(delay)||0
      if(!res.ok)throw Error('Canales no disponibles')
      const data:Extensions=await res.json()
      if(this.request!==ctl)return
      if(data?.schemaVersion!==1||!Array.isArray(data.events)||!Array.isArray(data.sources)||!Array.isArray(data.instruments))
        throw Error('Formato no válido')
      this.replace(data,Date.now())
      this.tag=res.headers.get('ETag')||undefined
      this.verified=true
      this.failed=false
    }catch{
      if(this.request!==ctl)return
      this.verified=false
      this.failed=true
      clearTimeout(this.expiryTimer)
      this.snapshot=blank()
      this.tag=undefined
    }finally{
      clearTimeout(timeout)
      if(this.request===ctl){
        this.request=undefined
        this.timer=setTimeout(()=>this.refresh(),60000)
        this.update()
      }
    }
  }
}

export function sourceState(source:ExtensionSource,now:number){
  return source.expiresAt&&Date.parse(source.expiresAt)<=now?'stale':source.status
}
