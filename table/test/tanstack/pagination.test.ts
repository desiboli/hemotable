// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
// tests/unit/features/row-pagination/rowPaginationFeature.utils.test.ts
import { describe } from 'vitest'
import { callsOf, constructTable, expect, test, vi } from '../table.ts'
import { makeColumns, makePeople } from './people.ts'

const firstPage = () => ({ pageIndex: 0, pageSize: 10 })
// 25 rows at a page size of 10 -> 3 pages. TanStack turns pages on by registering the feature, we by having the setting.
const makeTable = (rowCount = 25, options?: object) => {
  const data = makePeople(rowCount)
  return constructTable({ data, columns: makeColumns(data), initialState: { pagination: firstPage() }, ...options })
}
const updaterResult = (onChange: any, input: any) => callsOf(onChange)[0]![0](input)

describe('default pagination state', () => {
  test('should return the first page with a page size of 10', () => {
    const table = makeTable(25, { initialState: { pagination: { pageIndex: 2, pageSize: 5 } } })
    table.resetPagination(true)
    expect(table.store.state.pagination).toEqual({ pageIndex: 0, pageSize: 10 })
  })

  test('should return a new object instance each time', () => {
    const onPaginationChange = vi.fn()
    const table = makeTable(25, { onPaginationChange })
    table.resetPagination(true)
    table.resetPagination(true)
    const [first, second] = callsOf(onPaginationChange).map(([updater]) => updater({ pageIndex: 2, pageSize: 5 }))
    expect(first).toEqual(second)
    expect(first).not.toBe(second)
  })
})

describe('table.setPagination', () => {
  test('should route the updater through onPaginationChange', () => {
    const onPaginationChange = vi.fn()
    makeTable(25, { onPaginationChange }).setPagination({ pageIndex: 2, pageSize: 5 })

    expect(onPaginationChange).toHaveBeenCalledTimes(1)
    expect(updaterResult(onPaginationChange, firstPage())).toEqual({ pageIndex: 2, pageSize: 5 })
  })

  test('should resolve functional updaters against the previous state', () => {
    const onPaginationChange = vi.fn()
    makeTable(25, { onPaginationChange }).setPagination((old: any) => ({ ...old, pageIndex: old.pageIndex + 1 }))

    expect(updaterResult(onPaginationChange, { pageIndex: 1, pageSize: 10 })).toEqual({ pageIndex: 2, pageSize: 10 })
  })
})

describe('table.resetPagination', () => {
  test('should reset to the feature default when defaultState is true', () => {
    const onPaginationChange = vi.fn()
    makeTable(25, { onPaginationChange, initialState: { pagination: { pageIndex: 2, pageSize: 5 } } }).resetPagination(true)

    expect(updaterResult(onPaginationChange, { pageIndex: 2, pageSize: 5 })).toEqual(firstPage())
  })

  test('should reset to the initial state by default', () => {
    const onPaginationChange = vi.fn()
    makeTable(25, {
      onPaginationChange,
      initialState: { pagination: { pageIndex: 2, pageSize: 5 } },
      state: { pagination: firstPage() },
    }).resetPagination()

    expect(updaterResult(onPaginationChange, firstPage())).toEqual({ pageIndex: 2, pageSize: 5 })
  })
})

describe('table.setPageIndex', () => {
  test('should update the page index', () => {
    const onPaginationChange = vi.fn()
    makeTable(25, { onPaginationChange }).setPageIndex(2)

    expect(updaterResult(onPaginationChange, firstPage())).toEqual({ pageIndex: 2, pageSize: 10 })
  })

  test('should clamp negative page indexes to 0', () => {
    const onPaginationChange = vi.fn()
    makeTable(25, { onPaginationChange, initialState: { pagination: { pageIndex: 2, pageSize: 10 } } }).setPageIndex(-5)

    expect(updaterResult(onPaginationChange, { pageIndex: 2, pageSize: 10 })).toEqual({ pageIndex: 0, pageSize: 10 })
  })

  test('should clamp to pageCount - 1 when a manual pageCount is known', () => {
    const onPaginationChange = vi.fn()
    makeTable(25, { onPaginationChange, manualPagination: true, pageCount: 3 }).setPageIndex(99)

    expect(updaterResult(onPaginationChange, firstPage())).toEqual({ pageIndex: 2, pageSize: 10 })
  })

  test('should not clamp when pageCount is -1 (unknown)', () => {
    const onPaginationChange = vi.fn()
    makeTable(25, { onPaginationChange, manualPagination: true, pageCount: -1 }).setPageIndex(99)

    expect(updaterResult(onPaginationChange, firstPage())).toEqual({ pageIndex: 99, pageSize: 10 })
  })

  test('keeps pre-pagination display indexes on the current page', () => {
    const table = makeTable(25, { initialState: { pagination: { pageIndex: 2, pageSize: 10 } } })

    expect(table.getRowModel().rows.map((row: any) => row.getDisplayIndex())).toEqual([20, 21, 22, 23, 24])
  })
})

describe('table.resetPageIndex', () => {
  test('should reset to 0 when defaultState is true', () => {
    const onPaginationChange = vi.fn()
    makeTable(25, { onPaginationChange, initialState: { pagination: { pageIndex: 2, pageSize: 10 } } }).resetPageIndex(true)

    expect(updaterResult(onPaginationChange, { pageIndex: 2, pageSize: 10 })).toEqual({ pageIndex: 0, pageSize: 10 })
  })

  test('should be a no-op when the page index is already at the target', () => {
    const onPaginationChange = vi.fn()
    makeTable(25, { onPaginationChange }).resetPageIndex(true)

    const pagination = firstPage()
    expect(updaterResult(onPaginationChange, pagination)).toBe(pagination)
  })

  test('should reset to the initial page index by default', () => {
    const table = makeTable(25, { initialState: { pagination: { pageIndex: 2, pageSize: 10 } } })

    table.setPageIndex(1)
    expect(table.store.state.pagination.pageIndex).toBe(1)

    table.resetPageIndex()

    expect(table.store.state.pagination.pageIndex).toBe(2)
  })
})

describe('table.resetPageSize', () => {
  test('should reset to 10 when defaultState is true', () => {
    const onPaginationChange = vi.fn()
    makeTable(25, { onPaginationChange, initialState: { pagination: { pageIndex: 0, pageSize: 5 } } }).resetPageSize(true)

    expect(updaterResult(onPaginationChange, { pageIndex: 0, pageSize: 5 })).toEqual({ pageIndex: 0, pageSize: 10 })
  })

  test('should be a no-op when the page size is already at the target', () => {
    const onPaginationChange = vi.fn()
    makeTable(25, { onPaginationChange }).resetPageSize(true)

    const pagination = firstPage()
    expect(updaterResult(onPaginationChange, pagination)).toBe(pagination)
  })

  test('should reset to the initial page size by default', () => {
    const table = makeTable(25, { initialState: { pagination: { pageIndex: 0, pageSize: 5 } } })

    table.setPageSize(20)
    expect(table.store.state.pagination.pageSize).toBe(20)

    table.resetPageSize()

    expect(table.store.state.pagination.pageSize).toBe(5)
  })
})

describe('table.setPageSize', () => {
  test('should clamp the page size to at least 1', () => {
    const onPaginationChange = vi.fn()
    makeTable(25, { onPaginationChange }).setPageSize(0)

    expect(updaterResult(onPaginationChange, firstPage())).toEqual({ pageIndex: 0, pageSize: 1 })
  })

  test('should keep the previous top row in view when the page size changes', () => {
    const onPaginationChange = vi.fn()
    makeTable(25, { onPaginationChange }).setPageSize(5)

    // top row was 10 * 2 = 20; with pageSize 5 that row lives on page 4
    expect(updaterResult(onPaginationChange, { pageIndex: 2, pageSize: 10 })).toEqual({ pageIndex: 4, pageSize: 5 })
  })

  test('should reset to page 0 when the page size changes to Infinity', () => {
    const onPaginationChange = vi.fn()
    makeTable(25, { onPaginationChange }).setPageSize(Infinity)

    expect(updaterResult(onPaginationChange, { pageIndex: 2, pageSize: 10 })).toEqual({ pageIndex: 0, pageSize: Infinity })
  })

  test('should reset to page 0 when changing from an infinite page size', () => {
    const onPaginationChange = vi.fn()
    makeTable(25, { onPaginationChange, initialState: { pagination: { pageIndex: 0, pageSize: Infinity } } }).setPageSize(10)

    expect(updaterResult(onPaginationChange, { pageIndex: 0, pageSize: Infinity })).toEqual({ pageIndex: 0, pageSize: 10 })
  })
})

describe('table.getPageOptions', () => {
  test('should list every page index', () => {
    expect(makeTable(25).getPageOptions()).toEqual([0, 1, 2])
  })

  test('should return an empty array when there are no rows', () => {
    expect(makeTable(0).getPageOptions()).toEqual([])
  })
})

describe('table.getCanPreviousPage', () => {
  test('should return false on the first page', () => {
    expect(makeTable(25).getCanPreviousPage()).toBe(false)
  })

  test('should return true past the first page', () => {
    expect(makeTable(25, { initialState: { pagination: { pageIndex: 1, pageSize: 10 } } }).getCanPreviousPage()).toBe(true)
  })
})

describe('table.getCanNextPage', () => {
  test('should return true when more pages exist', () => {
    expect(makeTable(25).getCanNextPage()).toBe(true)
  })

  test('should return false on the last page', () => {
    expect(makeTable(25, { initialState: { pagination: { pageIndex: 2, pageSize: 10 } } }).getCanNextPage()).toBe(false)
  })

  test('should return true when the page count is unknown (-1)', () => {
    const table = makeTable(25, {
      manualPagination: true,
      pageCount: -1,
      initialState: { pagination: { pageIndex: 99, pageSize: 10 } },
    })

    expect(table.getCanNextPage()).toBe(true)
  })

  test('should return false when the page count is 0', () => {
    expect(makeTable(0).getCanNextPage()).toBe(false)
  })
})

describe('table.getCanLastPage', () => {
  test('should return true when a known last page exists after the current page', () => {
    expect(makeTable(25).getCanLastPage()).toBe(true)
  })

  test('should return false on the last page', () => {
    expect(makeTable(25, { initialState: { pagination: { pageIndex: 2, pageSize: 10 } } }).getCanLastPage()).toBe(false)
  })

  test('should return false when the page count is unknown', () => {
    const table = makeTable(25, { manualPagination: true, pageCount: -1 })

    expect(table.getCanNextPage()).toBe(true)
    expect(table.getCanLastPage()).toBe(false)
  })

  test('should return false when the page count is non-finite', () => {
    const table = makeTable(25, { manualPagination: true, pageCount: Infinity })

    expect(table.getCanNextPage()).toBe(true)
    expect(table.getCanLastPage()).toBe(false)
  })

  test('should return false when the page count is 0', () => {
    expect(makeTable(0).getCanLastPage()).toBe(false)
  })
})

describe('page navigation', () => {
  test('nextPage should advance the page index', () => {
    const onPaginationChange = vi.fn()
    makeTable(25, { onPaginationChange }).nextPage()

    expect(updaterResult(onPaginationChange, firstPage())).toEqual({ pageIndex: 1, pageSize: 10 })
  })

  test('previousPage should decrement the page index and clamp at 0', () => {
    const onPaginationChange = vi.fn()
    makeTable(25, { onPaginationChange, initialState: { pagination: { pageIndex: 2, pageSize: 10 } } }).previousPage()

    expect(updaterResult(onPaginationChange, { pageIndex: 2, pageSize: 10 })).toEqual({ pageIndex: 1, pageSize: 10 })
    expect(updaterResult(onPaginationChange, firstPage())).toEqual({ pageIndex: 0, pageSize: 10 })
  })

  test('firstPage should go to page 0', () => {
    const onPaginationChange = vi.fn()
    makeTable(25, { onPaginationChange, initialState: { pagination: { pageIndex: 2, pageSize: 10 } } }).firstPage()

    expect(updaterResult(onPaginationChange, { pageIndex: 2, pageSize: 10 })).toEqual({ pageIndex: 0, pageSize: 10 })
  })

  test('lastPage should go to the last computed page', () => {
    const table = makeTable(25)

    table.lastPage()

    expect(table.store.state.pagination.pageIndex).toBe(2)
  })

  test.each([-1, 0, Infinity])('lastPage should do nothing when pageCount is %s', (pageCount) => {
    const table = makeTable(25, {
      manualPagination: true,
      pageCount,
      initialState: { pagination: { pageIndex: 1, pageSize: 10 } },
    })

    table.lastPage()

    expect(table.store.state.pagination.pageIndex).toBe(1)
  })
})

describe('table.getPageCount', () => {
  test('should compute the page count from the row count and page size', () => {
    expect(makeTable(25).getPageCount()).toBe(3)
    expect(makeTable(30).getPageCount()).toBe(3)
    expect(makeTable(31).getPageCount()).toBe(4)
  })

  test('should return one page for a non-empty table with pageSize Infinity', () => {
    const table = makeTable(25, { initialState: { pagination: { pageIndex: 0, pageSize: Infinity } } })

    expect(table.getPageCount()).toBe(1)
    expect(table.getPageOptions()).toEqual([0])
    expect(table.getCanNextPage()).toBe(false)
  })

  test('should return zero pages for an empty table with pageSize Infinity', () => {
    const table = makeTable(0, { initialState: { pagination: { pageIndex: 0, pageSize: Infinity } } })

    expect(table.getPageCount()).toBe(0)
    expect(table.getPageOptions()).toEqual([])
  })

  test('should prefer options.pageCount for manual pagination', () => {
    expect(makeTable(25, { manualPagination: true, pageCount: 7 }).getPageCount()).toBe(7)
  })
})

describe('table.getRowCount', () => {
  test('should count the pre-paginated rows', () => {
    expect(makeTable(25).getRowCount()).toBe(25)
  })

  test('should prefer options.rowCount for manual pagination', () => {
    expect(makeTable(25, { manualPagination: true, rowCount: 1000 }).getRowCount()).toBe(1000)
  })
})

describe('paginated row model', () => {
  test('should slice rows to the current page', () => {
    const table = makeTable(25)

    expect(table.getPaginatedRowModel().rows).toHaveLength(10)
    expect(table.getPaginatedRowModel().rows[0].id).toBe('0')

    table.setPageIndex(2)

    expect(table.getPaginatedRowModel().rows).toHaveLength(5)
    expect(table.getPaginatedRowModel().rows[0].id).toBe('20')
  })
})

describe('table.autoResetPageIndex', () => {
  const page = (pageIndex: number) => ({ pagination: { pageIndex, pageSize: 10 } })
  const pageOf = (table: any) => table.store.state.pagination.pageIndex

  test('should reset the page index for client-side pagination', () => {
    const table = makeTable(25)
    table.setPageIndex(2)
    expect(pageOf(table)).toBe(2)

    table.autoResetPageIndex()

    expect(pageOf(table)).toBe(0)
  })

  test('should reset to the first page instead of the initial page index', () => {
    const table = makeTable(25, { initialState: page(1) })
    table.setPageIndex(2)
    expect(pageOf(table)).toBe(2)

    table.autoResetPageIndex()

    expect(pageOf(table)).toBe(0)
  })

  test('should not invoke onPaginationChange when already on the default page', () => {
    const onPaginationChange = vi.fn()
    makeTable(25, { onPaginationChange }).autoResetPageIndex()

    expect(onPaginationChange).not.toHaveBeenCalled()
  })

  test('should invoke onPaginationChange when off the default page', () => {
    const onPaginationChange = vi.fn()
    makeTable(25, { onPaginationChange, state: page(2) }).autoResetPageIndex()

    expect(updaterResult(onPaginationChange, page(2).pagination)).toEqual(page(0).pagination)
  })

  test('should not reset when manualPagination is set', () => {
    const onPaginationChange = vi.fn()
    makeTable(25, { onPaginationChange, manualPagination: true, state: page(2) }).autoResetPageIndex()

    expect(onPaginationChange).not.toHaveBeenCalled()
  })

  test('should reset even for manual pagination when autoResetPageIndex opts back in', () => {
    const table = makeTable(25, { manualPagination: true, autoResetPageIndex: true })
    table.setPageIndex(2)
    expect(pageOf(table)).toBe(2)

    table.autoResetPageIndex()

    expect(pageOf(table)).toBe(0)
  })
})
