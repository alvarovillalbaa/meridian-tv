import { places, type Place } from './catalog'
import type { Camera } from './geography'
import type { Series, Story } from '../domain'

export const findPlace = (id: string) => places.find(p => p.placeId === id)
export const editorial = ['place:tokyo', 'place:sydney', 'place:auckland']
export const references: Record<string,string> = {
  'place:tokyo':'GO TOKYO · gotokyo.org/en/plan/tokyo-outline/',
  'place:sydney':'City of Sydney · cityofsydney.nsw.gov.au/guides/city-at-a-glance',
  'place:auckland':'Te Ara · teara.govt.nz/en/society/page-2',
}
export const notes: Record<string, string> = {
  'place:tokyo':'Tokio está en el sur de la región de Kanto. Desde esta orilla del Pacífico, el recorrido cruza el ecuador hacia Australia.',
  'place:sydney':'Sídney mira al Pacífico desde la costa oriental de Australia. El siguiente salto cruza el mar de Tasmania.',
  'place:auckland':'En la Isla Norte de Nueva Zelanda, Auckland queda a poco más de cinco grados de longitud del meridiano 180°.',
}

export type Category = 'places' | 'events' | 'markets'
export const categories: Record<Category, string> = {places:'Lugares', events:'Titulares', markets:'Mercados'}
export const categoryKeys = Object.keys(categories) as Category[]
export interface RouteSettings {
  version: 1
  stars: string[]
  stops: string[]
  zoom: Camera['zoom']
  seconds: 15 | 30 | 60
  showStrip: boolean
  categories: Category[]
}

function ids(input: unknown, limit: number) {
  if (!Array.isArray(input)) return []
  return [...new Set(input.filter((id): id is string =>
    typeof id === 'string' && /^place:[a-z0-9-]{1,60}$/.test(id)))].slice(0, limit)
}

export function readRoutes(raw?: string | null): RouteSettings {
  let saved: Partial<RouteSettings> = {}
  try {
    const data = JSON.parse(raw || '{}')
    if (data?.version === 1) saved = data
  } catch { /* Corrupt preferences start a new local route. */ }
  const enabled = Array.isArray(saved.categories)
    ? categoryKeys.filter(c => saved.categories?.includes(c)) : categoryKeys
  return {
    version:1,
    stars:ids(saved.stars, places.length).filter(id => !!findPlace(id)),
    // Keep retired IDs visible in the editor so their positions can be repaired.
    stops:ids(saved.stops, 8),
    zoom:saved.zoom === 0 || saved.zoom === 2 ? saved.zoom : 1,
    seconds:saved.seconds === 15 || saved.seconds === 60 ? saved.seconds : 30,
    showStrip:saved.showStrip === true,
    categories:enabled.length ? [...enabled] : ['places'],
  }
}

export function reorder(stops:string[], index:number, offset:-1|1) {
  const other=index+offset
  if (!stops[index] || !stops[other]) return stops
  const next=stops.slice()
  next[index]=stops[other]
  next[other]=stops[index]
  return next
}

export function journey(stops:string[]) {
  return stops.map(findPlace).filter((p):p is Place => !!p)
}

export type Card = {id:string, place:Place} | {id:string, event:Story} | {id:string, series:Series}

/** Only public catalog, event and instrument records enter the ambient queue.
 * No follows, favorite order, saved routes or holdings are consulted. */
export function ambientCards(enabled:Category[], events:Story[], series:Series[],
  fresh:(source:string)=>boolean, now:number):Card[] {
  const lists:Card[][]=[]
  const local=places.map(place=>({id:place.placeId,place}))
  if(enabled.includes('places')) lists.push(local)
  if(enabled.includes('events')) lists.push(events.filter(e=>
    e.sourceId && fresh(e.sourceId) && !e.scheduledAt && e.occurredAt && Date.parse(e.occurredAt)<=now
  ).map(event=>({id:event.eventId,event})))
  if(enabled.includes('markets')) lists.push(series.filter(s=>
    s.sourceId && fresh(s.sourceId) && s.observations.length
  ).map(item=>({id:item.instrumentId,series:item})))
  // Repeat shorter categories so a single active market can alternate with many places.
  const length=Math.max(0,...lists.map(l=>l.length))
  if (!length) return local
  return Array.from({length},(_,i)=>lists.filter(l=>l.length).map(l=>l[i%l.length])).flat()
}

// NOAA/NWS National Hurricane Center. Katrina AL122005, Table 1 (best track).
// https://www.nhc.noaa.gov/data/tcr/AL122005_Katrina.pdf#page=17
// NWS data are in the public domain. https://www.weather.gov/disclaimer
// Each cut is limited to the four six-hourly estimates on that date.
// No contemporary borders, settlement names or coastlines are projected backward.
export const snapshots = [
  {day:'2005-08-27', points:[
    {hour:'00',lat:24.6,lon:-83.3,mb:959}, {hour:'06',lat:24.4,lon:-84.0,mb:950},
    {hour:'12',lat:24.4,lon:-84.7,mb:942}, {hour:'18',lat:24.5,lon:-85.3,mb:948},
  ]},
  {day:'2005-08-28', points:[
    {hour:'00',lat:24.8,lon:-85.9,mb:941}, {hour:'06',lat:25.2,lon:-86.7,mb:930},
    {hour:'12',lat:25.7,lon:-87.7,mb:909}, {hour:'18',lat:26.3,lon:-88.6,mb:902},
  ]},
]
export function archive(day:string, compare:boolean) {
  const current=snapshots.find(s=>s.day===day)
  if(!current) return []
  return compare && snapshots.length>1 ? snapshots.slice() : [current]
}
