import { validateDraft, type Draft } from './assisted'
import { eligibleForRanking } from './publication'

export type Ranker = (input: string) => string
type Rejection = { eventId: string; revision: number; reason: string }

/** The process can choose fragment names only. Source, revision, wording and
 * the approval flag remain in trusted code. No output modifies the input. */
export function prepareDrafts(input: string, now: number, rank: Ranker) {
  const candidates: Draft[] = []
  const rejected: Rejection[] = []
  for (const event of eligibleForRanking(input, now)) {
    const { eventId, sourceId, issuer, revision, url, title, summary, status } = event
    const fragments = { title, summary, status }
    const reject = (reason: string) => rejected.push({ eventId, revision, reason })
    let order: unknown
    try {
      order = JSON.parse(rank(JSON.stringify({ fragments }) + '\n'))
    } catch {
      reject('ranker')
      continue
    }
    if (!Array.isArray(order) || order.length < 2 || order.length > 3 ||
        !order.every((key): key is keyof typeof fragments => key === 'title' || key === 'summary' || key === 'status') ||
        new Set(order).size !== order.length || !order.includes('summary') || !order.includes('status')) {
      reject('selection')
      continue
    }
    const candidate: Draft = {
      eventId, sourceId, issuer, revision, url, approved: false,
      claims: order.map(key => fragments[key]),
    }
    const check = validateDraft(event, candidate)
    if (check.rejected) reject(check.rejected)
    else candidates.push(candidate)
  }
  return { candidates, rejected }
}
