// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
// tests/implementation/core/autoReset.test.ts
import { describe } from 'vitest'
import { constructTable, expect, test, vi } from '../table.ts'
import { settle } from '../helpers.ts'

const columns = ['name', 'age', 'group'].map((key) => ({ accessorKey: key, id: key }))
const makeData = () => Array.from({ length: 6 }, (_, i) => ({ name: `person-${i}`, age: 20 + i, group: i % 2 === 0 ? 'even' : 'odd' }))
function makeTable({ initialPageIndex = 0, initialSorting = [], ...options }: Record<string, any> = {}) {
  return constructTable({ columns, data: makeData(), initialState: { pagination: { pageIndex: initialPageIndex, pageSize: 2 }, sorting: initialSorting }, ...options })
}
const pageOf = (table: any) => table.store.state.pagination.pageIndex
const evenOnly = [{ id: 'group', value: 'even' }]
/** Reads the rows, and lets the resets that this queues run. */
async function read(table: any) {
  table.getRowModel()
  await settle()
}

describe('autoResetPageIndex end-to-end wiring', () => {
  test('should reset pageIndex when data changes via setOptions', async () => {
    const table = makeTable()
    await read(table)
    table.setPageIndex(2)
    expect(pageOf(table)).toBe(2)

    table.setOptions((old: any) => ({ ...old, data: makeData() }))
    await read(table)

    expect(pageOf(table)).toBe(0)
  })

  test('should reset pageIndex when column filters change', async () => {
    const table = makeTable()
    await read(table)

    table.setPageIndex(2)
    table.setColumnFilters(evenOnly)
    await read(table)

    expect(pageOf(table)).toBe(0)
  })

  test('should reset pageIndex when sorting changes', async () => {
    const table = makeTable()
    await read(table)

    table.setPageIndex(2)
    table.setSorting([{ id: 'age', desc: true }])
    await read(table)

    expect(pageOf(table)).toBe(0)
  })

  test('should reset pageIndex to 0, not to initialState.pageIndex', async () => {
    const table = makeTable({ initialPageIndex: 1 })
    await read(table)

    table.setPageIndex(2)
    table.setColumnFilters(evenOnly)
    await read(table)

    expect(pageOf(table)).toBe(0)
  })

  test('should not reset pageIndex until a row model is actually pulled', async () => {
    const table = makeTable()
    await read(table)

    table.setPageIndex(2)
    table.setColumnFilters(evenOnly)
    await settle()
    expect(pageOf(table)).toBe(2)

    await read(table)
    expect(pageOf(table)).toBe(0)
  })

  test('should not reset pageIndex when only the column definitions reference changes', async () => {
    const table = makeTable()
    await read(table)

    table.setPageIndex(2)
    table.setOptions((old: any) => ({ ...old, columns: [...old.columns] }))
    await read(table)

    expect(pageOf(table)).toBe(2)
  })

  describe('option precedence', () => {
    async function pageAfterFilter(options: object) {
      const table = makeTable(options)
      await read(table)
      table.setPageIndex(2)
      table.setColumnFilters(evenOnly)
      await read(table)
      return pageOf(table)
    }

    test('should skip the reset when autoResetAll is false', async () => {
      expect(await pageAfterFilter({ autoResetAll: false })).toBe(2)
    })

    test('should force the reset when autoResetAll is true even with manualPagination', async () => {
      expect(await pageAfterFilter({ autoResetAll: true, manualPagination: true })).toBe(0)
    })

    test('should skip the reset when autoResetPageIndex is false', async () => {
      expect(await pageAfterFilter({ autoResetPageIndex: false })).toBe(2)
    })

    test('should opt back in with autoResetPageIndex true despite manualPagination', async () => {
      expect(await pageAfterFilter({ autoResetPageIndex: true, manualPagination: true })).toBe(0)
    })

    test('should skip the reset by default when manualPagination is true', async () => {
      expect(await pageAfterFilter({ manualPagination: true })).toBe(2)
    })
  })
})

describe('autoResetSorting end-to-end wiring', () => {
  const ageSorting = [{ id: 'age', desc: true }]
  const nameSorting = [{ id: 'name', desc: false }]
  const sortingOf = (table: any) => table.store.state.sorting

  /** The sorting after it was changed and then the data. */
  async function sortingAfterData(options: object, sorting = ageSorting) {
    const table = makeTable(options)
    await read(table)
    table.setSorting(sorting)
    table.setOptions((old: any) => ({ ...old, data: makeData() }))
    await read(table)
    return sortingOf(table)
  }

  test('should preserve sorting by default when data changes', async () => {
    expect(await sortingAfterData({})).toEqual(ageSorting)
  })

  test('should reset sorting when data changes and autoResetSorting is true', async () => {
    expect(await sortingAfterData({ autoResetSorting: true })).toEqual([])
  })

  test('should reset sorting to initialState.sorting', async () => {
    expect(await sortingAfterData({ autoResetSorting: true, initialSorting: ageSorting }, nameSorting)).toEqual(ageSorting)
  })

  test('should not reset sorting when the sorting state itself changes', async () => {
    const table = makeTable({ autoResetSorting: true })
    await read(table)

    table.setSorting(ageSorting)
    await read(table)

    expect(sortingOf(table)).toEqual(ageSorting)
  })

  test('should not reset sorting when filters change', async () => {
    const table = makeTable({ autoResetSorting: true })
    await read(table)

    table.setSorting(ageSorting)
    table.setColumnFilters(evenOnly)
    await read(table)

    expect(sortingOf(table)).toEqual(ageSorting)
  })

  test('should allow autoResetAll to enable the reset', async () => {
    expect(await sortingAfterData({ autoResetAll: true })).toEqual([])
  })

  test('should allow autoResetAll to disable an explicit sorting reset', async () => {
    expect(await sortingAfterData({ autoResetAll: false, autoResetSorting: true })).toEqual(ageSorting)
  })

  test('should honor an explicit reset with manual sorting', async () => {
    expect(await sortingAfterData({ autoResetSorting: true, manualSorting: true })).toEqual([])
  })
})

describe('first-run guard', () => {
  test('should not reset initialState.pageIndex on the first row model read', async () => {
    const table = makeTable({ initialPageIndex: 1 })
    expect(pageOf(table)).toBe(1)

    await read(table)

    expect(pageOf(table)).toBe(1)
  })

  test('should not push controlled-state resets to the consumer on mount', async () => {
    const onPaginationChange = vi.fn()
    const table = makeTable({ state: { pagination: { pageIndex: 2, pageSize: 2 } }, onPaginationChange })

    await read(table)

    expect(onPaginationChange).not.toHaveBeenCalled()
  })

  test('should still auto-reset on the first change after mount', async () => {
    const table = makeTable({ initialPageIndex: 1 })
    await read(table)

    table.setPageIndex(2)
    table.setColumnFilters(evenOnly)
    await read(table)

    expect(pageOf(table)).toBe(0)
  })
})
