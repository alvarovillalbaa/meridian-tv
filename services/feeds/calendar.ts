/** Observations use civil days. Only the provider's publication window has a time zone. */
export const DAY = 86_400_000
export const MINUTE = 60_000
export const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10)

let centralEurope: Intl.DateTimeFormat | undefined
function localParts(ms: number) {
  centralEurope ??= new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Berlin', hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit',
  })
  const values = Object.fromEntries(centralEurope.formatToParts(ms).map(p => [p.type, p.value]))
  return { date: [values.year, values.month, values.day].join('-'), hour: Number(values.hour) }
}

// Gregorian Easter Sunday, Meeus/Jones/Butcher algorithm.
function easter(year: number) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - Math.floor(b / 4) - g + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const n = h + l - 7 * m + 114
  return Date.UTC(year, Math.floor(n / 31) - 1, (n % 31) + 1)
}

export function targetOpen(day: string): boolean {
  const date = new Date(day)
  if (date.getUTCDay() % 6 === 0 || ['01-01', '05-01', '12-25', '12-26'].includes(day.slice(5))) return false
  const distance = (date.getTime() - easter(date.getUTCFullYear())) / DAY
  return distance !== -2 && distance !== 1
}

function publication(day: string): number {
  const utc = Date.parse(day) + 16 * 60 * MINUTE
  return utc - (localParts(utc).hour - 16) * 60 * MINUTE
}

export function ecbSchedule(now: number, lastDay?: string) {
  const { date: today, hour } = localParts(now)
  let expected = today
  if (hour < 16) expected = isoDay(Date.parse(today) - DAY)
  while (!targetOpen(expected)) expected = isoDay(Date.parse(expected) - DAY)
  const due = publication(expected)
  let next = isoDay(Date.parse(expected) + DAY)
  while (!targetOpen(next)) next = isoDay(Date.parse(next) + DAY)
  const nextPublication = publication(next)
  const missing = !lastDay || lastDay < expected
  const interval = now - due < 120 * MINUTE ? 30 : 180
  return {
    today,
    nextAt: missing ? Math.min(nextPublication, now + interval * MINUTE) : nextPublication,
    expiresAt: (missing ? due : nextPublication) + 60 * MINUTE,
  }
}
