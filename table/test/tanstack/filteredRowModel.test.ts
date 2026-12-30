// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
// tests/implementation/features/column-filtering/createFilteredRowModel.test.ts
import { describe } from 'vitest'
import { constructTable, expect, test } from '../table.ts'

const columns: Array<any> = [{ accessorKey: 'name', id: 'name' }]
const data: Array<any> = [{ name: 'keep' }, { name: 'drop' }]
const makeTable = (options?: object) => constructTable({ data, columns, ...options })
const keep = [{ id: 'name', value: 'keep' }]
const names = (table: any) => table.getFilteredRowModel().rows.map((row: any) => row.original.name)
/** Every row after filtering, also those that did not pass. */
const allRows = (table: any): Array<any> => {
  table.getFilteredRowModel()
  return table.getPreFilteredRowModel().flatRows
}

describe('getFilteredRowModel', () => {
  test('should assign display indexes in filtered row order', () => {
    const table = makeTable({ data: [{ name: 'keep' }, { name: 'drop' }, { name: 'keep' }], initialState: { columnFilters: keep } })
    const { rows } = table.getRowModel(), filteredOutRow = table.getCoreRowModel().rows[1]

    expect(rows.map((row: any) => row.index)).toEqual([0, 2])
    expect(rows.map((row: any) => row.getDisplayIndex())).toEqual([0, 1])
    expect(filteredOutRow.getDisplayIndex()).toBe(-1)

    table.setColumnFilters([])
    expect(table.getRowModel().rows.map((row: any) => row.getDisplayIndex())).toEqual([0, 1, 2])
    expect(filteredOutRow.getDisplayIndex()).toBe(1)
  })

  describe('column filter and global filter together', () => {
    test('should require rows to pass both filters (AND semantics) in one pass', () => {
      const table = makeTable({
        columns: [...columns, { accessorKey: 'tag', id: 'tag' }],
        data: [{ name: 'keep', tag: 'x1' }, { name: 'keep', tag: 'y' }, { name: 'drop', tag: 'x2' }, { name: 'drop', tag: 'y' }],
        initialState: { columnFilters: keep, globalFilter: 'x' },
      })
      const { rows, flatRows } = table.getFilteredRowModel()

      expect(rows.map((row: any) => row.original.tag)).toEqual(['x1'])
      expect(flatRows).toHaveLength(1)
      expect(allRows(table).map((row) => row.columnFilters.name)).toEqual([true, true, false, false])
      expect(allRows(table).map((row) => row.columnFilters.__global__)).toEqual([true, false, true, false])
    })
  })

  describe('columnFilters state edge cases', () => {
    test('should skip an unknown column id in columnFilters state', () => {
      expect(names(makeTable({ initialState: { columnFilters: [{ id: 'doesNotExist', value: 'z' }] } }))).toEqual(['keep', 'drop'])
    })

    test('should still filter a column with enableColumnFilter false when state contains an entry', () => {
      const table = makeTable({ columns: [{ ...columns[0], enableColumnFilter: false }], initialState: { columnFilters: keep } })

      expect(table.getColumn('name').getCanFilter()).toBe(false)
      expect(names(table)).toEqual(['keep'])
    })
  })

  describe('columnFiltersMeta', () => {
    const inspect = (row: any, columnId: string, filterValue: any, addMeta: any) => {
      addMeta({ inspected: row.getValue(columnId) })
      return row.getValue(columnId).includes(filterValue)
    }

    test('should populate row.columnFiltersMeta via the addMeta callback of a column filterFn', () => {
      const table = makeTable({ columns: [{ ...columns[0], filterFn: inspect }], initialState: { columnFilters: keep } })

      // Rows that do not pass have it too.
      expect(allRows(table).map((row) => row.columnFiltersMeta.name)).toEqual([{ inspected: 'keep' }, { inspected: 'drop' }])
    })

    test('should populate row.columnFiltersMeta via the addMeta callback of a custom global filter', () => {
      const table = makeTable({ globalFilterFn: inspect, initialState: { globalFilter: 'keep' } })

      // Under the column that it looked at.
      expect(allRows(table).map((row) => row.columnFiltersMeta.name)).toEqual([{ inspected: 'keep' }, { inspected: 'drop' }])
    })
  })

  describe('row.columnFilters flags', () => {
    test('should tag flat rows with per-column pass/fail and the __global__ flag', () => {
      const rows = allRows(makeTable({ initialState: { columnFilters: keep, globalFilter: 'drop' } }))

      expect(rows[0].columnFilters).toEqual({ name: true, __global__: false })
      expect(rows[1].columnFilters).toEqual({ name: false, __global__: true })
    })

    test('should reset columnFilters and columnFiltersMeta on rows after all filters are removed', () => {
      const table = makeTable({ initialState: { columnFilters: keep, globalFilter: 'keep' } }), rows = allRows(table)
      expect(rows[0].columnFilters).not.toEqual({})

      table.setColumnFilters([])
      table.setGlobalFilter(undefined)
      table.getFilteredRowModel()

      for (const row of rows) {
        expect(row.columnFilters).toEqual({})
        expect(row.columnFiltersMeta).toEqual({})
      }
    })
  })

  describe('global filtering edge cases', () => {
    test('should filter a column when its first row value is undefined', () => {
      expect(names(makeTable({ data: [{ name: undefined }, { name: 'hello' }, { name: 'world' }], initialState: { globalFilter: 'hello' } }))).toEqual(['hello'])
    })

    test('should globally filter an object-valued column that explicitly opts in', () => {
      const table = makeTable({
        columns: [{ ...columns[0], enableGlobalFilter: true }],
        data: [{ name: { label: 'keep' } }, { name: { label: 'drop' } }],
        globalFilterFn: (row: any, _columnId: string, filterValue: any) => row.original.name.label.includes(String(filterValue)),
        initialState: { globalFilter: 'keep' },
      })

      expect(names(table)).toEqual([{ label: 'keep' }])
    })

    test('should pass rows through when no columns are globally filterable', () => {
      const table = makeTable({ columns: [{ ...columns[0], enableGlobalFilter: false }], initialState: { globalFilter: 'keep' } })

      expect(names(table)).toEqual(['keep', 'drop'])
      expect(allRows(table)[0].columnFilters).toEqual({})
    })

    test('should match mixed-case global filter values via includesString value resolution', () => {
      expect(names(makeTable({ data: [{ name: 'Keep Me' }, { name: 'drop' }], initialState: { globalFilter: 'kEeP' } }))).toEqual(['Keep Me'])
    })

    test('should apply a numeric zero global filter value', () => {
      expect(names(makeTable({ data: [{ name: 'status 0' }, { name: 'status 1' }], initialState: { globalFilter: 0 } }))).toEqual(['status 0'])
    })
  })

  test('should auto-filter a nullable string column when the first value is null', () => {
    const table = makeTable({ data: [{ name: null }, { name: 'hello' }, { name: 'welcome' }], initialState: { columnFilters: [{ id: 'name', value: 'ell' }] } })
    expect(names(table)).toEqual(['hello'])
  })

  describe('unresolvable global filter fn', () => {
    test('should apply no global filtering when the globalFilterFn name is not registered', () => {
      expect(names(makeTable({ globalFilterFn: 'doesNotExist', initialState: { globalFilter: 'keep' } }))).toEqual(['keep', 'drop'])
    })
  })

  describe('no active filters', () => {
    test('should return the pre-filtered row model identity when no filters are active', () => {
      const table = makeTable()
      expect(table.getFilteredRowModel()).toBe(table.getPreFilteredRowModel())
    })
  })
})
