// What a sorted table does again after a change, and what it keeps.
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { EngineTable } from '../src/engine/client.ts'
import { memoryBytes, openTables, stop } from '../src/engine/instance.ts'
import { columns, ids, numbered, people, values } from './helpers.ts'
import { constructTable, library, ours } from './table.ts'

/** Counts the calls that rank a column. */
const ranked = () => {
  const calls = (['rankNumbers', 'rankText', 'setRanks'] as const).map((name) => vi.spyOn(EngineTable.prototype, name))
  return () => calls.reduce((sum, call) => sum + call.mock.calls.length, 0)
}
const change = (table: any, options: object) => table.setOptions((old: any) => ({ ...old, ...options }))

beforeEach(stop)
afterEach(() => { vi.restoreAllMocks() })

test('a column is ranked once, whatever its direction and whatever is sorted next to it', () => {
  const count = ranked(), table = constructTable({ data: people, columns, initialState: { sorting: [{ id: 'age', desc: false }] } })
  expect([ids(table), count()]).toEqual(['1 0 2', 1])
  table.setSorting([{ id: 'age', desc: true }])
  expect([ids(table), count()]).toEqual(['0 2 1', 1])
  table.setSorting([{ id: 'age', desc: true }, { id: 'name', desc: false }])
  expect([ids(table), count()]).toEqual(['2 0 1', 2])
  table.setSorting([])
  expect(ids(table)).toBe('0 1 2')
  table.setSorting([{ id: 'name', desc: true }])
  expect([ids(table), count()]).toEqual(['1 0 2', 2])
})
test('another place for undefined does not rank again, except to or from false', () => {
  const count = ranked(), v = (sortUndefined: unknown) => ({ columns: [{ accessorKey: 'v', sortUndefined }] })
  const table = constructTable({ data: [{ v: 2 }, {}, { v: -1 }], ...v('last'), initialState: { sorting: [{ id: 'v', desc: false }] } })
  const flip = () => { table.setSorting((old: any) => [{ ...old[0], desc: !old[0].desc }]); return [ids(table), count()] }
  expect([ids(table), count()]).toEqual(['2 0 1', 1])
  change(table, v('first'))
  expect(flip()).toEqual(['1 0 2', 1])
  change(table, v(false))
  expect(flip()).toEqual(['2 1 0', 2])
})
test('new but equal column definitions rank nothing, now or later', () => {
  const count = ranked(), inline = () => ({ columns: [{ accessorKey: 'name' }, { id: 'age', accessorFn: (row: any) => row.age, sortFn: 'basic' }] })
  const table = constructTable({ data: people, ...inline(), initialState: { sorting: [{ id: 'name', desc: false }, { id: 'age', desc: false }] } })
  expect([ids(table), count()]).toEqual(['2 0 1', 2])
  change(table, inline())
  expect([ids(table), count()]).toEqual(['2 0 1', 2])
  table.setSorting([{ id: 'age', desc: true }, { id: 'name', desc: false }])
  expect([ids(table), count()]).toEqual(['2 0 1', 2])
})
test('a custom function runs for its first sort, and again only when it is another one', () => {
  let runs = 0
  const byAge = (sign: number) => (a: any, b: any) => { runs++; return sign * (a.getValue('age') - b.getValue('age')) }
  const withSort = (sortFn: unknown) => ({ columns: [{ accessorKey: 'age', sortFn }] }), up = byAge(1)
  const table = constructTable({ data: numbered(20), ...withSort(up), initialState: { sorting: [{ id: 'age', desc: false }] } })
  const top = () => table.getRowModel().rows[0].id
  expect(top()).toBe('0')
  const once = runs
  table.setSorting([{ id: 'age', desc: true }])
  change(table, withSort(up))
  expect([top(), runs]).toEqual(['19', once])
  change(table, withSort(byAge(-1)))
  expect([top(), runs]).toEqual(['19', once])
  table.setSorting([{ id: 'age', desc: false }])
  expect([top(), runs]).toEqual(['19', 2 * once])
})
test('a built-in function whose members were replaced is a custom one', () => {
  const { sortFn_text } = library, { resolveDataValue } = sortFn_text
  const names = ['Bz', 'al', 'Cy'].map((name) => ({ name })), table = constructTable({ data: names, columns: [{ accessorKey: 'name', sortFn: 'text' }], initialState: { sorting: [{ id: 'name', desc: false }] } })
  expect(ids(table)).toBe('1 0 2')
  try {
    sortFn_text.resolveDataValue = (value: string) => value.at(-1)
    table.setSorting([{ id: 'name', desc: true }])
    expect(ids(table)).toBe('0 2 1')
  } finally { sortFn_text.resolveDataValue = resolveDataValue }
})
test('text is copied once for functions that ignore case, and once for those that do not', () => {
  const copied = vi.spyOn(EngineTable.prototype, 'setText')
  const withSort = (sortFn: string) => ({ columns: [{ accessorKey: 'v', sortFn }] })
  const table = constructTable({ data: ['b', 'C', 'a'].map((v) => ({ v })), ...withSort('text'), initialState: { sorting: [{ id: 'v', desc: false }] } })
  expect(ids(table)).toBe('2 0 1')
  for (const [sortFn, desc, expected, copies] of [['textCaseSensitive', true, '0 2 1', 2], ['alphanumeric', false, '2 0 1', 2], ['alphanumericCaseSensitive', true, '0 2 1', 2]] as const) {
    change(table, withSort(sortFn))
    table.setSorting([{ id: 'v', desc }])
    expect([ids(table), copied.mock.calls.length]).toEqual([expected, copies])
  }
})
test('a sort function made with constructSortFn resolves each value once', () => {
  const resolveDataValue = vi.fn((value: number) => -value), sortFn = library.constructSortFn({ resolveDataValue, sort: (a: number, b: number) => a - b })
  const table = constructTable({ data: numbered(50), columns: [{ accessorKey: 'age', sortFn }], initialState: { sorting: [{ id: 'age', desc: false }] } })
  expect(table.getRowModel().rows[0].id).toBe('49')
  expect(resolveDataValue).toHaveBeenCalledTimes(50)
})
test('sorting reads each value once, and not again for the rows on the page', () => {
  for (const [sortFn, of] of [['basic', (i: number) => i], ['basic', (i: number) => (i % 3 ? i : undefined)], ['text', (i: number) => `row ${i}`], ['alphanumeric', (i: number) => (i % 2 ? i : `row ${i}`)]] as const) {
    const accessorFn = vi.fn((row: any) => of(row.age)), table = constructTable({ data: numbered(300), columns: [{ id: 'v', accessorFn, sortFn }], initialState: { pagination: { pageIndex: 7, pageSize: 10 } } })
    const page = () => table.getRowModel().rows.map((row: any) => row.getValue('v'))
    page()
    table.setSorting([{ id: 'v', desc: true }]); page()
    table.setSorting([{ id: 'v', desc: false }]); page()
    expect(accessorFn).toHaveBeenCalledTimes(300)
  }
})
test('new data is ranked again, and the old data leaves the engine', () => {
  const count = ranked(), table = constructTable({ data: numbered(3), columns, initialState: { sorting: [{ id: 'age', desc: true }] } })
  expect(ids(table)).toBe('2 1 0')
  change(table, { data: numbered(2) })
  expect([ids(table), count(), openTables()]).toEqual(['1 0', 2, 1])
  change(table, { data: [] })
  expect([ids(table), openTables()]).toEqual(['', 0])
})
test('nothing starts the engine until a column is sorted', () => {
  const table = constructTable({ data: people, columns, initialState: { sorting: [{ id: 'gone', desc: true }] } })
  table.getColumn('name').toggleSorting()
  table.setSorting([])
  expect([ids(table), memoryBytes()]).toEqual(['0 1 2', 0])
})
test('a page of a sorted table creates only the rows on it, and those that choose the sort function', () => {
  const made = new Set<number>(), getRowId = (_: any, i: number) => { made.add(i); return String(i) }
  const table = constructTable({ data: numbered(1000), getRowId, columns: [{ accessorKey: 'age', sortFn: 'basic' }], initialState: { sorting: [{ id: 'age', desc: true }], pagination: { pageIndex: 1, pageSize: 3 } } })
  expect(ids(table)).toBe('996 995 994')
  expect([table.getRowCount(), [...made]]).toEqual([1000, [996, 995, 994]])
  expect(table.getVisibleRows(998, 2000).map((row: any) => row.index)).toEqual([1, 0])
  expect(table.getRowModel().rows[0].getDisplayIndex()).toBe(3)
  expect(made.size).toBe(5)
})
test('released memory is copied again by the next read', () => {
  const table: any = constructTable({ data: people, columns, initialState: { sorting: [{ id: 'name', desc: false }] } })
  expect([ids(table), openTables()]).toEqual(['2 0 1', 1])
  table._pipeline.release(); table._pipeline.release()
  expect([ids(table), openTables(), memoryBytes()]).toEqual(['2 0 1', 0, 0])
  expect([table.getVisibleRows(0, 1)[0].id, openTables()]).toEqual(['2', 1])
})

// `basic` and `datetime` contradict themselves on such values, so each row that is there counts for the order of the others.
const numbersAndText = [30, 'N/A', 25, 41, 'N/A', 7], dates = ['2024-03-01', null, '2023-01-05', '2025-07-09', null, '2022-11-30', '2024-01-15']
test.each<[string, Array<unknown>, object, unknown, string]>([
  ['numbers among text', numbersAndText, { filterFn: 'inNumberRange' }, [0, 100], '5 2 0 3'],
  ['dates as text among empty values', dates, { filterFn: 'notEmpty', sortFn: 'datetime' }, true, '5 2 6 0 3'],
])('rows that are filtered out do not change the order of the rest: %s', (_, list, column, value, expected) => {
  const sorted = { sorting: [{ id: 'v', desc: false }] }, columnFilters = [{ id: 'v', value }], columns = [{ accessorKey: 'v', ...column }, { accessorKey: 'keep', filterFn: 'equals' }]
  const data = list.map((v) => ({ v, keep: v !== null && v !== 'N/A' }))
  expect(ids(constructTable({ data, columns, initialState: { ...sorted, columnFilters } }))).toBe(expected)
  // The same with a filter on another column, on a table that was sorted without it.
  const table = constructTable({ data, columns, initialState: sorted })
  table.getRowModel(); table.setColumnFilters([{ id: 'keep', value: true }])
  expect(ids(table)).toBe(expected)
  table.setSorting([{ id: 'v', desc: true }])
  expect(ids(table)).toBe(expected.split(' ').reverse().join(' '))
})
test('what the engine ranks is ranked once for every filter, and the rest once for each', () => {
  const count = ranked(), data = numbersAndText.map((v, i) => ({ v, i })), columns = [{ accessorKey: 'v', sortFn: 'basic' }, { accessorKey: 'i', filterFn: 'inNumberRange' }]
  const table = constructTable({ data, columns, initialState: { sorting: [{ id: 'i', desc: true }] } })
  const read = (from: number, to: number) => { table.getColumn('i').setFilterValue([from, to]); return [ids(table), count()] }
  expect([read(3, 9), read(4, 9)]).toEqual([['5 4 3', 1], ['5 4', 1]])
  table.setSorting([{ id: 'v', desc: false }])
  expect([read(2, 3), read(4, 5)]).toEqual([['2 3', 2], ['5 4', 3]])
  table.setSorting([{ id: 'v', desc: true }])
  expect([ids(table), count()]).toEqual(['4 5', 3])
})
test('a column of mixed values is not ranked again for the sake of other columns', () => {
  const count = ranked(), v = { accessorKey: 'v', sortFn: 'basic' }, table = constructTable({ data: values(...numbersAndText), columns: [v], initialState: { sorting: [{ id: 'v', desc: false }] } })
  table.getRowModel()
  change(table, { columns: [v, { accessorKey: 'w' }] }); table.setSorting([{ id: 'v', desc: true }]); table.getRowModel()
  expect(count()).toBe(1)
})

const up = (id = 'v') => [{ id, desc: false }], byValue = (id: string, sign = 1) => (a: any, b: any) => sign * ((a.getValue(id) ?? 0) - (b.getValue(id) ?? 0))
const v = (column: object) => [{ accessorKey: 'v', sortFn: 'basic', ...column }]
test.each<[string, Array<unknown>, Array<object>, Array<object>, string, string]>([
  ['a column that arrives', [3, 1, 2], [], v({}), '0 1 2', '1 2 0'],
  ['a column that loses its accessor', [3, 1, 2], v({}), [{ id: 'v' }], '1 2 0', '0 1 2'],
  ['another built-in function', [0, 5, 10], v({ sortFn: 'text' }), v({ sortFn: 'alphanumeric' }), '0 2 1', '0 1 2'],
  ['another custom function', [3, 1, 2], v({ sortFn: byValue('v') }), v({ sortFn: byValue('v', -1) }), '1 2 0', '0 2 1'],
  ['invertSorting', [3, 1, 2], v({}), v({ invertSorting: true }), '1 2 0', '0 2 1'],
  ['another place for undefined', [3, undefined, 2], v({ sortUndefined: 'last' }), v({ sortUndefined: 'first' }), '2 0 1', '1 2 0'],
])('%s makes another order once equal settings are given anew, and not before', (_, list, before, after, first, then) => {
  const k = { accessorKey: 'k', filterFn: 'includesString' }, sorting = up(), filter = () => [{ id: 'k', value: 'x' }]
  for (const given of [() => ({ sorting: up() }), () => ({ sorting, columnFilters: filter() }), () => ({ sorting: up(), columnFilters: filter() })]) {
    const table = constructTable({ data: list.map((v) => ({ v, k: 'x' })), columns: [...before, k], state: given() })
    expect(ids(table)).toBe(first)
    change(table, { columns: [...after, k] })
    expect(ids(table)).toBe(first)
    change(table, { state: given() })
    expect(ids(table)).toBe(then)
  }
})
test('a new custom sort function runs again once the settings are given anew, because it may read what changed outside', () => {
  let sign = 1
  const render = () => ({ columns: v({ sortFn: (a: any, b: any) => byValue('v', sign)(a, b) }), state: { sorting: up() } }), table = constructTable({ data: values(3, 1, 2), ...render() })
  expect(ids(table)).toBe('1 2 0')
  sign = -1
  expect(ids(table)).toBe('1 2 0')
  change(table, render())
  expect(ids(table)).toBe('0 2 1')
})
test('sorting that its owner changes in place counts once it is a new list', () => {
  const sorting = up(), table = constructTable({ data: values(3, 1, 2), columns: v({}), state: { sorting } })
  expect(ids(table)).toBe('1 2 0')
  sorting[0]!.desc = true
  change(table, { state: { sorting } })
  expect(ids(table)).toBe('1 2 0')
  change(table, { state: { sorting: [...sorting] } })
  expect(ids(table)).toBe('0 2 1')
})
test('a custom sort function runs again when a column that it reads gets an accessor', () => {
  const a = { accessorKey: 'a', sortFn: byValue('b') }, data = [3, 1, 2].map((b) => ({ a: 1, b })), without = { columns: [a, { id: 'b' }] }, withB = { columns: [a, { accessorKey: 'b' }] }
  const own = constructTable({ data, ...without, initialState: { sorting: up('a') } }), given = constructTable({ data, ...without, state: { sorting: up('a') } })
  expect([ids(own), ids(given)]).toEqual(['0 1 2', '0 1 2'])
  change(own, withB); own.setSorting([{ id: 'a', desc: true }]); change(given, { ...withB, state: { sorting: up('a') } })
  expect([ids(own), ids(given)]).toEqual(['0 2 1', '1 2 0'])
})
test.each(['sort', 'filter'])('a custom %s function runs again when a column that it reads gets or loses its accessor, and settings are given anew', (use) => {
  let runs = 0
  const ran = (work: () => unknown) => { const before = runs; work(); return runs > before }
  const a = { accessorKey: 'a', sortFn: (x: any, y: any) => { runs++; return byValue('b')(x, y) }, filterFn: (row: any) => { runs++; return row.getValue('b') !== 3 } }
  const render = (b: object | undefined, c: object) => ({ columns: b ? [a, b, c] : [c, a], state: use === 'sort' ? { sorting: up('a') } : { columnFilters: [{ id: 'a', value: 1 }] } })
  const b = { accessorKey: 'b' }, c = { accessorKey: 'c' }, table = constructTable({ data: [3, 1, 2].map((b) => ({ a: 1, b })), ...render({ id: 'b' }, c) })
  const seen = [undefined, render({ id: 'b' }, c), render(b, c), render(b, c), render({ id: 'b' }, c), render(b, c), render(undefined, c)].map((options) => {
    if (options) change(table, options)
    return [ran(() => table.getRowModel()), ids(table)]
  })
  const [without, withB] = use === 'sort' ? ['0 1 2', '1 2 0'] : ['0 1 2', '1 2']
  // What it read of the column stays, so its answers are the same without it.
  expect(seen).toEqual([[true, without], [false, without], [true, withB], [false, withB], [true, withB], [true, withB], [true, withB]])
})
test.each([['sort', 'getValue'], ['filter', 'getValue'], ['sort', 'getUniqueValues'], ['filter', 'getUniqueValues']])('a custom %s function runs again when a column came, was read with %s and went, because its values stay', (use, get) => {
  let runs = 0
  const x = { accessorKey: 'x', sortFn: (a: any, b: any) => { runs++; return (a[get]('g') ?? 0) - (b[get]('g') ?? 0) }, filterFn: (row: any) => { runs++; return row[get]('g') !== 1 } }
  const render = () => ({ columns: [x], state: use === 'sort' ? { sorting: up('x') } : { columnFilters: [{ id: 'x', value: 1 }] } })
  const table = constructTable({ data: [3, 1, 2].map((g) => ({ x: 1, g })), ...render() }), seen = [ids(table)]
  change(table, { columns: [x, { accessorKey: 'g', getUniqueValues: (row: any) => row.g }] })
  for (const row of table.getCoreRowModel().rows) row[get]('g')
  change(table, render())
  seen.push(ids(table))
  expect(seen).toEqual(['0 1 2', use === 'sort' ? '1 2 0' : '0 2'])
  // The same settings once more find the same values. Unlike TanStack, we then ask nothing again.
  const before = runs
  for (let i = 0; i < 2; i++) { change(table, render()); table.getRowModel() }
  if (constructTable === ours) expect(runs).toBe(before)
})
test('an order that was made while its column went away is made again once the settings are given anew', () => {
  let done = false
  const render = () => ({ columns: [{ id: 'v', sortFn: 'basic', accessorFn }], state: { sorting: up() } })
  const accessorFn = (row: any) => { if (row.v === 1 && !done) { done = true; change(table, { columns: [] }); table.getCoreRowModel().rows[3].getValue('v') } return row.v }
  const table = constructTable({ data: values(3, 1, 0, 2), ...render() })
  table.getRowModel()
  expect(done).toBe(true)
  change(table, render())
  expect(ids(table)).toBe('2 1 3 0')
})
