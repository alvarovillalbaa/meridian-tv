// Fixed provider samples for tests only. Never imported into a service or TV entrypoint.
export const sampleTime = Date.parse('2026-12-26T14:00:00Z')
export const feed = (features: unknown[], generated = sampleTime) => ({
  type: 'FeatureCollection', metadata: { generated, count: features.length }, features,
})

export function quake(id: string, magnitude = 5.2, updated = sampleTime - 300_000, aliases = [id]) {
  return {
    id, type: 'Feature',
    geometry: { type: 'Point', coordinates: [140, 35, 12] },
    properties: {
      ids: ',' + aliases.join(',') + ',', updated, net: 'us',
      type: 'earthquake', status: 'automatic', time: sampleTime - 600_000,
      mag: magnitude, magType: 'mb', place: 'Test',
      url: 'https://earthquake.usgs.gov/earthquakes/eventpage/' + id,
    },
  }
}

export const header = 'KEY,FREQ,CURRENCY,CURRENCY_DENOM,EXR_TYPE,EXR_SUFFIX,TIME_PERIOD,OBS_VALUE,TITLE'
export const rate = (day: string, value: string) =>
  'EXR.D.USD.EUR.SP00.A,D,USD,EUR,SP00,A,' + day + ',' + value + ',"US dollar/Euro, reference"'

// Source: ECB statistics. Extracted dates from the official EUR/USD table on 26 Dec 2026.
// https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/eurofxref-graph-usd.en.html
export const csv = [header, rate('2026-12-23', '1.0678'), rate('2026-12-24', '1.0695')].join('\r\n')
