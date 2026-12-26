import { describe, it, expect } from 'vitest'
import type { Series, Story } from '../../../packages/domain'
import { Notifications, marketLabel, sessionLabel, readInterests, reorder, valuation } from './market-model'

const now=Date.parse('2026-12-17T17:00:00Z')
const fresh=()=>true
const limit={id:'market:test:XPRI:1',limit:'100',unit:'EUR',up:true}
function stock(price:string,day=1,changes:Partial<Series>={}):Series {
  return {
    instrumentId:limit.id,sourceId:'test',name:'Nube',kind:'equity',symbol:'NUBE',venue:'XPRI',
    calendar:'Invierno',timezone:'Europe/Madrid',session:'open',priceType:'delayed',delayMinutes:15,
    observedAt:'2026-12-'+String(day).padStart(2,'0')+'T14:00:00Z',
    alerts:true,unit:'EUR',observations:[{observedOn:'2026-12-'+String(day).padStart(2,'0'),value:price}],
    ...changes,
  }
}
function quake(id:string,revision=1):Story {
  return {
    eventId:id,sourceId:'usgs',title:'Sismo '+id,updatedAt:'2026-12-17T12:30:00Z',
    placeId:null,geometry:{type:'Point',coordinates:[140,35]},category:'earthquake',revision,
  }
}

describe('Q14 · Avisos en primer plano',()=>{
  it('uses strict crossings in both directions and ignores duplicate updates',()=>{
    const n=new Notifications()
    const seq=['99','100','101','101','102','99','101']
    const check=(up:boolean)=>seq.map((v,k)=>{
      const args:Parameters<Notifications['poll']>=[now,fresh,[],[stock(v,k+1)],[],[{...limit,up}]]
      const alerts=n.poll(...args)
      expect(n.poll(...args)).toEqual([])
      return alerts.length
    })
    expect(check(true)).toEqual([0,0,1,0,0,0,1])
    n.clear()
    expect(check(false)).toEqual([0,0,0,0,0,1,0])
  })

  it('never alerts on corrections, loss of eligibility or a post-resume baseline',()=>{
    const n=new Notifications()
    function scan(price:string,d:number,changes:Partial<Series>={}) {
      return n.poll(now,fresh,[],[stock(price,d,{priceType:'close',...changes})],[],[limit])
    }
    expect(scan('98',1)).toEqual([])
    expect(scan('102',1)).toEqual([])
    expect(scan('99',2)).toEqual([])
    n.suspend()
    expect(scan('101',3)).toEqual([])
    expect(scan('99',4)).toEqual([])
    expect(scan('109',5,{unit:'USD'})).toEqual([])
    expect(scan('101',6)).toEqual([])
    expect(scan('99',7)).toEqual([])
    expect(scan('103',8,{alerts:false})).toEqual([])
    expect(scan('99',9)).toEqual([])
    expect(scan('101',10,{comparable:false})).toEqual([])
    expect(scan('99',11)).toEqual([])
    expect(scan('102',12,{expiresAt:new Date(now-1).toISOString()})).toEqual([])
    expect(scan('99',13)).toEqual([])
    expect(scan('101',14,{sourceId:'demo:local'})).toEqual([])
  })

  it('groups topic and nearby-place rules, marks corrections and reports a resume count',()=>{
    const n=new Notifications()
    const rules=[{topic:'earthquake',place:'',muted:false},{topic:'',place:'place:jp',muted:false}]
    const scan=(events:Story[])=>n.poll(now,fresh,events,[],rules,[])
    expect(scan([])).toEqual([])
    for(let i=0;i<3;i++)expect(scan([quake('1')])).toHaveLength(i?0:1)
    expect(scan([quake('1',2)])).toEqual(['Corrección · Sismo 1'])
    rules.forEach(r=>r.muted=true)
    expect(scan([quake('2')])).toEqual([])
    rules.forEach(r=>r.muted=false)
    expect(scan([quake('2')])).toEqual([])
    n.suspend()
    expect(scan([quake('2'),quake('3'),quake('4')])).toEqual(['Pulse · 2 novedades al volver'])
    expect(scan([quake('3')])).toEqual([])
  })

  it('suppresses missing permissions, stale sources, demos and unrelated locations',()=>{
    const n=new Notifications()
    const rules=[{topic:'',place:'place:jp',muted:false}]
    const run=(events:Story[],active=true)=>n.poll(now,()=>active,events,[],rules,[])
    expect(run([quake('1')])).toEqual([])
    expect(run([{...quake('2'),geometry:null}])).toEqual([])
    expect(run([{...quake('3'),sourceId:'demo:local',alerts:true}])).toEqual([])
    expect(run([{...quake('4'),sourceId:'news',alerts:false}])).toEqual([])
    expect(run([quake('5')],false)).toEqual([])
    expect(run([quake('5')])).toEqual([])
  })
})

describe('Q15 · Mercados',()=>{
  it('distinguishes identical symbols by venue and reports supplied session states only',()=>{
    const a=stock('105')
    const b=stock('50',1,{instrumentId:'market:test:XSEG:1',unit:'USD',venue:'XSEG'})
    expect(marketLabel(a)).not.toBe(marketLabel(b))
    expect(sessionLabel(a)).toBe('Abierta')
    expect(sessionLabel({...a,calendar:undefined})).toBe('Desconocida')
    expect(sessionLabel({...a,session:'suspended'})).toBe('Suspendida')
    expect(sessionLabel({...a,session:'closed'})).toBe('Cerrada')
  })

  it('discards draft edits, removes duplicate favorites and preserves unavailable IDs',()=>{
    const original=['market:test:XPRI:1','market:test:XSEG:1']
    const moved=reorder(original,original[1],-1)
    expect(moved).toEqual([original[1],original[0]])
    expect(original[0]).toBe('market:test:XPRI:1')
    const stored=JSON.stringify({version:1,favorites:[...moved,moved[0]],rules:[]})
    const saved=readInterests(stored)
    expect(saved.favorites).toEqual(moved)
    expect(saved.favorites.map(id=>[stock('25')].find(i=>i.instrumentId===id)?.venue)).toEqual([undefined,'XPRI'])
    expect(readInterests('{').favorites).toEqual([])
    expect(readInterests(null).rules).toEqual([])
  })
})

describe('Q19 · Cartera ficticia',()=>{
  it('keeps currencies separate, rounds at subtotal and excludes missing prices',()=>{
    const rows=[stock('30.005'),stock('50',1,{instrumentId:'usd',unit:'USD'}),stock('',1,{instrumentId:'missing',observations:[]})]
    const positions=new Map([[limit.id,2],['usd',3],['missing',1]])
    expect(valuation(positions,rows)).toEqual({
      subtotals:[{unit:'EUR',value:'60,01'},{unit:'USD',value:'150,00'}],excluded:1,
    })
    positions.clear()
    expect(valuation(positions,rows)).toEqual({subtotals:[],excluded:0})
  })
})
