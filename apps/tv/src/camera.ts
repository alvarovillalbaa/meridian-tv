import { clampLatitude, wrap, type Camera } from '../../../packages/atlas'

export class Motion {
  private frame=0
  private held=0
  private lastStep=0
  private target?:Camera
  constructor(private read:()=>Camera,private paint:(moving:boolean)=>void) {}

  stop() {
    cancelAnimationFrame(this.frame)
    this.held=0
    this.frame=0
    this.target=undefined
  }
  finish(){
    if(!this.target) return false
    Object.assign(this.read(),this.target)
    this.stop()
    this.paint(false)
    return true
  }
  fly(lon:number,lat:number,instant:boolean) {
    this.stop()
    const c=this.read(),start={...c}
    this.target={lon,lat,zoom:c.zoom}
    const delta=wrap(lon-c.lon)
    const begin=performance.now()
    const step=(now:number)=>{
      const t=Math.max(0,(now-begin)/670)
      if(t>=1) { this.finish(); return }
      const ease=t*t*(3-2*t)
      c.lon=wrap(start.lon+delta*ease)
      c.lat=start.lat+(lat-start.lat)*ease
      this.paint(true)
      this.frame=requestAnimationFrame(step)
    }
    if(instant||(!delta&&lat===start.lat)) this.finish()
    else this.frame=requestAnimationFrame(step)
  }
  nudge(dx:number,dy:number,repeat:boolean) {
    const c=this.read()
    this.held=repeat?Math.min(12,this.held+1):0
    const amount=(3+this.held*0.55)/2**c.zoom
    c.lon=wrap(c.lon+amount*dx)
    c.lat=clampLatitude(c.lat-amount*dy)
    this.paint(true)
  }
  release(){
    this.held=0
    this.paint(false)
  }
  spin() {
    this.stop()
    this.lastStep=performance.now()
    const step=(now:number)=>{
      const c=this.read()
      c.lon=wrap(c.lon+Math.min(100,now-this.lastStep)*.024)
      this.lastStep=now
      this.paint(true)
      this.frame=requestAnimationFrame(step)
    }
    this.frame=requestAnimationFrame(step)
  }
}
