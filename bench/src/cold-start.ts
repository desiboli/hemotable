// The first table of a page that did nothing before: opened, sorted by name, and its first 50 rows read. Nothing is warmed up, so
// ours also compiles and starts its engine here. The start of the engine alone is timed as well, in pages of its own.
// Usage: node src/cold-start.ts <out.json>
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { inTurn, load, median, openBrowser } from './browser.ts'
import type { Role } from './browser.ts'

const PAGES = 25
export const sizes = [100, 1_000, 10_000, 100_000]
const roles = ['tanstack', 'hemotable', 'engine'] as const satisfies ReadonlyArray<Role>
export type Times = Record<(typeof roles)[number], Array<number>>
/** `again` is the second pass, with the order turned round. */
export interface ColdRow extends Times { size: number; load: number; again: Times }

if (import.meta.main) {
  const [out] = process.argv.slice(2)
  if (!out) throw new Error('Usage: node src/cold-start.ts <out.json>')
  const { about, first, close } = await openBrowser(roles), rows: Array<ColdRow> = []
  async function pass(size: number, turned: boolean): Promise<Times> {
    const times: Times = { tanstack: [], hemotable: [], engine: [] }
    for (let page = 0; page < PAGES; page++) for (const role of turned ? inTurn(roles, page).toReversed() : inTurn(roles, page)) {
      const ms = await first(role, 'page-open', size)
      if (typeof ms !== 'number') throw new Error(`${role} failed at ${size}: ${ms.error}`)
      times[role].push(ms)
    }
    console.log([String(size).padStart(7), ...roles.map((role) => `${role} ${median(times[role]).toFixed(2)} (${Math.min(...times[role]).toFixed(2)}-${Math.max(...times[role]).toFixed(2)})`)].join(' | '))
    return times
  }
  for (const size of sizes) rows.push({ size, load: load(), ...(await pass(size, false)), again: await pass(size, true) })
  await close()
  mkdirSync(path.dirname(out), { recursive: true })
  writeFileSync(out, JSON.stringify({ ...about, finishedAt: new Date().toISOString(), pages: PAGES, rows }, null, 1))
}
