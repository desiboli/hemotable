// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
// Turns column definitions into columns.
import * as filtering from './features/filtering.ts'
import * as pagination from './features/pagination.ts'
import * as sorting from './features/sorting.ts'
import type { AccessorFn, Column, ColumnDef, ColumnFilteringMethods, ColumnHelper, ColumnSortingMethods, Table, TableOptions } from './types.ts'

/** Every part that some kind of column definition has. */
interface AnyColumnDef<TData> {
  id?: string
  header?: unknown
  accessorKey?: PropertyKey
  accessorFn?: AccessorFn<TData>
  columns?: ReadonlyArray<ColumnDef<TData, any>>
}

/** The features add their methods below. */
export interface TableColumn<TData> extends ColumnSortingMethods<TData>, ColumnFilteringMethods<TData> {}
export class TableColumn<TData> implements Column<TData> {
  declare readonly table: Table<TData>
  id: string
  columnDef: ColumnDef<TData>
  accessorFn: AccessorFn<TData> | undefined
  depth: number
  parent: Column<TData> | undefined
  columns: Array<Column<TData>>

  constructor(table: Table<TData>, def: ColumnDef<TData>, depth: number, parent: Column<TData> | undefined) {
    const whole = { ...table.getDefaultColumnDef(), ...def } as AnyColumnDef<TData>
    // Not enumerable, so that a column can go into JSON.
    Object.defineProperty(this, 'table', { value: table })
    this.id = columnId(whole)
    this.columnDef = whole as ColumnDef<TData>
    this.accessorFn = whole.accessorFn ?? keyReader(whole.accessorKey)
    this.depth = depth
    this.parent = parent
    this.columns = makeColumns(table, (def as AnyColumnDef<TData>).columns ?? [], this, depth + 1)
  }

  getFlatColumns(): Array<Column<TData>> { return [this, ...this.columns.flatMap((column) => column.getFlatColumns())] }
  getLeafColumns(): Array<Column<TData>> { return this.columns.length ? this.columns.flatMap((column) => column.getLeafColumns()) : [this] }
}
Object.assign(TableColumn.prototype, pagination.columnMethods, sorting.columnMethods, filtering.columnMethods)

function columnId(def: AnyColumnDef<any>): string {
  const id = def.id ?? (def.accessorKey === undefined ? undefined : String(def.accessorKey).replaceAll('.', '_')) ?? (typeof def.header === 'string' ? def.header : undefined)
  if (!id) throw new Error(`A column needs an id if it has ${def.accessorFn ? 'an accessorFn' : 'no accessorKey and no text as its header'}.`)
  return String(id)
}

const keys = new WeakMap<AccessorFn<any>, PropertyKey>()
/** The key that an accessor reads, if that is all it does. */
export const keyOf = (accessorFn: AccessorFn<any>): PropertyKey | undefined => keys.get(accessorFn)

function keyReader(key: PropertyKey | undefined): AccessorFn<any> | undefined {
  if (key === undefined) return undefined
  if (typeof key !== 'string' || !key.includes('.')) {
    const read: AccessorFn<any> = (row) => row[key]
    keys.set(read, key)
    return read
  }
  const path = key.split('.')
  return (row) => {
    let value = row
    for (const step of path) value = value?.[step]
    return value
  }
}

export function makeColumns<TData>(table: Table<TData>, defs: ReadonlyArray<ColumnDef<TData, any>>, parent?: Column<TData>, depth = 0): Array<Column<TData>> {
  return defs.map((def) => new TableColumn(table, def, depth, parent))
}

/** The columns of a table in the shapes that it hands out. */
export class Columns<TData> {
  readonly all: Array<Column<TData>>
  readonly flat: Array<Column<TData>>
  readonly leaf: Array<Column<TData>>
  readonly flatById: Record<string, Column<TData>>
  readonly leafById: Record<string, Column<TData>>
  /** The defaults that they were made with. */
  readonly defaults: TableOptions<TData>['defaultColumn']
  /** Whether a read threw an error while the table had them. */
  failed = false

  constructor(table: Table<TData>) {
    this.defaults = table.options.defaultColumn
    this.all = makeColumns(table, table.options.columns)
    this.flat = this.all.flatMap((column) => column.getFlatColumns())
    this.leaf = this.all.flatMap((column) => column.getLeafColumns())
    this.flatById = byId(this.flat)
    this.leafById = byId(this.leaf)
  }
}

function byId<TData>(columns: Array<Column<TData>>): Record<string, Column<TData>> {
  const map = Object.create(null)
  for (const column of columns) map[column.id] = column
  return map
}

/** Helps TypeScript infer the value of each column. At run time it only returns column definitions. */
export function createColumnHelper<TData>(): ColumnHelper<TData> {
  return {
    accessor: (accessor: any, column: any) => ({ ...column, [typeof accessor === 'function' ? 'accessorFn' : 'accessorKey']: accessor }) as any,
    columns: (columns: any) => columns,
    display: (column) => column,
    group: (column) => column,
  }
}
