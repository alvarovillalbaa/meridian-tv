/** Public v1 contract. Only provider observations may cross this boundary. */
export type Channel = 'usgs' | 'ecb'
export interface Source {
  sourceId: Channel
  name: string
  url: string
  coverage: string
  status: 'ok' | 'partial' | 'stale' | 'pending' | 'offline' | 'unavailable' | 'disabled'
  fetchedAt: string | null
  expiresAt: string | null
  generatedAt: string | null
  retryAt?: string
  error?: 'transport' | 'invalid'
}

export interface Quake {
  eventId: string
  revision: number
  sourceId: 'usgs'
  title: string
  summary: string
  category: 'earthquake'
  placeId: null
  geometry: { type: 'Point'; coordinates: [number, number] }
  depthKm: number
  magnitude: number
  magType: string
  review: 'automatic' | 'reviewed'
  occurredAt: string
  updatedAt: string
  url: string
  network: string
  previousMagnitude?: number
}

export interface Observation {
  observedOn: string
  value: string
}

export interface Instrument {
  instrumentId: 'eur-usd'
  sourceId: 'ecb'
  name: 'EUR / USD'
  kind: 'fx'
  unit: 'USD/EUR'
  observations: Observation[]
}

export interface SourcesResult { schemaVersion: 1; sources: Source[] }
export interface QuakesResult { schemaVersion: 1; source: Source; events: Quake[]; withdrawn?: string[]; nextCursor?: string }
export interface QuakeResult { schemaVersion: 1; source: Source; event: Quake }
export interface SeriesResult { schemaVersion: 1; source: Source; instrument: Instrument }
