import { settle } from './helpers.ts'
import { difference, randomCase } from './random.ts'
import { sortFns } from '../src/index.ts'
import { expect, ours, test } from './table.ts'

const cases = Number(process.env.CASES ?? 500)
for (const [what, features] of [['sort', { sorting: true, filtering: false }], ['filter and sort', { sorting: true, filtering: true }]] as const) {
  test(`${cases} random tables ${what} as in TanStack`, async () => {
    for (let seed = 1; seed <= cases; seed++) {
      expect(difference(randomCase(seed, features)), `seed ${seed}`).toBe(null)
      // Memory of finished cases is only given back between tasks.
      if (seed % 100 === 0) await settle()
    }
  }, 600_000)
}
test('most random filters let some rows pass, and many of those drop others', () => {
  let all = 0, hits = 0, some = 0
  for (let seed = 5; seed <= 1400; seed += 7) {
    const { data, options } = randomCase(seed, { sorting: false, filtering: true }), { columnFilters, globalFilter } = options.initialState
    if (columnFilters.length + +(globalFilter !== undefined) !== 1) continue
    const { length } = ours({ ...options, data }).getFilteredRowModel().rows
    all++
    if (length) hits++
    if (length && length < data.length) some++
  }
  expect(hits / all).toBeGreaterThan(0.6)
  expect(some / all).toBeGreaterThan(0.4)
}, 60_000)
test('long random tables keep many different values, also in columns of dates and of several kinds', () => {
  let dates = 0, mixed = 0
  for (let seed = 6; seed <= 2100; seed += 7) {
    const { data, options } = randomCase(seed, { sorting: true, filtering: false }), table = ours({ ...options, data })
    for (const id of Object.keys(data[0])) {
      if (![sortFns.basic, sortFns.datetime].includes(table.getColumn(id).getSortFn())) continue
      const values = [...new Set(data.map((row) => row[id]).filter((value) => value !== undefined))]
      const kinds = values.map((value) => (value === null ? 'null' : value instanceof Date ? 'date' : typeof value))
      if (kinds.filter((kind) => kind === 'date').length > 1000) dates++
      if (values.length > 1000 && new Set(kinds).size > 1) mixed++
    }
  }
  expect(dates).toBeGreaterThan(5)
  expect(mixed).toBeGreaterThan(5)
}, 60_000)
