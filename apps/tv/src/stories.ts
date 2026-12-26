import { places } from '../../../packages/atlas/catalog'
import { demo, links, order, quote, type Series, type Story } from '../../../packages/domain'
import { clipKey, currentPart, digest, eventClip, marketClip, placeClip, type Clip } from '../../../packages/domain/program'
import type { View } from '../../../packages/navigation'
import type { Context } from './context'
import { t } from './language'
import { button, heading, meta, panel, row, text } from './ui'

type Program = NonNullable<View['program']>
const place=(id:string|null)=>places.find(p=>p.placeId===id)
const localVoice=()=>window.speechSynthesis?.getVoices?.().find(v=>v.localService&&/^es[-_]/i.test(v.lang))

export class Stories {
  private timer?:number
  private lastTick=0
  private speaking=''
  private voice=false
  private following=false
  private positioned=''
  constructor(private ctx:Context, private near:(e:Story,id:string)=>boolean) {}

  eligible(e:Story){
    return this.ctx.fresh(e.sourceId)&&(e.stories===true||e.sourceId==='usgs'||e.sourceId==='demo:local')
  }
  private canQuote(i:Series){
    return this.ctx.fresh(i.sourceId)&&quote(i).date&&(i.sourceId==='ecb'||i.sourceId==='demo:local'||i.stories===true)
  }
  private clips(onlyFollowing=false){
    const c=this.ctx
    const follow=c.prefs().follow
    const selected=(e:Story)=>follow.includes(e.category)||follow.some(id=>this.near(e,id))
    const events=order(c.events().filter(e=>this.eligible(e)&&(!onlyFollowing||selected(e))),selected)
    const news=events.map(e=>eventClip(e,place(e.placeId),c.fmt))
    const markets=onlyFollowing?[]:c.instruments().filter(i=>this.canQuote(i)).map(i=>marketClip(i,c.fmt))
    const sites=places.filter(p=>follow.includes(p.placeId)||(!onlyFollowing&&
      (p.placeId===c.view().placeId||events.some(e=>e.placeId===p.placeId)))).map(placeClip)
    return {news,markets,sites}
  }
  // The queue contains only locally generated keys. Resolve just the item on
  // screen, checking for a correction or revoked grant before every segment.
  private find(key:string,previous?:Clip):Clip|undefined {
    const [kind,id,source]=JSON.parse(key)
    const c=this.ctx
    if(kind==='e'){
      const e=c.events().find(e=>e.eventId===id&&e.sourceId===source)
      if(e&&this.eligible(e)&&clipKey(e)===key)return previous?.event===e?previous:eventClip(e,place(e.placeId),c.fmt)
    }else if(kind==='s'){
      const i=c.instruments().find(i=>i.instrumentId===id&&i.sourceId===source)
      if(i&&this.canQuote(i)&&clipKey(i)===key)return previous?.series===i?previous:marketClip(i,c.fmt)
    }else{
      const p=place(id)
      if(p)return previous?.place===p?previous:placeClip(p)
    }
  }
  private cancelVoice(){
    if(this.speaking)window.speechSynthesis?.cancel()
    this.speaking=''
  }
  private speak(line:string,tag:string,allowed:boolean){
    if(!this.voice||!allowed||document.hidden){this.cancelVoice();return}
    if(this.speaking===tag)return
    this.cancelVoice()
    const voice=localVoice()
    if(!voice||typeof SpeechSynthesisUtterance==='undefined')return
    const msg=new SpeechSynthesisUtterance(line)
    msg.voice=voice
    msg.lang=voice.lang
    this.speaking=tag
    window.speechSynthesis.speak(msg)
  }
  private stop(){
    clearTimeout(this.timer)
    this.timer=undefined
    this.cancelVoice()
  }
  leave(){
    this.stop()
    this.positioned=''
    const v=this.ctx.view()
    if(v.page==='play'&&v.program)v.program.playing=false
  }
  reset(){
    this.leave()
    this.voice=false
    this.following=false
  }
  private start(items:Clip[]){
    if(!items.length)return
    this.ctx.open('play',{program:{entries:items.map(x=>x.key),index:0,elapsed:0,
      playing:!this.ctx.prefs().reduced&&!this.ctx.prefs().paused,assisted:false},focus:'play'})
  }
  eventAction(e:Story){
    if(this.eligible(e))row(button('explain',t('Entender en 30 s','Explain in 30 s'),()=>this.start([eventClip(e,place(e.placeId),this.ctx.fmt)])))
  }
  private advance(p:Program,delta:number){
    this.stop()
    let index=p.index+delta
    while(index>=0&&index<p.entries.length&&!this.find(p.entries[index])) index+=delta
    if(index>=0&&index<p.entries.length){
      p.index=index
      p.elapsed=0
      p.assisted=false
    }else if(delta>0){
      p.playing=false
      p.elapsed=this.find(p.entries[p.index])?.duration??0
    }
    this.ctx.view().focus='play'
    this.ctx.render()
  }
  private tick(p:Program,previous:Clip){
    this.timer=undefined
    if(document.hidden||this.ctx.view().program!==p||!p.playing)return
    const now=performance.now()
    const clip=this.find(p.entries[p.index],previous)
    if(!clip){this.ctx.render();return}
    const elapsed=p.elapsed
    p.elapsed+=Math.max(0,now-this.lastTick)/1000
    this.lastTick=now
    if(p.elapsed>=clip.duration){this.advance(p,1);return}
    if(currentPart(clip,elapsed)!==currentPart(clip,p.elapsed)) this.ctx.render()
    else {
      const progress=panel.querySelector('progress')
      if(progress)progress.value=p.elapsed
      const label=panel.querySelector('[data-key="play"] small')
      if(label&&Math.floor(p.elapsed)!==Math.floor(elapsed))label.textContent=Math.floor(p.elapsed)+' / '+clip.duration+' s'
      this.schedule(p,clip)
    }
  }
  private schedule(p:Program,clip:Clip){
    if(!p.playing||document.hidden||this.timer!==undefined)return
    this.lastTick=performance.now()
    this.timer=window.setTimeout(()=>this.tick(p,clip),250)
  }

  private questions(){
    const c=this.ctx, v=c.view(), p=place(v.placeId)
    if(!p){heading('Atlas',t('Lugar no disponible','Place unavailable'));row(button('back',t('Volver','Back'),c.back));return}
    heading(t('Atlas  /  Preguntas','Atlas  /  Questions'),p.name)
    const list=order(c.events().filter(e=>c.fresh(e.sourceId)&&this.near(e,p.placeId)),()=>false)
    const related=c.live()?[]:links(p.placeId,c.events(),c.instruments(),c.clock())
    const choices=[t('¿Qué estoy viendo?','What am I looking at?'),t('¿Qué ha pasado aquí?','What happened here?'),t('¿Qué mercado puedo consultar?','Which market can I explore?')]
    const index=Number(v.question||0)
    const response=(translate:typeof t)=>{
      if(index===0) return placeClip(p).parts.map(x=>x.text).join('. ')
      if(index===1){
        if(!list.length) return translate('No hay acontecimientos recientes con cobertura para este lugar.',
          'No recent events are available for this place.')
        return list.length+translate(' acontecimientos disponibles. ',list.length===1?' event available. ':' events available. ')+
          list[0].title+' · '+c.fmt(list[0].scheduledAt||list[0].occurredAt)
      }
      return related.length?related.map(r=>c.instruments().find(i=>i.instrumentId===r.target)?.name+' · '+r.reason).join('. '):
        translate('No hay una relación financiera documentada para este lugar.','No documented financial relationship for this place.')
    }
    const answer=response(t)
    text('p',answer)
    meta(index===0?t('Catálogo Meridian · Natural Earth','Meridian catalog · Natural Earth'):index===1&&list.length?
      list[0].issuer||(c.live()?'USGS':demo.source.name):c.live()?t('Fuentes activas de Meridian','Active Meridian sources'):demo.source.name)
    choices.forEach((question,n)=>row(button('ask'+n,question,()=>{
      this.cancelVoice()
      v.question=String(n)
      c.render()
    },'',n===index)))
    if(index===1)for(const e of list.slice(0,5))row(button('ask:'+e.eventId,e.title,()=>c.readStory(e)))
    if(index===2)for(const r of related)row(button('ask:'+r.target,t('Ver en Ticker','View in Ticker'),()=>c.showSeries(r.target)))
    const tag=index===1&&list.length?clipKey(list[0])+answer:answer
    const readable=localVoice()&&(index===0||!c.live()||index===1&&list[0]?.voice===true)
    if(!readable||this.speaking!==tag)this.cancelVoice()
    if(readable)row(button('listen',t('Escuchar respuesta','Listen in Spanish'),()=>{this.voice=true;this.cancelVoice();this.speak(response(spanish=>spanish),tag,true)}))
    row(button('allPlaces',t('Lugares','Places'),()=>c.open('places')))
  }

  private preview(){
    const c=this.ctx
    const {news,markets,sites}=this.clips(this.following)
    const items=digest(news,markets,sites)
    const total=items.reduce((sum,i)=>sum+i.duration,0)
    heading('Pulse  /  '+(c.live()?t('Fuentes vigentes','Current sources'):t('Escenario ficticio','Fictional scenario')),t('Mi resumen','My briefing'),
      items.length+t(' de 5 piezas · ',' of 5 stories · ')+total+' s · '+(this.following?t('Temas y lugares seguidos','Topics and places I follow'):t('Mundo','Worldwide')))
    if(items.length)row(button('startBrief',t('Iniciar resumen','Start briefing'),()=>this.start(items)))
    else meta(t('Sin piezas vigentes en esta selección. Prueba otro ámbito o consulta las fuentes.','No current stories for this selection. Try another scope or check the sources.'))
    row(button('scope',this.following?t('Ver todo el mundo','View worldwide'):t('Solo lo que sigo','Only what I follow'),()=>{this.following=!this.following;c.render()}))
    for(const item of items)row(button('piece:'+item.key,item.title,()=>this.start([item]),item.credit+' · '+item.duration+' s'))
    row(button('sources',t('Fuentes','Sources'),()=>c.open('sources')))
  }

  private player(p:Program){
    const c=this.ctx
    const item=this.find(p.entries[p.index])
    if(!item){
      this.stop()
      p.playing=false
      heading('Pulse',t('Pieza no disponible','Story unavailable'),t('La fuente, la vigencia o la revisión han cambiado.','The source, expiration date or revision has changed.'))
      const [kind,id,source]=JSON.parse(p.entries[p.index])
      const current=kind==='e'&&c.events().find(e=>e.eventId===id&&e.sourceId===source&&c.fresh(e.sourceId))
      if(current)row(button('updated',t('Abrir revisión vigente','Open current revision'),()=>c.readStory(current)))
      if(p.index+1<p.entries.length)row(button('skip',t('Siguiente','Next'),()=>this.advance(p,1)))
      row(button('back',t('Volver','Back'),c.back))
      return
    }
    const label=t('Resumen  /  ','Briefing  /  ')+(p.index+1)+t(' de ',' of ')+p.entries.length
    const assisted=p.assisted&&item.assisted?.length?item.assisted:undefined
    if(c.view().page==='transcript'){
      heading(t('Transcripción','Transcript'),item.title,item.credit)
      if(assisted)meta(t('Resumen asistido por IA · Revisión ','AI-assisted summary · Revision ')+item.event?.revision)
      for(const line of assisted||item.parts.map(part=>part.text))text('p',line)
      row(button('return',t('Volver','Back'),c.back))
      return
    }
    if(this.positioned!==item.key){
      this.positioned=item.key
      Object.assign(c.view(),{eventId:item.event?.eventId||'',placeId:item.place?.placeId||item.event?.placeId||'',
        instrumentId:item.series?.instrumentId||''})
      if(item.target)c.fly(item.target[0],item.target[1])
    }
    const part=currentPart(item,p.elapsed)
    const done=p.elapsed>=item.duration
    const line=assisted?assisted.join(' '):part.text
    heading(label,item.title,item.credit)
    const meter=document.createElement('progress')
    meter.max=item.duration
    meter.value=p.elapsed
    meter.setAttribute('aria-label',t('Duración en segundos','Duration in seconds'))
    panel.appendChild(meter)
    if(!p.playing||!this.voice||!item.voice||!localVoice()||c.prefs().subtitles)text('p',line)
    if(assisted)meta(t('Resumen asistido por IA · Revisión ','AI-assisted summary · Revision ')+item.event?.revision)
    if(p.playing){
      this.speak(assisted?line+' · '+item.credit:line,item.key+':'+(assisted?'assisted':part.start),item.voice)
      this.schedule(p,item)
    }else this.stop()
    row(button('play',done?t('Repetir','Replay'):p.playing?t('Pausar','Pause'):t('Reproducir','Play'),()=>{
      if(done)p.elapsed=0
      p.playing=!p.playing
      c.render()
    },Math.floor(p.elapsed)+' / '+item.duration+' s'))
    if(p.entries.length>1){
      const actions=[]
      if(p.index>0)actions.push(button('prior',t('Anterior','Previous'),()=>this.advance(p,-1)))
      if(p.index<p.entries.length-1)actions.push(button('skip',t('Siguiente','Next'),()=>this.advance(p,1)))
      row(...actions)
    }
    row(button('transcript',t('Transcripción','Transcript'),()=>c.open('transcript')),button('origin',t('Abrir ficha','Open details'),()=>{
      if(item.event)c.readStory(item.event)
      if(item.place)c.visit(item.place)
      if(item.series)c.showSeries(item.series.instrumentId)
    }))
    const source=item.event?.sourceId||item.series?.sourceId
    if(source)row(button('source',t('Fuente','Source'),()=>c.open('source',{source})))
    if(item.assisted?.length)row(button('assisted',p.assisted?t('Usar plantilla','Use template'):t('Resumen asistido por IA','AI-assisted summary'),()=>{
      this.stop()
      p.assisted=!p.assisted
      p.elapsed=0
      c.render()
    }))
    if(item.voice&&localVoice())row(button('voice',this.voice?t('Silenciar','Mute'):t('Activar voz local','Local voice (Spanish)'),()=>{
      this.voice=!this.voice
      this.cancelVoice()
      c.render()
    }))
  }
  render(){
    const v=this.ctx.view()
    if(v.page==='questions')this.questions()
    else if(v.page==='brief')this.preview()
    else if(v.program)this.player(v.program)
  }
}
