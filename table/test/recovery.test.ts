import { beforeEach, expect, test, vi } from 'vitest'
import { EngineTable } from '../src/engine/client.ts'
import { attempt, openTables, stop } from '../src/engine/instance.ts'
import { crash } from './crash.ts'
import { columns, ids, numbered, people, values } from './helpers.ts'
import { constructTable } from './table.ts'

beforeEach(stop)

test('an error in an accessor reaches the caller, and the table works once it is fixed', () => {
  let broken = true
  const table = constructTable({
    data: numbered(3), initialState: { sorting: [{ id: 'x', desc: true }] },
    columns: [{ id: 'x', sortFn: 'basic', accessorFn: (r: any) => { if (broken && r.age === 1) throw new Error('bad row'); return r.age } }],
  })
  expect(() => table.getRowModel()).toThrow('bad row')
  broken = false
  expect(ids(table)).toBe('2 1 0')
})
test('a table survives an engine crash between two reads', () => {
  const table = constructTable({ data: people, columns, initialState: { sorting: [{ id: 'age', desc: false }] } })
  expect(ids(table)).toBe('1 0 2')
  let crashed = false
  attempt('crash on purpose', () => { if (!crashed) { crashed = true; crash() } })
  table.setSorting([{ id: 'name', desc: false }])
  expect(ids(table)).toBe('2 0 1')
})
test('new column definitions repair a column whose accessor throws', () => {
  const x = (accessorFn: (row: any) => unknown) => [{ id: 'x', accessorFn }]
  const table = constructTable({ data: numbered(3), columns: x((row) => row.gone.age), initialState: { sorting: [{ id: 'x', desc: true }] } })
  expect(() => table.getRowModel()).toThrow()
  table.setOptions((old: any) => ({ ...old, columns: x((row) => row.age) }))
  expect(ids(table)).toBe('2 1 0')
  const other = constructTable({ data: numbered(3), columns: x((row) => row.gone.age), initialState: { sorting: [{ id: 'x', desc: true }] } })
  expect(() => other.getRowModel()).toThrow()
  other.setOptions((old: any) => ({ ...old, columns }))
  expect(ids(other)).toBe('0 1 2')
})
test('new column definitions repair a sort function that throws', () => {
  const sortedBy = (sortFn: (a: any, b: any) => number) => ({ columns: [{ accessorKey: 'age', sortFn }] })
  const table = constructTable({ data: numbered(3), ...sortedBy(() => { throw new Error('bad pair') }), initialState: { sorting: [{ id: 'age', desc: true }] } })
  expect(() => table.getRowModel()).toThrow('bad pair')
  table.setOptions((old: any) => ({ ...old, ...sortedBy((a, b) => a.index - b.index) }))
  expect(ids(table)).toBe('2 1 0')
})
test('any option that repairs a sort function that throws is enough', () => {
  const broken = () => { throw new Error('bad pair') }, byAge = (a: any, b: any) => a.getValue('age') - b.getValue('age')
  const plain = [{ accessorKey: 'age' }], custom = [{ accessorKey: 'age', sortFn: 'custom' }]
  for (const [options, repair, expected] of [
    [{ columns: custom, sortFns: { custom: broken } }, { sortFns: { custom: byAge } }, '2 1 0'],
    [{ columns: plain, defaultColumn: { sortFn: broken } }, { defaultColumn: { sortFn: byAge } }, '2 1 0'],
    [{ columns: custom, sortFns: { custom: broken } }, { enableSorting: false }, '0 1 2'],
  ] as const) {
    const table = constructTable({ data: numbered(3), ...options, initialState: { sorting: [{ id: 'age', desc: true }] } })
    expect(() => table.getRowModel()).toThrow('bad pair')
    expect(() => table.getRowModel()).toThrow('bad pair')
    table.setOptions((old: any) => ({ ...old, ...repair }))
    expect(ids(table)).toBe(expected)
  }
})
const change = (table: any, options: object) => table.setOptions((old: any) => ({ ...old, ...options }))
const oldestFirst = [{ id: 'age', desc: true }], repaired = { defaultColumn: { sortFn: (a: any, b: any) => a.getValue('age') - b.getValue('age') } }
const withBrokenDefaults = () => constructTable({
  data: numbered(3), columns: [{ accessorKey: 'age' }, { accessorKey: 'name', sortFn: 'text' }],
  defaultColumn: { sortFn: () => { throw new Error('bad pair') } }, initialState: { sorting: oldestFirst },
})
test.each<[string, (table: any) => void]>([
  ['at once', (table) => change(table, repaired)],
  ['together with new data', (table) => change(table, { data: numbered(3), ...repaired })],
  ['after new data', (table) => { change(table, { data: numbered(3) }); change(table, repaired) }],
  ['after a sort by another column', (table) => {
    table.setSorting([{ id: 'name', desc: false }])
    expect(ids(table)).toBe('0 1 2')
    table.setSorting(oldestFirst); change(table, repaired)
  }],
])('new defaults repair a sort function that throws, %s', (_, repair) => {
  const table = withBrokenDefaults()
  expect(() => table.getRowModel()).toThrow('bad pair')
  repair(table)
  expect(ids(table)).toBe('2 1 0')
})
test('new defaults that came before the error count after it', () => {
  const table = withBrokenDefaults()
  table.getAllColumns()
  change(table, repaired)
  expect(() => table.getRowModel()).toThrow('bad pair')
  expect(ids(table)).toBe('2 1 0')
})
test('new defaults repair a sort that an accessor stops while its function is chosen', () => {
  const table = constructTable({ data: numbered(3), columns: [{ id: 'x', accessorFn: (row: any) => row.gone.age }], initialState: { sorting: [{ id: 'x', desc: true }] } })
  expect(() => table.getRowModel()).toThrow(TypeError)
  change(table, { defaultColumn: { enableSorting: false } })
  expect(ids(table)).toBe('0 1 2')
})
test('new defaults repair a click that an accessor stops while the direction is chosen', () => {
  const table = constructTable({ data: numbered(3), columns: [{ id: 'x', accessorFn: (row: any) => row.gone.age }] })
  expect(() => table.getColumn('x').toggleSorting()).toThrow(TypeError)
  change(table, { defaultColumn: { sortDescFirst: false } })
  table.getColumn('x').toggleSorting()
  expect(table.store.state.sorting).toEqual([{ id: 'x', desc: false }])
})
test('new defaults make new columns only after an error, and only once', () => {
  const table = withBrokenDefaults(), withDefaults = () => { change(table, { defaultColumn: {} }); return table.getColumn('age') }
  const first = table.getColumn('age')
  expect(withDefaults()).toBe(first)
  expect(() => table.getRowModel()).toThrow('bad pair')
  table.setSorting([])
  const second = withDefaults()
  expect(second).not.toBe(first)
  expect(withDefaults()).toBe(second)
})
test('an accessor that comes from new defaults after an error runs once per row', () => {
  const table = constructTable({ data: numbered(3), columns: [{ accessorKey: 'age', sortFn: () => { throw new Error('bad pair') } }, { id: 'x' }], initialState: { sorting: oldestFirst } })
  expect(() => table.getRowModel()).toThrow('bad pair')
  // Asks for the values of a column that has none yet.
  table.getColumn('x').getAutoFilterFn()
  const accessorFn = vi.fn((row: any) => ({ age: row.age }))
  change(table, { defaultColumn: { accessorFn } })
  const [row] = table.getCoreRowModel().rows, first = row.getValue('x')
  expect([first, row.getValue('x') === first, row.getValue('x') === first]).toEqual([{ age: 0 }, true, true])
  expect(accessorFn).toHaveBeenCalledTimes(1)
})
test('an error in the second column leaves the first one right', () => {
  let broken = true
  const table = constructTable({
    data: people, initialState: { sorting: [{ id: 'age', desc: false }] },
    columns: [{ accessorKey: 'age' }, { accessorKey: 'name', sortFn: (a: any, b: any) => { if (broken) throw new Error('bad pair'); return a.index - b.index } }],
  })
  expect(ids(table)).toBe('1 0 2')
  const both = [{ id: 'age', desc: true }, { id: 'name', desc: true }]
  table.setSorting(both)
  expect(() => table.getRowModel()).toThrow('bad pair')
  table.setSorting([{ id: 'age', desc: false }])
  expect(ids(table)).toBe('1 0 2')
  broken = false
  table.setSorting(both)
  expect(ids(table)).toBe('2 0 1')
})
test('the next page comes in the same order after a crash, although the column is gone', () => {
  const table = constructTable({ data: numbered(4), columns, initialState: { sorting: [{ id: 'age', desc: true }], pagination: { pageIndex: 0, pageSize: 2 } } })
  expect(ids(table)).toBe('3 2')
  table.setOptions((old: any) => ({ ...old, columns: [] }))
  expect(crash).toThrow('crashed')
  table.nextPage()
  expect(ids(table)).toBe('1 0')
})
test('a crash caused by another table inside a sort function is repaired', () => {
  let crashed = false
  const byAge = (a: any, b: any) => {
    if (!crashed) { crashed = true; expect(crash).toThrow('crashed') }
    return a.getValue('age') - b.getValue('age')
  }
  const table = constructTable({ data: numbered(4), columns: [{ accessorKey: 'name' }, { accessorKey: 'age', sortFn: byAge }], initialState: { sorting: [{ id: 'name', desc: true }, { id: 'age', desc: true }] } })
  expect(ids(table)).toBe('3 2 1 0')
})
test('an engine that keeps crashing names the columns and directions, and no values', () => {
  const byAge = () => crash()
  const table = constructTable({ data: people, columns: [{ accessorKey: 'name' }, { accessorKey: 'age', sortFn: byAge }], initialState: { sorting: [{ id: 'name', desc: false }, { id: 'age', desc: true }] } })
  expect(() => table.getRowModel()).toThrow('The table engine failed twice on: sort by name ascending, age descending')
})

/** Sorts by `other` and reads the table once, in the middle of a read, and then puts the sorting back. */
const detour = (other: string) => {
  let done = false
  return (table: any) => {
    if (done) return
    done = true
    const { sorting } = table.store.state
    table.setSorting([{ id: other, desc: false }]); table.getRowModel()
    table.setSorting(sorting)
  }
}
const pairs = [{ v: 1, w: 2 }, { v: 2, w: 3 }, { v: 3, w: 4 }, { v: 4, w: 1 }]
test('a sort function may sort its own table by another column', () => {
  const visit = detour('w'), sortFn = (a: any, b: any) => { visit(table); return a.getValue('v') - b.getValue('v') }
  const table = constructTable({ data: pairs, columns: [{ accessorKey: 'v', sortFn }, { accessorKey: 'w' }], initialState: { sorting: [{ id: 'v', desc: true }] } })
  expect(ids(table)).toBe('3 2 1 0')
  table.setSorting([{ id: 'w', desc: false }])
  expect(ids(table)).toBe('3 0 1 2')
  table.setSorting([{ id: 'v', desc: false }])
  expect(ids(table)).toBe('0 1 2 3')
})
test('an accessor may sort its own table by another column', () => {
  const visit = detour('w'), text = (id: string) => ({ id, sortFn: 'text', accessorFn: (row: any) => { if (id === 'v') visit(table); return `t${row[id]}` } })
  const table = constructTable({ data: pairs, columns: [text('v'), text('w')], initialState: { sorting: [{ id: 'v', desc: true }] } })
  expect(ids(table)).toBe('3 2 1 0')
  table.setSorting([{ id: 'w', desc: false }])
  expect(ids(table)).toBe('3 0 1 2')
  table.setSorting([{ id: 'v', desc: false }])
  expect(ids(table)).toBe('0 1 2 3')
})
test('a sort function may sort its own table with another function for the same column', () => {
  let visited = false
  const v = (sortFn: unknown) => ({ accessorKey: 'v', sortFn }), up = (a: any, b: any) => a.index - b.index
  const w = { accessorKey: 'w', sortFn: (a: any, b: any) => {
    if (!visited) {
      visited = true
      const { options, store: { state: { sorting } } } = table
      table.setOptions((old: any) => ({ ...old, columns: [v((a: any, b: any) => b.index - a.index), w] }))
      table.setSorting([{ id: 'v', desc: false }]); table.getRowModel()
      table.setOptions((old: any) => ({ ...old, columns: options.columns })); table.setSorting(sorting)
    }
    return a.index - b.index
  } }
  const table = constructTable({ data: pairs, columns: [v(up), w], initialState: { sorting: [{ id: 'v', desc: false }, { id: 'w', desc: false }] } })
  expect(ids(table)).toBe('0 1 2 3')
  expect(ids(table)).toBe('0 1 2 3')
})
test('two sort functions that undo each other end in an error', () => {
  // Each has the other's column ranked in another way, every time.
  const both = (sortFns: Array<unknown>) => [{ accessorKey: 'v', sortFn: sortFns[0] }, { accessorKey: 'w', sortFn: sortFns[1] }]
  const undo = (id: string) => () => {
    const { options, store: { state: { sorting } } } = table
    table.setOptions((old: any) => ({ ...old, columns: both([() => 0, () => 0]) }))
    table.setSorting([{ id, desc: false }]); table.getRowModel()
    table.setOptions((old: any) => ({ ...old, columns: options.columns })); table.setSorting(sorting)
    return 0
  }
  const table = constructTable({ data: pairs, columns: both([undo('w'), undo('v')]), initialState: { sorting: [{ id: 'v', desc: false }, { id: 'w', desc: false }] } })
  expect(() => table.getRowModel()).toThrow('never ends')
})
test('what was read without a column is not used once the column is back', () => {
  for (const column of [{ sortFn: 'text' }, { sortFn: 'textCaseSensitive', sortUndefined: false }]) {
    const named = { columns: [{ accessorKey: 'name', ...column }] }, change = (options: object) => table.setOptions((old: any) => ({ ...old, ...options }))
    const table = constructTable({ data: numbered(4).reverse(), ...named, initialState: { sorting: [{ id: 'name', desc: false }], pagination: { pageIndex: 9, pageSize: 2 } } })
    expect(ids(table)).toBe('')
    change({ columns: [] }); table.firstPage(); table.getRowModel()
    change(named); table.setSorting([{ id: 'name', desc: true }]); table.getRowModel()
    table.setSorting([{ id: 'name', desc: false }])
    expect(ids(table)).toBe('3 2')
  }
})
test('a read starts again when a sort function sets new data', () => {
  const reads: Array<(table: any) => unknown> = [
    (table) => table.getRowModel().rows, (table) => table.getSortedRowModel().rows, (table) => table.getVisibleRows(0, 9),
    (table) => Object.values(table.getSortedRowModel().rowsById).reverse(), (table) => table.getRowModel().flatRows,
  ]
  for (const read of reads) for (const times of [1, 5]) {
    let sets = 0
    const sortFn = (a: any, b: any) => {
      if (sets < times) { sets++; table.setOptions((old: any) => ({ ...old, data: numbered(3 + sets) })) }
      return a.getValue('age') - b.getValue('age')
    }
    // Throws for a row that is not there.
    const getRowId = (row: any) => String(row.age)
    const table = constructTable({ data: numbered(3), getRowId, columns: [{ accessorKey: 'age', sortFn }], initialState: { sorting: [{ id: 'age', desc: true }], pagination: { pageIndex: 0, pageSize: 9 } } })
    const expected = numbered(3 + times).reverse()
    expect((read(table) as Array<any>).map((row) => row.original)).toEqual(expected)
    expect((read(table) as Array<any>).map((row) => row.original)).toEqual(expected)
  }
})
test('a row that new data replaced while it was looked up is nowhere', () => {
  let replaced = false
  const sortFn = (a: any, b: any) => { if (!replaced) { replaced = true; table.setOptions((old: any) => ({ ...old, data: numbered(4) })) } return a.index - b.index }
  const table = constructTable({ data: numbered(3), columns: [{ accessorKey: 'age', sortFn }], initialState: { sorting: [{ id: 'age', desc: true }] } })
  expect(table.getCoreRowModel().rows[0].getDisplayIndex()).toBe(-1)
  expect(table.getCoreRowModel().rows[0].getDisplayIndex()).toBe(3)
})
test('the automatic sort is chosen again for data that an accessor sets', () => {
  let replaced = false
  const accessorFn = (row: any) => { if (!replaced) { replaced = true; table.setOptions((old: any) => ({ ...old, data: ['a10', 'a9'].map((v) => ({ v })) })) } return row.v }
  const table = constructTable({ data: [{ v: 2 }, { v: 1 }], columns: [{ id: 'v', accessorFn }], initialState: { sorting: [{ id: 'v', desc: false }] } })
  expect(ids(table)).toBe('1 0')
})
test('a sort function that always sets new data ends in an error', () => {
  const sortFn = () => { table.setOptions((old: any) => ({ ...old, data: numbered(3) })); return 0 }
  const table = constructTable({ data: numbered(3), columns: [{ accessorKey: 'age', sortFn }], initialState: { sorting: [{ id: 'age', desc: true }] } })
  expect(() => table.getRowModel()).toThrow('new data')
  table.setSorting([])
  expect(ids(table)).toBe('0 1 2')
})
test('memory that a sort function releases is given back after the sort', () => {
  const sorted = (sortFn: (a: any, b: any) => number) => constructTable({ data: numbered(4), columns: [{ accessorKey: 'name' }, { accessorKey: 'age', sortFn }], initialState: { sorting: [{ id: 'age', desc: true }, { id: 'name', desc: false }], pagination: { pageIndex: 0, pageSize: 2 } } })
  const byAge = (a: any, b: any) => a.getValue('age') - b.getValue('age')
  const always: any = sorted((a, b) => { always._pipeline.release(); return byAge(a, b) })
  expect([ids(always), openTables()]).toEqual(['3 2', 0])
  always.nextPage()
  expect([ids(always), openTables()]).toEqual(['1 0', 0])

  let done = false
  const once: any = sorted((a, b) => {
    if (!done) { done = true; once._pipeline.release(); once.setOptions((old: any) => ({ ...old, data: numbered(6) })) }
    return byAge(a, b)
  })
  expect([ids(once), openTables()]).toEqual(['5 4', 0])
  // It released once, so the next read keeps what it copies.
  once.nextPage()
  expect([ids(once), openTables()]).toEqual(['3 2', 1])
  once._pipeline.release()

  let fails = true
  const broken: any = sorted((a, b) => { broken._pipeline.release(); if (fails) throw new Error('bad pair'); return byAge(a, b) })
  expect(() => broken.getRowModel()).toThrow('bad pair')
  expect(openTables()).toBe(0)
  fails = false
  expect(ids(broken)).toBe('3 2')
})
test('a read inside a sort function that releases memory leaves the outer sort alone', () => {
  const visit = detour('w'), sortFn = (a: any, b: any) => { visit(table); table._pipeline.release(); return a.getValue('v') - b.getValue('v') }
  const table: any = constructTable({ data: pairs, columns: [{ accessorKey: 'v', sortFn }, { accessorKey: 'w' }], initialState: { sorting: [{ id: 'v', desc: true }] } })
  expect([ids(table), openTables()]).toEqual(['3 2 1 0', 0])
})

const above = (row: any, id: string, value: number) => row.getValue(id) > value
/** Filters and sorts by `w` and reads the table once, in the middle of a read, and then puts the settings back. */
const filterDetour = () => {
  let done = false
  return (table: any) => {
    if (done) return
    done = true
    const { columnFilters, sorting } = table.store.state
    table.setColumnFilters([{ id: 'w', value: 2 }]); table.setSorting([{ id: 'w', desc: true }])
    expect(ids(table)).toBe('2 1')
    table.setColumnFilters(columnFilters); table.setSorting(sorting)
  }
}
/** Shows the pairs whose `v` is above 1, last one first. */
const filteredPairs = (v: object = {}, options: object = {}) => constructTable({
  data: pairs, columns: [{ accessorKey: 'v', filterFn: above, ...v }, { accessorKey: 'w', filterFn: above }],
  initialState: { columnFilters: [{ id: 'v', value: 1 }], sorting: [{ id: 'v', desc: true }] }, ...options,
})
/** All of the work that runs user code while the table is filtered. `run` gets the table. */
const inFilters: Array<[string, (run: (table: any) => void) => any]> = [
  ['a filter function', (run) => { const table = filteredPairs({ filterFn: (row: any, id: string, value: number) => { run(table); return above(row, id, value) } }); return table }],
  ['an accessor', (run) => { const table = filteredPairs({ id: 'v', accessorKey: undefined, accessorFn: (row: any) => { run(table); return row.v } }); return table }],
  ['the text of a value', (run) => {
    const table = filteredPairs({ id: 'v', accessorKey: undefined, accessorFn: (row: any) => ({ toString: () => { run(table); return row.v > 1 ? '1' : '' } }), filterFn: 'includesString', sortFn: (a: any, b: any) => a.index - b.index })
    return table
  }],
  ['a global filter function', (run) => {
    const table = filteredPairs({}, { globalFilterFn: (row: any, id: string, value: number) => { run(table); return id === 'v' && above(row, id, value) }, initialState: { globalFilter: 1, sorting: [{ id: 'v', desc: true }] } })
    return table
  }],
]
test.each(inFilters)('%s may filter and sort its own table', (_, make) => {
  const table = make(filterDetour())
  expect([ids(table), table.getRowCount()]).toEqual(['3 2 1', 3])
  table.setSorting([])
  expect(ids(table)).toBe('1 2 3')
  table.setColumnFilters([{ id: 'w', value: 2 }])
  expect(ids(table)).toBe('1 2')
})
test.each(inFilters)('%s may set new data once, and the read starts again', (_, make) => {
  const reads: Array<(table: any) => unknown> = [(table) => ids(table).split(' ').length, (table) => table.getRowCount(), (table) => table.getFilteredRowModel().rows.length, (table) => table.getVisibleRows(0, 9).length]
  for (const read of reads) {
    let done = false
    const table = make((table) => { if (!done) { done = true; change(table, { data: [...pairs, ...pairs] }) } })
    expect(read(table)).toBe(6)
    expect(read(table)).toBe(6)
  }
})
test.each(inFilters)('%s that always sets new data ends in an error, and the table works without it', (_, make) => {
  const table = make((table) => change(table, { data: pairs.slice() }))
  expect(() => table.getRowCount()).toThrow('new data')
  expect(() => table.getRowModel()).toThrow('new data')
  table.setGlobalFilter(undefined); change(table, { columns: [{ accessorKey: 'w' }] })
  expect(ids(table)).toBe('0 1 2 3')
})
test.each(inFilters)('%s that throws halfway spoils nothing', (_, make) => {
  let calls = 0, broken = true
  const table = make(() => { if (broken && ++calls > 2) throw new Error('bad row') })
  expect(() => table.getRowModel()).toThrow('bad row')
  expect(() => table.getRowCount()).toThrow('bad row')
  broken = false
  expect([ids(table), table.getRowCount()]).toEqual(['3 2 1', 3])
})
test.each(inFilters)('%s may crash the engine or have it release memory', (_, make) => {
  let crashed = false
  const table = make(() => { if (!crashed) { crashed = true; expect(crash).toThrow('crashed') } })
  expect([ids(table), table.getRowCount()]).toEqual(['3 2 1', 3])
  const releasing = make((table) => table._pipeline.release())
  releasing.getRowCount()
  expect(ids(releasing)).toBe('3 2 1')
})
test('any option that repairs a filter function that throws is enough', () => {
  const broken = () => { throw new Error('bad row') }, named = [{ accessorKey: 'v', filterFn: 'custom' }], filtered = { initialState: { columnFilters: [{ id: 'v', value: 1 }], globalFilter: '' } }
  for (const [options, repair, expected] of [
    [{ columns: [{ accessorKey: 'v', filterFn: broken }] }, { columns: [{ accessorKey: 'v', filterFn: above }] }, '1 2 3'],
    [{ columns: named, filterFns: { custom: broken } }, { filterFns: { custom: above } }, '1 2 3'],
    [{ columns: [{ accessorKey: 'v' }], defaultColumn: { filterFn: broken } }, { defaultColumn: { filterFn: above } }, '1 2 3'],
    [{ columns: named, filterFns: { custom: broken } }, { manualFiltering: true }, '0 1 2 3'],
    [{ columns: [{ accessorKey: 'v' }], globalFilterFn: broken, initialState: { globalFilter: 1 } }, { globalFilterFn: above }, '1 2 3'],
    [{ columns: [{ accessorKey: 'v' }], globalFilterFn: broken, initialState: { globalFilter: 1 } }, { enableGlobalFilter: false }, '0 1 2 3'],
  ] as Array<[any, any, string]>) {
    const table = constructTable({ data: pairs, ...filtered, ...options })
    expect(() => table.getRowModel()).toThrow('bad row')
    expect(() => table.getRowCount()).toThrow('bad row')
    change(table, repair)
    expect(ids(table)).toBe(expected)
  }
})
test('a filtered table survives a crash between two reads, whatever it needs next', () => {
  const crashNow = () => expect(crash).toThrow('crashed')
  const table = constructTable({
    data: numbered(30), columns: [{ accessorKey: 'name', sortFn: 'text' }, { accessorKey: 'age', filterFn: (row: any, id: string, value: number) => row.getValue(id) > value }],
    initialState: { columnFilters: [{ id: 'name', value: '1' }, { id: 'age', value: 9 }], sorting: [{ id: 'age', desc: true }], pagination: { pageIndex: 0, pageSize: 3 } },
  })
  expect(ids(table)).toBe('21 19 18')
  crashNow(); table.nextPage()
  expect(ids(table)).toBe('17 16 15')
  crashNow(); table.setSorting([{ id: 'name', desc: false }])
  expect(ids(table)).toBe('13 14 15')
  crashNow(); table.getColumn('name').setFilterValue('2')
  expect([ids(table), table.getRowCount()]).toEqual(['22 23 24', 11])
  crashNow(); table.setColumnFilters([{ id: 'age', value: 27 }]); table.firstPage()
  expect(ids(table)).toBe('28 29')
})
test('an engine that keeps crashing names what it searches and filters, and no values', () => {
  const table = constructTable({ data: values('secret'), columns: [{ accessorKey: 'v' }, { accessorKey: 'w', filterFn: () => true }], initialState: { columnFilters: [{ id: 'v', value: 'secret' }] } })
  const always = vi.spyOn(EngineTable.prototype, 'filter').mockImplementation(() => crash() as never)
  expect(() => table.getRowModel()).toThrow(/^The table engine failed twice on: filter by column v$/)
  always.mockRestore()
  const search = vi.spyOn(EngineTable.prototype, 'setText').mockImplementation(() => crash() as never)
  expect(() => table.getRowModel()).toThrow(/^The table engine failed twice on: search v$/)
  search.mockRestore()
  expect(ids(table)).toBe('0')
})
test('a value whose text sets longer data does not send the search past the end of its own', () => {
  let done = false
  const first = { toString: () => { if (!done) { done = true; change(table, { data: Array.from({ length: 9000 }, () => ({ v: 'new' })) }) } return 'old' } }
  const table = constructTable({ data: [{ v: first }, ...Array.from({ length: 4999 }, () => ({ v: 'old' }))], columns: [{ accessorKey: 'v', filterFn: 'includesString' }], initialState: { columnFilters: [{ id: 'v', value: 'n' }] } })
  expect(table.getRowCount()).toBe(9000)
})
const replacing = (initialState: object) => {
  let done = false
  const filterFn = () => { if (!done) { done = true; change(table, { data: values(5, 7, 6) }); table.setColumnFilters([]) } return true }
  const table = constructTable({ data: values(1, 2), columns: [{ accessorKey: 'v', filterFn }], initialState: { columnFilters: [{ id: 'v', value: 1 }], ...initialState } })
  return table
}
const downwards = { sorting: [{ id: 'v', desc: true }] }, twoRows = { pagination: { pageIndex: 0, pageSize: 2 } }
test.each([['sorted', downwards, '1 2 0'], ['a page', twoRows, '0 1'], ['a sorted page', { ...downwards, ...twoRows }, '1 2']])('new data and no filters, set by a filter function, leave no empty model behind: %s', (_, state, expected) => {
  const table = replacing(state)
  expect([ids(table), ids(table), table.getRowCount()]).toEqual([expected, expected, 3])
})
test('new data and no filters, set by a filter function, leave no wrong places behind', () => {
  const table = replacing(downwards), row = table.getRow('0')
  // The read that finds the place is the one that filters.
  const other = replacing(downwards), [first] = other.getCoreRowModel().rows
  expect([row.getDisplayIndex(), first.getDisplayIndex()]).toEqual([2, -1])
  expect(other.getCoreRowModel().rows.map((row: any) => row.getDisplayIndex())).toEqual([2, 0, 1])
})
test.each([false, true])('rows show what the last filters said, also if copying text again filtered the table in another way, and were read before that: %s', (isRead) => {
  let crashed = false, done = false
  const text = { toString: () => {
    if (crashed && !done) { done = true; table.setGlobalFilter('z'); table.getRowModel(); table.setGlobalFilter(undefined) }
    return 'text'
  } }
  const crashing = (row: any) => { if (isRead) expect(row.columnFilters.b).toBe(undefined); if (!crashed) { crashed = true; expect(crash).toThrow('crashed') } return true }
  const table = constructTable({ data: [{ a: text, b: 1 }], columns: [{ accessorKey: 'a', filterFn: 'includesString', enableGlobalFilter: true }, { accessorKey: 'b', filterFn: crashing }], initialState: { columnFilters: [{ id: 'a', value: 't' }, { id: 'b', value: 1 }] } })
  expect(ids(table)).toBe('0')
  expect([done, { ...table.getRow('0').columnFilters }]).toEqual([true, { a: true, b: true }])
})
test.each<[string, object, object]>([
  ['a filter', { filterFn: 'inNumberRange' }, { columnFilters: [{ id: 'a', value: [0, 9] }] }], ['a search', { filterFn: 'includesString' }, { globalFilter: '1' }],
  ['a sort by numbers', { sortFn: 'basic', sortUndefined: false }, { sorting: [{ id: 'a', desc: false }] }], ['a sort by text', { sortFn: 'text' }, { sorting: [{ id: 'a', desc: false }] }],
  ['a custom sort', { sortFn: (a: any, b: any) => (a.getValue('a') ?? 9) - (b.getValue('a') ?? 9) }, { sorting: [{ id: 'a', desc: false }] }],
])('an accessor that takes its own column away during %s ends that read, and spoils no later one', (_, column, initialState) => {
  let done = false
  const accessorFn = (row: any) => {
    if (row.v === 2 && !done) { done = true; change(table, { columns: [] }); table.getCoreRowModel().rows[3].getValue('a') }
    return row.v
  }
  const columns = [{ id: 'a', enableGlobalFilter: true, ...column, accessorFn }], table = constructTable({ data: values(1, 2, 3, 4), columns, initialState })
  table.getRowModel()
  expect(done).toBe(true)
  change(table, { columns }); table.setGlobalFilter(''); table.setColumnFilters([]); table.setSorting([{ id: 'a', desc: true }])
  expect(ids(table)).toBe('3 2 1 0')
  table.setGlobalFilter('3')
  expect(ids(table)).toBe('2')
})
test('a filter that ran while a column went away runs again with the next filters', () => {
  const a = (filterFn: unknown, accessorFn = (row: any) => row.a) => ({ id: 'a', filterFn, accessorFn, enableGlobalFilter: true }), b = { accessorKey: 'b', enableGlobalFilter: false }
  const own = [{ columnFilters: [{ id: 'a', value: '1' }], globalFilter: '' }, { columnFilters: [], globalFilter: '1' }]
  for (const settings of own) for (const [filterFn, isAccessor] of [['includesString', true], ['equalsString', true], [(row: any) => row.getValue('b') > 0, false], [(row: any) => row.getValue('a') === 1, true]] as Array<[unknown, boolean]>) {
    let done = false
    const lose = (row: any) => { if (row.index === 1 && !done) { done = true; change(table, { columns: isAccessor ? [b] : [columns[0]] }) } }
    const custom = typeof filterFn === 'function' && !isAccessor ? (row: any) => { lose(row); return (filterFn as any)(row) } : filterFn
    const columns = [isAccessor ? a(custom, (row) => { lose(row); return row.a }) : a(custom), b], state = () => structuredClone(settings)
    const table = constructTable({ data: [0, 1, 2].map((index) => ({ index, a: 1, b: 1 })), columns, globalFilterFn: custom, state: state() })
    table.getRowModel()
    expect(done).toBe(true)
    change(table, { columns, state: state() })
    expect(ids(table)).toBe('0 1 2')
  }
})
test.each<[string, any, boolean]>([
  ['a built-in function', 'basic', false], ['a custom function', (a: any, b: any) => (a.getValue('b') ?? 0) - (b.getValue('b') ?? 0), false],
  ['a built-in function', 'basic', true], ['a custom function', (a: any, b: any) => (a.getValue('b') ?? 0) - (b.getValue('b') ?? 0), true],
])('what %s made of a column that was gone is not good for a later sort', (_, sortFn, isRead) => {
  let done = false
  const sorting = [{ id: 'a', desc: false }, { id: 'b', desc: false }]
  const columns = [{ id: 'a', sortFn: 'basic', accessorFn: () => { if (!done) { done = true; change(table, { columns: [] }) } return 1 } }, { accessorKey: 'b', sortFn, sortUndefined: false }]
  const table = constructTable({ data: [{ b: 2 }, { b: 3 }, { b: 1 }], columns, initialState: { sorting } })
  if (isRead) table.getCoreRowModel().rows[1]!.getValue('b')
  expect(table.getRowModel().rows.length).toBe(3)
  expect(done).toBe(true)
  change(table, { columns }); table.setSorting([sorting[1]!])
  expect(ids(table)).toBe('2 0 1')
})
test('a filter function may go on after another filter of its own table threw an error', () => {
  let done = false
  const good = [{ id: 'v', value: 'good' }], seen: Array<object> = [], flags = (index: number) => ({ ...table.getCoreRowModel().rows[index].columnFilters })
  const filterFn = (row: any, _: string, value: string) => {
    if (value === 'bad') throw new Error('bad row')
    if (row.index === 1 && !done) {
      done = true
      table.setColumnFilters([{ id: 'v', value: 'bad' }])
      expect(() => table.getRowModel()).toThrow('bad row')
      table.setColumnFilters(good)
    } else if (row.index === 2) seen.push(flags(1), flags(2), flags(3))
    return row.index !== 1
  }
  const table = constructTable({ data: values(1, 2, 3, 4), columns: [{ accessorKey: 'v', filterFn }], initialState: { columnFilters: good } })
  expect(ids(table)).toBe('0 2 3')
  expect([seen.slice(0, 3), [0, 1, 2, 3].map(flags)]).toEqual([[{ v: false }, {}, {}], [{ v: true }, { v: false }, { v: true }, { v: true }]])
})
test('a filter function that filters its own table in another way and then throws an error leaves nothing on the rows', () => {
  const filterFn = (_row: any, _id: string, value: string, addMeta: (meta: string) => void) => {
    if (value === 'new') { addMeta('new'); return true }
    table.setColumnFilters([{ id: 'v', value: 'new' }])
    expect(ids(table)).toBe('0 1')
    addMeta('old')
    throw new Error('bad row')
  }
  const table = constructTable({ data: values(1, 2), columns: [{ accessorKey: 'v', filterFn }], initialState: { columnFilters: [{ id: 'v', value: 'old' }] } })
  expect(() => table.getRowModel()).toThrow('bad row')
  expect(table.getRowModel().rows.map((row: any) => row.columnFiltersMeta.v)).toEqual(['new', 'new'])
})
test('flags that a value kept from being read are there once it can be read', () => {
  let broken = false
  const a = { toString: () => { if (broken) throw new Error('bad text'); return 'text' } }
  const table = constructTable({ data: [{ a, b: 1 }], columns: [{ accessorKey: 'a', filterFn: 'includesString' }, { accessorKey: 'b', filterFn: 'inNumberRange' }], initialState: { columnFilters: [{ id: 'b', value: [0, 2] }, { id: 'a', value: 't' }] } })
  const [row] = table.getRowModel().rows
  broken = true
  expect(() => row.columnFilters).toThrow('bad text')
  broken = false
  expect({ ...row.columnFilters }).toEqual({ a: true, b: true })
})
test('rows show their flags again when the settings from before a filter that throws come back', () => {
  const filterFn = (row: any, id: string, value: number) => { if (value > 2) throw new Error('bad row'); return row.getValue(id) > value }
  const good = { columnFilters: [{ id: 'v', value: 2 }] }, table = constructTable({ data: values(1, 2, 3), columns: [{ accessorKey: 'v', filterFn }], state: good })
  const flags = () => table.getCoreRowModel().rows.map((row: any) => ({ ...row.columnFilters }))
  expect([ids(table), flags()]).toEqual(['2', [{ v: false }, { v: false }, { v: true }]])
  change(table, { state: { columnFilters: [{ id: 'v', value: 9 }] } })
  expect(() => table.getRowModel()).toThrow('bad row')
  change(table, { state: good })
  expect([ids(table), flags()]).toEqual(['2', [{ v: false }, { v: false }, { v: true }]])
})
