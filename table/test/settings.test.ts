import { columns, ids, numbered, people } from './helpers.ts'
import { callsOf, constructTable, expect, test, vi } from './table.ts'

const page = (pageIndex: number, pageSize = 10) => ({ pageIndex, pageSize })
const paged = (options: object = {}) => constructTable({ data: numbered(45), columns, initialState: { pagination: page(1) }, ...options })
const heard = (table: any) => { const seen: Array<number> = []; table.store.subscribe((state: any) => seen.push(state.pagination.pageIndex)); return seen }

test('a controlled value that is undefined falls back to initialState', () => {
  expect(paged({ state: { pagination: undefined } }).store.state.pagination).toEqual(page(1))
})
test('when the owner lets go of a setting, its last value stays', () => {
  const table = paged({ state: { pagination: page(3) } })
  table.setOptions((old: any) => ({ ...old, state: undefined }))
  expect(table.store.state.pagination).toEqual(page(3))
  table.nextPage()
  expect(table.store.state.pagination).toEqual(page(4))
})
test('subscribers hear about controlled values too', () => {
  const table = paged({ state: { pagination: page(1) } }), seen = heard(table)
  table.setOptions((old: any) => ({ ...old, state: { pagination: page(2) } }))
  expect(seen).toEqual([2])
})
test('an observer hears about changes as a function does', () => {
  const observer = { seen: [] as Array<number>, next(state: any) { this.seen.push(state.pagination.pageIndex) } }, table = paged(), { unsubscribe } = table.store.subscribe(observer)
  // One without `next` hears nothing.
  table.store.subscribe({ error: () => {}, complete: () => {} })
  table.nextPage(); unsubscribe(); table.nextPage()
  expect([observer.seen, table.store.state.pagination.pageIndex]).toEqual([[2], 3])
})
// Not TanStack's answer: it notifies for controlled values whenever the object is a new one.
test('a value equal to the current one notifies nobody', () => {
  const table = paged(), before = table.store.state, seen = heard(table)
  table.setPagination(page(1)); table.setPageIndex(1)
  table.setOptions((old: any) => ({ ...old, state: { pagination: page(1) } }))
  expect(seen).toEqual([])
  expect(table.store.state).toBe(before)
})
test('controlled filters with equal content notify nobody, and new ones do', () => {
  const day = (time: number) => new Date(time), filters = (last: number) => ({ columnFilters: [{ id: 'age', value: [day(1), day(last)] }, { id: 'name', value: [{ list: [last] }] }], globalFilter: [{ list: [last] }] })
  const table = constructTable({ data: people, columns, state: filters(2) }), before = table.store.state, seen = vi.fn()
  table.store.subscribe(seen)
  table.setOptions((old: any) => ({ ...old, state: filters(2) })); table.setSorting([])
  expect([table.store.state === before, seen.mock.calls.length]).toEqual([true, 0])
  table.setSorting([{ id: 'age', desc: true }])
  // Another setting is no reason for new filters.
  expect([table.store.state.columnFilters === before.columnFilters, seen.mock.calls.length]).toEqual([true, 1])
  table.setOptions((old: any) => ({ ...old, state: filters(3) }))
  expect([table.store.state.globalFilter, seen.mock.calls.length]).toEqual([[{ list: [3] }], 2])
})
const symbol = Symbol(), hole: Array<unknown> = []
hole.length = 1
test.each<[string, () => unknown, () => unknown, boolean]>([
  ['a range', () => [18, 65], () => [18, 65], true], ['another range', () => [18, 65], () => [18, 66], false], ['a longer list', () => [1], () => [1, undefined], false],
  ['an object', () => ({ min: 1, max: NaN }), () => ({ max: NaN, min: 1 }), true], ['an object with a length', () => ({ length: NaN }), () => ({ length: NaN }), true], ['an object without a prototype', () => ({ a: 1 }), () => Object.assign(Object.create(null), { a: 1 }), true],
  ['a list in a list', () => [[1]], () => [[1]], false], ['a list in an object', () => ({ a: [] }), () => ({ a: [] }), false], ['a list and an object', () => [], () => ({}), false],
  ['a date', () => new Date(1), () => new Date(1), false], ['a range of dates', () => [new Date(1)], () => [new Date(1)], false], ['a set', () => new Set(), () => new Set(), false],
  ['an undefined entry', () => ({ a: undefined }), () => ({ b: undefined }), false], ['a hole', () => hole, () => [undefined], false], ['a symbol', () => ({ a: 1 }), () => ({ a: 1, [symbol]: 1 }), false],
  ['two symbols', () => ({ [symbol]: 1 }), () => ({ [symbol]: 1 }), true], ['a property on a list', () => [1], () => Object.assign([1], { a: 1 }), false], ['0 and -0', () => [0], () => [-0], false],
])('setting %s again keeps the old value if TanStack sees equal content', (_, first, second, isKept) => {
  const filters = (value: unknown) => [{ id: 'gone', value }], table = constructTable({ data: people, columns }), seen = vi.fn()
  table.setColumnFilters(filters(first()))
  const { columnFilters } = table.store.state
  table.store.subscribe(seen)
  table.setColumnFilters(filters(second()))
  expect([table.store.state.columnFilters === columnFilters, seen.mock.calls.length]).toEqual([isKept, isKept ? 0 : 1])
  // The owner of a controlled value gets the same answer for the value that it has.
  const old = filters(first()), onColumnFiltersChange = vi.fn()
  constructTable({ data: people, columns, onColumnFiltersChange }).setColumnFilters(filters(second()))
  expect(onColumnFiltersChange.mock.calls[0]![0](old) === old).toBe(isKept)
})
test('a global filter with equal content is another one, as in TanStack', () => {
  const table = constructTable({ data: people, columns, initialState: { globalFilter: undefined } }), seen = vi.fn()
  table.store.subscribe(seen)
  table.setGlobalFilter([1]); table.setGlobalFilter([1])
  expect(seen).toHaveBeenCalledTimes(2)
  table.setGlobalFilter((old: unknown) => old); table.setGlobalFilter('a'); table.setGlobalFilter('a')
  expect(seen).toHaveBeenCalledTimes(3)
})
test('an app that sets a new list with equal content after every notification comes to rest', async () => {
  const table = constructTable({ data: people, columns, initialState: { sorting: [] } }), range = () => table.getColumn('age').setFilterValue([18, 65])
  let direct = 0, late = 0
  table.store.subscribe(() => { if (++direct < 50) range() })
  // As an effect does, which runs once the view has rendered.
  table.store.subscribe(() => { if (++late < 50) queueMicrotask(range) })
  range()
  await new Promise((resolve) => setTimeout(resolve))
  expect([direct, late]).toEqual([1, 1])
  table.setSorting([{ id: 'age', desc: true }])
  await new Promise((resolve) => setTimeout(resolve))
  expect([direct, late, table.getColumn('age').getFilterValue()]).toEqual([2, 2, [18, 65]])
})
test('a subscriber that changes a setting is not called for that, and the others get only the newest value', () => {
  const table = paged(), first: Array<number> = [], second: Array<number> = []
  table.store.subscribe((state: any) => { first.push(state.pagination.pageIndex); if (state.pagination.pageIndex === 2) table.setPageIndex(4) })
  table.store.subscribe((state: any) => second.push(state.pagination.pageIndex))
  table.nextPage()
  expect([first, second]).toEqual([[2], [4]])
  table.previousPage()
  expect([first, second]).toEqual([[2, 3], [4, 3]])
})
test('reset returns to initialState, and the caller may reuse the objects it passed', () => {
  const initialState = { pagination: page(1) }, table = paged({ initialState })
  initialState.pagination.pageIndex = 9
  table.setPagination(page(3, 5)); table.reset()
  expect(table.store.state.pagination).toEqual(page(1))
  expect(table.initialState.pagination).toEqual(page(1))
})
test('reset tells everyone once, also when nothing is different, because filters may compare its new objects', () => {
  const tag = { n: 1 }, initialState = { columnFilters: [{ id: 'v', value: tag }], sorting: [] }, options = { data: [{ v: tag }], columns: [{ accessorKey: 'v', filterFn: 'equals' }] }
  const table = constructTable({ ...options, initialState }), { state } = table.store, seen = vi.fn()
  table.setColumnFilters([]); table.setColumnFilters(initialState.columnFilters)
  expect(ids(table)).toBe('0')
  table.store.subscribe(() => { seen(ids(table)) })
  table.reset()
  expect(seen.mock.calls).toEqual([['']])
  expect(table.store.state).toEqual(state)
  table.reset()
  expect(seen).toHaveBeenCalledTimes(2)
  // What the caller owns stays, so there is nothing to tell.
  const owned = constructTable({ ...options, initialState, state: { columnFilters: initialState.columnFilters, sorting: [] } }), before = owned.store.state
  owned.store.subscribe(seen); owned.reset()
  expect([owned.store.state === before, seen.mock.calls.length, ids(owned)]).toEqual([true, 2, '0'])
})
test('a partly given page gets the defaults for the rest', () => {
  expect(paged({ initialState: { pagination: { pageSize: 20 } } }).store.state.pagination).toEqual(page(0, 20))
})
const first20 = Array.from({ length: 20 }, (_, i) => i).join(' ')
test.each<[string, object, { rows: string; pages: number; can: Array<boolean>; last: object; next: object }]>([
  ['a size that is undefined', { pageIndex: 1, pageSize: undefined }, { rows: '', pages: 3, can: [true, true, true], last: { pageIndex: 2 }, next: { pageIndex: 2 } }],
  ['a size that is null', { pageIndex: 0, pageSize: null }, { rows: '', pages: 3, can: [false, true, true], last: { pageIndex: 2 }, next: { pageIndex: 1 } }],
  ['no index', { pageSize: 20 }, { rows: '', pages: 2, can: [false, true, true], last: { pageIndex: 1 }, next: { pageIndex: NaN } }],
  ['an index that is null', { pageIndex: null, pageSize: 20 }, { rows: first20, pages: 2, can: [false, true, true], last: { pageIndex: 1 }, next: { pageIndex: 1 } }],
  ['no index and every row on one page', { pageSize: Infinity }, { rows: '', pages: 1, can: [false, false, false], last: { pageIndex: 0 }, next: { pageIndex: NaN } }],
])('a controlled page with %s counts and shows as in TanStack', (_, pagination, { rows, pages, can, last, next }) => {
  const asked: Array<unknown> = [], onPaginationChange = (updater: any) => asked.push(updater(pagination))
  const table = constructTable({ data: numbered(25), columns, state: { pagination }, onPaginationChange })
  expect([ids(table), table.getPageCount(), table.getPageOptions().length]).toEqual([rows, pages, pages])
  expect([table.getCanPreviousPage(), table.getCanNextPage(), table.getCanLastPage()]).toEqual(can)
  table.lastPage(); table.nextPage()
  expect(asked).toEqual([{ ...pagination, ...last }, { ...pagination, ...next }])
})
test('setOptions adds to the options and keeps the first initialState', () => {
  const table = paged({ meta: { a: 1 } }), { initialState } = table.options
  table.setOptions({ data: numbered(3), initialState: { pagination: page(7) } })
  expect([table.options.meta, table.options.data.length, table.options.columns === columns]).toEqual([{ a: 1 }, 3, true])
  expect(table.options.initialState).toBe(initialState)
})
test('table methods work without their table', () => {
  const { nextPage, getRowModel, setOptions } = paged()
  nextPage()
  expect(getRowModel().rows[0].index).toBe(20)
  setOptions((old: any) => ({ ...old, data: numbered(21) }))
  expect(getRowModel().rows).toHaveLength(1)
})

test('a row keeps the data it was made from', () => {
  const table = constructTable({ data: people, columns })
  const row = table.getRow('0'), model = table.getRowModel()
  table.setOptions((old: any) => ({ ...old, data: [{ name: 'new', age: 1 }] }))
  expect([row.getValue('name'), row.getValue('initial'), row.getDisplayIndex()]).toEqual(['Smith', 'S', -1])
  expect(model.flatRows.map((r: any) => r.id)).toEqual(['0', '1', '2'])
  expect(Object.keys(model.rowsById)).toEqual(['0', '1', '2'])
  expect(table.getRow('0').getValue('name')).toBe('new')
})
const edits: Record<string, (data: Array<any>) => void> = {
  reversed: (data) => { data.reverse() },
  'given another element': (data) => { data[0] = { name: 'new', age: 99 } },
  emptied: (data) => { data.length = 0 },
}
for (const [edit, change] of Object.entries(edits)) {
  test(`every row keeps to its own record when the data array is ${edit}`, () => {
    const data = people.slice(), table = constructTable({ data, columns }), { rows } = table.getRowModel()
    for (const row of rows) row.getValue('name')
    change(data)
    expect(rows.map((row: any) => [row.original, row.getValue('name'), row.getValue('address_city')])).toEqual(people.map((person) => [person, person.name, person.address.city]))
    expect(table.getRowModel().rows).toHaveLength(people.length)
  })
}
test('the next page goes on where the last one ended when the data array was reversed', () => {
  const data = numbered(25), all = data.slice(), table = paged({ data, initialState: { pagination: page(0) } })
  const shown = () => table.getRowModel().rows.map((row: any) => row.original)
  expect(shown()).toEqual(all.slice(0, 10))
  data.reverse()
  table.nextPage()
  expect(shown()).toEqual(all.slice(10, 20))
  expect(table.getRowModel().rows.map((row: any) => row.getValue('age'))).toEqual(all.slice(10, 20).map((row: any) => row.age))
})
test('rows of replaced data read the rest with the newest column definitions', () => {
  const upper = (person: any) => person.name.toUpperCase(), lower = (person: any) => person.name.toLowerCase()
  const table = constructTable({ data: people, columns: [{ id: 'name', accessorFn: upper }] }), [first, second, third] = table.getRowModel().rows
  first.getValue('name')
  table.setOptions((old: any) => ({ ...old, data: [], columns: [{ id: 'name', accessorFn: lower }] }))
  expect([first.getValue('name'), second.getValue('name')]).toEqual(['SMITH', 'åberg'])
  table.setOptions((old: any) => ({ ...old, columns: [{ id: 'name', accessorFn: upper }, { accessorKey: 'age' }] }))
  expect([second.getValue('name'), third.getValue('name'), third.getValue('age')]).toEqual(['åberg', 'ADAMS', people[2]!.age])
})
test('new column definitions keep the rows and the values that were read', () => {
  const upper = (person: any) => person.name.toUpperCase(), lower = (person: any) => person.name.toLowerCase()
  const table = constructTable({ data: people, columns: [{ id: 'name', accessorFn: upper }, { accessorKey: 'age' }] })
  const model = table.getRowModel(), [first, second] = model.rows, before = first.getAllCells()
  expect([first.getValue('name'), first.getValue('city')]).toEqual(['SMITH', undefined])
  table.setOptions((old: any) => ({ ...old, columns: [{ id: 'name', accessorFn: lower }, { id: 'city', accessorKey: 'address.city' }] }))
  expect(table.getRowModel()).toBe(model)
  expect([first.getValue('name'), second.getValue('name'), first.getValue('city')]).toEqual(['SMITH', 'åberg', 'Oslo'])
  expect(first.getAllCells().map((cell: any) => cell.id)).toEqual(['0_name', '0_city'])
  expect(first.getAllCells()[0]).not.toBe(before[0])
  table.setOptions((old: any) => ({ ...old, columns: [] }))
  expect([first.getValue('name'), model.rows[2].getValue('name')]).toEqual(['SMITH', undefined])
  table.setOptions((old: any) => ({ ...old, columns: [{ id: 'name', accessorFn: upper }] }))
  expect(model.rows[2].getValue('name')).toBe('ADAMS')
})
test('a value that was read stays when the data is changed in place', () => {
  const data = [{ name: 'a' }, { name: 'b' }], table = constructTable({ data, columns: [{ accessorKey: 'name' }] })
  const [first, second] = table.getRowModel().rows
  first.getValue('name')
  data[0]!.name = data[1]!.name = 'new'
  expect([first.getValue('name'), second.getValue('name')]).toEqual(['a', 'new'])
  table.setOptions((old: any) => ({ ...old, columns: [] }))
  expect([first.getValue('name'), second.getValue('name')]).toEqual(['a', 'new'])
})
test('undefined from an accessor is kept like any other value', () => {
  const accessorFn = vi.fn()
  const table = constructTable({ data: people, columns: [{ id: 'x', accessorFn }] }), row = table.getRow('1')
  expect([row.getValue('x'), row.getValue('x'), row.getUniqueValues('x')]).toEqual([undefined, undefined, [undefined]])
  expect(callsOf(accessorFn)).toEqual([[people[1], 1]])
})
test('ids that every object has are ordinary ids', () => {
  const names = ['__proto__', 'constructor', 'toString']
  const table = constructTable({ data: names, columns: names.map((id) => ({ id, accessorFn: (row: string) => `${row} ${id}` })), getRowId: (row: string) => row })
  for (const name of names) {
    expect(table.getColumn(name).id).toBe(name)
    expect(table.getRow(name).getValue(name)).toBe(`${name} ${name}`)
    expect(table.getRow(name).getAllCellsByColumnId()[name].id).toBe(`${name}_${name}`)
  }
  expect([table.getColumn('valueOf'), table.getRow('toString').getValue('valueOf')]).toEqual([undefined, undefined])
  expect(() => table.getRow('valueOf')).toThrow()
})
test('getRowId gets the row and its index, and columns the row and its index', () => {
  const getRowId = vi.fn(), table = constructTable({ data: people, columns, getRowId })
  expect(ids(table)).toBe('0 1 2')
  expect(callsOf(getRowId)[2]).toEqual([people[2], 2, undefined])
})
test('rows and cells work behind a proxy, and in JSON', () => {
  const wrap = (value: any) => new Proxy(value, { get: (target, key, receiver) => Reflect.get(target, key, receiver) })
  const table = constructTable({ data: people, columns }), row = table.getRow('1'), [cell] = row.getAllCells(), proxy = wrap(row)
  expect([proxy.getValue('name'), proxy.getAllCells()[0] === cell, proxy.getUniqueValues('age'), wrap(cell).getContext().getValue()]).toEqual(['åberg', true, [25], 'åberg'])
  expect(wrap(cell.column).getLeafColumns()).toHaveLength(1)
  expect(JSON.parse(JSON.stringify(cell))).toMatchObject({ id: '1_name', row: { id: '1', index: 1, original: people[1] }, column: { id: 'name' } })
  expect([row.table === table, cell.table === table, cell.column.table === table]).toEqual([true, true, true])
})
test('a column needs an id', () => {
  const read = (column: object) => () => constructTable({ data: [], columns: [column] }).getAllColumns()
  expect(read({ accessorFn: () => 1 })).toThrow()
  expect(read({ header: () => 'x' })).toThrow()
  expect(constructTable({ data: [], columns: [{ header: 'Name' }, { accessorKey: 'a.b.c' }, { accessorKey: 0 }] }).getAllColumns().map((column: any) => column.id)).toEqual(['Name', 'a_b_c', '0'])
})
test('a page lists a repeated row id once in flatRows', () => {
  const table = paged({ getRowId: (_: any, i: number) => 'abac'[i % 4], initialState: { pagination: page(0, 4) } })
  expect([ids(table), table.getRowModel().flatRows.map((row: any) => row.id).join(' ')]).toEqual(['a b a c', 'a b c'])
  expect(table.getRowModel().flatRows[0]).toBe(table.getRowModel().rows[0])
})
test('manual pages can be switched on and off', () => {
  const table = paged({ manualPagination: true })
  expect(table.getPaginatedRowModel()).toBe(table.getPrePaginatedRowModel())
  table.setOptions((old: any) => ({ ...old, manualPagination: false }))
  expect(table.getRowModel().rows).toHaveLength(10)
  table.setOptions((old: any) => ({ ...old, manualPagination: true }))
  expect(table.getRowModel().rows).toHaveLength(45)
})
