import type { TopicEvent } from './extensions'

/** P09 accepts extractive drafts only. A model may rank verified fragments,
 * but it cannot write new text, drop a caveat or supply a different citation.
 * No draft or raw prompt is returned on failure. */
export interface Draft {
  eventId: string
  sourceId: string
  revision: number
  issuer: string
  url: string
  claims: string[]
  approved: boolean
}

type Verdict = { claims: string[]; rejected?: never } | { rejected: string; claims?: never }

export function selectDraft(event: TopicEvent, draft: unknown, reviewed: boolean, unresolved: boolean): Verdict {
  if (!event.stories || !reviewed || unresolved) return { rejected: 'review' }
  if (!draft || typeof draft !== 'object') return { rejected: 'format' }
  const candidate = draft as Partial<Draft>
  if (candidate.approved !== true) return { rejected: 'review' }
  return validateDraft(event, candidate)
}

export function validateDraft(event: TopicEvent, candidate: Partial<Draft>): Verdict {
  if (candidate.eventId !== event.eventId || candidate.revision !== event.revision) return { rejected: 'revision' }
  if (candidate.sourceId !== event.sourceId || candidate.issuer !== event.issuer || candidate.url !== event.url) {
    return { rejected: 'citation' }
  }
  const { claims } = candidate
  if (!Array.isArray(claims) || claims.length < 2 || claims.length > 3 ||
      !claims.includes(event.summary) || !claims.includes(event.status) || new Set(claims).size !== claims.length ||
      claims.some(c => ![event.title, event.summary, event.status].includes(c))) return { rejected: 'unsupported' }

  // Time budget includes attribution. The title is optional, the full statement and status are not.
  const text = [...claims, event.issuer].join(' ')
  if (text.split(/\s+/).length > 55 || text.length > 350) return { rejected: 'duration' }
  if (/\b(compr[ea]r?|vend[ae]r?|invierte|rentabilidad garantizada|pronóstico bursátil|recomienda invertir)\b/i.test(text)) {
    return { rejected: 'investment' }
  }
  return { claims }
}
