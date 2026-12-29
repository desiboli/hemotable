// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
// tests/unit/features/global-filtering/globalFilteringFeature.utils.test.ts
import { describe } from 'vitest'
import { constructTable, expect, library, test, vi } from '../table.ts'

const { filterFn_includesString, filterFns } = library
const data = [{ firstName: 'alice', age: 30, active: true }, { firstName: 'bob', age: 40, active: false }, { firstName: 'amy', age: 20, active: true }]
const columns = [
  { accessorKey: 'firstName', id: 'firstName' },
  { accessorKey: 'age', id: 'age' },
  { accessorKey: 'active', id: 'active' },
  // A display column, which has no accessor.
  { id: 'actions', header: 'Actions' },
]
const makeTable = (options?: object) => constructTable({ data, columns, ...options })
const names = (table: any) => table.getFilteredRowModel().rows.map((row: any) => row.original.firstName)

describe('column.getCanGlobalFilter', () => {
  const can = (id: string, options?: object) => makeTable(options).getColumn(id).getCanGlobalFilter()
  const optedIn = [{ accessorKey: 'active', id: 'active', enableGlobalFilter: true }]

  test('should return true for string and number columns by default', () => {
    expect(can('firstName')).toBe(true)
    expect(can('age')).toBe(true)
  })
  test('should return false for non-string, non-number values via the default predicate', () => { expect(can('active')).toBe(false) })
  test('should allow non-string, non-number values to explicitly opt in', () => { expect(can('active', { columns: optedIn })).toBe(true) })
  test('should return false for display columns without an accessor', () => { expect(can('actions')).toBe(false) })
  test('should return false when global filtering is disabled for the column', () => {
    expect(can('firstName', { columns: [{ accessorKey: 'firstName', id: 'firstName', enableGlobalFilter: false }] })).toBe(false)
  })
  test('should return false when global filtering is disabled table-wide', () => { expect(can('firstName', { enableGlobalFilter: false })).toBe(false) })
  test('should return false when all filtering is disabled', () => { expect(can('firstName', { enableFilters: false })).toBe(false) })
  test('should respect a custom getColumnCanGlobalFilter predicate', () => {
    const getColumnCanGlobalFilter = (column: any) => column.id === 'age'
    expect(can('firstName', { getColumnCanGlobalFilter })).toBe(false)
    expect(can('age', { getColumnCanGlobalFilter })).toBe(true)
  })
  test('should let a custom predicate reject an explicit column opt-in', () => {
    expect(can('active', { columns: optedIn, getColumnCanGlobalFilter: () => false })).toBe(false)
  })
})

describe('table.getGlobalAutoFilterFn', () => {
  test('should return the includesString filter fn', () => { expect(makeTable().getGlobalAutoFilterFn()).toBe(filterFn_includesString) })
})

describe('table.getGlobalFilterFn', () => {
  test('should resolve the default "auto" option to includesString', () => { expect(makeTable().getGlobalFilterFn()).toBe(filterFn_includesString) })
  test('should return a function-valued globalFilterFn directly', () => {
    const globalFilterFn = () => true
    expect(makeTable({ globalFilterFn }).getGlobalFilterFn()).toBe(globalFilterFn)
  })
  test('should look up registered filter fn names', () => { expect(makeTable({ globalFilterFn: 'equalsString' }).getGlobalFilterFn()).toBe(filterFns.equalsString) })
  test('should return undefined for unknown filter fn names', () => { expect(makeTable({ globalFilterFn: 'nope' }).getGlobalFilterFn()).toBeUndefined() })
})

describe('table.setGlobalFilter', () => {
  test('should route the updater through onGlobalFilterChange', () => {
    const onGlobalFilterChange = vi.fn()
    makeTable({ onGlobalFilterChange }).setGlobalFilter('search text')

    expect(onGlobalFilterChange).toHaveBeenCalledWith('search text')
  })
})

describe('table.resetGlobalFilter', () => {
  test('should reset to undefined when defaultState is true', () => {
    const onGlobalFilterChange = vi.fn()
    makeTable({ onGlobalFilterChange, initialState: { globalFilter: 'initial' } }).resetGlobalFilter(true)

    expect(onGlobalFilterChange).toHaveBeenCalledWith(undefined)
  })
  test('should reset to the initial global filter by default', () => {
    const onGlobalFilterChange = vi.fn()
    makeTable({ onGlobalFilterChange, initialState: { globalFilter: 'initial' }, state: { globalFilter: 'other' } }).resetGlobalFilter()

    expect(onGlobalFilterChange).toHaveBeenCalledWith('initial')
  })
})

describe('global filtering through the filtered row model', () => {
  test('should filter rows across globally filterable columns', () => { expect(names(makeTable({ initialState: { globalFilter: 'ali' } }))).toEqual(['alice']) })
  test('should update the filtered rows when the global filter changes', () => {
    const table = makeTable()
    expect(names(table)).toHaveLength(3)
    table.setGlobalFilter('a')
    expect(names(table)).toEqual(['alice', 'amy'])
    table.resetGlobalFilter()
    expect(names(table)).toHaveLength(3)
  })
  test('should match number columns as strings', () => { expect(names(makeTable({ initialState: { globalFilter: '40' } }))).toEqual(['bob']) })
})
