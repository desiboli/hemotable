// Runs the behaviour tests against TanStack 9.3.8, to prove that what they expect is TanStack's answer.
// The table package has its own table.ts, so the test files can be copied there without a change.
import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import * as T from 'table-v9-latest'
import { storeReactivityBindings } from 'table-v9-latest/store-reactivity-bindings'
export { test }
export const vi = { fn: () => { const f = mock.fn(); return Object.assign(f, { calls: () => f.mock.calls.map((call) => call.arguments) }) } }
export const callsOf = (f: any): Array<Array<any>> => f.calls()
export const expect = (actual: any) => ({
  toEqual: (expected: unknown) => assert.deepEqual(actual, expected),
  toBe: (expected: unknown) => assert.ok(Object.is(actual, expected), `got ${actual}, expected ${expected}`),
  toHaveLength: (length: number) => assert.equal(actual.length, length),
})
export function constructTable(options: any): any {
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
