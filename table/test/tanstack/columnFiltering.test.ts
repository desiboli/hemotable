// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
// tests/unit/features/column-filtering/columnFilteringFeature.utils.test.ts
import { describe } from 'vitest'
import { callsOf, constructTable, expect, library, test, vi } from '../table.ts'

const { filterFn_arrIncludes, filterFn_equals, filterFn_includesString, filterFns } = library
const updaterResult = (onChange: any, input: any) => callsOf(onChange)[0]?.[0](input)

const people = [{ firstName: 'alice', lastName: 'xi', age: 30 }, { firstName: 'bob', lastName: 'young', age: 40 }]
const personColumns = [
  { accessorKey: 'firstName', id: 'firstName' },
  { accessorKey: 'lastName', id: 'lastName' },
  { accessorKey: 'age', id: 'age' },
  // A display column, which has no accessor.
  { id: 'actions', header: 'Actions' },
]
const makeTable = (options?: object) => constructTable({ data: people, columns: personColumns, ...options })
/** The first name with these additions to its column. */
const firstName = (def: object, options?: object) => makeTable({ columns: [{ accessorKey: 'firstName', id: 'firstName', ...def }], ...options }).getColumn('firstName')

describe('column.getAutoFilterFn', () => {
  const autoOf = (value: unknown, ...more: Array<unknown>) =>
    constructTable({ data: [value, ...more].map((v) => ({ v })), columns: [{ accessorKey: 'v' }] }).getColumn('v').getAutoFilterFn()

  test('selects arrIncludes for array values', () => { expect(autoOf(['a', 'b'])).toBe(filterFn_arrIncludes) })
  test('selects equals for non-array object values', () => { expect(autoOf({ active: true })).toBe(filterFn_equals) })
  test('infers the filter from the first non-null column value', () => { expect(autoOf(null, 'hello')).toBe(filterFn_includesString) })
})

describe('the default of state.columnFilters', () => {
  test('should return an empty array and a new instance each time', () => {
    const [one, other] = [makeTable(), makeTable()].map((table) => table.store.state.columnFilters)
    expect(one).toEqual([])
    expect(one).not.toBe(other)
  })
})

describe('column.getFilterFn', () => {
  test('should return a function-valued filterFn directly', () => {
    const filterFn = () => true
    expect(firstName({ filterFn }).getFilterFn()).toBe(filterFn)
  })
  test('should delegate to the auto filter fn for "auto"', () => { expect(firstName({ filterFn: 'auto' }).getFilterFn()).toBe(filterFns.includesString) })
  test('should look up registered filter fn names', () => { expect(firstName({ filterFn: 'equals' }).getFilterFn()).toBe(filterFns.equals) })
  test('should return undefined for unknown filter fn names', () => { expect(firstName({ filterFn: 'nope' }).getFilterFn()).toBeUndefined() })
})

describe('column.getCanFilter', () => {
  test('should return true for accessor columns by default', () => { expect(makeTable().getColumn('firstName').getCanFilter()).toBe(true) })
  test('should return false for display columns without an accessor', () => { expect(makeTable().getColumn('actions').getCanFilter()).toBe(false) })
  test('should return false when filtering is disabled for the column', () => { expect(firstName({ enableColumnFilter: false }).getCanFilter()).toBe(false) })
  test('should return false when column filters are disabled table-wide', () => { expect(firstName({}, { enableColumnFilters: false }).getCanFilter()).toBe(false) })
  test('should return false when all filtering is disabled', () => { expect(firstName({}, { enableFilters: false }).getCanFilter()).toBe(false) })
})

describe('column filter state readers', () => {
  test('should read filter presence, value, and index from the state', () => {
    const table = makeTable({ initialState: { columnFilters: [{ id: 'lastName', value: 'y' }, { id: 'firstName', value: 'ali' }] } })

    expect(table.getColumn('firstName').getIsFiltered()).toBe(true)
    expect(table.getColumn('age').getIsFiltered()).toBe(false)
    expect(table.getColumn('firstName').getFilterValue()).toBe('ali')
    expect(table.getColumn('age').getFilterValue()).toBeUndefined()
    expect(['lastName', 'firstName', 'age'].map((id) => table.getColumn(id).getFilterIndex())).toEqual([0, 1, -1])
  })
})

describe('column.setFilterValue', () => {
  test('should add a filter entry for an unfiltered column', () => {
    const onColumnFiltersChange = vi.fn()
    firstName({}, { onColumnFiltersChange }).setFilterValue('ali')

    expect(updaterResult(onColumnFiltersChange, [])).toEqual([{ id: 'firstName', value: 'ali' }])
  })

  test('should update an existing entry in place', () => {
    const onColumnFiltersChange = vi.fn()
    makeTable({ onColumnFiltersChange }).getColumn('firstName').setFilterValue('z')

    expect(updaterResult(onColumnFiltersChange, [{ id: 'firstName', value: 'a' }, { id: 'lastName', value: 'b' }]))
      .toEqual([{ id: 'firstName', value: 'z' }, { id: 'lastName', value: 'b' }])
  })

  test('should resolve functional updaters against the previous filter value', () => {
    const onColumnFiltersChange = vi.fn()
    firstName({}, { onColumnFiltersChange }).setFilterValue((old: string | undefined) => `${old}-updated`)

    expect(updaterResult(onColumnFiltersChange, [{ id: 'firstName', value: 'a' }])).toEqual([{ id: 'firstName', value: 'a-updated' }])
  })

  test('should remove the filter when the new value should auto-remove', () => {
    const onColumnFiltersChange = vi.fn(), columnFilters = [{ id: 'firstName', value: 'a' }, { id: 'lastName', value: 'b' }]
    makeTable({ onColumnFiltersChange, state: { columnFilters } }).getColumn('firstName').setFilterValue('')

    expect(updaterResult(onColumnFiltersChange, columnFilters)).toEqual([{ id: 'lastName', value: 'b' }])
  })

  test('should keep an empty-string filter when a custom autoRemove allows it', () => {
    const onColumnFiltersChange = vi.fn()
    const filterFn = Object.assign((row: any, id: string, value: any) => row.getValue(id) === value, { autoRemove: (value: any) => value === undefined })
    firstName({ filterFn }, { onColumnFiltersChange }).setFilterValue('')

    expect(updaterResult(onColumnFiltersChange, [])).toEqual([{ id: 'firstName', value: '' }])
  })
})

describe('table.setColumnFilters', () => {
  test('should drop filters that should auto-remove for known columns', () => {
    const onColumnFiltersChange = vi.fn()
    makeTable({ onColumnFiltersChange }).setColumnFilters([{ id: 'firstName', value: '' }, { id: 'lastName', value: 'b' }])

    expect(updaterResult(onColumnFiltersChange, [])).toEqual([{ id: 'lastName', value: 'b' }])
  })

  test('should keep filters for unknown column ids', () => {
    const onColumnFiltersChange = vi.fn()
    makeTable({ onColumnFiltersChange }).setColumnFilters([{ id: 'not-a-column', value: 'x' }])

    expect(updaterResult(onColumnFiltersChange, [])).toEqual([{ id: 'not-a-column', value: 'x' }])
  })
})

describe('table.resetColumnFilters', () => {
  const initialState = { columnFilters: [{ id: 'firstName', value: 'a' }] }

  test('should reset to an empty array when defaultState is true', () => {
    const onColumnFiltersChange = vi.fn()
    makeTable({ onColumnFiltersChange, initialState }).resetColumnFilters(true)

    expect(updaterResult(onColumnFiltersChange, [])).toEqual([])
  })

  test('should reset to the initial filters by default', () => {
    const onColumnFiltersChange = vi.fn()
    makeTable({ onColumnFiltersChange, initialState, state: { columnFilters: [] } }).resetColumnFilters()

    expect(updaterResult(onColumnFiltersChange, [])).toEqual([{ id: 'firstName', value: 'a' }])
  })
})

// TanStack tests its `shouldAutoRemoveFilter` directly. We see it through the filters that it leaves.
describe('which values remove a filter', () => {
  const removes = (filterFn: unknown, value: unknown): boolean => {
    const table = makeTable({ columns: [{ accessorKey: 'firstName', id: 'firstName', filterFn }] })
    table.setColumnFilters([{ id: 'firstName', value }])
    return !table.store.state.columnFilters.length
  }
  const custom = (autoRemove: (value: any) => boolean) => Object.assign(() => true, { autoRemove })

  test('should remove undefined and empty-string values', () => {
    for (const value of [undefined, '']) expect(removes('nope', value)).toBe(true)
  })
  test('should keep falsy-but-meaningful values', () => {
    for (const value of [0, false, null]) expect(removes('nope', value)).toBe(false)
  })
  test("should consult the filter fn's autoRemove hook", () => {
    expect(removes(filterFn_arrIncludes, [])).toBe(true)
    expect(removes(filterFn_arrIncludes, ['a'])).toBe(false)
  })
  test('should treat a provided autoRemove as authoritative for defined values', () => {
    const filterFn = custom((value) => value === null)
    // It keeps empty text, so filtering for that is possible.
    expect(removes(filterFn, '')).toBe(false)
    expect(removes(filterFn, null)).toBe(true)
    expect(removes(filterFn, 'x')).toBe(false)
  })
  test('should always remove undefined even when autoRemove would keep it', () => { expect(removes(custom(() => false), undefined)).toBe(true) })
})
