import type { Observation } from './types'

export const topics = ['climate', 'space', 'science', 'geopolitics', 'economy'] as const
export type Topic = typeof topics[number]
export interface Position { at: string; coordinates: [number, number] }

interface Published {
  sourceId: string
  issuer: string
  url: string
  expiresAt: string
  alerts: boolean
  voice: boolean
  stories: boolean
}

export interface TopicEvent extends Published {
  eventId: string
  revision: number
  title: string
  summary: string
  category: Topic
  status: string
  placeId: string | null
  geometry: { type: 'Point'; coordinates: [number, number] } | null
  occurredAt?: string
  scheduledAt?: string
  updatedAt: string
  positions?: Position[]
  effectiveOn?: string
  studyUrl?: string
  referencePeriod?: string
  assisted?: string[]
}

export interface Market extends Published {
  instrumentId: string
  symbol: string
  name: string
  venue: string
  kind: 'equity' | 'index'
  unit: string
  calendar: string
  timezone: string
  session: 'open' | 'closed' | 'suspended' | 'unknown'
  priceType: 'close' | 'delayed' | 'realtime'
  delayMinutes: number
  observedAt: string
  comparable: boolean
  charts: boolean
  observations: Observation[]
}

export interface ExtensionSource {
  sourceId: string
  name: string
  url: string
  coverage: string
  status: 'ok' | 'disabled' | 'partial' | 'unavailable'
  expiresAt: string | null
}

export interface Extensions {
  schemaVersion: 1
  events: TopicEvent[]
  instruments: Market[]
  sources: ExtensionSource[]
}
