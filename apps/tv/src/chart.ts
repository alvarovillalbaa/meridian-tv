import { t } from './language'
import type { View } from '../../../packages/navigation'
import { chart, variation, windowOf, type Series } from '../../../packages/domain'
import { button, heading, meta, panel, row } from './ui'

export function historyChart(i:Series|undefined,v:View,fmt:(day:string)=>string,render:()=>void,back:()=>void){
  const allowed=i?.sourceId==='ecb'||i?.charts===true
  const points=chart(windowOf(allowed?i?.observations??[]:[],v.days),i?.sourceId==='ecb')
  heading('Ticker  /  '+v.days+t(' días',' days'),i?.name||t('Sin cobertura','No coverage'),i?.sourceId==='ecb'?t('Referencia diaria BCE · USD por euro','Daily ECB reference · USD per euro'):(i?.issuer||'')+' · '+(i?.unit||''))
  if(!points.length){
    meta(t('Sin datos. Prueba otro intervalo.','No data. Try another date range.'))
    row(button('back',t('Volver','Back'),back))
    return
  }
  const first=points[0],last=points[points.length-1]
  const found=points.findIndex(p=>p.observedOn===v.date)
  const index=found<0?points.length-1:found
  const current=points[index]
  const ns='http://www.w3.org/2000/svg'
  const svg=document.createElementNS(ns,'svg')
  svg.setAttribute('viewBox','0 0 720 172')
  svg.setAttribute('aria-hidden','true')
  const line=document.createElementNS(ns,'path')
  line.setAttribute('d',points.map((p,j)=>(!j||p.gap?'M':'L')+p.x+' '+p.y).join(' '))
  line.setAttribute('fill','none')
  line.setAttribute('stroke','#89f5d7')
  line.setAttribute('stroke-width','4')
  svg.appendChild(line)
  for(const p of points) {
    const dot=document.createElementNS(ns,'circle')
    dot.setAttribute('cx',String(p.x))
    dot.setAttribute('cy',String(p.y))
    dot.setAttribute('r',p===current?'9':'4')
    dot.setAttribute('fill',p===current?'#ffca79':'#89f5d7')
    svg.appendChild(dot)
  }
  panel.appendChild(svg)
  const description=(p:typeof first)=>fmt(p.observedOn)+' · '+p.value.replace('.',t(',','.'))
  if(points.length>1&&i?.comparable!==false) {
    const change=variation(first.value,last.value).replace(',',t(',','.'))
    meta(description(first)+' → '+description(last)+' · '+change+' (Meridian)')
  }
  if(points.some(p=>p.gap)) meta(t('Línea interrumpida por una publicación ausente.','The gap in the line indicates a missing observation.'))
  const move=(dx:number)=>{
    v.date=points[Math.min(points.length-1,Math.max(0,index+dx))].observedOn
    v.focus='cursor'
    render()
  }
  row(button('cursor','‹  '+description(current)+'  ›',()=>move(0)))
  const previous=button('prev',t('Anterior','Previous'),()=>move(-1)), next=button('next',t('Siguiente','Next'),()=>move(1))
  previous.id='previous'
  next.id='next'
  row(previous,next)
  row(button('back',t('Volver','Back'),back))
}
