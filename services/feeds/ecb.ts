import { DAY, ecbSchedule, isoDay } from './calendar'
import type { Observation } from './types'

export const ECB_SERIES = 'EXR.D.USD.EUR.SP00.A'
export function ecbUrl(now: number) {
  // Include non-publication days preceding a long holiday weekend.
  const start = isoDay(now - 100 * DAY)
  return 'https://data-api.ecb.europa.eu/service/data/EXR/D.USD.EUR.SP00.A?format=csvdata&startPeriod=' + start
}

function csvRows(csv: string): string[][] {
  const rows: string[][] = []
  let row: string[] = [], text = '', quoted = false
  for (let i = 0; i < csv.length; ++i) {
    const ch = csv[i]
    if (ch === '"') {
      if (quoted && csv[i + 1] === '"') { text += '"'; i++ }
      else quoted = !quoted
    } else if (!quoted && (ch === ',' || ch === '\n')) {
      row.push(text.trim())
      text = ''
      if (ch === '\n') {
        if (row.length > 1 || row[0]) rows.push(row)
        row = []
      }
    } else text += ch
  }
  if (quoted) throw new Error('Unclosed ECB CSV field')
  if (row.length || text.trim()) rows.push([...row, text.trim()])
  return rows
}

export function windowOf(observations: Observation[], days: number) {
  const last = observations[observations.length - 1]
  if (!last) return []
  const start = isoDay(Date.parse(last.observedOn) - (days - 1) * DAY)
  return observations.filter(o => o.observedOn >= start)
}

export function parseSeries(csv: string, now: number) {
  const [header, ...rows] = csvRows(csv)
  const required = ['FREQ', 'CURRENCY', 'CURRENCY_DENOM', 'EXR_TYPE', 'EXR_SUFFIX', 'TIME_PERIOD', 'OBS_VALUE']
  if (!header || required.some(key => !header.includes(key)) || rows.length > 500) throw new Error('Invalid ECB response')
  const byDay = new Map<string, Observation>()
  const today = ecbSchedule(now).today
  let partial = false
  for (const row of rows) {
    const [freq, currency, denom, type, suffix, observedOn, value] = required.map(key => row[header.indexOf(key)])
    if (freq !== 'D' || currency !== 'USD' || denom !== 'EUR' || type !== 'SP00' || suffix !== 'A' ||
        (header.includes('KEY') && row[header.indexOf('KEY')] !== ECB_SERIES) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(observedOn) || !Number.isFinite(Date.parse(observedOn)) ||
        isoDay(Date.parse(observedOn)) !== observedOn || observedOn > today ||
        !/^\d{1,8}(?:\.\d{1,12})?$/.test(value) || Number(value) <= 0) {
      partial = true
      continue
    }
    byDay.set(observedOn, { observedOn, value })
  }
  if (!byDay.size && rows.length) throw new Error('No valid ECB observations')
  const sorted = [...byDay.values()].sort((a, b) => a.observedOn.localeCompare(b.observedOn))
  return { observations: windowOf(sorted, 90), partial }
}
