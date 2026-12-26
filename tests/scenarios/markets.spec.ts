import { test, expect, type Page } from '@playwright/test'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

// Even failed runs must not retain an image or trace of portfolio quantities.
test.use({trace:'off',screenshot:'off',video:'off'})

const target=pathToFileURL(resolve('dist/webos/index.html')).href
const choose=async(page:Page,key:string)=>page.locator('[data-key="'+key+'"]').click()

test('Q15 · venue identity and watchlist order survive a restart with consent',async({page})=>{
  await page.goto(target)
  await choose(page,'settings')
  await choose(page,'remember')
  await choose(page,'Ticker')
  for(const [venue,id] of [['XPRI','demo:nube'],['XSEG','demo:nube-us']]){
    await choose(page,'exchanges')
    await choose(page,'venue:'+venue)
    await expect(page.locator('[data-key^="quote:"]')).toHaveCount(1)
    await choose(page,'quote:'+id)
    await expect(page.locator('#panel')).toContainText('NUBE · '+venue)
    await choose(page,'favorite')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Escape')
  }
  await choose(page,'watchlist')
  const rows=page.locator('[data-key^="watch:"]')
  await expect(rows).toHaveCount(2)
  await choose(page,'move:demo:nube-us')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Escape')
  await expect(rows.first()).toContainText('XPRI')
  await choose(page,'move:demo:nube-us')
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('Enter')
  await page.reload()
  await choose(page,'Ticker')
  await choose(page,'watchlist')
  await expect(rows.first()).toContainText('XSEG')
  await choose(page,'Atlas')
  await choose(page,'settings')
  await choose(page,'reset')
  await choose(page,'delete')
  await choose(page,'Ticker')
  await choose(page,'watchlist')
  await expect(rows).toHaveCount(0)
})

test.describe('Q19 · shared-screen privacy',()=>{
  test('wipes a fictional portfolio before the first frame after resume',async({page})=>{
    await page.goto(target)
    let requests=0
    page.on('request',()=>{requests++})
    await choose(page,'settings')
    await choose(page,'portfolio')
    await choose(page,'enablePortfolio')
    await expect(page.locator('#panel .value')).toHaveCount(0)
    await choose(page,'showPortfolio')
    for(const id of ['demo:nube','demo:nube-us','demo:aurora']){
      await choose(page,'quantity:'+id)
      await choose(page,'digit:3')
      await choose(page,'saveQuantity')
    }
    await expect(page.locator('#panel .value')).toHaveCount(2)
    expect(await page.evaluate(()=>document.querySelector('#panel')?.textContent?.includes('Sin valorar · 1'))).toBe(true)
    await choose(page,'conceal')
    await expect(page.locator('#panel .value')).toHaveCount(0)
    await choose(page,'showPortfolio')
    await expect(page.locator('#panel .value')).toHaveCount(2)
    const clean=await page.evaluate(()=>{
      const hidden=(value:boolean)=>{
        Object.defineProperty(document,'hidden',{value,configurable:true})
        document.dispatchEvent(new Event('visibilitychange'))
      }
      hidden(true)
      const cleared=document.getElementById('panel')!.textContent===''
      hidden(false)
      return cleared&&!document.querySelector('#panel .value')&&!localStorage.length&&!sessionStorage.length
    })
    expect(clean).toBe(true)
    await choose(page,'enablePortfolio')
    await choose(page,'showPortfolio')
    await expect(page.locator('#panel .value')).toHaveCount(0)
    expect(requests).toBe(0)
  })
})
