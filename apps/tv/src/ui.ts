import { neighbor } from '../../../packages/navigation'
import type { View } from '../../../packages/navigation'

export const el=(id:string)=>document.getElementById(id)!
export const panel=el('panel')

export function text(tag:string,value:string,className='',host:HTMLElement=panel) {
  const node=document.createElement(tag)
  node.className=className
  node.textContent=value
  host.appendChild(node)
  return node
}
export const meta=(label:string)=>text('p',label,'meta')
export function heading(section:string,title:string,info='') {
  text('div',section,'kicker')
  text('h1',title,title.length>24?'small':'')
  if(info) meta(info)
}
export function button(id:string,label:string,fn:()=>void,detail='',active?:boolean) {
  const b=document.createElement('button')
  b.dataset.key=id
  const span=text('span',label,'',b)
  if(detail) text('small',detail,'',span)
  if(active!==undefined) b.setAttribute('aria-pressed',String(active))
  b.onclick=fn
  return b
}
export function row(...children:HTMLElement[]) {
  const group=text('div','','row')
  group.append(...children)
  return group
}

export class Controls {
  private nodes=new Map<string,HTMLElement>()
  private rows:string[][]=[]
  private tabs:string[]=[]
  private strip:string[]=[]
  private previous:HTMLElement|undefined
  constructor(private view:()=>View) {}
  bind() {
    const v=this.view()
    const prevIndex=this.rows.flat().indexOf(v.focus)
    this.nodes.clear()
    const collect=(group:HTMLElement)=>{
      const ids:string[]=[]
      for(const b of group.querySelectorAll<HTMLElement>('[data-key]')){
        const key=b.dataset.key!
        this.nodes.set(key,b)
        ids.push(key)
      }
      return ids
    }
    this.tabs=collect(document.querySelector('header')!)
    this.strip=collect(el('strip'))
    const large=el('tv').classList.contains('large')
    this.rows=Array.from(panel.querySelectorAll<HTMLElement>('.row')).flatMap(group=>{
      const keys=collect(group)
      return large&&!group.classList.contains('keys')?keys.map(key=>[key]):[keys]
    })
    // Long descriptions can exceed the viewport before their first action.
    // Include their paragraphs in D-pad traversal so reading never requires a pointer.
    const action=this.nodes.get(this.rows[0]?.[0])
    if(action&&action.offsetTop+action.offsetHeight>panel.clientHeight-12){
      const reading:string[][]=[]
      for(const node of panel.children){
        if(!(node instanceof HTMLElement)||node.classList.contains('row')) break
        if(!node.matches('h1,p')) continue
        const key='read:'+reading.length
        node.tabIndex=-1
        node.dataset.key=key
        node.onclick=()=>this.move(0,1)
        this.nodes.set(key,node)
        reading.push([key])
      }
      this.rows.unshift(...reading)
    }
    const keys=this.rows.flat()
    if(!keys.includes(v.panelFocus)) v.panelFocus=keys[Math.max(0,Math.min(keys.length-1,prevIndex))]
    panel.scrollTop=v.scroll
    this.focus(this.nodes.has(v.focus)?v.focus:v.panelFocus)
  }
  focus(id:string) {
    const b=this.nodes.get(id)
    if(!b) return
    const v=this.view()
    this.previous?.classList.remove('focused')
    this.previous=b
    b.classList.add('focused')
    v.focus=id
    if(panel.contains(b)) {
      v.panelFocus=id
      const top=b.getBoundingClientRect().top-panel.getBoundingClientRect().top
      const scale=el('tv').getBoundingClientRect().width/1920||1
      const y=top/scale
      if(this.rows[0]?.includes(id)) panel.scrollTop=0
      else if(y<8) panel.scrollTop+=y-8
      else if(y+b.offsetHeight>panel.clientHeight-8) panel.scrollTop+=y+b.offsetHeight-panel.clientHeight+8
    }
    b.focus({preventScroll:true})
    v.scroll=panel.scrollTop
  }
  activate() { this.nodes.get(this.view().focus)?.click() }
  outside(){return this.tabs.includes(this.view().focus)||this.strip.includes(this.view().focus)}
  move(dx:number,dy:number,trap=false) {
    const v=this.view()
    if(this.outside()){
      const tabs=this.tabs.includes(v.focus)
      const zone=tabs?this.tabs:this.strip
      if(dy===(tabs?1:-1)) this.focus(v.panelFocus)
      if(dx) this.focus(zone[(zone.indexOf(v.focus)+dx+zone.length)%zone.length])
      return
    }
    if(dy&&v.focus.startsWith('read:')&&this.previous){
      const elem=this.previous
      const top=elem.offsetTop-panel.scrollTop
      if(dy>0&&top+elem.offsetHeight>panel.clientHeight || dy<0&&top<0) {
        panel.scrollTop=dy>0?Math.min(elem.offsetTop+elem.offsetHeight-panel.clientHeight,panel.scrollTop+panel.clientHeight-70)
          :Math.max(elem.offsetTop,panel.scrollTop-panel.clientHeight+70)
        v.scroll=panel.scrollTop
        return
      }
    }
    const next=neighbor(this.rows,v.focus,dx,dy)
    if(next) this.focus(next)
    else if(!trap) this.focus(dy<0?v.section:this.strip[0]||v.focus)
  }
}
