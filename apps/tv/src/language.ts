import { categories, quote as originalQuote, type Series } from '../../../packages/domain'
import { statusLabel } from '../../../packages/domain/live'

export type Language='es'|'en'
let current:Language='es'
export function setLanguage(language:Language){current=language}
export const english=()=>current==='en'
export const t=(spanish:string,translation:string)=>english()?translation:spanish

// Only local interface strings are translated. Names, links, citations and
// editorial wording retain the language and exact text of the original record.
const subjects:Record<string,string>={
  economy:'Economy',earthquake:'Earthquakes',space:'Space',climate:'Climate',science:'Science',geopolitics:'Geopolitics'
}
export function categoryLabel(id:string){
  return t(categories[id],subjects[id])||''
}
const statuses:Record<keyof typeof statusLabel,string>={
  ok:'Up to date',offline:'Offline',stale:'Out of date',pending:'Update pending',
  partial:'Partial coverage',unavailable:'No data',disabled:'Source disabled'
}
export const sourceLabel=(id:keyof typeof statusLabel)=>t(statusLabel[id],statuses[id])
export function quote(i:Series){
  const q=originalQuote(i)
  if(!english())return q
  return {...q,value:q.date?q.value.replace(',','.'):'No data',change:q.change.replace(',','.')}
}
