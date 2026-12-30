// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
// tests/implementation/features/column-filtering/filteringOptimizationEdgeCases.test.ts
import { describe } from 'vitest'
import { constructTable, expect, library, test } from '../table.ts'

const { constructFilterFn, filterFn_equals } = library
/** A table with the one column `v`. */
const makeTable = (list: Array<unknown>, filterFn: unknown, options?: object) =>
  constructTable({ data: list.map((v) => ({ v })), columns: [{ id: 'v', accessorFn: (row: any) => row.v, filterFn }], ...options })
const passing = (table: any): Array<number> => table.getFilteredRowModel().rows.map((row: any) => row.index)
const filter = (table: any, value: unknown) => { table.setColumnFilters([{ id: 'v', value }]); return passing(table) }

describe('lazy columnFilters and columnFiltersMeta contracts', () => {
  test('supports filter counts at and past the bitmask limit of 29', () => {
    for (const count of [29, 30, 36]) {
      const ids = Array.from({ length: count }, (_, i) => `c${i}`), last = ids.at(-1)!
      const table = constructTable({
        data: [Object.fromEntries(ids.map((id) => [id, 1])), Object.fromEntries(ids.map((id) => [id, id === last ? 2 : 1]))],
        columns: ids.map((id) => ({ id, accessorFn: (row: any) => row[id], filterFn: 'equals' })),
        initialState: { columnFilters: ids.map((id) => ({ id, value: 1 })) },
      })
      expect(passing(table), `${count} filters`).toEqual([0])
      const [first, second] = table.getCoreRowModel().rows
      expect(first.columnFilters[last]).toBe(true)
      expect(second.columnFilters.c0).toBe(true)
      expect(second.columnFilters[last]).toBe(false)
    }
  })

  test('records deferred addMeta even after columnFiltersMeta was already accessed', () => {
    const callbacks: Array<() => void> = []
    const filterFn = (_row: any, _id: string, _value: any, addMeta: any) => { callbacks.push(() => addMeta({ deferred: true })); return true }
    const table = makeTable(['a', 'b'], filterFn, { initialState: { columnFilters: [{ id: 'v', value: 'x' }] } })
    table.getFilteredRowModel()
    const row = table.getCoreRowModel().rows[0], before = row.columnFiltersMeta
    expect(before).toEqual({})

    for (const callback of callbacks) callback()
    expect(before.v).toEqual({ deferred: true })
    expect(row.columnFiltersMeta).toBe(before)
  })

  test('handles duplicate column ids in columnFilters in order', () => {
    const table = makeTable(['alpha', 'beta'], 'includesString')
    table.setColumnFilters([{ id: 'v', value: 'alpha' }, { id: 'v', value: 'beta' }])
    expect(passing(table)).toEqual([1])
    expect(table.getCoreRowModel().rows.map((row: any) => row.columnFilters.v)).toEqual([false, true])
  })
})

describe('built-in matcher edge cases', () => {
  test('matches Unicode Kelvin sign and dotted capital I consistently across string filters', () => {
    const list = ['\u0130stanbul', '\u212Aelvin', 'i\u0307stanbul', 'kelvin', 'alpha\u0130', NaN, Infinity, -Infinity, 12345, true, false]
    const cases: Array<[string, Array<string>, (text: string, value: string) => boolean]> = [
      ['includesString', ['i', 'is', 'k', 'kel', 'an', 'inf', '-inf', 'tru', '23'], (text, value) => text.includes(value)],
      ['startsWith', ['i', 'is', 'k', 'kel'], (text, value) => text.startsWith(value)],
      ['endsWith', ['i', 'n', 'vin'], (text, value) => text.endsWith(value)],
      ['equalsString', ['kelvin', 'istanbul', 'nan', 'infinity'], (text, value) => text === value],
    ]
    for (const [name, needles, matches] of cases) {
      const table = makeTable(list, name)
      for (const value of needles) {
        expect(filter(table, value), `${name} ${value}`).toEqual(list.flatMap((v, i) => (matches(String(v).toLowerCase(), value) ? [i] : [])))
      }
    }
  })

  test('handles inDateRange ISO edge cases including Feb 29 and invalid rollover dates', () => {
    const list = [
      '2020-02-29T12:00:00.000Z', // a leap day
      '2021-02-29T12:00:00.000Z', // becomes 1 March 2021
      '2020-02-30T00:00:00.000Z', // becomes 1 March 2020
      '2020-06-15T00:00:00.000Z',
      '2020-13-01T00:00:00.000Z', // no such month
      '', null, new Date('2020-06-15T00:00:00.000Z'),
    ]
    expect(filter(makeTable(list, 'inDateRange'), ['2020-02-28T00:00:00.000Z', '2020-07-01T00:00:00.000Z'])).toEqual([0, 2, 3, 7])
  })

  test('excludes NaN when arrHas gets four values or more', () => {
    expect(filter(makeTable([1, NaN, 0, -0, undefined], 'arrHas'), [1, 2, 3, NaN, -0])).toEqual([0, 2, 3])
  })

  test('honors runtime replacement of parts on a constructFilterFn', () => {
    const toLowerCase = (value: any) => String(value).toLowerCase()
    const custom = constructFilterFn({ filter: (a, b) => a === b, resolveDataValue: toLowerCase, resolveFilterValue: toLowerCase })
    const table = makeTable(['Alpha', 'Beta'], custom)
    expect(filter(table, 'ALPHA')).toEqual([0])

    custom.filter = (a, b) => a !== b
    table.setColumnFilters([])
    expect(filter(table, 'ALPHA')).toEqual([1])
  })

  test('handles fractional ISO date range bounds accurately', () => {
    const list = ['00', '01', '02', '10', '11'].map((ms) => `1970-01-01T00:00:00.0${ms}Z`)
    expect(filter(makeTable(list, 'inDateRange'), [1.5, 10.4])).toEqual([2, 3])
  })

  test('handles very long ASCII search strings', () => {
    const huge = 'a'.repeat(100_000)
    expect(filter(makeTable([huge, 'short'], 'includesString'), huge)).toEqual([0])
  })

  test('handles nested table filtering mutating an outer row mid-pass', () => {
    let outerRow: any
    const inner = makeTable([1], () => { outerRow.columnFilters.a = false; return true }, { initialState: { columnFilters: [{ id: 'v', value: 1 }] } })
    const outer = constructTable({
      data: [{ a: 1, b: 1 }],
      columns: [{ accessorKey: 'a', filterFn: 'equals' }, { accessorKey: 'b', filterFn: (row: any) => { outerRow = row; inner.getFilteredRowModel(); return true } }],
      initialState: { columnFilters: [{ id: 'a', value: 1 }, { id: 'b', value: 1 }] },
    })
    expect(passing(outer)).toEqual([])
    expect(outer.getCoreRowModel().rows[0].columnFilters.a).toBe(false)
  })

  test('handles arrHas filter array mutated by a custom filter in a mixed pass', () => {
    const allowed = ['a', 'b', 'c', 'd']
    const table = constructTable({
      data: [{ k: 1, v: 'late' }],
      columns: [{ accessorKey: 'k', filterFn: () => { allowed.push('late'); return true } }, { accessorKey: 'v', filterFn: 'arrHas' }],
    })
    table.setColumnFilters([{ id: 'k', value: 1 }, { id: 'v', value: allowed }])
    expect(passing(table)).toEqual([0])
  })

  test('honors runtime replacement of built-in filter part during a single-column pass', () => {
    const original = filterFn_equals.filter
    let calls = 0
    const accessorFn = (row: any) => {
      if (++calls === 2) filterFn_equals.filter = () => false
      return row.v
    }
    try {
      const table = constructTable({ data: [{ v: 1 }, { v: 1 }], columns: [{ id: 'v', accessorFn, filterFn: 'equals' }], initialState: { columnFilters: [{ id: 'v', value: 1 }] } })
      expect(passing(table)).toEqual([0])
    } finally { filterFn_equals.filter = original }
  })

  test('handles BigInt and undefined consistently in greaterThan', () => {
    expect(filter(makeTable([10n, undefined, -10], library.filterFn_greaterThan), -5)).toEqual([0, 1])
  })
})
