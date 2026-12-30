// What a filtered table does again after a change, and what it keeps.
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { EngineTable } from '../src/engine/client.ts'
import { memoryBytes, stop } from '../src/engine/instance.ts'
import { ids, numbered, values } from './helpers.ts'
import { constructTable, library } from './table.ts'

const { constructFilterFn, filterFn_equalsString, filterFn_includesString } = library
const calls = (name: 'setText' | 'findText' | 'setMark' | 'filter' | 'sort' | 'rankNumbers' | 'rankText' | 'setRanks' | 'window') => { const spy = vi.spyOn(EngineTable.prototype, name); return () => spy.mock.calls.length }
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
test('new column definitions filter nothing again while the settings are not given anew, also with new functions', () => {
  let runs = 0
  const columnFilters = where({ name: 'row', age: 1 })
  const inline = (least: number) => ({ columns: [{ accessorKey: 'name' }, { accessorKey: 'age', filterFn: (row: any) => { runs++; return row.index >= least } }], state: { columnFilters } })
  const table = constructTable({ data: numbered(4), ...inline(2) }), model = table.getFilteredRowModel()
  expect([ids(table), runs]).toEqual(['2 3', 4])
  change(table, inline(3))
  expect([table.getFilteredRowModel() === model, runs]).toEqual([true, 4])
})
test('a new custom function runs again once the settings are given anew, because it may read what changed outside', () => {
  let least = 1
  const own = () => ({ columns: [{ accessorKey: 'age', filterFn: (row: any, id: string) => row.getValue(id) >= least }], state: { columnFilters: where({ age: 1 }) } })
  const global = () => ({ columns: [{ accessorKey: 'age' }], globalFilterFn: (row: any, id: string) => row.getValue(id) >= least, state: { columnFilters: [], globalFilter: 'x' } })
  for (const render of [own, global]) {
    least = 1
    const table = constructTable({ data: numbered(4), ...render() })
    expect(ids(table)).toBe('1 2 3')
    least = 3
    expect(ids(table)).toBe('1 2 3')
    change(table, render())
    expect(ids(table)).toBe('3')
  }
})
test('a custom global filter runs again when the columns that it searches change places, if it noted something', () => {
  const globalFilterFn = (_row: any, id: string, _value: unknown, addMeta: (meta: string) => void) => { addMeta(`from ${id}`); return true }
  const age = { accessorKey: 'age' }, name = { accessorKey: 'name' }, state = () => ({ columnFilters: [], globalFilter: 'x' })
  const table = constructTable({ data: numbered(1), columns: [age, name], globalFilterFn, state: state() }), notes = () => ({ ...table.getRowModel().rows[0].columnFiltersMeta })
  expect(notes()).toEqual({ age: 'from age' })
  change(table, { columns: [name, age], state: state() })
  expect(notes()).toEqual({ name: 'from name' })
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

const A = { n: 1 }, B = { n: 1 }, objects = [{ o: A }, { o: B }]
const set = (value: unknown) => ({ columnFilters: where({ o: value }) })
test.each(['equals', 'weakEquals'])('%s looks for the object that was given last, not for an equal one', (filterFn) => {
  const columns = [{ accessorKey: 'o', filterFn }], table = constructTable({ data: objects, columns, state: set(A) }), value = () => table.getColumn('o').getFilterValue()
  expect([ids(table), value() === A]).toEqual(['0', true])
  change(table, { state: set(B) })
  expect([ids(table), value() === B]).toEqual(['1', true])
  change(table, { data: [{ o: B }], state: set(A) })
  expect(ids(table)).toBe('')
  change(table, { data: [{ o: A }, { o: B }], state: set(B) })
  expect(ids(table)).toBe('1')
  change(table, { state: undefined })
  expect([ids(table), value() === B]).toEqual(['1', true])
})
test('setFilterValue keeps the old value while the new one has equal content, as in TanStack', () => {
  for (const filterFn of ['equals', 'weakEquals']) {
    const table = constructTable({ data: objects, columns: [{ accessorKey: 'o', filterFn }] }), column = table.getColumn('o'), heard = vi.fn()
    column.setFilterValue(A)
    expect(ids(table)).toBe('0')
    table.store.subscribe(heard)
    column.setFilterValue(B); column.setFilterValue(() => B); table.setColumnFilters(set(B).columnFilters)
    expect([ids(table), column.getFilterValue() === A, heard.mock.calls.length]).toEqual(['0', true, 0])
    column.setFilterValue(undefined); column.setFilterValue(B)
    expect([ids(table), column.getFilterValue() === B, heard.mock.calls.length]).toEqual(['1', true, 2])
  }
})
test('a global filter looks for the objects that were given last', () => {
  const searched = { data: objects, columns: [{ accessorKey: 'o', enableGlobalFilter: true }], globalFilterFn: 'arrHas' }
  const table = constructTable({ ...searched, state: { globalFilter: [A] } }), own = constructTable(searched)
  expect(ids(table)).toBe('0')
  change(table, { state: { globalFilter: [B] } })
  expect(ids(table)).toBe('1')
  own.setGlobalFilter([A])
  expect(ids(own)).toBe('0')
  own.setGlobalFilter([B])
  expect(ids(own)).toBe('1')
})
test('what resolveFilterValue puts on a list besides its items counts too', () => {
  const compares = (row: any, id: string, value: any) => (value.mode === 'gt' ? row.getValue(id) > value[0] : row.getValue(id) < value[0])
  const filterFn = Object.assign(compares, { resolveFilterValue: ({ n, mode }: any) => Object.assign([n], { mode }) })
  const table = constructTable({ data: values(3, 1, 2), columns: [{ accessorKey: 'v', filterFn }] })
  const seen = ['gt', 'lt'].map((mode) => { table.setColumnFilters(where({ v: { n: 2, mode } })); return ids(table) })
  expect(seen).toEqual(['0', '1'])
})
test('what is on a list besides its items counts too when its owner changes it in place, and so does a symbol', () => {
  const mode = Symbol('mode')
  for (const key of ['mode', mode]) for (const value of [Object.assign([2], { [key]: 'gt' }), { 0: 2, [key]: 'gt' }] as Array<any>) {
    const filterFn = (row: any, id: string, value: any) => (value[key] === 'gt' ? row.getValue(id) > value[0] : row.getValue(id) < value[0])
    const table = constructTable({ data: values(3, 1, 2), columns: [{ accessorKey: 'v', filterFn }], state: { columnFilters: where({ v: value }) } }), seen = [ids(table)]
    value[key] = 'lt'
    change(table, { state: { columnFilters: where({ v: value }) } })
    expect([...seen, ids(table)]).toEqual(['0', '1'])
  }
})
test('a list from resolveFilterValue that is compared as a whole is another one than an equal list', () => {
  const lists: Record<string, Array<number>> = { a: [1], b: [1] }, filterFn = constructFilterFn({ ...library.filterFn_equals, resolveFilterValue: (name) => lists[name] })
  const table = constructTable({ data: values(lists.a, lists.b), columns: [{ accessorKey: 'v', filterFn }] })
  expect(['a', 'b'].map((name) => { table.setColumnFilters(where({ v: name })); return ids(table) })).toEqual(['0', '1'])
})
test('a controlled value that is changed in place and given again counts as it is then, and one that is set only if it was gone', () => {
  const has = (row: any, id: string, value: Set<unknown>) => value.has(row.getValue(id))
  const list: Array<unknown> = [A], chosen = new Set<unknown>([A]), day = new Date(0), later = (row: any, id: string, value: Date) => row.index >= value.getTime()
  for (const [filterFn, value, edit] of [['arrHas', list, () => { list[0] = B }], [has, chosen, () => { chosen.clear(); chosen.add(B) }], [later, day, () => { day.setTime(1) }]] as Array<[unknown, unknown, () => void]>) {
    const columns = [{ accessorKey: 'o', filterFn }], table = constructTable({ data: objects, columns, state: set(value) }), own = constructTable({ data: objects, columns })
    own.setColumnFilters(set(value).columnFilters)
    const before = [ids(table), ids(own)]
    edit()
    expect([ids(table), ids(own)]).toEqual(before)
    change(table, { state: set(value) }); own.setColumnFilters(set(value).columnFilters)
    expect([ids(table), ids(own)]).toEqual(['1', before[1]])
    own.setColumnFilters([]); own.setColumnFilters(set(value).columnFilters)
    expect(ids(own)).toBe('1')
  }
})
test('a view that gives new but equal settings and new definitions around the same functions with each render has nothing done again, and keeps the row model', () => {
  const data = Array.from({ length: 90 }, (_, i) => ({ name: `row ${i}`, age: i, tags: [i % 2 ? 'odd' : 'even'], day: new Date(i) }))
  const work = (['setText', 'findText', 'setMark', 'filter', 'sort', 'rankNumbers', 'rankText', 'setRanks', 'window'] as const).map((name) => calls(name))
  let runs = 0
  const above = (row: any, id: string, value: number) => { runs++; return row.getValue(id) > value }
  const render = () => ({
    columns: [{ accessorKey: 'name' }, { accessorKey: 'age', filterFn: 'inNumberRange' }, { accessorKey: 'tags' }, { accessorKey: 'day' }, { id: 'more', accessorFn: (row: any) => row.age, filterFn: above }, { id: 'named', accessorFn: (row: any) => row.age, filterFn: 'above' }],
    filterFns: { above }, state: { columnFilters: where({ name: 'row', age: [18, 65], tags: ['odd'], day: [new Date(20), new Date(60)], more: 19, named: 18, gone: 1 }), globalFilter: 'OW', sorting: [{ id: 'age', desc: true }], pagination: { pageIndex: 1, pageSize: 5 } },
  })
  const table = constructTable({ data, ...render() }), heard = vi.fn(), { state } = table.store
  table.store.subscribe(heard)
  const read = () => [table.getRowModel(), table.getSortedRowModel(), table.getFilteredRowModel()], models = read(), before = [runs, ...work.map((count) => count())]
  expect(ids(table)).toBe('49 47 45 43 41')
  for (let i = 0; i < 3; i++) {
    change(table, render())
    expect(read().every((model, at) => model === models[at])).toBe(true)
  }
  expect([runs, ...work.map((count) => count())]).toEqual(before)
  expect([table.store.state === state, heard.mock.calls.length]).toEqual([true, 0])
  // The first change that is one counts at once.
  change(table, { state: { ...render().state, columnFilters: where({ name: 'row', age: [18, 45] }) } })
  expect(ids(table)).toBe('40 39 38 37 36')
})
test('equal settings with another built-in function are filtered again', () => {
  const inline = (filterFn: string) => ({ columns: [{ accessorKey: 'v', filterFn }], state: { columnFilters: where({ v: 'a' }) } })
  const table = constructTable({ data: values('a', 'ba'), ...inline('includesString') })
  expect(ids(table)).toBe('0 1')
  change(table, inline('startsWith'))
  expect(ids(table)).toBe('0')
})

const gone = { id: 'a', filterFn: 'includesString' }, back = { accessorKey: 'a', filterFn: 'includesString' }
test.each([['includesString', 'x', '0 2'], ['equals', 'y', '1']])('%s is asked again when its column gets an accessor', (filterFn, value, expected) => {
  const b = { accessorKey: 'b' }, table = constructTable({ data: ['x1', 'y', 'x2'].map((a) => ({ a, b: 'k' })), columns: [{ id: 'a', filterFn }, b], initialState: { columnFilters: where({ a: value }) } })
  expect(ids(table)).toBe('')
  change(table, { columns: [{ accessorKey: 'a', filterFn }, b] })
  table.setColumnFilters((old: any) => [...old, { id: 'b', value: 'k' }])
  expect(ids(table)).toBe(expected)
})
test('a custom function is asked again when a column that it reads gets an accessor', () => {
  const a = { accessorKey: 'a', filterFn: (row: any) => row.getValue('b') === 'k' }, c = { id: 'c', filterFn: () => true }
  const table = constructTable({ data: ['x', 'k'].map((b) => ({ a: 1, b })), columns: [a, { id: 'b' }, c], initialState: { columnFilters: where({ a: 1 }) } })
  expect(ids(table)).toBe('')
  change(table, { columns: [a, { accessorKey: 'b' }, c] })
  table.setColumnFilters((old: any) => [...old, { id: 'c', value: 1 }])
  expect(ids(table)).toBe('1')
})
test('text that was copied while the column had no accessor is not searched later', () => {
  for (const [text, expected] of [['2', '2'], ['x', '0 2']] as const) {
    const table = constructTable({ data: ['x1', 'y', 'x2'].map((a) => ({ a })), columns: [back] })
    table.getRow('0').getValue('a')
    change(table, { columns: [gone] }); table.setColumnFilters(where({ a: '1' }))
    expect(ids(table)).toBe('0')
    change(table, { columns: [back] }); table.setColumnFilters(where({ a: text }))
    expect(ids(table), text).toBe(expected)
  }
})

test.each<[string, (table: any) => void]>([
  ['on an unknown column', (table) => table.setColumnFilters(where({ gone: 1 }))],
  ['without a column to search', (table) => table.setGlobalFilter('z')],
])('a filter %s sorts again with the functions of now, as in TanStack', (_, filter) => {
  const by = (sortFn: string) => ({ columns: [{ accessorKey: 'v', sortFn, enableGlobalFilter: false }] })
  const table = constructTable({ data: values(0, 5, 10), ...by('text'), initialState: { sorting: [{ id: 'v', desc: false }] } })
  expect(ids(table)).toBe('0 2 1')
  change(table, by('alphanumeric'))
  expect(ids(table)).toBe('0 2 1')
  // No filter before and none after is no change.
  table.resetColumnFilters(true); table.setGlobalFilter('')
  expect(ids(table)).toBe('0 2 1')
  filter(table)
  expect(ids(table)).toBe('0 1 2')
})
test('a global filter does not ask about more columns of a row that passes, because its function may throw', () => {
  const columns = [{ accessorKey: 'v', enableGlobalFilter: true }, { accessorKey: 'w', enableGlobalFilter: true }], global = (data: Array<object>) => constructTable({ data, columns, globalFilterFn: 'inDateRange', initialState: { globalFilter: [0, 9] } })
  expect(ids(global([{ v: 5, w: 10n }, { v: 10, w: 1 }]))).toBe('0 1')
  const withCustom = constructTable({ data: [{ v: 5, w: 10n }], columns: [...columns, { id: 'x', filterFn: () => true }], globalFilterFn: 'inDateRange', initialState: { globalFilter: [0, 9], columnFilters: where({ x: 1 }) } })
  expect(ids(withCustom)).toBe('0')
  // There is no date for a BigInt.
  expect(() => global([{ v: 10, w: 10n }]).getRowModel()).toThrow(TypeError)
})
