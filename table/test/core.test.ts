import { callsOf, constructTable, expect, test, vi } from './table.ts'
import { columns, ids, numbered, people } from './helpers.ts'

test('rows and cells read as in TanStack', () => {
  const table = constructTable({ data: people, columns })
  const row = table.getRowModel().rows[1]
  expect([row.id, row.index, row.original === people[1]]).toEqual(['1', 1, true])
  expect(row.getValue('address_city')).toBe('Bergen')
  expect(row.getAllCells().map((cell: any) => [cell.id, cell.getValue()])).toEqual([
    ['1_name', 'åberg'], ['1_age', 25], ['1_address_city', 'Bergen'], ['1_initial', 'å'],
  ])
  expect(table.getRow('1')).toBe(row)
})
test('without pagination in the state every row is on the page', () => {
  expect(constructTable({ data: numbered(25), columns }).getRowModel().rows).toHaveLength(25)
  const paged = constructTable({ data: numbered(25), columns, initialState: { pagination: { pageIndex: 2, pageSize: 10 } } })
  expect(ids(paged)).toBe('20 21 22 23 24')
  expect([paged.getPageCount(), paged.getRowCount(), paged.getCanNextPage()]).toEqual([3, 25, false])
})
test('a controlled setting changes only when the owner passes the new value', () => {
  const onPaginationChange = vi.fn()
  const table = constructTable({ data: numbered(25), columns, state: { pagination: { pageIndex: 0, pageSize: 10 } }, onPaginationChange })
  table.setPageIndex(1)
  expect(table.store.state.pagination.pageIndex).toBe(0)
  const update = callsOf(onPaginationChange)[0]![0]
  expect(update({ pageIndex: 0, pageSize: 10 })).toEqual({ pageIndex: 1, pageSize: 10 })
  table.setOptions((old: any) => ({ ...old, state: { pagination: { pageIndex: 1, pageSize: 10 } } }))
  expect(ids(table)).toBe('10 11 12 13 14 15 16 17 18 19')
})
test('subscribers hear about a change until they unsubscribe', () => {
  const table = constructTable({ data: numbered(25), columns, initialState: { pagination: { pageIndex: 0, pageSize: 10 } } })
  const seen: Array<number> = []
  const { unsubscribe } = table.store.subscribe((state: any) => seen.push(state.pagination.pageIndex))
  table.nextPage()
  unsubscribe()
  table.nextPage()
  expect(seen).toEqual([1])
})
test('an accessor runs once per row until the data changes', () => {
  let runs = 0
  const table = constructTable({ data: numbered(3), columns: [{ id: 'x', accessorFn: (r: any) => { runs++; return r.age } }] })
  for (let i = 0; i < 2; i++) for (const row of table.getRowModel().rows) row.getValue('x')
  expect(runs).toBe(3)
  table.setOptions((old: any) => ({ ...old, data: numbered(2) }))
  for (const row of table.getRowModel().rows) row.getValue('x')
  expect(runs).toBe(5)
})
test('fewer rows than the current page starts at gives an empty page', () => {
  const table = constructTable({ data: numbered(25), columns, autoResetPageIndex: false, initialState: { pagination: { pageIndex: 2, pageSize: 10 } } })
  expect(ids(table)).toBe('20 21 22 23 24')
  table.setOptions((old: any) => ({ ...old, data: numbered(5) }))
  expect([ids(table), table.getPageCount(), table.getCanPreviousPage()]).toEqual(['', 1, true])
})
test('rows that were not read before new column definitions are read by the new accessor, also next to a custom filter', () => {
  const column = (accessorFn: any) => [{ id: 'x', accessorFn, filterFn, sortFn: 'basic' }], filterFn = () => true
  const table = constructTable({ data: numbered(4), columns: column((r: any) => `old ${r.age}`), initialState: { columnFilters: [{ id: 'x', value: 1 }] } })
  const { rows } = table.getRowModel(), read = () => rows.map((row: any) => row.getValue('x'))
  expect(rows[1].getValue('x')).toBe('old 1')
  table.setOptions((old: any) => ({ ...old, columns: column((r: any) => `new ${r.age}`) }))
  expect(read()).toEqual(['new 0', 'old 1', 'new 2', 'new 3'])
  table.setOptions((old: any) => ({ ...old, columns: [] }))
  expect(read()).toEqual(['new 0', 'old 1', 'new 2', 'new 3'])
})
