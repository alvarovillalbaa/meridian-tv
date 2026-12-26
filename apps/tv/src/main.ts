import { Atlas, places, searchPlaces, stressMarkers, type Marker, type Place } from '../../../packages/atlas'
import { demo, demoTime, categories, links, order, distanceKm, type Story, type Series } from '../../../packages/domain'
import { Live, status } from '../../../packages/domain/live'
import { t, categoryLabel, sourceLabel, quote, setLanguage, english } from './language'
import { Navigation, sections, type Page, type Section, type View } from '../../../packages/navigation'
import { remote, exit, defaults, persist, restore, type Key } from '../../../packages/webos'
import { ExtraFeeds, offlineNews, offlineSeries, sourceState } from '../../../packages/domain/extensions'
import { sourceQR } from '../../../packages/domain/source-qr'
import { Routes } from './routes'
import { Markets } from './markets'
import { Stories } from './stories'
import type { Context } from './context'
import { Controls, button as btn, el, heading, meta, panel, row, text } from './ui'
import { Motion } from './camera'
import { historyChart } from './chart'

declare const __API_ORIGIN__: string
const start=performance.now()
const atlas=new Atlas(el('globe'))
let prefs=restore()
setLanguage(prefs.language)
let api=__API_ORIGIN__
let live:Live|undefined
let extra:ExtraFeeds|undefined
let nav=new Navigation(prefs.entry)
const view=()=>nav.current
const controls=new Controls(view)
const motion=new Motion(()=>view().camera,draw)
const layers={place:true,event:true,market:true,solar:false}
const stress=stressMarkers()
const regions=[...new Set(places.map(p=>p.region))]
let spinning=false, rotation=0, startup=0, booted=false, saved=true
let lastNotice=0
let stableOrder:string[]=[]
let newItems=false
const findPlace=(id:string)=>places.find(p=>p.placeId===id)
const selected=()=>findPlace(view().placeId)
const clock=()=>live?Date.now():demoTime
const events=():Story[]=>live?[...live.recent(clock()),...extra?.data.events??[]]:offlineNews
const instruments=():Series[]=>live?[...live.instrument?[live.instrument]:[],...extra?.data.instruments??[]]:offlineSeries
const related=(id:string)=>live?[]:links(id,events(),instruments(),clock())
const instrument=(id:string)=>instruments().find(i=>i.instrumentId===id)
const story=(id:string)=>events().find(e=>e.eventId===id)
const nowEvent=()=>story(view().eventId)
const fmt=(value?:string|null)=>{
  if(!value) return t('Sin fecha','No date')
  const civil=value.length===10
  const date=new Date(value)
  if(!Number.isFinite(date.getTime())) return t('Sin fecha','No date')
  return date.toLocaleString(t('es-ES','en-GB'),{day:'numeric',month:'short',year:'numeric',
    timeZone:civil||prefs.utc?'UTC':undefined,...(civil?{}:{hour:'2-digit',minute:'2-digit'})})+(prefs.utc&&!civil?' UTC':'')
}
function coords(lon:number,lat:number){
  return Math.abs(lat).toFixed(2)+'° '+(lat<0?'S':'N')+' · '+Math.abs(lon).toFixed(2)+'° '+(lon<0?t('O','W'):'E')
}
function state(id:string){
  if(!live)return t('Demostración','Demo')
  if(id==='usgs'||id==='ecb'){
    const source=live.sources[id]
    if(source?.status==='ok'&&!live.verified.has(id))return t('Comprobando…','Checking…')
    return source?sourceLabel(status(source,clock())):t('Consultando…','Loading…')
  }
  const s=extra?.data.sources.find(x=>x.sourceId===id)
  return s?sourceLabel(sourceState(s,clock())):t('Sin cobertura','No coverage')
}
function fresh(id:string){
  if(!live)return id===demo.source.sourceId
  if(id==='usgs'||id==='ecb'){
    if(!live.verified.has(id))return false
    const s=live.sources[id]
    if(!s?.fetchedAt||!s.expiresAt||!(Date.parse(s.expiresAt)>clock())||Date.parse(s.fetchedAt)>clock()+300000)return false
    return ['ok','partial'].includes(status(s,clock()))
  }
  return extra?.data.sources.some(s=>s.sourceId===id&&['ok','partial'].includes(sourceState(s,clock())))??false
}
const context:Context={
  view,prefs:()=>prefs,live:()=>!!live,clock,fresh,events,instruments,fmt,back,render,notice,visit,readStory,showSeries,save,
  open:(page,changes)=>open(page as Page,changes),
  fly:(lon,lat)=>motion.fly(lon,lat,prefs.reduced||prefs.paused||atlas.profile==='list')
}
const routes=new Routes(context)
const markets=new Markets(context)
const stories=new Stories(context,near)
function checkAlerts(){
  if(view().page!=='history') markets.check()
}
function feedsChanged(){
  if(document.hidden)return
  checkAlerts()
  render()
}
function noStrip(){
  return routes.hideStrip||['play','transcript','portfolio'].includes(view().page)
}
function notice(label:string) {
  clearTimeout(lastNotice)
  el('notice').textContent=label
  lastNotice=window.setTimeout(()=>el('notice').textContent='',3000)
}
function follows(e:Story){
  return prefs.follow.includes(e.category)||prefs.follow.some(id=>near(e,id))
}
function near(e:Story,id:string){
  const p=findPlace(id)
  return e.placeId===id || !!(live&&p&&e.geometry&&distanceKm(e.geometry.coordinates,p.cameraTarget)<=500)
}
function filtered(){
  const {placeFilter,topic,following}=view()
  return order(events().filter(e=>(!placeFilter||near(e,placeFilter))&&(!topic||topic===e.category)),e=>following&&follows(e))
}
function markers(){
  const list:Marker[]=[]
  if(layers.place) for(const p of places) list.push({kind:'place',id:p.placeId,label:p.name,lon:p.cameraTarget[0],lat:p.cameraTarget[1]})
  if(layers.event||view().page==='map') for(const e of filtered()) {
    if(view().page==='ambient'&&!fresh(e.sourceId))continue
    if(e.geometry) {
      const point=view().page==='map'&&e.eventId===view().eventId?
        e.positions?.find(p=>p.at===view().date)?.coordinates:undefined
      const [lon,lat]=point||e.geometry.coordinates
      list.push({kind:'event',id:e.eventId,label:e.title,lon,lat})
    }
  }
  if(layers.market) for(const i of instruments()) for(const link of related(i.instrumentId)){
    const p=findPlace(link.target)
    if(p) list.push({kind:'market',id:i.instrumentId,label:i.name+' · '+link.reason,lon:p.cameraTarget[0],lat:p.cameraTarget[1]})
  }
  return list
}
let drawn:Marker[]=[]
function draw(moving=false){
  const v=view()
  const exploring=v.page==='explore'
  const selectedId=v.page==='series'?v.instrumentId:nowEvent()?.geometry?v.eventId:v.placeId
  atlas.draw({camera:v.camera,markers:drawn,selectedId,solarTime:layers.solar?clock():undefined,
    moving,exploring,highContrast:prefs.contrast})
  el('caption').textContent=exploring?coords(v.camera.lon,v.camera.lat):
    v.page==='lab'?atlas.profile.toUpperCase()+' · '+atlas.diagnostics.p95.toFixed(1)+' ms p95 · '+atlas.diagnostics.frames+t(' fotogramas',' frames'):
    v.page==='map'&&nowEvent()?.geometry?coords(v.camera.lon,v.camera.lat):''
  if(!moving) {
    const fallback=el('fallback')
    fallback.replaceChildren()
    if(atlas.profile==='list'){
      text('div',t('Atlas  /  Vista de lista','Atlas  /  List view'),'kicker',fallback)
      const context=drawn.find(m=>m.id===selectedId)
      for(const pin of [context,...drawn.filter(m=>m!==context)].slice(0,5)) if(pin) text('p',pin.label,'',fallback)
      text('small',t('La lista de lugares sigue disponible.','The places list is still available.'),'',fallback)
    }
  }
}
function selectMarker(ids:string[]) {
  const id=ids[0]
  if(ids.length>1) open('group',{group:ids})
  else if(findPlace(id)) visit(findPlace(id)!)
  else if(story(id)) readStory(story(id)!)
  else if(instrument(id)) showSeries(id)
  else open('view')
}
function halt() {
  spinning=false
  motion.stop()
}
function leave(){
  halt()
  routes.leave()
  markets.leave()
  stories.leave()
  if(view().page==='history'&&live){
    live.stop()
    extra?.stop()
    live.start()
    extra?.start()
  }
}
function enter(){
  if(['ambient','history','portfolio'].includes(view().page)){
    markets.hide()
    el('notice').textContent=''
  }
  render()
}
function open(page:Page,changes:Partial<View>={}) {
  leave()
  if(page==='home') stableOrder=[]
  nav.open(page,changes)
  enter()
}
function tab(section:Section) {
  leave()
  stableOrder=[]
  nav.tab(section)
  render()
}
function back() {
  const v=view()
  if(controls.outside()) {controls.focus(v.panelFocus);return}
  leave()
  if(nav.back()) enter()
  else exit()
}
function visit(p:Place) {
  open('place',{placeId:p.placeId,section:'Atlas',eventId:'',instrumentId:'',placeFilter:'',topic:''})
  motion.fly(...p.cameraTarget,prefs.reduced||prefs.paused||atlas.profile==='list')
}
function readStory(e:Story) {
  open('event',{eventId:e.eventId,placeId:e.placeId||'',section:'Pulse',instrumentId:''})
  const point=e.geometry?.coordinates||findPlace(e.placeId||'')?.cameraTarget
  if(point) motion.fly(point[0],point[1],prefs.reduced||prefs.paused||atlas.profile==='list')
}
function showSeries(id:string) {
  open('series',{instrumentId:id,section:'Ticker',date:''})
}
function update(values:Partial<View>={}) {
  Object.assign(view(),values)
  render()
}
function quick() {
  row(btn('settings',t('Ajustes','Settings'),()=>open('settings')),btn('sources',t('Fuentes','Sources'),()=>open('sources')))
}
function placeButton(p:Place) {
  return btn(p.placeId,p.name,()=>visit(p),p.division?p.division+' · '+p.country:p.region)
}
function keyboard(server:boolean) {
  const v=view()
  heading(server?t('Conexión','Connection'):t('Atlas  /  Buscar','Atlas  /  Search'), (server?'https://':'')+(v.query||(server?'…':t('Escribe un lugar','Enter a place name'))))
  const add=(letter:string)=>update({query:(v.query+letter).slice(0,server?120:40)})
  const rows=server?['abcdefghi','jklmnopqr','stuvwxyz.','0123456789','-:']:['ABCDEFGHI','JKLMNÑOPQ','RSTUVWXYZ']
  for(const chars of rows) row(...[...chars].map(c=>btn('letter:'+c,c,()=>add(c)))).classList.add('keys')
  const del=btn('erase',t('Borrar','Delete'),()=>update({query:v.query.slice(0,-1)}))
  if(server){
    row(del,btn('connect',t('Conectar','Connect'),()=>{
      try{
        const address=new URL('https://'+v.query)
        if(!address.hostname.includes('.')||address.username||address.password||address.pathname!=='/'||address.search||address.hash) throw Error()
        api=address.origin
        switchMode(true)
      }catch{notice(t('Introduce el dominio HTTPS de tu servicio Meridian.','Enter the HTTPS domain of your Meridian service.'))}
    }))
    meta(t('Solo esta sesión. Usa un servidor Meridian de confianza.','This session only. Use a trusted Meridian server.'))
  }else{
    row(btn('space',t('Espacio','Space'),()=>add(' ')),del)
    const result=searchPlaces(v.query)
    if(!result.length) meta(t('Sin coincidencias. Borra una letra o pulsa Atrás.','No matches. Delete a letter or press Back.'))
    for(const p of result) row(placeButton(p))
  }
}
function placeDetail(p:Place) {
  heading('Atlas  /  '+p.region,p.name,(p.division?p.division+' · '+p.country+' · ':'')+t('Catálogo Meridian','Meridian catalogue'))
  const headlines=events().filter(e=>near(e,p.placeId))
  const markets=related(p.placeId)
  if(!live&&!headlines.length&&!markets.length) meta(t('Sin cobertura en este escenario.','No coverage in this scenario.'))
  if(live) meta(t('Sismos a 500 km del centro de la vista · ','Earthquakes within 500 km of the centre · ')+state('usgs'))
  if(headlines[0]) row(btn('feature',headlines[0].title,()=>readStory(headlines[0]),t('Pulse · Destacado','Pulse · Featured')))
  if(headlines.length||live) row(btn('stories',t('Acontecimientos','Events'),()=>open('home',{section:'Pulse',topic:'',placeFilter:p.placeId}),headlines.length+t(' coincidencias',' matches')))
  if(markets.length) row(btn('markets',t('Mercados de la región','Regional markets'),()=>open('home',{section:'Ticker',placeFilter:p.placeId}),markets[0].reason))
  row(btn('explore',t('Explorar','Explore'),()=>open('explore')),btn('view',t('Vista','View'),()=>open('view')))
  row(btn('questions',t('Preguntas sobre el lugar','Questions about this place'),()=>open('questions',{question:'0'})))
  routes.actions(p)
  row(btn('places',t('Lugares','Places'),()=>open('places')))
}
function atlasHome() {
  heading(t('Atlas  /  Tierra','Atlas  /  Earth'),t('Explora el mundo','Explore the world'),places.length+t(' lugares · ',' places · ')+regions.length+t(' continentes',' continents'))
  row(btn('places',t('Lugares','Places'),()=>open('places')),btn('explore',t('Explorar','Explore'),()=>open('explore')))
  row(btn('view',t('Vista y capas','View and layers'),()=>open('view'),[t('Mundo','World'),t('Región','Region'),t('Lugar','Place')][view().camera.zoom]+' · '+atlas.profile.toUpperCase()))
  if(!live) row(btn('japan','Japón',()=>visit(findPlace('place:jp')!),t('Ruta destacada · La referencia del yen','Featured route · Yen reference rate')))
  else row(btn('quakes',t('Últimos sismos','Latest earthquakes'),()=>open('home',{section:'Pulse',topic:'earthquake'}),'USGS · '+state('usgs')))
  row(btn('routes',t('Lugares y rutas','Places and routes'),()=>open('routes')),btn('ambient',t('Recorrido automático','Ambient mode'),()=>open('ambient')))
  row(btn('brief',t('Mi resumen','My briefing'),()=>open('brief')),btn('history',t('Fecha · Archivo','Date · Archive'),()=>open('history',{query:'',date:''})))
  quick()
}
function viewOptions(){
  const v=view()
  heading('Atlas',t('Vista y capas','View and layers'),'Natural Earth · '+fmt(new Date(clock()).toISOString()))
  row(...(['3d','2d','list'] as const).map((mode,i)=>btn(mode,[t('Globo','Globe'),t('Plano','Flat map'),t('Lista','List')][i],()=>{
    atlas.setProfile(mode)
    draw()
    if(atlas.profile!==mode) notice(t('Se mantiene la vista disponible.','Keeping the available view.'))
    render()
  },'',atlas.profile===mode)))
  row(...([0,1,2] as const).map((zoom,i)=>btn('zoom'+zoom,[t('Mundo','World'),t('Región','Region'),t('Lugar','Place')][i],()=>{
    update({camera:{...v.camera,zoom}})
  },'',v.camera.zoom===zoom))).classList.add('keys')
  const titles={place:t('Lugares · verde','Places · green'),event:t('Acontecimientos · ámbar','Events · amber'),market:t('Mercados · lila','Markets · lilac'),solar:t('Luz solar aproximada','Approximate sunlight')}
  for(const name of Object.keys(titles) as (keyof typeof titles)[]){
    row(btn(name,titles[name],()=>{layers[name]=!layers[name];render()},name==='event'?(live?'24 h · USGS · '+state('usgs'):t('Escenario ficticio','Fictional scenario')):
      name==='market'?t('Solo referencias territoriales documentadas','Documented geographic links only'):'',layers[name]))
  }
  const all=markers()
  if(all.length) row(btn('pins',t('Ver lista de marcadores','View marker list'),()=>open('group',{group:all.map(m=>m.id)})))
  if(!live) row(btn('diagnostics',t('Prueba de rendimiento','Performance test'),()=>open('lab')))
}
function pulse(){
  const v=view()
  const region=findPlace(v.placeFilter)
  const list=filtered()
  let rows=list
  if(stableOrder.length && live) {
    const index=new Map(list.map(e=>[e.eventId,e]))
    rows=stableOrder.flatMap(id=>index.has(id)?[index.get(id)!]:[])
    newItems=list.some(e=>!stableOrder.includes(e.eventId))
  } else {
    stableOrder=list.map(e=>e.eventId)
    newItems=false
  }
  heading('Pulse  /  '+(region?.name||t('Mundo','World')),v.topic?categoryLabel(v.topic):t('Acontecimientos','Events'),
    live?t('Sismos · USGS M 4,5+ · 24 h · ','Earthquakes · USGS M 4.5+ · 24 h · ')+state('usgs')+(extra?.data.events.length?t(' · Canales temáticos',' · Topic channels'):''):t('Meridian · Escenario ficticio · ','Meridian · Fictional scenario · ')+fmt(demo.asOf))
  row(btn('filters',t('Filtros','Filters'),()=>open('filters')),btn('sort',v.following?t('Siguiendo','Following'):t('Recientes','Recent'),()=>{
    stableOrder=[]
    update({following:!v.following})
  }))
  if(!region&&!v.topic) row(btn('brief',t('Mi resumen','My briefing'),()=>open('brief')))
  if(newItems) row(btn('refresh',t('Ver novedades','Show new events'),()=>{stableOrder=[];render()}))
  if(region||v.topic||!list.length) row(btn('clear',region&&!v.topic?t('Ver todo el mundo','View the world'):t('Quitar filtros','Clear filters'),()=>{
    stableOrder=[]
    update({topic:'',placeFilter:'',focus:'filters'})
    notice(t('Mostrando todo el mundo','Showing all regions'))
  }))
  if(!list.length) meta(live&&state('usgs')!==t('Al día','Up to date')?state('usgs'):t('Sin coincidencias','No matches'))
  let upcoming=false
  for(const e of rows) {
    if(e.scheduledAt&&!upcoming){text('h2',t('Próximamente','Coming up'));upcoming=true}
    row(btn(e.eventId,e.title,()=>readStory(e),[categoryLabel(e.category),e.status,fmt(e.scheduledAt||e.occurredAt)].filter(Boolean).join(' · ')+(e.previousMagnitude!==undefined?t(' · Corregido',' · Corrected'):'')))
  }
  markets.pulseActions()
  quick()
}
function filters() {
  const v=view()
  const apply=(changes:Partial<View>)=>{
    nav.back()
    stableOrder=[]
    update({...changes,focus:'filters'})
  }
  heading('Pulse',t('Filtros','Filters'),live?t('El radio de búsqueda es de 500 km desde cada lugar.','Search within 500 km of each place.'):t('Elige un tema o un lugar.','Choose a topic or place.'))
  row(btn('all',t('Quitar filtros','Clear filters'),()=>apply({topic:'',placeFilter:''})))
  for(const id of Object.keys(categories)) if(!live||id==='earthquake'||events().some(e=>e.category===id))
    row(btn(id,categoryLabel(id),()=>apply({topic:v.topic===id?'':id}),'',v.topic===id))
  text('h2',t('Lugar','Place'))
  row(btn('world',t('Ver todo el mundo','View the world'),()=>{apply({placeFilter:''});notice(t('Mostrando todo el mundo','Showing all regions'))}))
  for(const p of places) row(btn(p.placeId,p.name,()=>apply({placeFilter:p.placeId}),p.division?p.country:'',v.placeFilter===p.placeId))
}
function eventDetail() {
  const e=nowEvent()
  if(!e) {
    heading('Pulse',live?.withdrawn.has(view().eventId)?t('Acontecimiento retirado','Event withdrawn'):t('Fuera de cobertura','Outside coverage'),t('Este acontecimiento ya no está en la lista activa.','This event is no longer on the active list.'))
    row(btn('back',t('Volver','Back'),back))
    return
  }
  const p=findPlace(e.placeId||'')
  const link=related(e.eventId).find(r=>instrument(r.target))
  const info=[p?.name,e.scheduledAt?t('Previsto','Scheduled'):'',fmt(e.scheduledAt||e.occurredAt),live?(e.issuer||'USGS')+' · '+state(e.sourceId):t('Caso ficticio','Fictional example')].filter(Boolean)
  heading('Pulse  /  '+categoryLabel(e.category),e.title,info.join(' · '))
  if(e.status)meta(e.status)
  if(e.summary&&e.category!=='earthquake') text('p',e.summary)
  if(e.referencePeriod)meta(t('Periodo · ','Period · ')+e.referencePeriod)
  if(e.effectiveOn)meta(t('Fecha efectiva · ','Effective date · ')+fmt(e.effectiveOn))
  if(e.studyUrl)meta(t('Estudio · ','Study · ')+e.studyUrl)
  if(e.geometry&&e.category==='earthquake'){
    const [lon,lat]=e.geometry.coordinates
    text('p',coords(lon,lat)+' · '+e.depthKm+t(' km de profundidad',' km deep'))
    meta(t('Magnitud ','Magnitude ')+String(e.magnitude).replace('.',t(',','.'))+' '+(e.magType||'')+' · '+(e.review==='automatic'?t('Preliminar','Preliminary'):t('Revisada','Reviewed')))
    if(e.previousMagnitude!==undefined) row(btn('revision',t('Actualización disponible','Update available'),()=>notice(t('Magnitud ','Magnitude ')+e.previousMagnitude+' → '+e.magnitude+' · '+fmt(e.updatedAt))))
  }
  if(link) meta(link.reason)
  const actions:HTMLButtonElement[]=[]
  if(link) actions.push(btn('toTicker',t('Ver en Ticker','View in Ticker'),()=>showSeries(link.target)))
  if(e.geometry||p) actions.push(btn('toAtlas',t('Ver en Atlas','View in Atlas'),()=>{
    if(e.geometry) {
      const [lon,lat]=e.geometry.coordinates
      layers.event=true
      open('map',{section:'Atlas',camera:{lon,lat,zoom:1}})
    } else if(p) visit(p)
  }))
  if(actions.length) row(...actions)
  if(e.positions?.length)row(btn('positions',t('Posiciones registradas','Recorded positions'),()=>open('positions')))
  stories.eventAction(e)
  row(btn('source',t('Fuente','Source'),()=>open('source',{source:e.sourceId}),
    (e.issuer||(e.network?'USGS · '+e.network:t(demo.source.name,'Meridian · Fictional scenario')))+t(' · Revisión ',' · Revision ')+fmt(e.updatedAt)))
  markets.eventActions(e)
}
function ticker() {
  const v=view(),p=findPlace(v.placeFilter)
  const available=instruments().filter(i=>!p||related(i.instrumentId).some(r=>r.target===p.placeId))
  heading('Ticker  /  '+(p?.name||'Global'),t('Mercados','Markets'),live?t('Referencia diaria BCE · ','ECB daily reference rate · ')+state('ecb'):t('Valores ficticios · ','Fictional values · ')+fmt(demo.asOf))
  if(!available.length) meta(t('Sin datos','No data'))
  for(const i of available){
    const q=quote(i)
    row(btn(i.instrumentId,i.name+(i.venue?' · '+i.venue:''),()=>showSeries(i.instrumentId),[q.value,i.unit,q.change,q.date&&fmt(q.date)].filter(Boolean).join(' · ')))
  }
  if(p) row(btn('all',t('Ver todo el mundo','View the world'),()=>update({placeFilter:''})))
  markets.tickerActions()
  quick()
}
function seriesDetail(){
  const v=view(),i=instrument(v.instrumentId)
  if(!i){heading('Ticker',t('Sin datos','No data'),state('ecb'));row(btn('back',t('Volver','Back'),back));return}
  const q=quote(i)
  heading('Ticker  /  '+(i.kind==='fx'?t('Divisas','Currencies'):i.kind==='index'?t('Índice','Index'):t('Acción','Equity')),i.name,
    (live?(i.issuer||t('Referencia diaria BCE','ECB daily reference rate'))+' · '+state(i.sourceId):t(demo.source.name,'Meridian · Fictional scenario'))+(q.date?' · '+fmt(q.date):''))
  const unit=i.unit.split('/')[0]
  text('p',q.date?(i.kind==='fx'?'1 EUR = ':'')+q.value+' '+unit:q.value,'value')
  if(q.change) {
    const up=q.change.startsWith('+'), down=q.change.startsWith('−')
    text('p',(up?t('Sube ','Up '):down?t('Baja ','Down '):t('Sin cambio ','Unchanged '))+q.change+t(' · Cálculo de Meridian',' · Calculated by Meridian'),up?'rise':down?'fall':'')
  }
  if((live&&i.sourceId==='ecb')||i.charts) {
    row(...[7,30,90].map(days=>btn('days'+days,days+t(' días',' days'),()=>open('chart',{days,date:q.date})))).classList.add('keys')
  }
  for(const edge of related(i.instrumentId)){
    const p=findPlace(edge.target),e=story(edge.target)
    if(e) row(btn('toPulse',t('Ver en Pulse','View in Pulse'),()=>readStory(e),edge.reason))
    if(p) row(btn('toAtlas',t('Ver en Atlas','View in Atlas'),()=>visit(p),p.name+' · '+edge.reason))
  }
  row(btn('source',t('Fuente','Source'),()=>open('source',{source:i.sourceId})))
  markets.seriesActions(i)
}
function strip(){
  const host=el('strip')
  host.replaceChildren()
  document.querySelector('footer')!.toggleAttribute('hidden',noStrip())
  if(noStrip())return
  const list=instruments()
  if(!list.length){
    text('span','EUR / USD · '+state('ecb'),'meta',host)
    return
  }
  if((prefs.large||live||list.length>3)&&view().focus.startsWith('strip:')){
    const original=list.findIndex(i=>'strip:'+i.instrumentId===view().focus)
    if(original!==-1) rotation=original
  }
  const first=rotation%list.length
  const display=list.slice(first).concat(list.slice(0,first))
  display.length=Math.min(display.length,prefs.large||live?1:3)
  for(const i of display){
    const q=quote(i), b=btn('strip:'+i.instrumentId,'',()=>showSeries(i.instrumentId))
    b.replaceChildren()
    text('b',i.name,'',b)
    text('span',q.value+(q.date?' '+i.unit:''),'',b)
    if(q.change) {
      const change=text('i',q.change,q.change.startsWith('−')?'fall':'rise',b)
      change.setAttribute('aria-label',(q.change.startsWith('−')?t('Baja ','Down '):q.change.startsWith('+')?t('Sube ','Up '):t('Sin cambio ','Unchanged '))+q.change)
    }
    if(live) text('small',(q.date?fmt(q.date)+' · ':'')+state(i.sourceId),'',b)
    host.appendChild(b)
  }
}
function originalReference(id:string) {
  if(!live||!fresh(id))return
  const event=nowEvent()
  const url=id==='ecb'?live.sources.ecb?.url:event?.sourceId==='usgs'?event.url:undefined
  if(!url)return
  const matrix=sourceQR(id,url)
  if(matrix)return {url,matrix}
}
function reference(){
  const item=originalReference(view().source)
  if(item){
    heading(t('Fuente original','Original source'),view().source==='usgs'?'USGS':t('BCE','ECB'),item.url)
    const ns='http://www.w3.org/2000/svg'
    const svg=document.createElementNS(ns,'svg')
    const size=item.matrix.length+8
    svg.id='reference'
    svg.setAttribute('viewBox','-4 -4 '+size+' '+size)
    svg.setAttribute('aria-label',t('Código QR del enlace original','QR code for the original link'))
    svg.setAttribute('role','img')
    const dots=document.createElementNS(ns,'path')
    dots.setAttribute('d',item.matrix.map((line,y)=>line.map((dark,x)=>
      dark?'M'+x+' '+y+'h1v1h-1z':'').join('')).join(''))
    dots.setAttribute('fill','#000')
    svg.appendChild(dots)
    panel.appendChild(svg)
  }else heading(t('Fuente','Source'),t('Enlace no disponible','Link unavailable'))
  row(btn('return',t('Volver','Back'),back))
}
function sourceDetail(){
  const id=view().source
  if(!live) {
    heading(t('Fuentes','Sources'),t('Escenario ficticio','Fictional scenario'),fmt(demo.asOf))
    text('p',t('Meridian · Datos de demostración. Las noticias y las cotizaciones son simuladas.','Meridian · Demo data. News and prices are simulated.'))
    row(btn('return',t('Volver','Back'),back))
    return
  }
  if(id!=='usgs'&&id!=='ecb'){
    const s=extra?.data.sources.find(item=>item.sourceId===id)
    const item=nowEvent()||instrument(view().instrumentId)
    heading(t('Fuente  /  ','Source  /  ')+state(id),s?.name||t('Sin cobertura','No coverage'),s?.coverage)
    if(s?.expiresAt)meta(t('Vigencia · ','Valid until · ')+fmt(s.expiresAt))
    if(item?.sourceId===id&&item.url)meta(item.url)
    else if(s)meta(s.url)
    row(btn('retry',t('Reintentar','Retry'),()=>{void extra?.refresh()}),btn('return',t('Volver','Back'),back))
    return
  }
  const channel=id
  const s=live.sources[channel]
  const e=nowEvent()
  heading(t('Fuente  /  ','Source  /  ')+state(channel),s?.name||channel.toUpperCase(),s?.coverage)
  meta(t('Última consulta válida · ','Last successful check · ')+fmt(s?.fetchedAt))
  if(s?.generatedAt) meta(t('Generación en origen · ','Generated by source · ')+fmt(s.generatedAt))
  if(s?.expiresAt) meta(t('Vigencia · ','Valid until · ')+fmt(s.expiresAt))
  if(s?.error==='invalid') meta(t('Respuesta no válida del proveedor.','Invalid provider response.'))
  if(channel==='ecb') meta(t('BCE · EXR.D.USD.EUR.SP00.A · Información diaria. Variación calculada por Meridian TV.','ECB · EXR.D.USD.EUR.SP00.A · Daily reference rate. Change calculated by Meridian TV.'))
  if(channel==='usgs'&&e?.network) meta(t('Red · ','Network · ')+e.network)
  meta((channel==='usgs'&&e?.url)||s?.url||'')
  if(originalReference(channel))row(btn('qr',t('Mostrar código QR','Show QR code'),()=>open('reference')))
  row(btn('retry',t('Reintentar','Retry'),()=>{void live?.refresh(channel);notice(t('Se respetará la espera del proveedor.','Retrying after the provider\'s waiting period.'))}),btn('return',t('Volver','Back'),back))
}
function switchMode(connected:boolean) {
  halt()
  if(connected&&!api) {open('server',{query:''});return}
  live?.stop()
  extra?.stop()
  routes.dispose()
  markets.dispose()
  stories.reset()
  live=connected?new Live(api,feedsChanged):undefined
  extra=connected?new ExtraFeeds(api,feedsChanged):undefined
  stableOrder=[]
  rotation=0
  nav=new Navigation(prefs.entry)
  el('notice').textContent=''
  render()
  if(!document.hidden){live?.start();extra?.start()}
}
function save(){
  const general=persist(prefs)
  saved=routes.save()&&general
  markets.save()
  if(!saved) notice(t('Solo esta sesión. No se pudo actualizar el almacenamiento.','This session only. Could not update local storage.'))
  render()
}
function settings(){
  heading(t('Meridian  /  Español','Meridian  /  English'),t('Ajustes','Settings'),!saved?t('Solo esta sesión','This session only'):prefs.remember?t('Preferencias locales','Local preferences'):t('Invitado · Solo esta sesión','Guest · This session only'))
  row(btn('modeChoice',live?t('Abrir demostración','Open demo'):t('Conectar datos reales','Connect live data'),()=>switchMode(!live),live?t('Escenario ficticio','Fictional scenario'):t('USGS y BCE','USGS and ECB')))
  row(btn('configure',t('Servidor HTTPS','HTTPS server'),()=>open('server',{query:''}),api||t('Sin configurar','Not configured')))
  row(btn('language',t('Idioma · Español','Language · English'),()=>{
    prefs.language=english()?'es':'en'
    if(prefs.remember)save()
    else render()
  },t('Cambiar a inglés · English','Switch to Spanish · Español')))
  row(btn('entry',t('Inicio · ','Start on · ')+prefs.entry,()=>{
    prefs.entry=sections[(sections.indexOf(prefs.entry)+1)%3]
    if(prefs.remember) save()
    else render()
  }))
  row(btn('follow',t('Temas y lugares seguidos','Followed topics and places'),()=>open('follow')))
  const titles={large:t('Texto al 125 %','125% text'),contrast:t('Alto contraste','High contrast'),reduced:t('Movimiento reducido','Reduced motion'),paused:t('Pausar animaciones','Pause animations'),
    utc:t('Hora UTC','UTC time'),subtitles:t('Subtítulos','Subtitles'),remember:t('Recordar en esta TV','Remember on this TV')}
  for(const k of Object.keys(titles) as (keyof typeof titles)[]){
    row(btn(k,titles[k],()=>{
      prefs[k]=!prefs[k]
      if(prefs.remember||k==='remember') save()
      else render()
    },k==='utc'&&!prefs.utc?t('Hora local','Local time'):k==='subtitles'?t('Preferencia para contenidos con sonido','For content with audio'):'',prefs[k]))
  }
  row(btn('ambientSettings',t('Recorrido automático','Ambient mode'),()=>open('route:ambient')))
  markets.settingsActions()
  row(btn('reset',t('Borrar mis preferencias','Clear my preferences'),()=>open('confirm')))
}
function content(v:View) {
  switch(v.page){
    case 'routes':case 'route:edit':case 'route:add':case 'route:tour':case 'route:ambient':case 'ambient':case 'history':
      routes.render(v.page);break
    case 'watchlist':case 'alerts':case 'threshold':case 'portfolio':case 'exchanges':
      markets.render(v.page);break
    case 'questions':case 'brief':case 'play':case 'transcript':stories.render();break
    case 'positions':
      heading('Pulse',t('Posiciones observadas','Observed positions'),nowEvent()?.title)
      for(const point of nowEvent()?.positions||[]){
        const [lon,lat]=point.coordinates
        row(btn('pos:'+point.at,fmt(point.at),()=>{layers.event=true;open('map',{section:'Atlas',camera:{lon,lat,zoom:1},date:point.at})},coords(lon,lat)))
      }
      row(btn('return',t('Volver','Back'),back))
      break
    case 'home':
      if(v.section==='Atlas') atlasHome()
      else if(v.section==='Pulse') pulse()
      else ticker()
      break
    case 'places':
      heading(t('Atlas  /  Catálogo','Atlas  /  Catalogue'),t('Lugares','Places'))
      row(btn('search',t('Buscar','Search'),()=>open('search',{query:''})))
      row(placeButton(findPlace('place:jp')!),placeButton(findPlace('place:es')!))
      for(const region of regions) row(btn(region,region,()=>open('region',{region})))
      break
    case 'region':
      heading(t('Atlas  /  Países','Atlas  /  Countries'),v.region)
      for(const p of places.filter(p=>p.region===v.region&&p.scope==='country')){
        row(btn(p.placeId,p.name,()=>open('country',{country:p.name})))
      }
      break
    case 'country':
      heading('Atlas  /  '+v.region,v.country)
      for(const p of places.filter(p=>p.country===v.country)) row(placeButton(p))
      break
    case 'search': case 'server': keyboard(v.page==='server');break
    case 'place': placeDetail(selected()!);break
    case 'event': eventDetail();break
    case 'filters': filters();break
    case 'series': seriesDetail();break
    case 'chart': historyChart(instrument(v.instrumentId),v,fmt,render,back);break
    case 'map':
      if(!nowEvent()){eventDetail();break}
      heading(nowEvent()?.category==='earthquake'?t('Atlas  /  Epicentro','Atlas  /  Epicentre'):t('Atlas  /  Observación','Atlas  /  Observation'),nowEvent()?.title||t('Fuera de cobertura','Outside coverage'),coords(v.camera.lon,v.camera.lat)+(v.date?' · '+fmt(v.date):''))
      row(btn('event',t('Volver a Pulse','Back to Pulse'),back),btn('view',t('Vista','View'),()=>open('view')))
      break
    case 'group':
      heading(t('Atlas  /  Marcadores','Atlas  /  Markers'),t('Selección','Selection'))
      for(const m of markers().filter(m=>v.group.includes(m.id))) row(btn(m.id,m.label,()=>selectMarker([m.id])))
      row(btn('return',t('Volver','Back'),back))
      break
    case 'explore':
      heading('Atlas',t('Explorar','Explore'),atlas.profile==='list'?t('Mapa no disponible. Elige un lugar de la lista.','Map unavailable. Choose a place from the list.'):t('Gira con las flechas. Pulsa OK para inspeccionar el centro o cambiar de vista. Atrás termina la exploración.','Rotate with the arrows. Press OK to inspect the centre or change view. Press Back to exit.'))
      if(atlas.profile==='list') row(btn('catalog',t('Lugares','Places'),()=>open('places')))
      else row(btn('inspect',t('Inspeccionar','Inspect'),()=>selectMarker(atlas.pick()?.ids||[])))
      break
    case 'view': viewOptions();break
    case 'lab': {
      const d=atlas.diagnostics
      heading('Meridian  /  0.4.0',t('Rendimiento','Performance'),t('200 marcadores sintéticos · 20 coincidentes','200 test markers · 20 at one location'))
      meta(innerWidth+' × '+innerHeight+' · '+d.profile.toUpperCase()+t(' · Nivel ',' · Level ')+d.level+t(' · Textura máx. ',' · Max texture ')+d.maxTextureSize)
      meta(t('Inicio JS hasta el foco · ','JS start to focus · ')+startup+' ms')
      row(btn('spin',spinning?t('Detener giro','Stop rotation'):t('Iniciar giro','Start rotation'),()=>{
        if(spinning) halt()
        else {spinning=true;motion.spin()}
        render()
      }))
      row(...(['3d','2d','list'] as const).map(p=>btn(p,p.toUpperCase(),()=>{atlas.setProfile(p);render()})))
      row(btn('return',t('Volver','Back'),back))
      break
    }
    case 'settings': settings();break
    case 'confirm':
      heading(t('Preferencias','Preferences'),t('¿Borrar los ajustes de esta TV?','Clear settings on this TV?'))
      row(btn('cancel',t('Cancelar','Cancel'),back),btn('delete',t('Borrar','Delete'),()=>{prefs=defaults();routes.reset();markets.reset();stories.reset();nav.back();save()}))
      break
    case 'follow':
      heading(t('Ajustes','Settings'),t('Siguiendo','Following'),t('Pulse da prioridad a tus selecciones al elegir «Siguiendo».','Choose Following in Pulse to prioritise your selections.'))
      for(const [id,title] of [...Object.keys(categories).map(id=>[id,categoryLabel(id)]),...places.map(p=>[p.placeId,p.name+' · '+p.country])]){
        const enabled=prefs.follow.includes(id)
        row(btn(id,title,()=>{
          prefs.follow=enabled?prefs.follow.filter(item=>item!==id):[...prefs.follow,id]
          stableOrder=[]
          if(prefs.remember) save()
          else render()
        },'',enabled))
      }
      break
    case 'sources':
      heading('Meridian',t('Fuentes','Sources'),t('Mapa de costas · Natural Earth 1:110 M · Dominio público · 04811d7','Coastlines · Natural Earth 1:110 M · Public domain · 04811d7'))
      if(live) {
        for(const id of ['usgs','ecb'] as const) row(btn(id,id==='usgs'?t('USGS · Sismos','USGS · Earthquakes'):t('BCE · EUR/USD','ECB · EUR/USD'),()=>open('source',{source:id}),state(id)))
        for(const s of extra?.data.sources||[])row(btn('source:'+s.sourceId,s.name,()=>open('source',{source:s.sourceId}),state(s.sourceId)))
        if(extra?.failed)meta(t('Canales opcionales no disponibles.','Optional channels unavailable.'))
      } else row(btn('demo',t(demo.source.name,'Meridian · Fictional scenario'),()=>open('source',{source:demo.source.sourceId})))
      row(btn('modeChoice',live?t('Abrir demostración','Open demo'):t('Conectar datos reales','Connect live data'),()=>switchMode(!live)))
      break
    case 'source': sourceDetail();break
    case 'reference': reference();break
  }
}
function render(){
  const v=view()
  const tv=el('tv')
  setLanguage(prefs.language)
  document.documentElement.lang=prefs.language
  el('tabs').setAttribute('aria-label',t('Secciones','Sections'))
  el('earth').setAttribute('aria-label',t('Mapa de la Tierra','Map of Earth'))
  el('detail').setAttribute('aria-label',t('Contenido','Content'))
  tv.classList.toggle('large',prefs.large)
  tv.classList.toggle('contrast',prefs.contrast)
  el('mode').textContent=v.page==='history'?t('Archivo · 2005','Archive · 2005'):live?t('Datos reales','Connected'):t('Demostración','Demo')
  el('mode').classList.toggle('connected',!!live)
  el('mode').onclick=()=>open('sources')
  el('tabs').replaceChildren(...sections.map(section=>{
    const b=btn(section,section,()=>tab(section))
    if(section===v.section){b.classList.add('active');b.setAttribute('aria-current','page')}
    return b
  }))
  panel.replaceChildren()
  drawn=v.page==='lab'?stress:v.page==='history'?[]:markers()
  draw()
  content(v)
  strip()
  controls.bind()
  if(!booted) {
    startup=Math.round(performance.now()-start)
    booted=true
  }
}
function action(key:Key,repeat:boolean) {
  const v=view()
  if(routes.key(key)||markets.action(key))return
  if(key==='ok'&&motion.finish()&&v.page!=='play') return
  if(key==='back'){back();return}
  if(key==='ok'){controls.activate();return}
  const dx=key==='left'?-1:key==='right'?1:0
  const dy=key==='up'?-1:key==='down'?1:0
  if(v.page==='explore'&&atlas.profile!=='list'&&!controls.outside()){
    motion.nudge(dx,dy,repeat)
    return
  }else if(dx&&v.focus.startsWith('strip:')&&(prefs.large||live||instruments().length>3)&&instruments().length){
    const list=instruments()
    const start=list.findIndex(i=>'strip:'+i.instrumentId===v.focus)
    rotation=(start+dx+list.length)%list.length
    update({focus:'strip:'+list[rotation].instrumentId})
  }else if(dx&&v.page==='chart'&&v.focus==='cursor'){
    document.getElementById(dx===1?'next':'previous')?.click()
  }else controls.move(dx,dy,['confirm','search','server','chart'].includes(v.page))
}
function fit(){
  const scale=Math.min(innerWidth/1920,innerHeight/1080)
  const tv=el('tv')
  tv.style.transform='scale('+scale+')'
  tv.style.top=(innerHeight-1080*scale)/2+'px'
  tv.style.left=(innerWidth-1920*scale)/2+'px'
}
function pointer(e:Event) {
  if(!(e.target instanceof Element)) return
  const button=e.target.closest<HTMLElement>('[data-key]')
  if(button&&button.isConnected&&button.dataset.key!==view().focus) controls.focus(button.dataset.key!)
}
document.addEventListener('pointermove',pointer)
document.addEventListener('click',pointer,true)
document.addEventListener('focusin',e=>{
  if(e.target instanceof HTMLElement&&e.target.dataset.key&&e.target.dataset.key!==view().focus) pointer(e)
})
el('globe').addEventListener('click',e=>{
  if(['lab','history','portfolio','ambient'].includes(view().page))return
  const box=el('globe').getBoundingClientRect()
  const scale=box.width/el('globe').clientWidth
  const group=atlas.pick((e.clientX-box.left)/scale,(e.clientY-box.top)/scale)
  if(group)selectMarker(group.ids)
})
window.addEventListener('keydown',e=>{
  const v=view()
  if((v.page==='search'||v.page==='server')&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&
     (v.page==='search'?/^[a-zA-Záéíóúñ ]$/i:/^[a-zA-Z0-9.:-]$/).test(e.key)){
    e.preventDefault()
    update({query:(v.query+e.key).slice(0,v.page==='server'?120:40)})
  }
})
remote(action,()=>{if(view().page==='explore')motion.release()})
window.addEventListener('resize',fit)
let interval:number|undefined
let ticks=0
function resume(){
  if(document.hidden||interval!==undefined)return
  render()
  live?.start()
  extra?.start()
  interval=window.setInterval(()=>{
    ticks++
    checkAlerts()
    if(ticks%10===0&&live&&!spinning)render()
    else if(!noStrip()&&!prefs.reduced&&!prefs.paused&&!view().focus.startsWith('strip:')&&instruments().length>1){
      rotation=(rotation+1)%instruments().length
      strip()
      controls.bind()
    }
  },6000)
}
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){
    halt()
    stories.leave()
    routes.hide()
    markets.hide()
    el('notice').textContent=''
    extra?.stop()
    live?.stop()
    clearInterval(interval)
    interval=undefined
  }else resume()
})
document.addEventListener('webOSRelaunch',resume)
fit()
if(api) switchMode(true)
resume()
