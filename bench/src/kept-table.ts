// The harness forces a garbage collection before each sample. If no table is left alive then, V8 may throw compiled code away with it.
// Measures each case as it is, and again with one used table kept alive, in turns. Usage: node src/kept-table.ts <out.json>
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { inTurn, load, median, openBrowser } from './browser.ts'
import type { Role } from './browser.ts'

const ROUNDS = 3
const both: Array<Role> = ['tanstack', 'hemotable']
export const cases: Array<[id: string, size: number, roles: Array<Role>]> = [
  // The tasks of the gate, so the spike is there as well.
  ...['page-open', 'page-sort-number', 'page-sort-text', 'page-flip', 'page-filter'].map((id): [string, number, Array<Role>] => [id, 100_000, [...both, 'spike']]),
  // Small tables, where V8 has the least time to compile its code again.
  ...['page-open', 'core-flat', 'filter-equals', 'filter-custom', 'sort-custom'].map((id): [string, number, Array<Role>] => [id, 1_000, both]),
  ['many-tables', 100, both],
  // What TanStack won at the largest size in one of the runs so far, or came close to.
  ['read-values', 200_000, both], ['filter-global', 200_000, both], ['sort-custom', 100_000, both], ['filter-custom', 100_000, both],
  ['filter-includesString', 100_000, both], ['filter-includesStringSensitive', 100_000, both],
  ['filter-arrIncludes', 100_000, both], ['filter-arrIncludesSome', 100_000, both],
]

if (import.meta.main) {
  const [out] = process.argv.slice(2)
  if (!out) throw new Error('Usage: node src/kept-table.ts <out.json>')
  const { about, measure, close } = await openBrowser(['tanstack', 'hemotable', 'spike']), rows: Array<unknown> = []
  for (const [id, size, roles] of cases) for (const role of roles) {
    const times = { asIs: [] as Array<number>, kept: [] as Array<number> }, before = load()
    for (let round = 0; round < ROUNDS; round++) for (const way of inTurn(['asIs', 'kept'] as const, round)) {
      const time = await measure(role, id, size, way === 'kept')
      if ('error' in time) throw new Error(`${role} failed on ${id}: ${time.error}`)
      times[way].push(time.ms)
    }
    rows.push({ id, size, role, load: before, ...times })
    const show = (all: Array<number>) => `${median(all).toFixed(3)} (${all.map((ms) => ms.toFixed(3)).join(' ')})`
    console.log(`${id.padEnd(17)} ${String(size).padStart(7)} ${role.padEnd(10)} as is ${show(times.asIs)} | one table kept ${show(times.kept)} | ${(median(times.asIs) / median(times.kept)).toFixed(2)} times as long`)
  }
  await close()
  mkdirSync(path.dirname(out), { recursive: true })
  writeFileSync(out, JSON.stringify({ ...about, finishedAt: new Date().toISOString(), rows }, null, 1))
}
