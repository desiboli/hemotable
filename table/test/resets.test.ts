import { constructTable, expect, test } from './table.ts'
import { numbered, settle } from './helpers.ts'

const open = (options: object = {}) => {
  const table = constructTable({ data: numbered(30), columns: [{ accessorKey: 'name' }, { accessorKey: 'age' }], initialState: { pagination: { pageIndex: 2, pageSize: 10 } }, ...options })
  table.getRowModel()
  return table
}
const page = (table: any) => table.store.state.pagination.pageIndex
test('filtering, sorting and new data go back to the first page, after the current call', async () => {
  for (const change of [(t: any) => t.setColumnFilters([{ id: 'name', value: 'row' }]), (t: any) => t.setSorting([{ id: 'age', desc: true }]), (t: any) => t.setOptions((o: any) => ({ ...o, data: numbered(29) }))]) {
    const table = open()
    await settle()
    expect(page(table)).toBe(2)
    change(table)
    await settle()
    const before = page(table)
    table.getRowModel()
    const during = page(table)
    await settle()
    expect([before, during, page(table)]).toEqual([2, 2, 0])
  }
})
test('the page stays when resets are off, pages are manual, or only columns changed', async () => {
  for (const options of [{ autoResetPageIndex: false }, { autoResetAll: false }, { manualPagination: true, rowCount: 30 }]) {
    const table = open(options)
    table.setSorting([{ id: 'age', desc: true }])
    table.getRowModel()
    await settle()
    expect(page(table)).toBe(2)
  }
  const table = open()
  table.setOptions((o: any) => ({ ...o, columns: [{ accessorKey: 'name' }, { accessorKey: 'age' }] }))
  table.getRowModel()
  await settle()
  expect(page(table)).toBe(2)
})
