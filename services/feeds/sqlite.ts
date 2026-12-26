import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { D1Store, type Database } from './storage'

/** Run the deployed SQL locally. Use a single private cache file per development environment. */
export function openCache(filename: string): D1Store {
  const db = new DatabaseSync(filename)
  db.exec(readFileSync(new URL('./migrations/0001_feeds.sql', import.meta.url), 'utf8'))
  const adapter: Database = {
    prepare(sql) {
      const statement = db.prepare(sql)
      let params: (string | number)[] = []
      return {
        bind(...args) { params = args; return this },
        async run() { return { meta: { changes: Number(statement.run(...params).changes) } } },
        async first<T>() { return (statement.get(...params) as T | undefined) ?? null },
      }
    },
  }
  return new D1Store(adapter)
}
