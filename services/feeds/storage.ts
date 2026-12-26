import type { Cache } from './sync'
import type { Channel } from './types'

/** One shared refresh lease per source. Only its owner can commit the next snapshot. */
export interface Store {
  claim(id: Channel, now: number, owner: string): Promise<boolean>
  get(id: Channel): Promise<Cache | undefined>
  save(id: Channel, owner: string, value: Cache): Promise<void>
  purge(id: Channel): Promise<void>
}

export class MemoryStore implements Store {
  private cache = new Map<Channel, Cache>()
  private leases = new Map<Channel, { owner: string; until: number }>()
  async claim(id: Channel, now: number, owner: string) {
    if ((this.cache.get(id)?.nextAt ?? 0) > now || (this.leases.get(id)?.until ?? 0) > now) return false
    this.leases.set(id, { owner, until: now + 45_000 })
    return true
  }
  async get(id: Channel) { return this.cache.get(id) }
  async save(id: Channel, owner: string, value: Cache) {
    if (owner !== this.leases.get(id)?.owner) return
    this.cache.set(id, value)
    this.leases.delete(id)
  }
  async purge(id: Channel) { this.cache.delete(id); this.leases.delete(id) }
}

interface Statement {
  bind(...args: (string | number)[]): Statement
  run(): Promise<{ meta: { changes: number } }>
  first<T>(): Promise<T | null>
}

export interface Database { prepare(sql: string): Statement }

export class D1Store implements Store {
  constructor(private readonly db: Database) {}
  async claim(id: Channel, now: number, owner: string) {
    const result = await this.db.prepare(`
      INSERT INTO feeds (id, lease_owner, lease_until) VALUES (?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET lease_owner = excluded.lease_owner, lease_until = excluded.lease_until
      WHERE feeds.next_at <= ? AND feeds.lease_until <= ?
    `).bind(id, owner, now + 45_000, now, now).run()
    return result.meta.changes === 1
  }
  async get(id: Channel) {
    const row = await this.db.prepare('SELECT snapshot FROM feeds WHERE id = ?').bind(id).first<{ snapshot: string | null }>()
    return row?.snapshot ? JSON.parse(row.snapshot) as Cache : undefined
  }
  async save(id: Channel, owner: string, value: Cache) {
    await this.db.prepare(`
      UPDATE feeds SET snapshot = ?, next_at = ?, lease_until = 0, lease_owner = NULL
      WHERE id = ? AND lease_owner = ?
    `).bind(JSON.stringify(value), value.nextAt, id, owner).run()
  }
  async purge(id: Channel) {
    await this.db.prepare('DELETE FROM feeds WHERE id = ?').bind(id).run()
  }
}
