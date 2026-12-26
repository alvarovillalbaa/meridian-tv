import { describe, expect, it } from 'vitest'
import { sourceQR } from './source-qr'

const ecb='https://data.ecb.europa.eu/data/datasets/EXR/EXR.D.USD.EUR.SP00.A'
const usgs='https://earthquake.usgs.gov/earthquakes/eventpage/'

describe('X05 · QR de la fuente original',()=>{
  it('reproduces independently decoded QR symbols without the presentation margin',()=>{
    // FNV-1a fingerprints of row-major matrices decoded with jsQR at 5 px/module.
    for(const [source,url,expected] of [
      ['ecb',ecb,0xd281aa94],
      ['usgs',usgs+'us7000abcd',0x04df445c],
      ['usgs',usgs+'a',0x01366913],
      ['usgs',usgs+'A1'.repeat(32),0x50635f90],
    ] as const){
      const qr=sourceQR(source,url)!
      expect(qr).toHaveLength(41)
      expect(qr.every(row=>row.length===41&&row.every(cell=>typeof cell==='boolean'))).toBe(true)
      const sum=qr.flat().reduce((n,cell)=>Math.imul(n^Number(cell),16777619)>>>0,2166136261)
      expect(sum).toBe(expected)
    }
  })
  it('rejects source mismatches, lookalike domains, extra paths and non-alphanumeric IDs',()=>{
    for(const [source,url] of [
      ['ecb',usgs+'a'],['usgs',ecb],['ECB',ecb],['demo:local',ecb],
      ['ecb',ecb+'?redirect=x'],['ecb',ecb+'#x'],['ecb',ecb.replace('.eu/', '.eu.example/')],
      ['usgs',usgs.replace('https:','http:')+'a'],['usgs',usgs.replace('.gov/', '.gov.example/')+'a'],
      ...['','a-b','a_b','x/','x/y','x%2Fy','x?y','x#y','x\n','ü','a'.repeat(65)].map(id=>['usgs',usgs+id]),
    ]) expect(sourceQR(source,url)).toBe(undefined)
  })
})
