import scenario from '../../docs/examples/japon.json'
import { DAY, isoDay, targetOpen } from '../../services/feeds/calendar'
import type { Observation, Quake } from '../../services/feeds/types'

import type { Market, TopicEvent } from '../../services/feeds/extensions'

export type Story = Partial<Omit<TopicEvent, 'geometry'|'category'>> & Omit<Partial<Quake>, 'sourceId'|'placeId'|'category'|'geometry'|'review'> & {
  review?: string
  eventId: string
  title: string
  category: string
  placeId: string | null
  scheduledAt?: string
  updatedAt: string
  sourceId: string
  geometry: { type: string, coordinates: number[] } | null
}
export type Series = typeof scenario.instruments[number] & Partial<Omit<Market,'kind'>>
export const demo = scenario
export const demoTime = Date.parse(demo.asOf)
export const categories: Record<string,string> = { economy:'Economía', earthquake:'Sismos', space:'Espacio', climate:'Clima', science:'Ciencia', geopolitics:'Geopolítica' }
export function links(id: string, events: Story[], series: Series[], now: number,
  edges: (typeof demo.relationships[number] & {expiresAt?:string})[] = demo.relationships) {
  const valid = new Set([demo.source.sourceId, ...demo.places.map(p=>p.placeId),
    ...events.filter(e=>e.sourceId===demo.source.sourceId).map(e=>e.eventId),
    ...series.filter(i=>i.sourceId===demo.source.sourceId).map(i=>i.instrumentId)])
  return edges.filter(r => (r.from === id || r.to === id) && valid.has(r.from) && valid.has(r.to) &&
    valid.has(r.evidence) && r.reason.trim() && (!r.expiresAt || Date.parse(r.expiresAt)>now) &&
    !events.some(e=>e.eventId===r.evidence && e.revision!==r.revision))
    .map(r=>({target:r.from===id?r.to:r.from, reason:r.reason}))
}

export const numberES = (n: number, precision=2) => n.toLocaleString('es-ES',{
  minimumFractionDigits:precision, maximumFractionDigits:precision
})
export function decimal(value: string) {
  if (!/^\d{1,15}(\.\d{1,12})?$/.test(value)) return
  const [whole, fraction=''] = value.split('.')
  return { n:BigInt(whole+fraction), scale:10n**BigInt(fraction.length) }
}
// Keep the observation intact. Round the ratio once, to hundredths of one percent.
export function variation(previous?: string, current?: string) {
  const a = decimal(previous??''), b = decimal(current??'')
  if(!a?.n || !b) return ''
  const base = a.n*b.scale, diff = b.n*a.scale-base
  const absolute = ((diff<0n?-diff:diff)*10000n+base/2n)/base
  const prefix = absolute===0n ? '' : diff>0n ? '+' : '−'
  return prefix+String(absolute/100n)+','+String(absolute%100n).padStart(2,'0')+' %'
}
export function quote(series:Series) {
  const rows=series.observations, current=rows[rows.length-1], prior=rows[rows.length-2]
  const valid = current && decimal(current.value)
  return {
    value:valid ? current.value.replace('.',',') : 'Sin datos',
    date:valid ? current.observedOn : '',
    change:valid && series.comparable!==false ? variation(prior?.value,current.value) : ''
  }
}

export function windowOf(rows: Observation[], days:number) {
  if(!rows.length) return []
  const start = Date.parse(rows[rows.length-1].observedOn) - (days-1)*DAY
  return rows.filter(r=>Date.parse(r.observedOn)>=start)
}
export function chart(rows: Observation[],useTarget=true) {
  const values=rows.map(o=>Number(o.value))
  const low=Math.min(...values), high=Math.max(...values)
  const times=rows.map(o=>Date.parse(o.observedOn))
  return rows.map((row,i)=>{
    let gap=false
    for(let d=times[i-1]+DAY;d<times[i];d+=DAY) if(!useTarget||targetOpen(isoDay(d))) { gap=true; break }
    return {
      x:times.length===1 ? 360 : 16+688*(times[i]-times[0])/(times[times.length-1]-times[0]),
      y:low===high ? 86 : 156-140*(values[i]-low)/(high-low), gap, ...row
    }
  })
}
export function distanceKm(a:number[],b:number[]) {
  const rad=Math.PI/180
  const h=Math.sin((a[1]-b[1])*rad/2)**2+Math.cos(a[1]*rad)*Math.cos(b[1]*rad)*Math.sin((a[0]-b[0])*rad/2)**2
  return 12742*Math.asin(Math.min(1,Math.sqrt(h)))
}
export function order(events:Story[], followed:(e:Story)=>boolean) {
  return events.filter(e=>e.sourceId).sort((a,b)=>{
    if(a.scheduledAt || b.scheduledAt) {
      if(!a.scheduledAt || !b.scheduledAt) return a.scheduledAt ? 1 : -1
      return a.scheduledAt.localeCompare(b.scheduledAt) || a.eventId.localeCompare(b.eventId)
    }
    return Number(followed(b))-Number(followed(a)) ||
      (b.occurredAt??b.updatedAt).localeCompare(a.occurredAt??a.updatedAt) || a.eventId.localeCompare(b.eventId)
  })
}
