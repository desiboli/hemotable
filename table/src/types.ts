// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
// The public types. Names and meanings are TanStack's, without its features type parameter.

export type Updater<T> = T | ((old: T) => T)
export type OnChangeFn<T> = (updater: Updater<T>) => void
export type Getter<TValue> = <TTValue = TValue>() => NoInfer<TTValue>

/** Declare its members with `declare module` to type `options.meta`. */
export interface TableMeta<TData> {}
/** Declare its members with `declare module` to type `meta` in column definitions. */
export interface ColumnMeta<TData, TValue> {}

export interface PaginationState {
  pageIndex: number
  /** `Infinity` puts all rows on one page. */
  pageSize: number
}

export interface TableState {
  /** Pages are on exactly when this is set. */
  pagination?: PaginationState
}

export interface TableStore {
  readonly state: TableState
  subscribe(fn: (state: TableState) => void): { unsubscribe(): void }
}

export interface TableOptions<TData> {
  /** A new array gives new rows. Editing it in place does not. */
  data: ReadonlyArray<TData>
  columns: ReadonlyArray<ColumnDef<TData, any>>
  /** What every column definition starts from. */
  defaultColumn?: Partial<ColumnDef<TData, any>>
  /** Settings that the caller owns. Pair each with its `on…Change`. */
  state?: Partial<TableState>
  /** Where the settings start, and where the reset methods return to. Read once. */
  initialState?: Partial<TableState>
  /** Defaults to the index in `data`. */
  getRowId?: (originalRow: TData, index: number, parent?: Row<TData>) => string
  meta?: TableMeta<TData>
  /** What `renderValue` returns for `null` and `undefined`. */
  renderFallbackValue?: any
  onPaginationChange?: OnChangeFn<PaginationState>
  /** `data` is one page already. */
  manualPagination?: boolean
  /** The number of pages when `data` is one of them, or -1 if it is not known. */
  pageCount?: number
  /** The number of rows on all pages when `data` is one of them. */
  rowCount?: number
  autoResetAll?: boolean
  autoResetPageIndex?: boolean
  autoResetSorting?: boolean
}

export interface RowModel<TData> {
  readonly rows: Array<Row<TData>>
  readonly flatRows: Array<Row<TData>>
  readonly rowsById: Record<string, Row<TData>>
}

export interface PaginationMethods {
  setPagination(updater: Updater<PaginationState>): void
  /** Returns to `initialState`, or with `true` to the first page of 10 rows. */
  resetPagination(defaultState?: boolean): void
  setPageIndex(updater: Updater<number>): void
  resetPageIndex(defaultState?: boolean): void
  /** Also changes the page, so that the row at the top stays in view. */
  setPageSize(updater: Updater<number>): void
  resetPageSize(defaultState?: boolean): void
  getPageOptions(): Array<number>
  getCanPreviousPage(): boolean
  getCanNextPage(): boolean
  /** Whether a last page is known, and is not this one. */
  getCanLastPage(): boolean
  previousPage(): void
  nextPage(): void
  firstPage(): void
  /** Does nothing when the last page is not known. */
  lastPage(): void
  getPageCount(): number
  /** The rows on all pages. */
  getRowCount(): number
}

export interface Table<TData> extends PaginationMethods {
  readonly options: TableOptions<TData>
  readonly initialState: TableState
  readonly store: TableStore
  /** Adds to the options. `initialState` stays what it was. */
  setOptions(updater: Updater<TableOptions<TData>>): void
  /** Returns every setting the table owns to `initialState`. */
  reset(): void

  getDefaultColumnDef(): Partial<ColumnDef<TData, unknown>>
  getAllColumns(): Array<Column<TData>>
  /** Groups included. */
  getAllFlatColumns(): Array<Column<TData>>
  getAllFlatColumnsById(): Record<string, Column<TData>>
  getAllLeafColumns(): Array<Column<TData>>
  getAllLeafColumnsById(): Record<string, Column<TData>>
  getColumn(columnId: string): Column<TData> | undefined

  getRowId(originalRow: TData, index: number, parent?: Row<TData>): string
  /** Throws if there is no such row. `searchAll` looks beyond the page first. */
  getRow(id: string, searchAll?: boolean): Row<TData>
  getCoreRowModel(): RowModel<TData>
  getPreFilteredRowModel(): RowModel<TData>
  getFilteredRowModel(): RowModel<TData>
  getPreSortedRowModel(): RowModel<TData>
  getSortedRowModel(): RowModel<TData>
  getPrePaginatedRowModel(): RowModel<TData>
  getPaginatedRowModel(): RowModel<TData>
  getRowModel(): RowModel<TData>
  /** For long lists that scroll: the rows at places `from` to `to` among all pages. Only these are created. */
  getVisibleRows(from: number, to: number): Array<Row<TData>>
}

export interface Column<TData, TValue = unknown> {
  readonly table: Table<TData>
  id: string
  columnDef: ColumnDef<TData, TValue>
  accessorFn?: AccessorFn<TData, TValue> | undefined
  /** 0 for a column that is not in a group. */
  depth: number
  parent?: Column<TData> | undefined
  /** The columns in this group. */
  columns: Array<Column<TData>>
  /** This column and all below it. */
  getFlatColumns(): Array<Column<TData>>
  /** The columns below this group that are not groups, or this column. */
  getLeafColumns(): Array<Column<TData>>
}

export interface Row<TData> {
  readonly table: Table<TData>
  id: string
  /** The place in `data`. */
  index: number
  original: TData
  depth: number
  subRows: Array<Row<TData>>
  getValue<TValue>(columnId: string): TValue
  /** Like `getValue`, with `renderFallbackValue` for `null` and `undefined`. */
  renderValue<TValue>(columnId: string): TValue
  getUniqueValues<TValue>(columnId: string): Array<TValue>
  getAllCells(): Array<Cell<TData>>
  getAllCellsByColumnId(): Record<string, Cell<TData>>
  /** The place among the rows on all pages, or -1 if it is not one of them. */
  getDisplayIndex(): number
  /** Every row below this one. */
  getLeafRows(): Array<Row<TData>>
  getParentRow(): Row<TData> | undefined
  getParentRows(): Array<Row<TData>>
}

export interface Cell<TData, TValue = unknown> {
  readonly table: Table<TData>
  id: string
  row: Row<TData>
  column: Column<TData, TValue>
  getValue: Getter<TValue>
  renderValue: Getter<TValue | null>
  /** What the column's `cell` template gets. */
  getContext(): CellContext<TData, TValue>
}

export interface CellContext<TData, TValue = unknown> {
  table: Table<TData>
  column: Column<TData, TValue>
  row: Row<TData>
  cell: Cell<TData, TValue>
  getValue: Getter<TValue>
  renderValue: Getter<TValue | null>
}

export interface HeaderContext<TData, TValue = unknown> {
  table: Table<TData>
  column: Column<TData, TValue>
  header: { column: Column<TData, TValue> }
}

export type AccessorFn<TData, TValue = unknown> = (originalRow: TData, index: number) => TValue
export type ColumnDefTemplate<TProps extends object> = string | ((props: TProps) => any)

interface ColumnDefBase<TData, TValue> {
  /** The values that grouping and facets count for a row. Defaults to its one value. */
  getUniqueValues?: AccessorFn<TData, ReadonlyArray<unknown>>
  cell?: ColumnDefTemplate<CellContext<TData, TValue>>
  footer?: ColumnDefTemplate<HeaderContext<TData, TValue>>
  meta?: ColumnMeta<TData, TValue>
}
interface IdIdentifier<TData, TValue> {
  id: string
  header?: ColumnDefTemplate<HeaderContext<TData, TValue>>
}
interface StringHeaderIdentifier {
  /** Also the id, when there is no other. */
  header: string
  id?: string
}
type ColumnIdentifiers<TData, TValue> = IdIdentifier<TData, TValue> | StringHeaderIdentifier

export type IdentifiedColumnDef<TData, TValue = unknown> = ColumnDefBase<TData, TValue> & Partial<IdIdentifier<TData, TValue>>
export type DisplayColumnDef<TData, TValue = unknown> = ColumnDefBase<TData, TValue> & ColumnIdentifiers<TData, TValue>
export type GroupColumnDef<TData, TValue = unknown> = DisplayColumnDef<TData, TValue> & {
  columns?: ReadonlyArray<ColumnDef<TData, any>>
}
export type AccessorFnColumnDef<TData, TValue = unknown> = DisplayColumnDef<TData, TValue> & {
  accessorFn: AccessorFn<TData, TValue>
}
export type AccessorKeyColumnDef<TData, TValue = unknown> = IdentifiedColumnDef<TData, TValue> & {
  /** A dot reads into nested objects. */
  accessorKey: (string & {}) | keyof TData
}
export type AccessorColumnDef<TData, TValue = unknown> = AccessorKeyColumnDef<TData, TValue> | AccessorFnColumnDef<TData, TValue>
export type ColumnDef<TData, TValue = unknown> =
  | DisplayColumnDef<TData, TValue>
  | GroupColumnDef<TData, TValue>
  | AccessorColumnDef<TData, TValue>

export interface ColumnHelper<TData> {
  accessor<
    TAccessor extends AccessorFn<TData> | DeepKeys<TData>,
    TValue extends TAccessor extends AccessorFn<TData, infer TReturn> ? TReturn
      : TAccessor extends DeepKeys<TData> ? DeepValue<TData, TAccessor> : never,
  >(
    accessor: TAccessor,
    column: TAccessor extends AccessorFn<TData> ? DisplayColumnDef<TData, TValue> : IdentifiedColumnDef<TData, TValue>,
  ): TAccessor extends AccessorFn<TData> ? AccessorFnColumnDef<TData, TValue> : AccessorKeyColumnDef<TData, TValue>
  /** Returns the array, and keeps the value type of each column. */
  columns<TColumns extends ReadonlyArray<ColumnDef<TData, any>>>(columns: [...TColumns]): Array<ColumnDef<TData, any>> & [...TColumns]
  display(column: DisplayColumnDef<TData>): DisplayColumnDef<TData>
  group(column: GroupColumnDef<TData>): GroupColumnDef<TData>
}

type ComputeRange<N extends number, Result extends Array<unknown> = []> =
  Result['length'] extends N ? Result : ComputeRange<N, [...Result, Result['length']]>
type Index40 = ComputeRange<40>[number]
type IsTuple<T> = T extends ReadonlyArray<any> & { length: infer Length } ? (Length extends Index40 ? T : never) : never
type AllowedIndexes<Tuple extends ReadonlyArray<any>, Keys extends number = never> =
  Tuple extends readonly [] ? Keys
    : Tuple extends readonly [infer _, ...infer Tail] ? AllowedIndexes<Tail, Keys | Tail['length']>
      : Keys

/** Every key of `T`, and up to 5 levels deep with dots. */
export type DeepKeys<T, TDepth extends Array<any> = []> =
  TDepth['length'] extends 5 ? never
    : unknown extends T ? string
      : T extends ReadonlyArray<any> & IsTuple<T> ? AllowedIndexes<T> | DeepKeysPrefix<T, AllowedIndexes<T>, TDepth>
        : T extends Array<any> ? DeepKeys<T[number], [...TDepth, any]>
          : T extends Date ? never
            : T extends object ? (keyof T & string) | DeepKeysPrefix<T, keyof T, TDepth>
              : never
type DeepKeysPrefix<T, TPrefix, TDepth extends Array<any>> =
  TPrefix extends keyof T & (number | string) ? `${TPrefix}.${DeepKeys<T[TPrefix], [...TDepth, any]> & string}` : never

export type DeepValue<T, TProp> =
  T extends null | undefined ? undefined
    : T extends Record<string | number, any>
      ? TProp extends `${infer TBranch}.${infer TDeepProp}` ? DeepValue<T[TBranch], TDeepProp> : T[TProp & keyof T]
      : never
