// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
import { cloneState, functionalUpdate, setState } from '../state.ts'
import type { TableInstance } from '../table.ts'
import type { PaginationMethods, PaginationState } from '../types.ts'

export const getDefaultPaginationState = (): PaginationState => ({ pageIndex: 0, pageSize: 10 })

/** Without pages, every row is on one page. As in TanStack, an index or a size that is missing counts as the default here, but not for the rows shown. */
function shown({ store }: TableInstance<any>): PaginationState {
  const { pagination } = store.state
  return pagination ? { pageIndex: pagination.pageIndex ?? 0, pageSize: pagination.pageSize ?? 10 } : { pageIndex: 0, pageSize: Infinity }
}

export const tableMethods: PaginationMethods & ThisType<TableInstance<any>> = {
  setPagination(updater) {
    setState(this, 'pagination', (old) => functionalUpdate(updater, old ?? getDefaultPaginationState()))
  },
  resetPagination(defaultState) {
    this.setPagination(defaultState ? getDefaultPaginationState() : cloneState(this.initialState.pagination ?? getDefaultPaginationState()))
  },
  setPageIndex(updater) {
    this.setPagination((old) => {
      const { pageCount } = this.options
      const last = pageCount === undefined || pageCount === -1 ? Number.MAX_SAFE_INTEGER : pageCount - 1
      return { ...old, pageIndex: Math.max(0, Math.min(functionalUpdate(updater, old.pageIndex), last)) }
    })
  },
  autoResetPageIndex() {
    const { autoResetAll, autoResetPageIndex, manualPagination } = this.options
    // Whoever owns the page may load rows for each change, so the first page is not set again.
    if ((autoResetAll ?? autoResetPageIndex ?? !manualPagination) && shown(this).pageIndex !== 0) this.resetPageIndex(true)
  },
  resetPageIndex(defaultState) {
    this.setPageIndex(defaultState ? 0 : (this.initialState.pagination?.pageIndex ?? 0))
  },
  setPageSize(updater) {
    this.setPagination((old) => {
      const pageSize = Math.max(1, functionalUpdate(updater, old.pageSize))
      const topRow = old.pageSize === Infinity ? 0 : old.pageSize * old.pageIndex
      return { ...old, pageIndex: pageSize === Infinity ? 0 : Math.floor(topRow / pageSize), pageSize }
    })
  },
  resetPageSize(defaultState) {
    this.setPageSize(defaultState ? 10 : (this.initialState.pagination?.pageSize ?? 10))
  },

  getPageOptions() {
    const count = this.getPageCount()
    return count > 0 ? Array.from({ length: count }, (_, i) => i) : []
  },
  getCanPreviousPage() { return shown(this).pageIndex > 0 },
  getCanNextPage() {
    const count = this.getPageCount()
    return count === -1 || (count !== 0 && shown(this).pageIndex < count - 1)
  },
  getCanLastPage() {
    const count = this.getPageCount()
    return Number.isFinite(count) && count > 0 && shown(this).pageIndex < count - 1
  },
  previousPage() { this.setPageIndex((old) => old - 1) },
  nextPage() { this.setPageIndex((old) => old + 1) },
  firstPage() { this.setPageIndex(0) },
  lastPage() {
    const count = this.getPageCount()
    if (Number.isFinite(count) && count > 0) this.setPageIndex(count - 1)
  },
  getPageCount() {
    const { pageCount } = this.options
    if (pageCount != null) return pageCount
    const rows = this.getRowCount(), { pageSize } = shown(this)
    return pageSize === Infinity && Number.isFinite(rows) && rows > 0 ? 1 : Math.ceil(rows / pageSize)
  },
  getRowCount() { return this.options.rowCount ?? this._pipeline.count('sorted') },
}

export const columnMethods = {}
