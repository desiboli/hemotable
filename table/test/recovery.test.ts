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
