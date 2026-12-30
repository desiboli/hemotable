// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
// The public types. Names and meanings are TanStack's, without its features type parameter.

export type Updater<T> = T | ((old: T) => T)
export type OnChangeFn<T> = (updater: Updater<T>) => void
export type Getter<TValue> = <TTValue = TValue>() => NoInfer<TTValue>

/** Declare its members with `declare module` to type `options.meta`. */
export interface TableMeta<TData> {}
/** Declare its members with `declare module` to type `meta` in column definitions. */
export interface ColumnMeta<TData, TValue> {}
/** Declare the names in `options.sortFns` with `declare module` to use them as a `sortFn`. */
export interface SortFns {}

export interface PaginationState {
  pageIndex: number
  /** `Infinity` puts all rows on one page. */
  pageSize: number
}

export interface ColumnSort {
  id: string
  desc: boolean
}
/** Sorted by the first column, then by the next one where rows tie. */
export type SortingState = Array<ColumnSort>
export type SortDirection = 'asc' | 'desc'

/** Compares two rows in ascending order. The table reverses the result when a column is sorted descending. */
export interface SortFn<TData> {
  (rowA: Row<TData>, rowB: Row<TData>, columnId: string): number
  /** Prepares each value before it is compared. Only for functions made with `constructSortFn`, as the built-in ones are. */
  resolveDataValue?: ((value: any) => any) | undefined
}
/** What `constructSortFn` makes a sort function from. */
export interface SortFnDef<TData> {
  /** Compares two values, each already prepared by `resolveDataValue`. */
  sort: (a: any, b: any, rowA: Row<TData>, rowB: Row<TData>, columnId: string) => number
  resolveDataValue?: ((value: any) => any) | undefined
}
/** Works with the rows of any table. */
export interface CreatedSortFn<TData> extends SortFnDef<TData> {
  <TRowData>(rowA: Row<TRowData>, rowB: Row<TRowData>, columnId: string): number
}
export type BuiltInSortFn = 'alphanumeric' | 'alphanumericCaseSensitive' | 'basic' | 'datetime' | 'text' | 'textCaseSensitive'
export type SortFnOption<TData> = 'auto' | BuiltInSortFn | keyof SortFns | SortFn<TData>

/** Declare the names in `options.filterFns` with `declare module` to use them as a `filterFn`. */
export interface FilterFns {}
/** Declare with `declare module` what your filter functions give to `addMeta`. */
export interface FilterMeta {}

export interface ColumnFilter {
  id: string
  value: unknown
}
/** A row has to pass all of them. */
export type ColumnFiltersState = Array<ColumnFilter>

/** Says whether a row passes. `addMeta` keeps something for `row.columnFiltersMeta`, such as how well it matched. */
export interface FilterFn<TData> {
  (row: Row<TData>, columnId: string, filterValue: any, addMeta?: (meta: FilterMeta) => void): boolean
  /** Prepares the filter value, once for all rows. */
  resolveFilterValue?: ((filterValue: any) => any) | undefined
  /** Prepares each value before it is compared. Only for functions made with `constructFilterFn`, as the built-in ones are. */
  resolveDataValue?: ((value: any) => any) | undefined
  /** Whether setting this value removes the filter. Defaults to empty text. `undefined` always does. */
  autoRemove?: ((filterValue: any, column?: Column<TData>) => boolean) | undefined
}
/** What `constructFilterFn` makes a filter function from. */
export interface FilterFnDef<TData> {
  /** Compares a value with the filter value, both already prepared. */
  filter: (value: any, filterValue: any, row: Row<TData>, columnId: string, addMeta?: (meta: FilterMeta) => void) => boolean
  resolveFilterValue?: ((filterValue: any) => any) | undefined
  resolveDataValue?: ((value: any) => any) | undefined
  autoRemove?: ((filterValue: any) => boolean) | undefined
}
/** Works with the rows of any table. */
export interface CreatedFilterFn<TData> extends FilterFnDef<TData> {
  <TRowData>(row: Row<TRowData>, columnId: string, filterValue: any, addMeta?: (meta: FilterMeta) => void): boolean
}
export type BuiltInFilterFn =
  | 'arrHas' | 'arrIncludes' | 'arrIncludesAll' | 'arrIncludesSome' | 'between' | 'betweenInclusive' | 'empty' | 'endsWith' | 'equals'
  | 'equalsString' | 'equalsStringSensitive' | 'inDateRange' | 'inNumberRange' | 'includesString' | 'includesStringSensitive' | 'notEmpty'
  | 'startsWith' | 'weakEquals'
export type FilterFnOption<TData> = 'auto' | BuiltInFilterFn | keyof FilterFns | FilterFn<TData>

export interface TableState {
  columnFilters: ColumnFiltersState
  /** Searches every column that allows it. `undefined`, `null` and empty text search nothing. */
  globalFilter?: any
  sorting: SortingState
  /** Pages are on exactly when this is set. */
  pagination?: PaginationState
}

/** Hears of each new value in `next`. The other two are never called, and are here so that any observer fits. */
export interface Observer<T> {
  next?: (value: T) => void
  error?: (error: unknown) => void
  complete?: () => void
}
export interface TableStore {
  readonly state: TableState
  subscribe(observerOrFn: Observer<TableState> | ((state: TableState) => void)): { unsubscribe(): void }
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
  onSortingChange?: OnChangeFn<SortingState>
  /** `data` is sorted already. */
  manualSorting?: boolean
  /** Sort functions that column definitions can name. One with the name of a built-in function replaces it. */
  sortFns?: Record<string, SortFn<TData>>
  enableSorting?: boolean
  /** Lets toggles sort by more than one column. */
  enableMultiSort?: boolean
  /** Lets the third toggle of a column stop sorting by it. Defaults to true. */
  enableSortingRemoval?: boolean
  /** The same for a toggle that keeps the other columns. Defaults to true. */
  enableMultiRemove?: boolean
  /** Makes the first toggle of every column descending, or ascending with `false`. Defaults to ascending for text only. */
  sortDescFirst?: boolean
  /** How many columns toggles can add up to. The oldest ones go. */
  maxMultiSortColCount?: number
  /** Whether a click keeps the columns that are sorted already. Defaults to whether Shift is down. */
  isMultiSortEvent?: (event: unknown) => boolean
  onColumnFiltersChange?: OnChangeFn<ColumnFiltersState>
  onGlobalFilterChange?: OnChangeFn<any>
  /** `data` is filtered already. */
  manualFiltering?: boolean
  /** Filter functions that column definitions and `globalFilterFn` can name. One with the name of a built-in function replaces it. */
  filterFns?: Record<string, FilterFn<TData>>
  /** `false` turns off the filters of columns and the global one. */
  enableFilters?: boolean
  enableColumnFilters?: boolean
  enableGlobalFilter?: boolean
  /** Defaults to `'auto'`, which is `includesString`. */
  globalFilterFn?: FilterFnOption<TData>
  /** Which columns the global filter searches. Defaults to those whose first value is text or a number, and those that ask for it. */
  getColumnCanGlobalFilter?: (column: Column<TData>) => boolean
  /** Turns all automatic resets on or off, whatever the options below say. */
  autoResetAll?: boolean
  /** Goes back to the first page after new data, filters or sorting, once the rows are read. Defaults to true, unless `manualPagination` is set. */
  autoResetPageIndex?: boolean
  /** Returns the sorting to `initialState` after new data, once the rows are read. Defaults to false. */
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
  /** Goes to the first page if the `autoReset…` options allow it. The table calls this itself. */
  autoResetPageIndex(): void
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

export interface SortingMethods {
  setSorting(updater: Updater<SortingState>): void
  /** Returns to `initialState` if the `autoReset…` options allow it. The table calls this itself. */
  autoResetSorting(): void
  /** Returns to `initialState`, or with `true` to no sorting. */
  resetSorting(defaultState?: boolean): void
}

export interface ColumnSortingMethods<TData> {
  /** Sorts by this column, in the next direction of its cycle or in the given one. `multi` keeps the other columns. */
  toggleSorting(desc?: boolean, multi?: boolean): void
  /** For a click on the header. Does nothing if the column cannot be sorted. */
  getToggleSortingHandler(): (event: unknown) => void
  clearSorting(): void
  getIsSorted(): false | SortDirection
  /** The place in `state.sorting`, or -1. */
  getSortIndex(): number
  getCanSort(): boolean
  getCanMultiSort(): boolean
  getFirstSortDir(): SortDirection
  /** What the next toggle does, where `false` stops sorting by this column. */
  getNextSortingOrder(multi?: boolean): false | SortDirection
  /** The direction that suits the first rows. */
  getAutoSortDir(): SortDirection
  /** The built-in function that suits the first rows. */
  getAutoSortFn(): SortFn<TData>
  getSortFn(): SortFn<TData>
}

export interface FilteringMethods<TData> {
  /** Leaves out filters whose value removes them, such as empty text. */
  setColumnFilters(updater: Updater<ColumnFiltersState>): void
  /** Returns to `initialState`, or with `true` to no filters. */
  resetColumnFilters(defaultState?: boolean): void
  setGlobalFilter(updater: Updater<any>): void
  /** Returns to `initialState`, or with `true` to no global filter. */
  resetGlobalFilter(defaultState?: boolean): void
  getGlobalAutoFilterFn(): FilterFn<TData>
  /** Undefined if `globalFilterFn` names a function that is not there. The global filter then does nothing. */
  getGlobalFilterFn(): FilterFn<TData> | undefined
}

export interface ColumnFilteringMethods<TData> {
  /** Filters by this column. `undefined`, and what `autoRemove` of its function says, removes the filter. */
  setFilterValue(updater: Updater<any>): void
  getFilterValue(): unknown
  getIsFiltered(): boolean
  /** The place in `state.columnFilters`, or -1. */
  getFilterIndex(): number
  /** Whether to offer a filter. One that is set anyway still works. */
  getCanFilter(): boolean
  getCanGlobalFilter(): boolean
  /** The built-in function that suits the first value. */
  getAutoFilterFn(): FilterFn<TData>
  /** Undefined if `filterFn` names a function that is not there. The filter then does nothing. */
  getFilterFn(): FilterFn<TData> | undefined
}

export interface Table<TData> extends PaginationMethods, SortingMethods, FilteringMethods<TData> {
  readonly options: TableOptions<TData>
  readonly initialState: TableState
  readonly store: TableStore
  /** Adds to the options. `initialState` stays what it was. */
  setOptions(updater: Updater<TableOptions<TData>>): void
  /** Returns every setting the table owns to `initialState`. */
  reset(): void
  /**
   * Gives up the memory that sorting and searching take, and drops automatic resets that did not run yet. Call it when a view
   * goes away. The table still works after this, and takes the memory again when it needs it.
   */
  dispose(): void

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

export interface Column<TData, TValue = unknown> extends ColumnSortingMethods<TData>, ColumnFilteringMethods<TData> {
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
  /** What each filter said about this row, by column id, and under `__global__` for the global filter. Only `false` drops a row. */
  columnFilters: Record<string, boolean>
  /** What filter functions gave to `addMeta`, by the id of the column that they looked at. */
  columnFiltersMeta: Record<string, FilterMeta>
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
  /** A built-in function, one of `options.sortFns`, or a function. Defaults to `'auto'`, which looks at the first rows. */
  sortFn?: SortFnOption<TData>
  /**
   * Where rows go whose value is `undefined`. `'first'` and `'last'` hold in both directions. 1, the default, is last when
   * ascending and first when descending, and -1 the reverse. `false` leaves them to the sort function.
   */
  sortUndefined?: false | -1 | 1 | 'first' | 'last'
  /** Reverses both directions, for values where a lower one is better. */
  invertSorting?: boolean
  sortDescFirst?: boolean
  enableSorting?: boolean
  enableMultiSort?: boolean
  /** A built-in function, one of `options.filterFns`, or a function. Defaults to `'auto'`, which looks at the first value. */
  filterFn?: FilterFnOption<TData>
  enableColumnFilter?: boolean
  enableGlobalFilter?: boolean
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
