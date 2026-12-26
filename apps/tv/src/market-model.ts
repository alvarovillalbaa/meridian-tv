import { t } from './language'
import { decimal, distanceKm, type Series, type Story } from '../../../packages/domain'
import { places } from '../../../packages/atlas/catalog'

export type Rule = { topic:string; place:string; muted:boolean }
export type Threshold = { id:string; unit:string; limit:string; up:boolean }
export type Interests = { favorites:string[]; rules:Rule[] }

export function readInterests(value:string|null):Interests {
  const clean:Interests={favorites:[],rules:[]}
  if (!value) return clean
  try {
    const data=JSON.parse(value)
    if(data?.version!==1||!Array.isArray(data.favorites)||!Array.isArray(data.rules)) return clean
    const valid=(id:unknown):id is string=>typeof id==='string' && id.length<=300
    for(const id of data.favorites) if(valid(id)&&id&&!clean.favorites.includes(id)) clean.favorites.push(id)
    for(const r of data.rules) {
      if(!valid(r?.topic)||!valid(r?.place)||typeof r.muted!=='boolean')continue
      if(!clean.rules.some(a=>a.topic===r.topic&&a.place===r.place))
        clean.rules.push({topic:r.topic,place:r.place,muted:r.muted})
    }
  } catch { /* Corrupt preferences start empty. */ }
  return clean
}

export function reorder(ids:string[],id:string,delta:number) {
  const from=ids.indexOf(id)
  const to=Math.max(0,Math.min(ids.length-1,from+delta))
  const next=ids.slice()
  if(from!==-1)next.splice(to,0,...next.splice(from,1))
  return next
}

export function sessionLabel(item:Series) {
  if(item.kind==='fx')return t('No aplicable','Not applicable')
  if(!item.timezone||!item.calendar||!item.session)return t('Desconocida','Unknown')
  return {open:t('Abierta','Open'),closed:t('Cerrada','Closed'),suspended:t('Suspendida','Suspended'),unknown:t('Desconocida','Unknown')}[item.session]
}

export function marketLabel(item:Series) {
  return [item.name,item.symbol,item.venue].filter(Boolean).join(' · ')
}

function matches(event:Story,rule:Rule) {
  if(rule.muted||(rule.topic&&rule.topic!==event.category))return false
  if(!rule.place||event.placeId===rule.place)return true
  const place=places.find(p=>p.placeId===rule.place)
  return !!(place && event.geometry && distanceKm(place.cameraTarget,event.geometry.coordinates)<=500)
}

export function canAlert(item:Series) {
  return item.sourceId==='ecb'||item.alerts===true
}

function current(source:string,expiry:string|undefined,now:number,fresh:(id:string)=>boolean) {
  return !source.startsWith('demo:')&&fresh(source)&&(!expiry||Date.parse(expiry)>now)
}

interface Baseline { time:number; difference:bigint }

/** Foreground observations only. Stale or absent quotes invalidate the baseline. */
export class Notifications {
  private prices=new Map<string,Baseline>()
  private seen=new Map<string,number>()
  private activeSources=new Set<string>()
  private awaitingSummary=new Set<string>()

  suspend() {
    this.prices.clear()
    for(const id of this.activeSources)this.awaitingSummary.add(id)
    this.activeSources.clear()
  }

  clear(){
    this.suspend()
    this.seen.clear()
    this.awaitingSummary.clear()
  }

  forget(id:string){this.prices.delete(id)}

  private crossed(rule:Threshold,item:Series|undefined,now:number,fresh:(id:string)=>boolean) {
    const prev=this.prices.get(rule.id)
    const point=item?.observations[item.observations.length-1]
    const value=decimal(point?.value??''),limit=decimal(rule.limit)
    const stamp=Date.parse((item?.priceType==='delayed'||item?.priceType==='realtime')
      ? item.observedAt??'' : point?.observedOn??'')
    if(!item||!current(item.sourceId,item.expiresAt,now,fresh)||!canAlert(item)||item.unit!==rule.unit||
       item.comparable===false||!value||!limit?.n||!Number.isFinite(stamp)||stamp>now){
      this.prices.delete(rule.id)
      return false
    }
    if(prev&&stamp<prev.time)return false
    const diff=value.n*limit.scale-limit.n*value.scale
    this.prices.set(rule.id,{time:stamp,difference:diff})
    if(!prev||prev.time===stamp)return false
    return rule.up ? prev.difference<=0n&&diff>0n : prev.difference>=0n&&diff<0n
  }

  poll(now:number,fresh:(id:string)=>boolean,events:Story[],instruments:Series[],
       rules:Rule[],thresholds:Threshold[]) {
    const alerts:string[]=[]
    for(const id of this.prices.keys()) if(!thresholds.some(t=>t.id===id))this.prices.delete(id)
    for(const rule of thresholds){
      const item=instruments.find(i=>i.instrumentId===rule.id)
      if(this.crossed(rule,item,now,fresh)&&item)
        alerts.push(item.name+' '+(rule.up?t('supera ','rose above '):t('baja de ','fell below '))+rule.limit.replace('.',t(',','.'))+' '+rule.unit)
    }
    // Existing headlines on first load establish a baseline. Each later revision is
    // consumed once per event even when both a topic and a regional rule match.
    const sources=new Set(['usgs',...this.activeSources,...events.map(e=>e.sourceId)])
    let missed=0
    for(const event of events){
      if(!current(event.sourceId,event.expiresAt,now,fresh)||
        !(event.sourceId==='usgs'||event.alerts===true))continue
      const version=event.revision??Date.parse(event.updatedAt)
      const id=event.sourceId+'|'+event.eventId
      const last=this.seen.get(id)
      if(!Number.isFinite(version)||(last!==undefined&&last>=version))continue
      this.seen.set(id,version)
      if(!rules.some(rule=>matches(event,rule)))continue
      if(!this.activeSources.has(event.sourceId)){
        if(this.awaitingSummary.has(event.sourceId))missed++
        continue
      }
      alerts.push((last===undefined?'Pulse · ':t('Corrección · ','Correction · '))+event.title)
    }
    if(missed)alerts.push('Pulse · '+missed+(missed===1?t(' novedad',' update'):t(' novedades',' updates'))+t(' al volver',' since you left'))
    this.activeSources=new Set([...sources].filter(id=>fresh(id)))
    for(const id of this.activeSources)this.awaitingSummary.delete(id)
    // Bound a long TV session without evicting current identities.
    if(this.seen.size>4000) {
      const currentIds=new Set(events.map(e=>e.sourceId+'|'+e.eventId))
      for(const id of this.seen.keys()) if(!currentIds.has(id))this.seen.delete(id)
    }
    return alerts
  }
}

/** Integer quantities and decimal quotes. Round once, after summing each currency. */
export function valuation(positions:Map<string,number>,list:Series[]) {
  const sums=new Map<string,bigint>()
  const scale=10n**12n
  let excluded=0
  for(const [id,count] of positions){
    const item=list.find(i=>i.instrumentId===id)
    const q=item?.observations[item.observations.length-1]
    const price=decimal(q?.value??'')
    if(!item||!q?.observedOn||!price||!Number.isSafeInteger(count)||count<=0){
      excluded++
      continue
    }
    sums.set(item.unit,(sums.get(item.unit)??0n)+BigInt(count)*price.n*(scale/price.scale))
  }
  const subtotals=[...sums].map(([unit,sum])=>{
    const cents=(sum*100n+scale/2n)/scale
    return {unit,value:String(cents/100n)+','+String(cents%100n).padStart(2,'0')}
  })
  return {subtotals,excluded}
}
