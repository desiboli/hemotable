import { beforeEach, expect, test } from 'vitest'
import { attempt, stop } from '../src/engine/instance.ts'
import { crash } from './crash.ts'
import { columns, ids, numbered, people } from './helpers.ts'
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
test('new defaults make new columns only once after an error', () => {
  const table = constructTable({ data: numbered(3), columns: [{ accessorKey: 'age', sortFn: () => { throw new Error('bad pair') } }], initialState: { sorting: [{ id: 'age', desc: true }] } })
  const again = () => { const old = table.getColumn('age'); table.setOptions((options: any) => ({ ...options, defaultColumn: {} })); return table.getColumn('age') !== old }
  expect(again()).toBe(false)
  expect(() => table.getRowModel()).toThrow('bad pair')
  table.setSorting([])
  expect([ids(table), again(), again()]).toEqual(['0 1 2', true, false])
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
