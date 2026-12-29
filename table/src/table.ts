// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
import { Columns } from './columns.ts'
import * as filtering from './features/filtering.ts'
import * as pagination from './features/pagination.ts'
import * as sorting from './features/sorting.ts'
import { Pipeline } from './pipeline.ts'
import { rowId } from './rows.ts'
import { Store, cloneState, functionalUpdate, checkOptions } from './state.ts'
import type { Column, ColumnDef, FilteringMethods, PaginationMethods, Row, RowModel, SortingMethods, Table, TableOptions, TableState, Updater } from './types.ts'

/** The table as this package sees it. The features add their methods below. */
export interface TableInstance<TData> extends PaginationMethods, SortingMethods, FilteringMethods<TData> {}
export class TableInstance<TData> implements Table<TData> {
  options: TableOptions<TData>
  readonly initialState: TableState
  readonly store: Store
  readonly _pipeline: Pipeline<TData>
  #columns: Columns<TData> | undefined
  #defaultColumn: { from: TableOptions<TData>['defaultColumn']; def: Partial<ColumnDef<TData>> } | undefined

  constructor(options: TableOptions<TData>) {
    checkOptions(options)
    // Apps take methods off their table, as in `const { nextPage } = table`. Assigning this many would make the table slow.
    for (const [name, method] of methods) Object.defineProperty(this, name, { value: method.bind(this), configurable: true, enumerable: true, writable: true })
    this.options = { ...options }
    this.initialState = initialStateOf(options)
    this.store = new Store(this.initialState, options.state)
    this._pipeline = new Pipeline(this, () => { if (this.#columns) this.#columns.failed = true })
  }

  setOptions(updater: Updater<TableOptions<TData>>): void {
    const old = this.options, options = { ...old, ...functionalUpdate(updater, old), initialState: old.initialState! }
    checkOptions(options)
    this.options = options
    if (options.data !== old.data) this._pipeline.dataChanged()
    if (options.columns !== old.columns) this.#columns = undefined
    this.store.control(options.state)
  }
  reset(): void { this.store.reset() }
  dispose(): void { this._pipeline.release() }

  getDefaultColumnDef(): Partial<ColumnDef<TData>> {
    const from = this.options.defaultColumn
    if (!this.#defaultColumn || this.#defaultColumn.from !== from) this.#defaultColumn = { from, def: { ...defaultColumn, ...from } }
    return this.#defaultColumn.def
  }
  get #made(): Columns<TData> {
    // As in TanStack, new defaults alone make no new columns, unless they may repair what threw an error.
    if (this.#columns?.failed && this.#columns.defaults !== this.options.defaultColumn) this.#columns = undefined
    return (this.#columns ??= new Columns(this))
  }
  getAllColumns(): Array<Column<TData>> { return this.#made.all }
  getAllFlatColumns(): Array<Column<TData>> { return this.#made.flat }
  getAllFlatColumnsById(): Record<string, Column<TData>> { return this.#made.flatById }
  getAllLeafColumns(): Array<Column<TData>> { return this.#made.leaf }
  getAllLeafColumnsById(): Record<string, Column<TData>> { return this.#made.leafById }
  getColumn(columnId: string): Column<TData> | undefined { return this.#made.flatById[columnId] }

  getRowId(originalRow: TData, index: number, parent?: Row<TData>): string { return rowId(this.options, originalRow, index, parent) }
  getRow(id: string, searchAll?: boolean): Row<TData> {
    const model = searchAll ? this.getPrePaginatedRowModel() : this.getRowModel()
    const row = model.rowsById[id] ?? this.getCoreRowModel().rowsById[id]
    if (!row) throw new Error(`getRow could not find row with ID: ${id}`)
    return row
  }
  getCoreRowModel(): RowModel<TData> { return this._pipeline.model('core') }
  getPreFilteredRowModel(): RowModel<TData> { return this._pipeline.model('core') }
  getFilteredRowModel(): RowModel<TData> { return this._pipeline.model('filtered') }
  getPreSortedRowModel(): RowModel<TData> { return this._pipeline.model('filtered') }
  getSortedRowModel(): RowModel<TData> { return this._pipeline.model('sorted') }
  getPrePaginatedRowModel(): RowModel<TData> { return this._pipeline.model('sorted') }
  getPaginatedRowModel(): RowModel<TData> {
    const { pagination: page } = this.store.state
    return page && !this.options.manualPagination ? this._pipeline.page(page) : this.getPrePaginatedRowModel()
  }
  getRowModel(): RowModel<TData> { return this.getPaginatedRowModel() }
  getVisibleRows(from: number, to: number): Array<Row<TData>> { return this._pipeline.rows('sorted', from, to) }
}
Object.assign(TableInstance.prototype, pagination.tableMethods, sorting.tableMethods, filtering.tableMethods)
const methods = Object.entries(Object.getOwnPropertyDescriptors(TableInstance.prototype)).flatMap(([name, { value }]) => (value && name !== 'constructor' ? [[name, value] as const] : []))

const defaultColumn: Partial<ColumnDef<any, any>> = {
  header: ({ header }) => {
    const def = header.column.columnDef as { id?: string; accessorKey?: string; accessorFn?: unknown }
    return def.accessorKey || (def.accessorFn ? def.id : null)
  },
  cell: ({ renderValue }) => renderValue<any>()?.toString?.() ?? null,
  ...sorting.defaultColumn,
  ...filtering.defaultColumn,
}

function initialStateOf({ initialState = {} }: TableOptions<any>): TableState {
  const state = { ...cloneState(initialState), columnFilters: cloneState(initialState.columnFilters ?? []), sorting: cloneState(initialState.sorting ?? []) }
  if (state.pagination) state.pagination = { ...pagination.getDefaultPaginationState(), ...state.pagination }
  return state
}

export const constructTable = <TData>(options: TableOptions<TData>): Table<TData> => new TableInstance(options)
