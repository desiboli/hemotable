// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
import type { TableColumn } from '../columns.ts'
import { reSplitAlphaNumeric, sortFns } from '../sortFns.ts'
import { cloneState, setState } from '../state.ts'
import type { TableInstance } from '../table.ts'
import type { ColumnDef, ColumnSortingMethods, SortFn, SortingMethods, SortingState } from '../types.ts'

export const defaultColumn: Partial<ColumnDef<any, any>> = { sortFn: 'auto', sortUndefined: 1 }

export const tableMethods: SortingMethods & ThisType<TableInstance<any>> = {
  setSorting(updater) { setState(this, 'sorting', updater) },
  autoResetSorting() { if (this.options.autoResetAll ?? this.options.autoResetSorting) this.resetSorting() },
  resetSorting(defaultState) { this.setSorting(defaultState ? [] : cloneState(this.initialState.sorting)) },
}

/** The values that automatic choices look at: those of the first 10 rows that pass the filters. */
const firstValues = ({ id, table }: TableColumn<any>): Array<unknown> => {
  const { _pipeline } = table as TableInstance<any>
  return _pipeline.read(() => _pipeline.rows('filtered', 0, 10).map((row) => row.getValue(id)))
}

/** Undefined if there is no such function. */
const named = ({ table }: TableColumn<any>, name: unknown): SortFn<any> | undefined =>
  table.options.sortFns?.[name as string] ?? sortFns[name as keyof typeof sortFns]

export const columnMethods: ColumnSortingMethods<any> & ThisType<TableColumn<any>> = {
  getAutoSortFn() {
    let isText = false
    for (const value of firstValues(this)) {
      if (Object.prototype.toString.call(value) === '[object Date]') return named(this, 'datetime')!
      if (typeof value !== 'string') continue
      if (value.split(reSplitAlphaNumeric).length > 1) return named(this, 'alphanumeric')!
      isText = true
    }
    return isText ? named(this, 'text')! : sortFns.basic
  },
  getAutoSortDir() { return typeof firstValues(this).find((value) => value != null) === 'string' ? 'asc' : 'desc' },
  getSortFn() {
    const { sortFn } = this.columnDef
    if (typeof sortFn === 'function') return sortFn
    return sortFn === 'auto' ? this.getAutoSortFn() : named(this, sortFn) ?? sortFns.basic
  },

  toggleSorting(desc, multi) {
    const { id, table } = this, among = !!multi && this.getCanMultiSort(), next = this.getNextSortingOrder(among)
    table.setSorting((old) => {
      const sort = { id, desc: desc === undefined ? next === 'desc' : desc }, isSorted = old.some((other) => other.id === id)
      // Only a toggle without a direction can stop sorting by a column.
      const stops = isSorted && desc === undefined && !next
      if (!among || !old.length) return stops ? [] : [sort]
      if (stops) return old.filter((other) => other.id !== id)
      if (isSorted) return old.map((other) => (other.id === id ? { ...other, desc: sort.desc } : other))
      const all: SortingState = [...old, sort]
      all.splice(0, all.length - (table.options.maxMultiSortColCount ?? Infinity))
      return all
    })
  },
  getFirstSortDir() {
    return this.columnDef.sortDescFirst ?? this.table.options.sortDescFirst ?? this.getAutoSortDir() === 'desc' ? 'desc' : 'asc'
  },
  getNextSortingOrder(multi) {
    const first = this.getFirstSortDir(), now = this.getIsSorted(), { enableSortingRemoval = true, enableMultiRemove = true } = this.table.options
    if (!now) return first
    if (now !== first && enableSortingRemoval && (!multi || enableMultiRemove)) return false
    return now === 'desc' ? 'asc' : 'desc'
  },
  getCanSort() { return (this.columnDef.enableSorting ?? true) && (this.table.options.enableSorting ?? true) && !!this.accessorFn },
  getCanMultiSort() { return this.columnDef.enableMultiSort ?? this.table.options.enableMultiSort ?? !!this.accessorFn },
  getIsSorted() {
    const sort = this.table.store.state.sorting.find(({ id }) => id === this.id)
    return sort ? (sort.desc ? 'desc' : 'asc') : false
  },
  getSortIndex() { return this.table.store.state.sorting.findIndex(({ id }) => id === this.id) },
  clearSorting() { this.table.setSorting((old) => old.filter(({ id }) => id !== this.id)) },
  getToggleSortingHandler() {
    const canSort = this.getCanSort()
    return (event) => {
      if (!canSort) return
      const { isMultiSortEvent = (event: unknown) => (event as MouseEvent).shiftKey } = this.table.options
      this.toggleSorting(undefined, this.getCanMultiSort() && isMultiSortEvent(event))
    }
  },
}
