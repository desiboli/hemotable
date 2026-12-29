// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
import type { TableColumn } from '../columns.ts'
import { type Bounds, filterFn_includesString, filterFns, isBuiltIn, isByItems, isConstructed, isFound } from '../filterFns.ts'
import type { Answers, DataRows } from '../rows.ts'
import { cloneState, functionalUpdate, isPlain, setState } from '../state.ts'
import type { TableInstance } from '../table.ts'
import type { Column, ColumnDef, ColumnFilteringMethods, ColumnFiltersState, FilterFn, FilterFnDef, FilteringMethods, Row, Table } from '../types.ts'
import type { ColumnValues } from '../values.ts'

export const defaultColumn: Partial<ColumnDef<any, any>> = { filterFn: 'auto' }

/** Undefined if there is no such function. */
const named = (table: Table<any>, name: unknown): FilterFn<any> | undefined => table.options.filterFns?.[name as string] ?? filterFns[name as keyof typeof filterFns]

/** Whether a filter with this value is to go. */
function removes(filterFn: FilterFn<any> | undefined, value: unknown, column: Column<any>): boolean {
  return value === undefined || (filterFn?.autoRemove ? !!filterFn.autoRemove(value, column) : value === '')
}

/** Whether two lists surely ask for the same. An object may have been changed in place, and may be compared with `===`. */
const isSame = (old: ColumnFiltersState, next: ColumnFiltersState): boolean =>
  old === next || (old.length === next.length && old.every(({ id, value }, i) => id === next[i]!.id && Object.is(value, next[i]!.value) && Object(value) !== value))

export const tableMethods: FilteringMethods<any> & ThisType<TableInstance<any>> = {
  setColumnFilters(updater) {
    const columns = this.getAllLeafColumnsById()
    setState(this, 'columnFilters', (old) => functionalUpdate(updater, old).filter(({ id, value }) => {
      const column = columns[id]
      return !column || !removes(column.getFilterFn(), value, column)
    }), isSame)
  },
  resetColumnFilters(defaultState) { this.setColumnFilters(defaultState ? [] : cloneState(this.initialState.columnFilters)) },
  setGlobalFilter(updater) {
    // As in TanStack, the callback gets what the caller gave, which most often is the text itself.
    const { onGlobalFilterChange } = this.options
    if (onGlobalFilterChange) onGlobalFilterChange(updater)
    else this.store.set('globalFilter', (old) => functionalUpdate(updater, old))
  },
  resetGlobalFilter(defaultState) { this.setGlobalFilter(defaultState ? undefined : cloneState(this.initialState.globalFilter)) },
  getGlobalAutoFilterFn() { return filterFn_includesString },
  getGlobalFilterFn() {
    const { globalFilterFn = 'auto' } = this.options
    if (typeof globalFilterFn === 'function') return globalFilterFn
    return globalFilterFn === 'auto' ? this.getGlobalAutoFilterFn() : named(this, globalFilterFn)
  },
}

/** The first value of a column that is not `null` or `undefined`, whatever passes the filters. */
const firstValue = ({ id, table }: TableColumn<any>): unknown => (table as TableInstance<any>)._pipeline.read((source) => source.values(id)?.first())

export const columnMethods: ColumnFilteringMethods<any> & ThisType<TableColumn<any>> = {
  setFilterValue(updater) {
    this.table.setColumnFilters((old) => {
      const { id } = this, filter = { id, value: functionalUpdate(updater, old.find((other) => other.id === id)?.value) }
      if (removes(this.getFilterFn(), filter.value, this)) return old.filter((other) => other.id !== id)
      return old.some((other) => other.id === id) ? old.map((other) => (other.id === id ? filter : other)) : [...old, filter]
    })
  },
  getFilterValue() { return (this.table as TableInstance<any>).store.given.columnFilters.find(({ id }) => id === this.id)?.value },
  getIsFiltered() { return this.getFilterIndex() > -1 },
  getFilterIndex() { return this.table.store.state.columnFilters.findIndex(({ id }) => id === this.id) },
  getCanFilter() {
    const { enableColumnFilters = true, enableFilters = true } = this.table.options
    return (this.columnDef.enableColumnFilter ?? true) && enableColumnFilters && enableFilters && !!this.accessorFn
  },
  getCanGlobalFilter() {
    const { enableGlobalFilter = true, enableFilters = true, getColumnCanGlobalFilter } = this.table.options, asked = this.columnDef.enableGlobalFilter
    if (!(asked ?? true) || !enableGlobalFilter || !enableFilters || !this.accessorFn) return false
    if (getColumnCanGlobalFilter) return getColumnCanGlobalFilter(this) ?? true
    return asked || ['string', 'number'].includes(typeof firstValue(this))
  },
  getAutoFilterFn() {
    const value = firstValue(this)
    const name = typeof value === 'string' ? 'includesString'
      : typeof value === 'number' ? 'inNumberRange'
        : Array.isArray(value) ? 'arrIncludes'
          : Object.prototype.toString.call(value) === '[object Date]' ? 'inDateRange'
            : typeof value === 'boolean' || (typeof value === 'object' && value) ? 'equals' : 'weakEquals'
    return named(this.table, name)!
  },
  getFilterFn() {
    const { filterFn } = this.columnDef
    if (typeof filterFn === 'function') return filterFn
    return filterFn === 'auto' ? this.getAutoFilterFn() : named(this.table, filterFn)
  },
}

/**
 * All that an answer may depend on in a filter value. The parts of two values are the same if the values are, also when
 * somebody wrote into one after its parts were taken.
 */
function partsOf(value: unknown, depth = 3): Array<unknown> {
  if (typeof value !== 'object' || value === null) return [value]
  if (value instanceof Date) return [value, value.getTime()]
  // Nobody can see whether this one changed.
  if (!depth || !isPlain(value)) return [value, Symbol()]
  const inside = Array.isArray(value) ? Array.from(value) : Object.entries(value).flat()
  return [value, inside.length, ...inside.flatMap((part) => partsOf(part, depth - 1))]
}
const areSame = (parts: ReadonlyArray<unknown>, others: ReadonlyArray<unknown>): boolean => parts.length === others.length && parts.every((part, i) => Object.is(part, others[i]))

/** One column that a filter looks at. */
export interface FilterColumn { id: string; values: ColumnValues | undefined }

/** One filter, and which rows it lets pass: those in `passing`, and those where the engine finds `value` in one of `texts`. */
export class Filter<TData> implements Answers {
  readonly id: string
  readonly isGlobal: boolean
  readonly fn: FilterFn<TData>
  /** After `resolveFilterValue`. */
  readonly value: any
  /** The columns whose values the function has to be called for. A global filter may have several, and one that passes is enough. */
  columns: ReadonlyArray<FilterColumn>
  // What decides its answers besides the data: the function, and the value with the columns.
  readonly #fn: ReadonlyArray<unknown>
  readonly #by: ReadonlyArray<unknown>
  /** Whether its answers may depend on more than that. */
  isLoose = false
  /** 1 for a row that passes. */
  passing: Uint8Array | undefined
  readonly texts: Array<{ id: string; values: ColumnValues; fold: boolean }> = []
  /** The answers of custom functions that are not true or false. */
  readonly odd = new Map<number, unknown>()
  readonly meta = new Map<string, Array<unknown>>()
  /** Whether every answer is there. */
  isDone = false

  /** `all` are the columns of the table, because a custom function may read any of them. */
  constructor(source: DataRows<TData>, all: ReadonlyArray<Column<TData>>, id: string, isGlobal: boolean, fn: FilterFn<TData>, value: unknown, columns: ReadonlyArray<Column<TData>>) {
    this.id = id
    this.isGlobal = isGlobal
    this.fn = fn
    this.value = fn.resolveFilterValue?.(value) ?? value
    this.columns = columns.map((column) => ({ id: column.id, values: source.values(column.id) }))
    const { filter, resolveDataValue } = fn as Partial<FilterFnDef<TData>>, parts = partsOf(this.value)
    // A list that `resolveFilterValue` made is another one each time.
    if (Array.isArray(this.value) && (this.value !== value || isByItems(fn))) parts[0] = 'a list'
    this.#fn = [fn, filter, resolveDataValue]
    this.#by = [isGlobal, id, columns.length, ...columns.map((column) => column.id), ...(isBuiltIn(fn) ? columns : all).flatMap((column) => [column.id, source.values(column.id)?.reach ?? 0]), ...parts]
  }

  /** Whether the other one would give the same answers. */
  isLike(other: Filter<TData>): boolean { return areSame(this.#by, other.#by) && areSame(this.#fn, other.#fn) }
  /** The same for a view that gives equal settings with each render. Its column definitions then most often hold new but equal functions. */
  isStill(other: Filter<TData>): boolean { return this.isLike(other) || (areSame(this.#by, other.#by) && !isBuiltIn(this.fn) && !isBuiltIn(other.fn)) }

  answer(row: number): unknown {
    if (this.odd.has(row)) return this.odd.get(row)
    return !!this.passing?.[row] || this.texts.some(({ values, fold }) => isFound(values.read(row), this.value, fold))
  }
  /** Keeps what the function said about a row. As in TanStack, only `false` drops one, but a global filter goes on until something counts as true. */
  note(row: number, said: unknown): void {
    if (this.isGlobal ? !said : said === false) return
    this.passing![row] = 1
    if (said !== true && !this.isGlobal) this.odd.set(row, said)
  }
}

/** Marks the rows whose number is between the bounds. `nan` says whether NaN passes, which these functions compare as text. */
export function findNumbers(passing: Uint8Array, numbers: Float64Array, { min, minIn, max, maxIn }: Bounds, nan: boolean): void {
  for (let row = 0; row < numbers.length; row++) {
    const number = numbers[row]!
    if (number !== number ? nan : (minIn ? number >= min : number > min) && (maxIn ? number <= max : number < max)) passing[row] = 1
  }
}

/** Calls a built-in function for each value. They do not look at the row, so none is created, and they only answer true or false. */
export function look(filter: Filter<any>, rows: number): void {
  // Its members are read each time, because an accessor may replace them.
  const fn = filter.fn as unknown as { filter(value: unknown, filterValue: unknown): boolean; resolveDataValue?(value: unknown): unknown }
  const { value, passing } = filter
  for (const { values } of filter.columns) {
    const all = values?.all()
    for (let row = 0; row < rows; row++) {
      const read = all ? all[row] : values?.next(row)
      if (!passing![row] && fn.filter(fn.resolveDataValue ? fn.resolveDataValue(read) : read, value)) passing![row] = 1
    }
  }
}

/** Calls any function for one row and column. */
export function ask<TData>(source: DataRows<TData>, filter: Filter<TData>, row: Row<TData>, index: number, { id, values }: FilterColumn): unknown {
  const { fn, value } = filter, addMeta = (meta: unknown) => source.addMeta(filter, index, id, meta)
  if (!isConstructed(fn)) return fn(row, id, value, addMeta)
  const read = values?.next(index)
  return fn.filter(fn.resolveDataValue ? fn.resolveDataValue(read) : read, value, row, id, addMeta)
}
