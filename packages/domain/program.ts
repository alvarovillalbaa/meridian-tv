import type { Place } from '../atlas/catalog'
import { categories, demo, quote, type Series, type Story } from './index'

export interface SceneText { start:number, end:number, text:string }
export interface Clip {
  key:string
  title:string
  credit:string
  duration:number
  parts:SceneText[]
  target?:number[]
  voice:boolean
  event?:Story
  series?:Series
  place?:Place
  assisted?:string[]
}

export function clipKey(item:Story|Series|Place){
  if('eventId' in item)return JSON.stringify(['e',item.eventId,item.sourceId,item.revision,item.updatedAt])
  if('instrumentId' in item){
    const q=quote(item)
    return JSON.stringify(['s',item.instrumentId,item.sourceId,q.date,q.value,item.observedAt])
  }
  return JSON.stringify(['p',item.placeId])
}

function sequence(lines:string[]) {
  const edges=[0,6,18,25,30]
  return lines.map((text,i)=>({text,start:edges[i],end:edges[i+1]})).filter(p=>p.text)
}

export function eventClip(e:Story,place:Place|undefined,fmt:(day:string)=>string):Clip {
  const credit=e.issuer||(e.network?'USGS · '+e.network:demo.source.name)
  const date=fmt(e.scheduledAt||e.occurredAt||e.updatedAt)
  const kind=e.status||(e.scheduledAt?'Previsto':e.review==='automatic'?'Preliminar':e.review?'Revisado':'')
  const where=place?.name||(e.geometry?e.geometry.coordinates.slice().reverse().join('°, ')+'°':'Ámbito global')
  const context=e.magnitude!==undefined?'Magnitud '+String(e.magnitude).replace('.',',')+' · '+e.depthKm+' km de profundidad':
    e.effectiveOn?'Fecha efectiva · '+fmt(e.effectiveOn):e.referencePeriod||(e.summary?e.title:'')
  const lines=[
    categories[e.category]+' · '+where,
    [kind,e.summary||e.title,date].filter(Boolean).join(' · '),
    context,
    [kind,credit,'Revisión '+fmt(e.updatedAt)].filter(Boolean).join(' · ')
  ]
  const parts=sequence(lines)
  // Without a separate context section, go straight to the source credit.
  if(!context)Object.assign(parts[parts.length-1],{start:18,end:23})
  return {key:clipKey(e),title:e.title,credit,duration:context?30:23,parts,event:e,
    voice:e.voice===true||e.sourceId==='demo:local',target:e.geometry?.coordinates||place?.cameraTarget,assisted:e.assisted}
}

export function marketClip(i:Series,fmt:(day:string)=>string):Clip {
  const q=quote(i)
  const credit=i.issuer||(i.sourceId==='ecb'?'Banco Central Europeo':demo.source.name)
  return {key:clipKey(i),title:i.name,credit,duration:18,series:i,voice:i.voice===true||i.sourceId==='demo:local',
    parts:sequence([i.name+' · '+fmt(q.date),q.value+' '+i.unit+(q.change?' · '+q.change+' (Meridian)':'')+' · '+credit])}
}
export function placeClip(p:Place):Clip {
  const credit='Catálogo Meridian · Natural Earth'
  return {key:clipKey(p),title:p.name,credit,duration:18,place:p,voice:true,target:p.cameraTarget,
    parts:sequence([[p.name,p.division,p.scope==='city'?p.country:'',p.region].filter(Boolean).join(' · '),
      'Centro de la vista · Latitud '+p.cameraTarget[1]+'° · Longitud '+p.cameraTarget[0]+'° · '+credit])}
}
export function digest(news:Clip[],prices:Clip[],locations:Clip[]) {
  const result:Clip[]=[]
  // Include each available category before taking another item from it.
  for(const group of [news.slice(0,1),locations.slice(0,1),prices.slice(0,1),news.slice(1),locations.slice(1),prices.slice(1)]){
    for(const clip of group) {
      if(result.length>=5)return result
      if(!result.some(c=>c.key===clip.key))result.push(clip)
    }
  }
  return result
}
export function currentPart(clip:Clip,seconds:number) {
  return clip.parts.find(p=>p.start<=seconds&&seconds<p.end) || clip.parts[clip.parts.length-1]
}
