import { memoryBytes } from '../src/engine/instance.ts'
import { columns, numbered, people } from './helpers.ts'
import { constructTable, expect, test } from './table.ts'

test('getVisibleRows creates only the rows it returns', () => {
  const made: Array<string> = []
  const table = constructTable({ data: numbered(1000), columns, getRowId: (_: any, i: number) => { made.push(String(i)); return String(i) } })
  expect(table.getVisibleRows(500, 503).map((row: any) => row.index)).toEqual([500, 501, 502])
  expect(made).toEqual(['500', '501', '502'])
  expect(table.getVisibleRows(998, 2000)).toHaveLength(2)
  expect(table.getVisibleRows(500, 501)[0]).toBe(table.getRowModel().rows[500])
})
test('getVisibleRows takes any range', () => {
  const table = constructTable({ data: numbered(5), columns })
  const seen = [[-3, 2], [3, 3], [4, 1], [9, 12], [NaN, 2], [1.5, 3.5], [0, Infinity]].map(([from, to]) => table.getVisibleRows(from, to).map((row: any) => row.index))
  expect(seen).toEqual([[0, 1], [], [], [], [], [1, 2], [0, 1, 2, 3, 4]])
})
test('getVisibleRows counts from the first row of the table, whatever the page', () => {
  const table = constructTable({ data: numbered(25), columns, initialState: { pagination: { pageIndex: 2, pageSize: 10 } } })
  expect(table.getVisibleRows(3, 5).map((row: any) => row.index)).toEqual([3, 4])
  expect(table.getVisibleRows(20, 21)[0]).toBe(table.getRowModel().rows[0])
})
test('a page creates only its own rows', () => {
  const made: Array<number> = []
  const table = constructTable({ data: numbered(1000), columns, getRowId: (_: any, i: number) => { made.push(i); return String(i) }, initialState: { pagination: { pageIndex: 3, pageSize: 2 } } })
  expect([table.getRowModel().rows.length, table.getRowModel().flatRows.length, table.getPageCount(), table.getRowCount()]).toEqual([2, 2, 500, 1000])
  expect(made).toEqual([6, 7])
  expect(table.getRowModel().rows[0].getDisplayIndex()).toBe(6)
  expect(made).toEqual([6, 7])
})

test('a setting that comes in a later step is refused, not ignored', () => {
  expect(() => constructTable({ data: [], columns, initialState: { grouping: ['name'] } })).toThrow('grouping is not supported yet')
  expect(() => constructTable({ data: [], columns, getSubRows: (r: any) => r.children })).toThrow('getSubRows is not supported yet')
  expect(() => constructTable({ data: [], columns, state: { columnVisibility: { name: false } } })).toThrow('columnVisibility is not supported yet')
  expect(() => constructTable({ data: [], columns, enableRowSelection: true })).toThrow('enableRowSelection is not supported yet')
})
test('a setting of a later step may be empty, and its callback may be there', () => {
  const none = { grouping: [], rowSelection: {}, expanded: {}, columnOrder: undefined, rowPinning: { top: [], bottom: [] } }
  const table = constructTable({ data: people, columns, state: none, initialState: none, getSubRows: undefined, enableRowSelection: false, onGroupingChange: () => {}, manualGrouping: true, autoResetAll: false, autoResetPageIndex: false, autoResetSorting: false })
  expect(table.getRowModel().rows).toHaveLength(3)
})
test('the resting state of column resizing is empty, although it holds a false', () => {
  const columnResizing = { columnSizingStart: [], deltaOffset: null, deltaPercentage: null, isResizingColumn: false, startOffset: null, startSize: null }
  expect(constructTable({ data: people, columns, state: { columnResizing }, initialState: { columnResizing } }).getRowModel().rows).toHaveLength(3)
  expect(() => constructTable({ data: [], columns, state: { columnResizing: { ...columnResizing, isResizingColumn: 'name' } } })).toThrow('columnResizing is not supported yet')
})
test('features and atoms are refused, and the error says what to use', () => {
  expect(() => constructTable({ data: [], columns, features: {} })).toThrow(/every feature is always on.*sortFns, filterFns and aggregationFns/)
  expect(() => constructTable({ data: [], columns, atoms: {} })).toThrow(/state.*on…Change/)
  const table = constructTable({ data: people, columns, features: undefined, atoms: undefined })
  expect(() => table.setOptions((old: any) => ({ ...old, atoms: {} }))).toThrow(/atoms/)
})
test('mergeOptions is refused, and the error says how to merge without it', () => {
  const mergeOptions = (old: object, next: object) => ({ ...old, ...next })
  expect(() => constructTable({ data: [], columns, mergeOptions })).toThrow(/no mergeOptions option.*setOptions/)
  const table = constructTable({ data: people, columns, mergeOptions: undefined })
  expect(() => table.setOptions((old: any) => ({ ...old, mergeOptions }))).toThrow(/mergeOptions/)
  // What the error says to do works.
  table.setOptions((old: any) => mergeOptions(old, { data: numbered(2) }))
  expect(table.getRowModel().rows).toHaveLength(2)
})
test('a refused change leaves the table as it was', () => {
  const table = constructTable({ data: people, columns })
  expect(() => table.setOptions({ data: [], columns, state: { grouping: ['name'] } })).toThrow('grouping is not supported yet')
  expect(table.getRowModel().rows).toHaveLength(3)
})

test('no engine starts for a table that neither sorts nor searches', () => {
  constructTable({ data: numbered(100), columns }).getRowModel().rows[5]!.getValue('name')
  expect(memoryBytes()).toBe(0)
})
test('without pages every row is on one page, until a page setter turns them on', () => {
  const table = constructTable({ data: numbered(25), columns })
  expect([table.getPageCount(), table.getPageOptions(), table.getCanPreviousPage(), table.getCanNextPage(), table.getCanLastPage()]).toEqual([1, [0], false, false, false])
  expect(constructTable({ data: [], columns }).getPageCount()).toBe(0)
  table.setPageSize(20)
  expect([table.store.state.pagination, table.getRowModel().rows.length]).toEqual([{ pageIndex: 0, pageSize: 20 }, 20])
})
