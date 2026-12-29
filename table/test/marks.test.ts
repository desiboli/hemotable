// What a filtered table does again after a change, and what it keeps.
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { EngineTable } from '../src/engine/client.ts'
import { memoryBytes, stop } from '../src/engine/instance.ts'
import { ids, numbered, values } from './helpers.ts'
import { constructTable, library } from './table.ts'

const { constructFilterFn, filterFn_equalsString, filterFn_includesString } = library
const calls = (name: 'setText' | 'findText' | 'setMark' | 'filter' | 'sort') => { const spy = vi.spyOn(EngineTable.prototype, name); return () => spy.mock.calls.length }
const change = (table: any, options: object) => table.setOptions((old: any) => ({ ...old, ...options }))
const where = (filters: object) => Object.entries(filters).map(([id, value]) => ({ id, value }))
const matching = (list: Array<unknown>, columnFilters: object, column: object = {}) => ids(constructTable({ data: values(...list), columns: [{ accessorKey: 'v', ...column }], initialState: { columnFilters: where(columnFilters) } }))

beforeEach(stop)
afterEach(() => { vi.restoreAllMocks() })

test('typing copies the text once and searches once for each new text', () => {
  const copied = calls('setText'), found = calls('findText'), table = constructTable({ data: numbered(20), columns: [{ accessorKey: 'name' }] })
  for (const [text, hits] of [['r', 20], ['row 1', 11], ['row 19', 1], ['x', 0]] as const) {
    table.getColumn('name').setFilterValue(text)
    expect(table.getRowModel().rows).toHaveLength(hits)
  }
  expect([copied(), found()]).toEqual([1, 4])
  table.resetColumnFilters()
  expect([table.getRowModel().rows.length, copied(), found()]).toEqual([20, 1, 4])
})
test('text is copied once for searching and sorting, unless it holds something that only a search sees as text', () => {
  const copied = calls('setText'), read = (...list: Array<unknown>) => constructTable({ data: values(...list), columns: [{ accessorKey: 'v', sortFn: 'text', filterFn: 'includesString' }], initialState: { sorting: [{ id: 'v', desc: true }], columnFilters: where({ v: '1' }) } })
  expect([ids(read('a1', 'B1', 21, null, 'c')), copied()]).toEqual(['1 0 2', 1])
  expect([ids(read('a1', [1], 'b1')), copied()]).toEqual(['2 0 1', 3])
  const table = read('a1', 'b1')
  table.setGlobalFilter('b')
  expect([ids(table), copied()]).toEqual(['1', 4])
})
test('changing one filter does that one again and keeps the others', () => {
  const runs = { a: 0, b: 0 }, over = (id: 'a' | 'b') => (row: any, _: string, value: number) => { runs[id]++; return row.index >= value }
  const table = constructTable({ data: numbered(10), columns: [{ id: 'a', filterFn: over('a') }, { id: 'b', filterFn: over('b') }, { accessorKey: 'name' }], initialState: { columnFilters: where({ a: 2, b: 5 }) } })
  const found = calls('findText')
  expect([ids(table), runs]).toEqual(['5 6 7 8 9', { a: 10, b: 10 }])
  table.getColumn('b').setFilterValue(7)
  expect([ids(table), runs]).toEqual(['7 8 9', { a: 10, b: 20 }])
  table.getColumn('name').setFilterValue('8')
  expect([ids(table), runs, found()]).toEqual(['8', { a: 10, b: 20 }, 1])
  table.getColumn('b').setFilterValue(undefined)
  expect([ids(table), runs, found()]).toEqual(['8', { a: 10, b: 20 }, 1])
  table.setGlobalFilter('ROW')
  expect([ids(table), runs, found()]).toEqual(['8', { a: 10, b: 20 }, 2])
})
test('new but equal column definitions, as an inline list in React gives, filter nothing again', () => {
  let runs = 0
  const filterFn = (row: any) => { runs++; return row.index > 1 }, marked = calls('setMark'), found = calls('findText'), filtered = calls('filter')
  const inline = () => ({ columns: [{ accessorKey: 'name' }, { id: 'age', accessorFn: (row: any) => row.age, filterFn: (row: any) => filterFn(row) }], state: { columnFilters: where({ name: 'row', age: 1 }) } })
  const table = constructTable({ data: numbered(4), ...inline() })
  const model = table.getFilteredRowModel(), before = [runs, marked(), found(), filtered()]
  expect(before).toEqual([4, 1, 1, 1])
  change(table, inline())
  expect(table.getFilteredRowModel()).toBe(model)
  expect([runs, marked(), found(), filtered()]).toEqual(before)
})
test('another function for a column counts from the next change of the filters, as in TanStack', () => {
  const beside = (filterFn: unknown) => ({ columns: [{ accessorKey: 'age', filterFn }, { accessorKey: 'name', filterFn: () => true }] })
  const table = constructTable({ data: numbered(4), ...beside((row: any) => row.index > 1), initialState: { columnFilters: where({ age: 1 }) } })
  expect(ids(table)).toBe('2 3')
  change(table, beside((row: any) => row.index < 1))
  expect(ids(table)).toBe('2 3')
  table.getColumn('name').setFilterValue('x')
  expect(ids(table)).toBe('0')
})
test('a new order does not filter again, and new filters do not rank again', () => {
  const filtered = calls('filter'), copied = calls('setText'), ranked = vi.spyOn(EngineTable.prototype, 'rankNumbers')
  const table = constructTable({ data: numbered(9), columns: [{ accessorKey: 'name' }, { accessorKey: 'age' }], initialState: { sorting: [{ id: 'age', desc: true }], columnFilters: where({ name: 'row' }) } })
  table.getRowModel(); table.setSorting([{ id: 'age', desc: false }])
  expect([table.getRowModel().rows[0].id, filtered(), copied(), ranked.mock.calls.length]).toEqual(['0', 1, 1, 1])
  table.getColumn('name').setFilterValue('8')
  expect([ids(table), filtered(), copied(), ranked.mock.calls.length]).toEqual(['8', 2, 1, 1])
})
test('new data is filtered again, and manual filters are left to the caller', () => {
  const table = constructTable({ data: numbered(12), columns: [{ accessorKey: 'name' }], initialState: { columnFilters: where({ name: '1' }), globalFilter: 'row' } })
  expect([ids(table), table.getRowCount()]).toEqual(['1 10 11', 3])
  change(table, { data: numbered(11) })
  expect([ids(table), table.getRowCount(), table.getPageCount()]).toEqual(['1 10', 2, 1])
  change(table, { manualFiltering: true })
  expect(table.getRowCount()).toBe(11)
  change(table, { manualFiltering: false })
  expect(table.getRowCount()).toBe(2)
})
test('a table without rows filters without the engine', () => {
  const table = constructTable({ data: [], columns: [{ accessorKey: 'v' }], initialState: { columnFilters: where({ v: 'a' }), globalFilter: 'b' } })
  expect([ids(table), table.getRowCount(), memoryBytes()]).toEqual(['', 0, 0])
  change(table, { data: values('ab', 'a') })
  expect([ids(table), memoryBytes() > 0]).toEqual(['0', true])
})

test('what only the engine found is on the rows when somebody looks', () => {
  const table = constructTable({ data: numbered(3), columns: [{ accessorKey: 'name' }, { accessorKey: 'age', filterFn: 'inNumberRange' }], initialState: { columnFilters: where({ name: 'W 1', age: [1, 2] }), globalFilter: '2' } })
  expect(ids(table)).toBe('')
  const flags = () => table.getCoreRowModel().rows.map((row: any) => ({ ...row.columnFilters }))
  expect(flags()).toEqual([{ name: false, age: false, __global__: false }, { name: true, age: true, __global__: false }, { name: false, age: true, __global__: true }])
  table.setGlobalFilter('1')
  // As in TanStack, nothing is filtered before somebody reads the rows of the table.
  expect(flags()[1]).toEqual({ name: true, age: true, __global__: false })
  expect(ids(table)).toBe('1')
  expect(flags()[1]).toEqual({ name: true, age: true, __global__: true })
  table.resetColumnFilters(true); table.resetGlobalFilter(true); table.getRowModel()
  expect(flags()[1]).toEqual({})
})
test('the rows of a page know the ids of all filtered rows, also after the next change', () => {
  const table = constructTable({ data: numbered(30), columns: [{ accessorKey: 'name' }, { accessorKey: 'age' }], initialState: { columnFilters: where({ name: '2' }), sorting: [{ id: 'age', desc: true }], pagination: { pageIndex: 1, pageSize: 5 } } })
  const page = table.getRowModel(), sorted = table.getSortedRowModel()
  expect(page.rows.map((row: any) => row.id)).toEqual(['24', '23', '22', '21', '20'])
  table.getColumn('name').setFilterValue('3')
  expect(table.getRowCount()).toBe(3)
  const all = ['2', '12', '20', '21', '22', '23', '24', '25', '26', '27', '28', '29']
  expect([Object.keys(page.rowsById), Object.keys(sorted.rowsById)]).toEqual([all, all])
  expect(Object.keys(table.getRowModel().rowsById)).toEqual(['3', '13', '23'])
})
test('a page of a filtered table creates only its own rows', () => {
  const made: Array<number> = []
  const table = constructTable({ data: numbered(1000), columns: [{ accessorKey: 'name' }, { accessorKey: 'age', sortFn: 'basic' }], getRowId: (_: any, i: number) => { made.push(i); return String(i) }, initialState: { columnFilters: where({ name: '7' }), globalFilter: 'ROW 9', sorting: [{ id: 'age', desc: true }], pagination: { pageIndex: 0, pageSize: 2 } } })
  expect([ids(table), table.getRowCount(), table.getPageCount(), made]).toEqual(['997 987', 20, 10, [997, 987]])
  expect([table.getVisibleRows(18, 99).map((row: any) => row.id), table.getRow('97').getDisplayIndex()]).toEqual([['907', '97'], 19])
})

test('a search finds numbers, dates, booleans and lists by their text, and never null or undefined', () => {
  const list = ['Null', null, undefined, NaN, Infinity, -1.5, 1e21, true, new Date(0), ['x', 'Y'], {}]
  // An empty text removes the filter unless the function keeps it.
  const filterFn = constructFilterFn({ ...filterFn_includesString, autoRemove: () => false })
  for (const [text, hits] of [['nu', '0'], ['undefined', ''], ['NaN', '3'], ['infinity', '4'], ['-1.5', '5'], ['1E+2', '6'], ['tru', '7'], ['1970', '8'], ['X,y', '9'], ['[object', '10'], ['', '0 3 4 5 6 7 8 9 10']] as const) expect(matching(list, { v: text }, { filterFn }), text).toBe(hits)
})
test('text with half a character is searched as JavaScript does', () => {
  const list = ['a\uD83D', '\uDE00b', '\u{1F600}', 'ab', null]
  for (const [text, hits] of [['\uD83D', '0 2'], ['\uDE00', '1 2'], ['A', '0 3'], ['\u{1F600}', '2'], ['B', '1 3']] as const) {
    expect(matching(list, { v: text }), text).toBe(hits)
    expect(matching(list.map((value) => value && 'ab'), { v: text }), text).toBe(['A', 'B'].includes(text) ? '0 1 2 3' : '')
  }
})
test('a search with letters does not copy a column of numbers', () => {
  const copied = calls('setText'), table = constructTable({ data: numbered(20), columns: [{ accessorKey: 'name' }, { accessorKey: 'age' }], initialState: { globalFilter: 'ROW 1' } })
  expect([table.getRowCount(), copied()]).toEqual([11, 1])
  table.setGlobalFilter('19')
  expect([ids(table), copied()]).toEqual(['19', 2])
})
test('a value that its owner changes in place counts with the next filters', () => {
  const list = ['a'], column = { accessorKey: 'v', filterFn: 'arrHas' }
  const table = constructTable({ data: values('a', 'b'), columns: [column, { id: 'w', filterFn: () => true }] })
  table.setColumnFilters([{ id: 'v', value: list }])
  expect(ids(table)).toBe('0')
  list[0] = 'b'
  expect(ids(table)).toBe('0')
  table.setColumnFilters((old: any) => [...old, { id: 'w', value: 1 }])
  expect(ids(table)).toBe('1')
})
test('a filter value may be any object, also one that holds itself', () => {
  const tag: any = { name: 'a' }, table = constructTable({ data: values(tag, { name: 'a' }), columns: [{ accessorKey: 'v', filterFn: 'equals' }] })
  tag.self = tag
  table.setColumnFilters([{ id: 'v', value: tag }])
  expect(ids(table)).toBe('0')
})
test('a function whose part was replaced is asked again', () => {
  const filterFn = constructFilterFn({ ...filterFn_equalsString }), other = { id: 'w', value: 1 }
  const table = constructTable({ data: values('a', 'b'), columns: [{ accessorKey: 'v', filterFn }, { id: 'w', filterFn: () => true }], initialState: { columnFilters: where({ v: 'A' }) } })
  expect(ids(table)).toBe('0')
  filterFn.filter = (value: unknown, text: unknown) => value !== text
  table.setColumnFilters((old: any) => [...old, other])
  expect(ids(table)).toBe('1')
})
test('a filter on a column that is gone is ignored, and works again when the column is back', () => {
  const named = [{ accessorKey: 'name' }], table = constructTable({ data: numbered(3), columns: named, initialState: { columnFilters: where({ name: '1' }) } })
  expect(ids(table)).toBe('1')
  change(table, { columns: [], data: numbered(3) })
  expect(ids(table)).toBe('0 1 2')
  change(table, { columns: named, data: numbered(3) })
  expect(ids(table)).toBe('1')
})
test('a filter that keeps its answers still adds its meta after the filters before it', () => {
  const seen: Array<object> = [], withMeta = (row: any, _: string, value: unknown, addMeta: any) => { addMeta(`${value} ${row.id}`); return 'yes' }
  const look = (row: any) => { seen.push({ ...row.columnFilters }, { ...row.columnFiltersMeta }); return true }
  const table = constructTable({ data: values('a'), columns: [{ accessorKey: 'v', filterFn: withMeta }, { id: 'w', filterFn: look }], initialState: { columnFilters: where({ v: 1 }) } })
  table.getRowModel()
  table.setColumnFilters(where({ w: 1, v: 1 }))
  const [row] = table.getRowModel().rows
  expect([seen, { ...row.columnFilters }, { ...row.columnFiltersMeta }]).toEqual([[{}, {}], { w: true, v: 'yes' }, { v: '1 0' }])
})
