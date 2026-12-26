import { sections, type Section } from '../navigation'
export interface Settings {
  version:1
  language:'es'|'en'
  remember:boolean
  entry:Section
  large:boolean
  contrast:boolean
  reduced:boolean
  paused:boolean
  utc:boolean
  subtitles:boolean
  follow:string[]
}
export function defaults():Settings {
  return {version:1,language:'es',remember:false,entry:'Atlas',large:false,contrast:false,reduced:false,
    paused:false,utc:false,subtitles:true,follow:[]}
}
const key='meridian.preferences'
export function restore():Settings {
  try {
    const data=JSON.parse(localStorage.getItem(key)||'null')
    const prefs=defaults()
    if(data?.version!==1||data.remember!==true||!sections.includes(data.entry)||
       !Array.isArray(data.follow)||data.follow.some((v:unknown)=>typeof v!=='string')) return prefs
    for(const k of Object.keys(prefs) as (keyof Settings)[]) {
      if(typeof prefs[k]===typeof data[k]) Object.assign(prefs,{[k]:data[k]})
    }
    if(prefs.language!=='en')prefs.language='es'
    return prefs
  } catch { return defaults() }
}
export function persist(prefs:Settings) {
  try {
    if(prefs.remember) localStorage.setItem(key,JSON.stringify(prefs))
    else localStorage.removeItem(key)
    return true
  } catch { return false }
}
export type Key='up'|'down'|'left'|'right'|'ok'|'back'
const codes:Record<number,Key>={37:'left',38:'up',39:'right',40:'down',13:'ok',461:'back',27:'back',8:'back'}
const keys:Record<string,Key>={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',Enter:'ok',Escape:'back',Backspace:'back'}
export function remote(action:(key:Key,repeat:boolean)=>void,release:()=>void) {
  window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey) return
    const key=codes[e.keyCode]||keys[e.key]
    if(!key) return
    e.preventDefault()
    if(e.repeat&&(key==='ok'||key==='back')) return
    action(key,e.repeat)
  })
  window.addEventListener('keyup',release)
  window.addEventListener('blur',release)
}
export function exit() {
  const lg=(window as Window & {webOS?:{platformBack?:()=>void}}).webOS
  lg?.platformBack?.()
}
