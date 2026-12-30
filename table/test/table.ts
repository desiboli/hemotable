// Decides which library the behaviour tests run on: ours, or TanStack 9.3.8 with AGAINST=tanstack, to prove that what
// they expect is TanStack's answer.
import * as T from '@tanstack/table-core'
import { storeReactivityBindings } from '@tanstack/table-core/store-reactivity-bindings'
import * as own from '../src/index.ts'
export { expect, test, vi } from 'vitest'

export const callsOf = (f: any): Array<Array<any>> => f.mock.calls

export const ours: (options: any) => any = own.constructTable
export function theirs(options: any): any {
  const t: any = T
  const pages = options.state?.pagination || options.initialState?.pagination
  return t.constructTable({
    ...options,
    features: t.tableFeatures({
      coreReactivityFeature: storeReactivityBindings(),
      columnFilteringFeature: t.columnFilteringFeature, globalFilteringFeature: t.globalFilteringFeature, filteredRowModel: t.createFilteredRowModel(), filterFns: { ...t.filterFns, ...options.filterFns },
      rowSortingFeature: t.rowSortingFeature, sortedRowModel: t.createSortedRowModel(), sortFns: { ...t.sortFns, ...options.sortFns },
      ...(pages && { rowPaginationFeature: t.rowPaginationFeature, paginatedRowModel: t.createPaginatedRowModel() }),
    }),
  })
}
const tanstack = process.env.AGAINST === 'tanstack'
export const constructTable = tanstack ? theirs : ours
/** What the library exports besides tables. */
export const library = (tanstack ? T : own) as typeof own
