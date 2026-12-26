import { categoryLabel, quote, t } from './language'
import { places } from '../../../packages/atlas/catalog'
import { categories, decimal, type Series, type Story } from '../../../packages/domain'
import type { Key } from '../../../packages/webos'
import type { Context } from './context'
import {
  canAlert, marketLabel, Notifications, readInterests, reorder, sessionLabel, valuation,
  type Interests, type Rule, type Threshold,
} from './market-model'
import { button as btn, heading, meta, panel, row, text } from './ui'

const storageKey='meridian.markets'
function nameOf(id:string) {
  const place=places.find(p=>p.placeId===id)
  return !id?t('Mundo','World'):!place?t('No disponible','Unavailable'):place.scope==='city'?place.name+' · '+place.country:place.name
}
const topicLabel=(key:string)=>key?categoryLabel(key):t('Todos los temas','All topics')
const label=(rule:Rule)=>topicLabel(rule.topic)+' · '+nameOf(rule.place)
const same=(a:Rule,b:Rule)=>a.topic===b.topic&&a.place===b.place
const frequency=(s:Series)=>s.priceType==='delayed'||s.priceType==='realtime'?t('Cada publicación','Each update'):t('Diario','Daily')
const permission=(e:Story)=>e.sourceId==='usgs'||e.alerts

export class Markets {
  private interests:Interests=readInterests(null)
  private notices=new Notifications()
  private thresholds:Threshold[]=[]
  private draft?:{order:string[];id:string}
  private textValue=''
  private up=true
  private venue=''
  private rule:Rule={topic:'',place:'',muted:false}
  private positions=new Map<string,number>()
  private enabled=false
  private revealed=false
  private editing=''

  constructor(private ctx:Context){
    if(ctx.prefs().remember){
      try { this.interests=readInterests(localStorage.getItem(storageKey)) }
      catch { ctx.notice(t('Solo esta sesión. No se pudo recuperar el seguimiento.','Unable to load your watchlist and alerts. Changes will last for this session.')) }
    }
  }

  save(){
    try {
      if(this.ctx.prefs().remember)localStorage.setItem(storageKey,JSON.stringify({version:1,...this.interests}))
      else localStorage.removeItem(storageKey)
    } catch { this.ctx.notice(t('Solo esta sesión. No se pudo actualizar el seguimiento.','Unable to save your watchlist and alerts. Changes will last for this session.')) }
  }

  reset(){
    this.interests=readInterests(null)
    this.dispose()
    this.save()
  }

  leave(){
    if(this.enabled)panel.replaceChildren()
    this.enabled=this.revealed=false
    this.positions.clear()
    this.draft=undefined
    this.textValue=this.editing=''
    this.up=true
  }

  hide(){
    this.leave()
    this.notices.suspend()
  }

  dispose(){
    this.leave()
    this.notices.clear()
    this.thresholds=[]
    this.venue=''
    this.rule={topic:'',place:'',muted:false}
  }

  check(){
    const c=this.ctx
    if(!c.live()||document.hidden||!navigator.onLine||['ambient','route:ambient','portfolio'].includes(c.view().page)){
      this.notices.suspend()
      return
    }
    const alerts=this.notices.poll(c.clock(),id=>c.fresh(id),c.events(),c.instruments(),this.interests.rules,this.thresholds)
    const more=alerts.length-1
    if(alerts.length)c.notice(alerts[0]+(more?' · +'+more+(more===1?t(' aviso',' alert'):t(' avisos',' alerts')):''))
  }

  private persist(){
    this.save()
    this.ctx.render()
  }

  private toggle(id:string){
    const ids=this.interests.favorites
    this.interests.favorites=ids.includes(id)?ids.filter(i=>i!==id):[...ids,id]
    this.persist()
  }

  private edit(key:Key){
    const draft=this.draft!
    const ctx=this.ctx
    if(key==='ok'){
      this.interests.favorites=draft.order
      this.draft=undefined
      this.persist()
    }else if(key==='back'){
      this.draft=undefined
      ctx.render()
    }else{
      // Move only within the active mode's list.
      const ids=this.visibleIds(draft.order)
      const moved=reorder(ids,draft.id,key==='up'||key==='left'?-1:1)
      draft.order=draft.order.map(id=>ids.includes(id)?moved[ids.indexOf(id)]:id)
      ctx.view().focus='move:'+draft.id
      ctx.render()
    }
  }

  action(key:Key):boolean {
    if(this.draft){this.edit(key);return true}
    if(key==='back'&&this.editing){
      this.editing=this.textValue=''
      this.ctx.render()
      return true
    }
    return false
  }

  private visibleIds(ids:string[]){
    return ids.filter(id=>id.startsWith('demo:')!==this.ctx.live())
  }

  tickerActions(){
    row(btn('exchanges',t('Plazas e índices','Exchanges and indices'),()=>{this.venue='';this.ctx.open('exchanges')}),
      btn('watchlist',t('Mi lista','Watchlist'),()=>this.ctx.open('watchlist')))
  }

  private exchanges(){
    const c=this.ctx
    const list=c.instruments().filter(i=>i.kind==='equity'||i.kind==='index')
    heading('Ticker',t('Plazas e índices','Exchanges and indices'),c.live()?t('Instrumentos con autorización vigente','Instruments licensed for display'):t('Valores y plazas ficticios','Fictional instruments and exchanges'))
    if(!list.length)meta(t('Sin cobertura autorizada. Las referencias de divisas siguen en Ticker.','No licensed coverage. Currency references remain available in Ticker.'))
    const venues=[...new Set(list.map(i=>i.venue).filter((v):v is string=>!!v))]
    if(!venues.includes(this.venue))this.venue=''
    for(const id of venues)row(btn('venue:'+id,id,()=>{this.venue=this.venue===id?'':id;c.render()},'',this.venue===id))
    for(const i of list.filter(i=>!this.venue||i.venue===this.venue)){
      row(btn('quote:'+i.instrumentId,marketLabel(i),()=>c.showSeries(i.instrumentId),
        [sessionLabel(i),quote(i).value,i.unit].join(' · ')))
    }
    row(btn('return',t('Volver','Back'),()=>c.back()))
  }

  seriesActions(i:Series){
    const c=this.ctx
    if(i.kind!=='fx'){
      const kind=i.priceType==='delayed'?t('Diferido · ','Delayed · ')+i.delayMinutes+' min':i.priceType==='realtime'?t('Tiempo real','Real time'):t('Cierre','Closing price')
      meta(marketLabel(i)+' · '+(i.issuer||'Meridian'))
      meta(t('Sesión · ','Session · ')+sessionLabel(i)+' · '+[i.calendar,i.timezone].filter(Boolean).join(' · '))
      meta(kind+' · '+c.fmt(i.observedAt)+' · '+(c.fresh(i.sourceId)?t('Al día','Up to date'):t('Pendiente de actualización','Awaiting update')))
      const previous=i.observations[i.observations.length-2]
      meta(i.comparable===false||!previous?t('Sin referencia comparable','No comparable reference'):t('Base · ','Comparison · ')+previous.value.replace('.',t(',','.'))+' '+i.unit+' · '+c.fmt(previous.observedOn))
    }
    const id=i.instrumentId
    const starred=this.interests.favorites.includes(id)
    row(btn('favorite',starred?t('★ Quitar de mi lista','★ Remove from watchlist'):t('☆ Añadir a mi lista','☆ Add to watchlist'),()=>this.toggle(id),'',starred))
    const rule=this.thresholds.find(t=>t.id===id)
    if(rule){
      row(btn('stopAlert',t('Desactivar aviso','Turn off alert'),()=>{
        this.thresholds=this.thresholds.filter(t=>t.id!==id)
        this.notices.forget(id)
        c.render()
      },(rule.up?t('Supera ','Above '):t('Baja de ','Below '))+rule.limit.replace('.',t(',','.'))+' '+rule.unit))
    }else if(c.live()&&canAlert(i)){
      row(btn('threshold',t('Configurar aviso','Set alert'),()=>c.open('threshold',{instrumentId:id}),frequency(i)+t(' · Solo en primer plano',' · While the app is visible')))
    }
  }

  private watchlist(){
    const c=this.ctx
    const list=this.visibleIds(this.draft?.order??this.interests.favorites)
    heading('Ticker',t('Mi lista','Watchlist'),this.draft?t('Mueve con las flechas. OK confirma y Atrás descarta.','Use the arrows to move. Press OK to save or Back to cancel.'):
      c.prefs().remember?t('Guardada en esta TV','Saved on this TV'):t('Solo esta sesión','This session only'))
    if(!list.length)meta(t('Añade instrumentos con la estrella de cada ficha.','Select the star on an instrument to add it here.'))
    for(const id of list){
      const i=c.instruments().find(item=>item.instrumentId===id)
      const name=i?marketLabel(i):t('No disponible','Unavailable')
      const move=btn('move:'+id,this.draft?'↕ '+name:t('Mover','Move'),()=>{
        if(this.draft)this.edit('ok')
        else {this.draft={id,order:this.interests.favorites.slice()};c.render()}
      },'',this.draft?.id===id)
      if(this.draft)row(move)
      else row(btn('watch:'+id,name,()=>i?c.showSeries(id):this.toggle(id),
        i?quote(i).value+' '+i.unit:t('Quitar de la lista','Remove from watchlist')),move)
    }
    if(!this.draft)row(btn('return',t('Volver','Back'),()=>c.back()))
  }

  private keypad(fraction:boolean){
    const add=(n:string)=>{
      let value=this.textValue+n
      if(value==='.')value='0.'
      if((fraction?/^\d{0,12}(?:\.\d{0,8})?$/:/^\d{0,7}$/).test(value))this.textValue=value
      this.ctx.render()
    }
    row(...[...'12345'].map(d=>btn('digit:'+d,d,()=>add(d)))).classList.add('keys')
    row(...[...'67890'].map(d=>btn('digit:'+d,d,()=>add(d)))).classList.add('keys')
    const erase=btn('erase',t('Borrar','Delete'),()=>{this.textValue=this.textValue.slice(0,-1);this.ctx.render()})
    row(...(fraction?[btn('dot',t(',','.'),()=>add('.')),erase]:[erase]))
  }

  private threshold(){
    const c=this.ctx
    const i=c.instruments().find(i=>i.instrumentId===c.view().instrumentId)
    if(!c.live()||!i||!canAlert(i)){
      heading('Ticker',t('Aviso no disponible','Alert unavailable'))
      row(btn('return',t('Volver','Back'),()=>c.back()))
      return
    }
    heading('Ticker  /  '+i.name,(this.textValue||'…').replace('.',t(',','.'))+' '+i.unit,frequency(i)+t(' · Solo durante esta sesión',' · This session only'))
    row(btn('above',t('Supera','Above'),()=>{this.up=true;c.render()},'',this.up),
      btn('below',t('Baja de','Below'),()=>{this.up=false;c.render()},'',!this.up))
    this.keypad(true)
    row(btn('enableThreshold',t('Activar aviso','Turn on alert'),()=>{
      if(!decimal(this.textValue)?.n){c.notice(t('Introduce un umbral positivo.','Enter a positive threshold.'));return}
      this.thresholds=this.thresholds.filter(rule=>rule.id!==i.instrumentId)
      this.thresholds.push({id:i.instrumentId,unit:i.unit,limit:this.textValue,up:this.up})
      this.notices.forget(i.instrumentId)
      this.check()
      c.back()
    },(this.up?t('Supera ','Above '):t('Baja de ','Below '))+(this.textValue||'…').replace('.',t(',','.'))+' '+i.unit+' · '+frequency(i)))
  }

  private openRules(e?:Story){
    this.rule={topic:e?.category||'',place:e?.placeId||'',muted:false}
    this.ctx.open('alerts')
  }

  pulseActions(){
    if(this.ctx.live())row(btn('alerts',t('Avisos de Pulse','Pulse alerts'),()=>this.openRules()))
  }

  eventActions(e:Story){
    if(this.ctx.live()&&permission(e))row(btn('followAlert',t('Seguir y gestionar avisos','Follow and manage alerts'),()=>this.openRules(e)))
  }

  private alerts(){
    const c=this.ctx
    heading('Pulse',t('Avisos personales','Personal alerts'),t('Silenciosos · Con datos vigentes y la pantalla activa','Silent alerts while the app is visible and data is up to date'))
    if(c.live()){
      const values=['',...Object.keys(categories)]
      const regions=['',...places.map(p=>p.placeId)]
      const next=(items:string[],item:string)=>items[(items.indexOf(item)+1)%items.length]
      row(btn('topic',t('Tema','Topic'),()=>{this.rule.topic=next(values,this.rule.topic);c.render()},topicLabel(this.rule.topic)),
        btn('area',t('Lugar','Place'),()=>{this.rule.place=next(regions,this.rule.place);c.render()},
          this.rule.place?nameOf(this.rule.place)+' · 500 km':t('Mundo','World')))
      const current=this.interests.rules.find(r=>same(r,this.rule))
      row(btn('subscribe',current?(current.muted?t('Reactivar','Unmute'):t('Siguiendo','Following')):t('Seguir','Follow'),()=>{
        if(current)current.muted=false
        else this.interests.rules.push({...this.rule})
        this.persist()
      },label(this.rule)))
      this.interests.rules.forEach((rule,n)=>{
        row(btn('mute:'+n,rule.muted?t('Reactivar','Unmute'):t('Silenciar','Mute'),()=>{rule.muted=!rule.muted;this.persist()},label(rule)),
          btn('unsubscribe:'+n,t('Dejar de seguir','Unfollow'),()=>{
            this.interests.rules=this.interests.rules.filter(r=>r!==rule)
            this.persist()
          }))
      })
    }
    row(btn('return',t('Volver','Back'),()=>c.back()))
  }

  settingsActions(){
    if(!this.ctx.live())row(btn('portfolio',t('Cartera ficticia','Practice portfolio'),()=>this.ctx.open('portfolio'),t('Experimento opcional · Sin guardar','Optional experiment · Never saved')))
  }

  private portfolio(){
    const c=this.ctx
    if(c.live()||document.hidden){this.leave();return}
    const title=t('Ticker  /  Experimento','Ticker  /  Experiment')
    if(!this.enabled){
      heading(title,t('Cartera ficticia','Practice portfolio'),t('Usa solo cantidades inventadas. Se borran al salir u ocultar la app.','Use fictional quantities only. They are erased when you leave or hide the app.'))
      row(btn('cancel',t('Cancelar','Cancel'),()=>c.back()),btn('enablePortfolio',t('Activar para esta prueba','Enable for this test'),()=>{this.enabled=true;c.render()}))
      return
    }
    if(!this.revealed){
      heading(title,t('Importes ocultos','Amounts hidden'),t('Datos ficticios · Solo durante esta prueba','Fictional data · For this test only'))
      row(btn('showPortfolio',t('Mostrar','Show'),()=>{this.revealed=true;c.render()}))
      return
    }
    const list:Series[]=[...c.instruments().filter(i=>i.kind==='equity'&&i.sourceId==='demo:local'),
      {instrumentId:'demo:aurora',sourceId:'demo:local',kind:'equity',name:'Aurora',unit:'EUR',observations:[]}]
    const item=list.find(i=>i.instrumentId===this.editing)
    if(item){
      heading(title,marketLabel(item),t('Unidades ficticias · ','Fictional units · ')+(this.textValue||'0'))
      this.keypad(false)
      row(btn('saveQuantity',t('Confirmar','Confirm'),()=>{
        const count=Number(this.textValue)
        if(count>0)this.positions.set(item.instrumentId,count)
        else this.positions.delete(item.instrumentId)
        this.textValue=this.editing=''
        c.render()
      },t('Cero elimina la posición','Enter zero to remove this position')))
      return
    }
    heading(title,t('Cartera ficticia','Practice portfolio'))
    const result=valuation(this.positions,list)
    for(const s of result.subtotals)text('p',s.value.replace(',',t(',','.'))+' '+s.unit,'value')
    if(result.excluded)meta(t('Sin valorar · ','Unpriced · ')+result.excluded)
    row(btn('conceal',t('Ocultar','Hide'),()=>{this.revealed=false;c.render()}),btn('exitPortfolio',t('Borrar y salir','Clear and exit'),()=>c.back()))
    for(const i of list){
      const q=quote(i),count=this.positions.get(i.instrumentId)??0
      const units=count===1?t(' unidad · ',' unit · '):t(' unidades · ',' units · ')
      row(btn('quantity:'+i.instrumentId,marketLabel(i),()=>{
        this.editing=i.instrumentId
        this.textValue=''
        c.render()
      },count+units+(q.date?q.value+' '+i.unit+' · '+c.fmt(q.date):t('Sin valorar','Unpriced'))))
    }
  }

  render(page:string){
    switch(page){
      case 'watchlist': this.watchlist();break
      case 'exchanges': this.exchanges();break
      case 'threshold': this.threshold();break
      case 'alerts': this.alerts();break
      case 'portfolio': this.portfolio();break
    }
  }
}
