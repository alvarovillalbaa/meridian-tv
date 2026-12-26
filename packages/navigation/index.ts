import type { Camera } from '../atlas/geography'

export const sections = ['Atlas','Pulse','Ticker'] as const
export type Section = typeof sections[number]
export type Page = 'home'|'places'|'search'|'region'|'country'|'place'|'event'|'series'|'chart'|
  'sources'|'source'|'settings'|'confirm'|'filters'|'view'|'explore'|'group'|'lab'|'follow'|'server'|'map'|
  'routes'|'route:edit'|'route:tour'|'route:add'|'ambient'|'route:ambient'|'history'|
  'exchanges'|'watchlist'|'alerts'|'threshold'|'portfolio'|
  'questions'|'brief'|'play'|'transcript'|'positions'|'reference'

export interface View {
  section:Section
  page:Page
  placeId:string
  eventId:string
  instrumentId:string
  focus:string
  panelFocus:string
  camera:Camera
  region:string
  topic:string
  country:string
  placeFilter:string
  following:boolean
  query:string
  source:string
  group:string[]
  days:number
  date:string
  scroll:number
  program?:{ entries:string[], index:number, elapsed:number, playing:boolean, assisted:boolean }
  question?:string
}
function initial(section:Section):View {
  return {section,page:'home',placeId:'',eventId:'',instrumentId:'',focus:'',panelFocus:'',
    camera:{lon:121,lat:24,zoom:0},region:'',topic:'',country:'',placeFilter:'',following:false,
    query:'',source:'',group:[],days:30,date:'',scroll:0}
}
export class Navigation {
  current:View
  private stack:View[]=[]
  constructor(section:Section='Atlas') { this.current=initial(section) }
  get depth(){return this.stack.length}
  open(page:Page,changes:Partial<View>={}) {
    const v=this.current
    this.stack.push({...v,camera:{...v.camera}})
    if(this.stack.length>20) this.stack.shift()
    this.current={...v,focus:'',panelFocus:'',scroll:0,page,...changes}
  }
  tab(section:Section) {
    const {camera,placeId}=this.current
    this.stack=[]
    this.current={...initial(section),placeId,camera}
  }
  back() {
    const parent=this.stack.pop()
    if(parent) this.current=parent
    else if(this.current.page!=='home') this.tab(this.current.section)
    else return false
    return true
  }
}

// Each row describes a horizontal run of controls. Prefer stable keys when
// content changes so a new headline never takes the current one's focus.
export function neighbor(rows:string[][],id:string,dx:number,dy:number) {
  const y=rows.findIndex(row=>row.includes(id))
  if(y===-1) return rows[0]?.[0]
  const x=rows[y].indexOf(id)
  const target=rows[y+dy]
  if(!target) return
  return target[Math.min(target.length-1,Math.max(0,x+dx))]
}
