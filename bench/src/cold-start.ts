// The first table of a page that did nothing before: opened, sorted by name, and its first 50 rows read. Nothing is warmed up, so
// ours also compiles and starts its engine here. The start of the engine alone is timed as well, in pages of its own.
// Usage: node src/cold-start.ts <out.json>
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { inTurn, load, median, openBrowser } from './browser.ts'
import type { Role } from './browser.ts'

const PAGES = 25
const [out] = process.argv.slice(2)
if (!out) throw new Error('Usage: node src/cold-start.ts <out.json>')
const roles = ['tanstack', 'hemotable', 'engine'] as const satisfies ReadonlyArray<Role>
const { about, first, close } = await openBrowser(roles), rows: Array<unknown> = []
for (const size of [100, 1_000, 10_000, 100_000]) {
  const times: Record<(typeof roles)[number], Array<number>> = { tanstack: [], hemotable: [], engine: [] }, before = load()
  for (let page = 0; page < PAGES; page++) for (const role of inTurn(roles, page)) {
    const ms = await first(role, 'page-open', size)
    if (typeof ms !== 'number') throw new Error(`${role} failed at ${size}: ${ms.error}`)
    times[role].push(ms)
  }
  rows.push({ size, load: before, ...times })
  console.log([String(size).padStart(7), ...roles.map((role) => `${role} ${median(times[role]).toFixed(2)} (${Math.min(...times[role]).toFixed(2)}-${Math.max(...times[role]).toFixed(2)})`)].join(' | '))
}
await close()
mkdirSync(path.dirname(out), { recursive: true })
writeFileSync(out, JSON.stringify({ ...about, finishedAt: new Date().toISOString(), pages: PAGES, rows }, null, 1))
