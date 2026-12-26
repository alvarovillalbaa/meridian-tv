import { places, type Place } from '../../../packages/atlas/catalog'
import {
  ambientCards, archive, categories, categoryKeys, editorial, findPlace, journey,
  notes, readRoutes, references, reorder, snapshots, type Card,
} from '../../../packages/atlas/journey'
import type { Key } from '../../../packages/webos'
import type { Context } from './context'
import { quote, t } from './language'
import { button as btn, el, heading, meta, row, text } from './ui'

const storageKey='meridian.routes'
const zoomName=(zoom:number)=>t(['Mundo','Región','Lugar'][zoom],['World','Region','Place'][zoom])
const name=(p:Place)=>p.scope==='city'?p.name+' · '+p.country:p.name
const coord=(value:number)=>Math.abs(value).toFixed(1).replace('.',t(',','.'))+'°'
function description(p:Place) {
  const [lon,lat]=p.cameraTarget
  return p.region+' · '+coord(lat)+(lat<0?' S':' N')+' · '+coord(lon)+(lon<0?t(' O',' W'):' E')
}

/** A local dated grid, never a layer over the modern globe. */
function plotHistory(cuts:typeof snapshots) {
  const box=document.createElement('div')
  box.id='archive'
  box.style.cssText='position:absolute;inset:0;display:flex;align-items:center'
  const ns='http://www.w3.org/2000/svg'
  const svg=document.createElementNS(ns,'svg')
  svg.setAttribute('viewBox','0 0 860 660')
  svg.setAttribute('width','100%')
  svg.setAttribute('role','img')
  svg.setAttribute('aria-label',t('Centro de Katrina. ','Center of Hurricane Katrina. ')+cuts.flatMap(c=>c.points.map(p=>
    c.day+' '+p.hour+' UTC, '+coord(p.lat)+' N, '+coord(p.lon)+t(' O, ',' W, ')+p.mb+' mb')).join('. '))
  const add=(tag:string,attrs:Record<string,string|number>,label?:string)=>{
    const node=document.createElementNS(ns,tag)
    for(const [k,v] of Object.entries(attrs)) node.setAttribute(k,String(v))
    if(label) node.textContent=label
    svg.appendChild(node)
  }
  const x=(lon:number)=>102+(lon+90)*88
  const y=(lat:number)=>517-(lat-23)*97
  add('rect',{x:102,y:32,width:704,height:485,fill:'#102235',rx:8})
  for(let lon=-90;lon<=-82;lon+=2){
    add('path',{d:'M'+x(lon)+' 32v485',stroke:'#50758c'})
    add('text',{x:x(lon),y:561,fill:'#b0c7dc','font-size':26,'text-anchor':'middle'},-lon+t('° O','° W'))
  }
  for(let lat=23;lat<=28;lat++){
    add('path',{d:'M102 '+y(lat)+'h704',stroke:'#50758c'})
    add('text',{x:88,y:y(lat)+8,fill:'#b0c7dc','font-size':26,'text-anchor':'end'},lat+'° N')
  }
  for(const cut of cuts){
    const first=cut.day===snapshots[0].day
    const color=first?'#89f5d7':'#ffca79'
    add('polyline',{points:cut.points.map(p=>x(p.lon)+','+y(p.lat)).join(' '),
      fill:'none',stroke:color,'stroke-width':5,'stroke-dasharray':first?'none':'10 7'})
    for(const point of cut.points){
      add('circle',{cx:x(point.lon),cy:y(point.lat),r:10,fill:color,stroke:'#071627','stroke-width':3})
      add('text',{x:x(point.lon),y:y(point.lat)+(first?43:-21),fill:color,
        'font-size':26,'text-anchor':'middle'},point.hour)
    }
    add('text',{x:first?104:468,y:631,fill:color,'font-size':30,'font-weight':600},
      (first?'27':'28')+t(' ago · ',' Aug · ')+cut.points[3].mb+' mb')
  }
  box.appendChild(svg)
  if(!cuts.length) box.textContent=t('Sin cobertura para esta fecha.','No coverage for this date.')
  el('earth').appendChild(box)
}

export class Routes {
  private config=readRoutes()
  private timer?:number
  private inAmbient=false
  private paused=true
  private position=0
  private lastCard=''
  private isolated=false

  constructor(private ctx:Context) {
    if(ctx.prefs().remember){
      try { this.config=readRoutes(localStorage.getItem(storageKey)) }
      catch { /* Remain in memory when the storage API is blocked. */ }
    }
  }

  save() {
    try {
      if(this.ctx.prefs().remember) localStorage.setItem(storageKey,JSON.stringify(this.config))
      else localStorage.removeItem(storageKey)
      return true
    } catch { return false }
  }
  reset() {
    this.config=readRoutes()
    return this.save()
  }
  private changed() {
    if(this.ctx.prefs().remember&&!this.save()) this.ctx.notice(t('Solo esta sesión. No se pudo guardar la ruta.','Could not save your route. Changes will last for this session only.'))
    this.ctx.render()
  }
  get hideStrip() {
    const page=this.ctx.view().page
    return page==='history'||(page==='ambient'&&(!this.config.showStrip||
      this.ctx.instruments().some(i=>!this.ctx.fresh(i.sourceId))))
  }

  private cancel() {
    if(this.timer!==undefined) window.clearTimeout(this.timer)
    this.timer=undefined
  }
  hide() {
    this.cancel()
    this.paused=true
  }
  leave() {
    this.hide()
    this.inAmbient=false
    this.lastCard=''
    if(this.isolated) {
      document.getElementById('archive')?.remove()
      for(const id of ['globe','fallback','caption']) el(id).style.removeProperty('visibility')
      this.isolated=false
    }
  }
  dispose() { this.leave() }

  private star(p:Place) {
    const active=this.config.stars.includes(p.placeId)
    this.config.stars=active?this.config.stars.filter(id=>id!==p.placeId):[...this.config.stars,p.placeId]
    this.changed()
  }
  private stop(p:Place) {
    const ids=this.config.stops
    if(ids.includes(p.placeId)) this.config.stops=ids.filter(id=>id!==p.placeId)
    else if(ids.length<8) ids.push(p.placeId)
    else {this.ctx.notice(t('Ocho paradas como máximo. Quita una para añadir otra.','A route can have up to eight stops. Remove one to add another.'));return}
    this.changed()
  }
  actions(p:Place) {
    const star=this.config.stars.includes(p.placeId)
    const stop=this.config.stops.includes(p.placeId)
    row(btn('star',star?t('★ Guardado','★ Saved'):t('☆ Guardar','☆ Save'),()=>this.star(p),'',star),
      btn('stop',stop?t('Quitar de la ruta','Remove from route'):t('Añadir a mi ruta','Add to my route'),()=>this.stop(p),'',stop))
    row(btn('routes',t('Lugares y rutas','Places and routes'),()=>this.ctx.open('routes')))
  }

  private start(stops:string[],guide=false) {
    const available=journey(stops)
    if(!available.length){ this.ctx.notice(t('Repara la ruta para volver a recorrerla.','Edit this route to make it available again.'));return }
    if(stops.length!==available.length) this.ctx.notice(t('Se omiten las paradas retiradas. Puedes repararlas en Editar.','Unavailable stops will be skipped. Choose Edit to update the route.'))
    const v=this.ctx.view()
    this.ctx.open('route:tour',{group:stops.slice(),placeId:available[0].placeId,eventId:'',instrumentId:'',
      query:guide?'editorial':'personal',camera:{...v.camera,zoom:this.config.zoom}})
  }
  private index() {
    const c=this.config
    heading(t('Atlas  /  Rutas','Atlas  /  Routes'),t('Lugares y rutas','Places and routes'),this.ctx.prefs().remember?t('Guardado local activado','Saving on this TV'):t('Solo esta sesión · Activa «Recordar en esta TV» para conservar los cambios.','Session only · Turn on “Remember on this TV” to keep your changes.'))
    row(btn('pacific',t('De Tokio a Auckland','From Tokio to Auckland'),()=>this.start(editorial,true),t('Tres paradas junto al Pacífico','Three stops along the Pacific')))
    if(c.stops.length>=2) {
      const count=journey(c.stops).length
      row(btn('tour',t('Recorrer mi ruta','Start my route'),()=>this.start(c.stops),
        count+t(' paradas disponibles',count===1?' available stop':' available stops')))
    }
    row(btn('edit',c.stops.length?t('Editar mi ruta','Edit my route'):t('Crear una ruta','Create a route'),()=>this.ctx.open('route:edit'),t('De 2 a 8 paradas','2 to 8 stops')))
    text('h2',t('★ Lugares guardados','★ Saved places'))
    if(!c.stars.length) meta(t('Para empezar, abre un lugar y pulsa «☆ Guardar».','Open a place and choose “☆ Save” to get started.'))
    for(const p of journey(c.stars)){
      row(btn('visit:'+p.placeId,name(p),()=>this.ctx.visit(p)),btn('unstar:'+p.placeId,t('Quitar','Remove'),()=>this.star(p)))
    }
  }
  private edit() {
    const c=this.config
    heading(t('Atlas  /  Rutas','Atlas  /  Routes'),t('Mi ruta','My route'),c.stops.length+t(' de 8 paradas · Elige dos como mínimo.',' of 8 stops · Choose at least two.'))
    row(btn('add',t('Elegir paradas','Choose stops'),()=>this.ctx.open('route:add')),btn('zoom',t('Vista · ','View · ')+zoomName(c.zoom),()=>{
      c.zoom=c.zoom===2?0:c.zoom===0?1:2
      this.changed()
    }))
    if(c.stops.length>=2) row(btn('tour',t('Recorrer','Start route'),()=>this.start(c.stops)))
    c.stops.forEach((id,index)=>{
      const p=findPlace(id)
      text('h2',(index+1)+' · '+(p?name(p):t('Parada retirada','Stop unavailable')))
      const move=(offset:-1|1)=>{
        c.stops=reorder(c.stops,index,offset)
        this.ctx.view().focus='remove:'+id
        this.changed()
      }
      const buttons=[]
      if(index) buttons.push(btn('up:'+id,t('Subir','Move up'),()=>move(-1)))
      if(index+1<c.stops.length) buttons.push(btn('down:'+id,t('Bajar','Move down'),()=>move(1)))
      buttons.push(btn('remove:'+id,t('Quitar','Remove'),()=>{c.stops.splice(index,1);this.changed()}))
      row(...buttons)
    })
  }
  private add() {
    const c=this.config
    heading(t('Atlas  /  Mi ruta','Atlas  /  My route'),t('Elegir paradas','Choose stops'),c.stops.length+t(' de 8 · Atrás para ordenar.',' of 8 · Press Back to reorder.'))
    row(btn('done',t('Terminar','Done'),()=>this.ctx.back()))
    for(const p of places){
      const index=c.stops.indexOf(p.placeId)
      row(btn(p.placeId,(index>=0?(index+1)+' · ':'')+name(p),()=>this.stop(p),'',index>=0))
    }
  }
  private tour() {
    const v=this.ctx.view(), list=journey(v.group)
    const index=Math.max(0,list.findIndex(p=>p.placeId===v.placeId))
    const p=list[index]
    if(!p) {
      heading('Atlas',t('Sin paradas disponibles','No available stops'))
      row(btn('back',t('Volver','Back'),()=>this.ctx.back()))
      return
    }
    const next=list[index+1]
    heading(t('Ruta  /  ','Route  /  ')+(index+1)+t(' de ',' of ')+list.length,p.name,description(p))
    if(v.query==='editorial') text('p',notes[p.placeId])
    else text('p',p.scope==='city'?p.division+' · '+p.country:t('La cámara encuadra el país desde una posición de referencia.','The view is centered on a reference point for the country.'))
    row(btn('advance',next?t('Siguiente · ','Next · ')+next.name:t('Finalizar','Finish'),()=>{
      if(!next){this.ctx.back();return}
      v.placeId=next.placeId
      v.focus='advance'
      this.ctx.render()
    }))
    row(btn('detail',t('Abrir ficha','Open details'),()=>this.ctx.visit(p)))
    meta(t('Recorrido manual · Catálogo Meridian y mapa de Natural Earth, 1:110 M.','Manual tour · Meridian catalog and Natural Earth map, 1:110 M.'))
    if(v.query==='editorial') meta(references[p.placeId])
    row(btn('return',t('Volver al índice','Back to routes'),()=>this.ctx.back()))
    if(this.lastCard!==p.placeId) {
      this.lastCard=v.placeId=p.placeId
      this.ctx.fly(...p.cameraTarget)
    }
  }

  private options() {
    const c=this.config
    heading(t('Ajustes  /  Pantalla compartida','Settings  /  Shared screen'),t('Recorrido automático','Automatic tour'),t('Sin sonido · Solo contenido público','Silent · Public content only'))
    row(...([15,30,60] as const).map(s=>btn('delay:'+s,s+' s',()=>{c.seconds=s;this.changed()},'',s===c.seconds))).classList.add('keys')
    for(const id of categoryKeys){
      const enabled=c.categories.includes(id)
      row(btn(id,t(categories[id],{places:'Places',events:'Headlines',markets:'Markets'}[id]),()=>{
        if(enabled&&c.categories.length===1){ this.ctx.notice(t('Selecciona al menos una categoría.','Select at least one category.'));return }
        c.categories=enabled?c.categories.filter(k=>k!==id):[...c.categories,id]
        this.changed()
      },'',enabled))
    }
    row(btn('band',t('Mostrar franja','Show ticker'),()=>{c.showStrip=!c.showStrip;this.changed()},'',c.showStrip))
    row(btn('start',t('Iniciar recorrido','Start tour'),()=>this.ctx.open('ambient')))
  }
  private cards() {
    return ambientCards(this.config.categories,this.ctx.events(),this.ctx.instruments(),id=>this.ctx.fresh(id),this.ctx.clock())
  }
  private setPaused(value:boolean) {
    this.paused=value
    this.cancel()
    this.ctx.view().focus=value?'detail':'pause'
    this.ctx.render()
  }
  private advance(cards:Card[]) {
    this.position=(this.position+1)%cards.length
    this.lastCard=''
    this.ctx.render()
  }
  private ambient() {
    const v=this.ctx.view()
    if(!this.inAmbient){
      this.inAmbient=true
      this.paused=!!v.focus||this.ctx.prefs().paused||this.ctx.prefs().reduced||document.hidden
      if(!v.focus) this.position=0
    }
    const cards=this.cards()
    const previous=cards[this.position]
    const keep=previous?.id===this.lastCard?this.position:cards.findIndex(c=>c.id===this.lastCard)
    this.position=keep>=0?keep:this.position%cards.length
    const item=cards[this.position]
    const title=t('Ambiente  /  ','Ambient  /  ')+(this.paused?t('En pausa','Paused'):this.config.seconds+' s')
    let open:()=>void
    let target:number[]|undefined
    v.placeId=v.eventId=v.instrumentId=''
    if('place' in item){
      const p=item.place
      heading(title,p.name,description(p))
      meta(t('Catálogo Meridian · Natural Earth 1:110 M · ','Meridian catalog · Natural Earth 1:110 M · ')+this.ctx.fmt(new Date(this.ctx.clock()).toISOString()))
      target=p.cameraTarget
      v.placeId=p.placeId
      open=()=>this.ctx.visit(p)
    }else if('event' in item){
      const e=item.event
      heading(title,e.title,this.ctx.fmt(e.occurredAt)+' · '+(this.ctx.live()?e.sourceId:t('Caso ficticio','Fictional example')))
      if(e.summary) text('p',e.summary)
      target=e.geometry?.coordinates||findPlace(e.placeId||'')?.cameraTarget
      v.eventId=e.eventId
      v.placeId=e.placeId||''
      open=()=>this.ctx.readStory(e)
    }else{
      const s=item.series, q=quote(s)
      heading(title,s.name,this.ctx.fmt(q.date)+' · '+(this.ctx.live()?s.sourceId:t('Caso ficticio','Fictional example')))
      text('p',q.value+' '+s.unit,'value')
      if(q.change) meta(t('Variación calculada por Meridian · ','Change calculated by Meridian · ')+q.change)
      v.instrumentId=s.instrumentId
      open=()=>this.ctx.showSeries(s.instrumentId)
    }
    if(this.lastCard!==item.id){
      this.lastCard=item.id
      if(target) this.ctx.fly(target[0],target[1])
    }
    if(this.paused) {
      row(btn('detail',t('Abrir ficha','Open details'),()=>{
        if(!this.cards().some(c=>c.id===item.id)){this.ctx.render();return}
        open()
      }),btn('advance',t('Siguiente','Next'),()=>this.advance(cards)))
      row(btn('resume',t('Reanudar','Resume'),()=>this.setPaused(false)),btn('settings',t('Ajustes','Settings'),()=>this.ctx.open('route:ambient')))
    }else{
      row(btn('pause',t('Pausar','Pause'),()=>this.setPaused(true)))
      if(!document.hidden&&this.timer===undefined) this.timer=window.setTimeout(()=>{
        this.timer=undefined
        if(!this.paused&&!document.hidden&&this.ctx.view().page==='ambient') this.advance(cards)
      },this.config.seconds*1000)
    }
  }
  private history() {
    const v=this.ctx.view()
    if(!v.date||!v.date.startsWith('2005-08-')) v.date=snapshots[0].day
    const compare=v.query==='compare'
    const cuts=archive(v.date,compare)
    this.isolated=true
    for(const id of ['globe','fallback','caption']) el(id).style.visibility='hidden'
    document.getElementById('archive')?.remove()
    plotHistory(cuts)
    heading(t('Archivo  /  Agosto de 2005','Archive  /  August 2005'),'Katrina',t('Golfo de México · Posiciones del centro cada seis horas · UTC','Gulf of Mexico · Center positions every six hours · UTC'))
    const dates=[...snapshots.map(s=>s.day),'2005-08-30']
    row(...dates.map(day=>btn('day:'+day,day.slice(-2)+t(' ago',' Aug'),()=>{
      v.date=day
      v.query=''
      this.ctx.render()
    },'',day===v.date))).classList.add('keys')
    if(cuts.length) {
      for(const cut of cuts){
        const p=cut.points[3]
        meta(cut.day.slice(-2)+t(' ago, 18 UTC · ',' Aug, 18 UTC · ')+coord(p.lat)+' N · '+coord(p.lon)+t(' O · ',' W · ')+p.mb+' mb')
      }
      if(snapshots.length>1) row(btn('compare',compare?t('Ver una fecha','View one date'):t('Comparar 27 y 28 de agosto','Compare 27 and 28 August'),()=>{
        v.query=compare?'':'compare'
        this.ctx.render()
      },'',compare))
    } else meta(t('No hay observaciones para este día en el archivo local.','The local archive has no observations for this date.'))
    meta(t('NOAA / NHC · AL122005 · Tabla 1, pág. 17 · Datos de dominio público.','NOAA / NHC · AL122005 · Table 1, p. 17 · Public domain data.'))
    meta('nhc.noaa.gov/data/tcr/AL122005_Katrina.pdf')
    meta(t('Mapa de Meridian. Los segmentos unen estimaciones. Se conserva el nombre de la región en 2005 y se omiten costas y fronteras actuales.','Map by Meridian. Lines connect estimated positions. The region keeps its 2005 name. Modern coastlines and borders are omitted.'))
    row(btn('today',t('Volver a hoy','Back to today'),()=>this.ctx.back()))
  }
  key(key:Key) {
    if(this.ctx.view().page==='ambient'&&!this.paused&&key!=='back'){
      this.setPaused(true)
      return true
    }
    return false
  }
  render(page:string) {
    switch(page){
      case 'routes':this.index();break
      case 'route:edit':this.edit();break
      case 'route:add':this.add();break
      case 'route:tour':this.tour();break
      case 'route:ambient':this.options();break
      case 'ambient':this.ambient();break
      case 'history':this.history();break
    }
  }
}
