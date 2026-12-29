import { constructTable } from '../../../table/src/index.ts'
import type { Driver } from '../types.ts'

// Every feature is always on, so there is nothing to do for `uses`. Like TanStack's driver, this one switches automatic resets off.
export const createTable: Driver = (_lib, { data, columns, state, options }) =>
  constructTable({ data, columns, initialState: state, autoResetAll: false, ...options } as any)
