// TanStack Table and our table on the same scenarios, twice each.
// Usage: node src/run-hemotable.ts <ids|step1|lists|rows|fresh> <sizes|own> <out.json>    (lists, rows and fresh are in variants.ts)
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { inTurn, load, openBrowser } from './browser.ts'
import { scenarios } from './scenarios/index.ts'
import { step1 } from './step1.ts'
import { withLists, withoutSaved, withRows } from './variants.ts'
import type { Failure, Timing } from './browser.ts'

export const contenders = ['tanstack', 'hemotable'] as const
export type Contender = (typeof contenders)[number]
/** In a file, the contender that went first is also the first one in the row, and in `again`. */
export interface Row extends Record<Contender, Timing | Failure> {
  id: string
  title: string
  unit: string
  size: number
  /** The machine's load average when the row began. */
  load: number
  /** The same measurements once more, in the other order, to show how much they vary. */
  again: Record<Contender, Timing | Failure>
  /** Whether all four gave the same output. */
  same: boolean
}

if (import.meta.main) {
  const [ids, sizes, out] = process.argv.slice(2)
  if (!ids || !sizes || !out) throw new Error('Usage: node src/run-hemotable.ts <ids|step1|lists|rows|fresh> <sizes|own> <out.json>')
  const all = [...scenarios, ...withLists, ...withRows, ...withoutSaved], idsOf = (some: typeof all) => some.map(({ id }) => id)
  const groups: Record<string, ReadonlyArray<string>> = { step1, lists: idsOf(withLists), rows: idsOf(withRows), fresh: idsOf(withoutSaved) }
  const chosen = (groups[ids] ?? ids.split(',')).map((id) => {
    const scenario = all.find((item) => item.id === id)
    if (!scenario) throw new Error(`There is no scenario ${id}`)
    return scenario
  })
  const { about, measure, close } = await openBrowser(contenders), rows: Array<Row> = []
  mkdirSync(path.dirname(out), { recursive: true })
  const show = (time: Timing | Failure) => ('error' in time ? time.error : `${time.ms.toFixed(3)} (${time.min.toFixed(3)}-${time.max.toFixed(3)}, n${time.samples})`)
  const change = (a: Timing | Failure, b: Timing | Failure) => ('error' in a || 'error' in b ? '?' : `${((b.ms / a.ms - 1) * 100).toFixed(0)}%`)
  // After every row, to see how far it is. Only a file with all of them has `finishedAt`.
  const save = (rest: object) => writeFileSync(out, JSON.stringify({ ...about, ...rest }, null, 1))
  let turn = 0, wrong = 0
  for (const { id, title, unit, sizes: own } of chosen) for (const size of sizes === 'own' ? own : sizes.split(',').map(Number)) {
    const order = inTurn(contenders, turn++), row = { id, title, unit, size, load: load(), again: {} } as Row
    for (const role of order) row[role] = await measure(role, id, size)
    for (const role of order.toReversed()) row.again[role] = await measure(role, id, size)
    const hashes = new Set([row, row.again].flatMap((times) => contenders.map((role) => ('error' in times[role] ? NaN : times[role].hash))))
    row.same = hashes.size === 1 && !hashes.has(NaN)
    if (!row.same) wrong++
    rows.push(row)
    save({ rows })
    console.log([id, size, ...contenders.map((role) => `${role} ${show(row[role])} again ${change(row[role], row.again[role])}`), `load ${row.load}`, row.same ? 'same output' : 'OUTPUT DIFFERS'].join(' | '))
  }
  save({ finishedAt: new Date().toISOString(), rows })
  await close()
  console.log(`${about.machine}, Chromium ${about.chromium}, TanStack ${about.tanstack}, table ${about.table}, mismatches ${wrong}`)
  process.exitCode = wrong ? 1 : 0
}
