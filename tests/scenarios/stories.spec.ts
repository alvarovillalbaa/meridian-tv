import { test, expect, type Page } from '@playwright/test'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const target=pathToFileURL(resolve('dist/webos/index.html')).href
const button=(page:Page,key:string)=>page.locator('[data-key="'+key+'"]')
async function choose(page:Page,...keys:string[]) {
  for(const key of keys) await button(page,key).click()
}

test('Q12–13 · questions stay local, and announcements retain their qualifiers',async({page})=>{
  await page.goto(target)
  const panel=page.locator('#panel')
  await choose(page,'japan','questions','ask1')
  await expect(panel).toContainText('La referencia del yen')
  await choose(page,'ask2')
  await expect(panel).toContainText('EUR / JPY')
  await choose(page,'allPlaces','search')
  await page.keyboard.type('Auckland')
  await choose(page,'place:auckland','questions','ask1')
  await expect(panel).toContainText('No hay acontecimientos recientes')
  await choose(page,'ask2')
  await expect(panel).toContainText('No hay una relación financiera documentada')
  await choose(page,'Pulse','demo:postponed','explain','transcript')
  await expect(panel).toContainText('Aplazada')
  await expect(panel).toContainText('no ha anunciado')
  await choose(page,'Pulse','demo:effective','explain','transcript')
  await expect(panel).toContainText('Fecha efectiva')
  await expect(panel).toContainText('2027')
})

test('Q16 · pause, skip, inspect a source and return to the same segment',async({page})=>{
  await page.clock.install()
  await page.goto(target)
  const panel=page.locator('#panel')
  await choose(page,'brief')
  await expect(panel).toContainText('5 de 5')
  await choose(page,'startBrief')
  await expect(page.locator('footer')).toBeHidden()
  await page.clock.fastForward(7000)
  await page.keyboard.press('Enter')
  await expect(button(page,'play')).toContainText('Reproducir')
  const paused=await button(page,'play').textContent()
  await page.clock.fastForward(35000)
  expect(await button(page,'play').textContent()).toBe(paused)
  await choose(page,'skip','skip')
  await expect(panel).toContainText('3 de 5')
  await choose(page,'source')
  await expect(panel).toContainText('Escenario ficticio')
  await page.keyboard.press('Escape')
  await expect(panel).toContainText('3 de 5')
  await expect(button(page,'source')).toBeFocused()
  await choose(page,'prior')
  await expect(panel).toContainText('2 de 5')
})

test('Q13, Q18 · a correction cancels the assisted voice and offers the current revision',async({page})=>{
  let revision=1
  await page.clock.install()
  await page.addInitScript(()=>{
    Object.defineProperty(window,'speechSynthesis',{value:{
      getVoices:()=>[{lang:'es-ES',localService:true}],
      speak:()=>{document.body.dataset.speech='playing'},
      cancel:()=>{document.body.dataset.speech='stopped'}
    }})
    Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class {}})
  })
  await page.route('https://feeds.example/**',async route=>{
    const url=route.request().url()
    const headers={'Access-Control-Allow-Origin':'*'}
    const sourceId=url.includes('series')?'ecb':'usgs'
    if(!url.includes('extensions')){
      await route.fulfill({headers,json:{schemaVersion:1,source:{sourceId,status:'unavailable'}}})
      return
    }
    const expiresAt=new Date(Date.now()+3600000).toISOString()
    const now=new Date(Date.now()-1000).toISOString()
    const source={sourceId:'desk',name:'Test',coverage:'Test',url:'https://desk.example/',status:'ok',expiresAt}
    const event={eventId:'topic:desk:tax',sourceId:'desk',url:source.url,issuer:source.name,title:'Boletín '+revision,
      revision,summary:'Tarifa de prueba.',status:'Anunciada',stories:true,voice:true,category:'economy',
      occurredAt:now,updatedAt:now,expiresAt,assisted:['Tarifa de prueba.','Anunciada']}
    await route.fulfill({headers,json:{schemaVersion:1,sources:[source],events:[event],instruments:[]}})
  })
  await page.goto(target)
  await choose(page,'settings','configure')
  await page.keyboard.type('feeds.example')
  await choose(page,'connect','Pulse','topic:desk:tax')
  await page.clock.fastForward(43000)
  await choose(page,'explain','assisted','voice')
  await expect(page.locator('body')).toHaveAttribute('data-speech','playing')
  revision=2
  await page.clock.fastForward(20000)
  await expect(page.locator('#panel')).toContainText('Pieza no disponible')
  await expect(page.locator('body')).toHaveAttribute('data-speech','stopped')
  await choose(page,'updated')
  await expect(page.locator('#panel')).toContainText('Boletín 2')
})
