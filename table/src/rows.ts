// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
// Rows and cells. Each is created when it is first read, and kept until the data changes.
import { keyOf } from './columns.ts'
import type { TableInstance } from './table.ts'
import type { Cell, CellContext, Column, Row, RowModel, Table, TableOptions } from './types.ts'
import { ColumnValues, type Keyed } from './values.ts'

export function rowId<TData>(options: TableOptions<TData>, original: TData, index: number, parent?: Row<TData>): string {
  return options.getRowId?.(original, index, parent) ?? (parent ? `${parent.id}.${index}` : String(index))
}

type Reader<TData> = (column: Column<TData>) => [read: (row: number) => unknown, keyed?: Keyed]

/** What was read from each column of one `data` array. */
class ReadColumns<TData> {
  readonly #table: Table<TData>
  readonly #rows: number
  readonly #reader: Reader<TData>
  /** The column definitions that `#now` reads with. */
  #columns: TableOptions<TData>['columns']
  readonly #now = new Map<string, ColumnValues>()
  /** Read under earlier column definitions, and not asked for since. */
  readonly #before = new Map<string, ColumnValues>()

  constructor(table: Table<TData>, rows: number, reader: Reader<TData>) {
    this.#table = table
    this.#rows = rows
    this.#reader = reader
    this.#columns = table.options.columns
  }

  get(id: string): ColumnValues | undefined {
    // Asks the table, because the table does not know the rows of replaced data that somebody still holds.
    if (this.#columns !== this.#table.options.columns) this.#redefine()
    return this.#now.get(id) ?? this.#find(id)
  }

  #find(id: string): ColumnValues | undefined {
    const column = this.#table.getColumn(id), reader = column?.accessorFn && this.#reader(column)
    let values = this.#before.get(id)
    if (values) values.follow(reader?.[0], reader?.[1])
    else if (reader) values = new ColumnValues(this.#rows, ...reader)
    if (values) this.#now.set(id, values)
    return values
  }

  #redefine(): void {
    for (const [id, values] of this.#now) this.#before.set(id, values)
    this.#now.clear()
    this.#columns = this.#table.options.columns
  }
}

/** The rows of one `data` array. New data gets a new one, and rows that somebody still holds keep reading the old. */
export class DataRows<TData> {
  readonly table: Table<TData>
  readonly count: number
  readonly #options: TableOptions<TData>
  readonly #data: ReadonlyArray<TData>
  /** Has holes, because most rows of a long table are never read. */
  readonly #rows: Array<TableRow<TData>> = []
  readonly #values: ReadColumns<TData>
  readonly #uniqueValues: ReadColumns<TData>
  #model: RowModel<TData> | undefined

  constructor(table: Table<TData>) {
    // A copy, so that rows keep to their records when somebody edits the array.
    const { options } = table, data = options.data.slice()
    this.table = table
    this.count = data.length
    this.#options = options
    this.#data = data
    this.#values = new ReadColumns(table, data.length, ({ accessorFn }) => {
      const key = keyOf(accessorFn!)
      return [(row) => accessorFn!(data[row]!, row), key === undefined ? undefined : { records: data, key }]
    })
    this.#uniqueValues = new ReadColumns(table, data.length, ({ id, columnDef: { getUniqueValues } }) => [(row) => getUniqueValues ? getUniqueValues(data[row]!, row) : [this.value(id, row)]])
  }

  row(index: number): Row<TData> {
    const row = this.#rows[index]
    if (row) return row
    const original = this.#data[index]!
    return (this.#rows[index] = new TableRow(this, rowId(this.#options, original, index), index, original))
  }

  has(row: Row<TData>): boolean { return (row as TableRow<TData>)[source] === this }

  /** Every row, in the order of the data. */
  get model(): RowModel<TData> {
    if (this.#model) return this.#model
    const rows: Array<Row<TData>> = []
    for (let i = 0; i < this.count; i++) rows.push(this.row(i))
    return (this.#model = rowModel(rows))
  }

  /**
   * Undefined for a column that never had values. A column that is gone still returns what was read of it, so whether
   * there is such a column now is for `table.getColumn(columnId)?.accessorFn` to say.
   */
  values(columnId: string): ColumnValues | undefined { return this.#values.get(columnId) }
  value(columnId: string, row: number): unknown { return this.values(columnId)?.read(row) }
  uniqueValues(columnId: string, row: number): unknown { return this.#uniqueValues.get(columnId)?.read(row) }
}

/**
 * A row model with these rows. The other two lists are made when they are first read, because most apps never do.
 * Rows that were sorted or cut into a page have the `rowsById` of the model they come `from`.
 */
export function rowModel<TData>(rows: Array<Row<TData>>, from?: () => RowModel<TData>, isPage = false): RowModel<TData> {
  let flatRows: Array<Row<TData>> | undefined, rowsById: Record<string, Row<TData>> | undefined
  return {
    rows,
    // As in TanStack, only a page leaves out a row whose id it already has.
    get flatRows() { return (flatRows ??= isPage ? firstOfEachId(rows) : rows.slice()) },
    get rowsById() { return (rowsById ??= from ? from().rowsById : byId(rows)) },
  }
}

function firstOfEachId<TData>(rows: Array<Row<TData>>): Array<Row<TData>> {
  const seen = new Set<string>()
  return rows.filter((row) => !seen.has(row.id) && seen.add(row.id))
}

function byId<TData>(rows: Array<Row<TData>>): Record<string, Row<TData>> {
  // Inherits nothing, so that no id is taken.
  const map = Object.create(null)
  for (const row of rows) map[row.id] = row
  return map
}

// Under symbols, so that they stay out of JSON and `Object.keys`. Private fields would not work behind a proxy.
const source = Symbol('source'), cells = Symbol('cells'), context = Symbol('context')

export class TableRow<TData> implements Row<TData> {
  id: string
  index: number
  original: TData
  depth: number
  subRows: Array<Row<TData>>
  readonly [source]: DataRows<TData>
  [cells]: RowCells<TData> | undefined

  constructor(from: DataRows<TData>, id: string, index: number, original: TData) {
    this.id = id
    this.index = index
    this.original = original
    this.depth = 0
    this.subRows = []
    this[source] = from
    this[cells] = undefined
  }

  get table(): Table<TData> { return this[source].table }

  getValue<TValue>(columnId: string): TValue { return this[source].value(columnId, this.index) as TValue }
  renderValue<TValue>(columnId: string): TValue { return this.getValue<TValue>(columnId) ?? this.table.options.renderFallbackValue }
  getUniqueValues<TValue>(columnId: string): Array<TValue> { return this[source].uniqueValues(columnId, this.index) as Array<TValue> }
  getAllCells(): Array<Cell<TData>> { return cellsOf(this).list }
  getAllCellsByColumnId(): Record<string, Cell<TData>> {
    const all = cellsOf(this)
    if (all.byColumnId) return all.byColumnId
    const map = Object.create(null)
    for (const cell of all.list) map[cell.column.id] = cell
    return (all.byColumnId = map)
  }
  getDisplayIndex(): number { return (this.table as TableInstance<TData>)._pipeline.place(this) }

  // Rows have no rows below them until `getSubRows` is supported.
  getLeafRows(): Array<Row<TData>> { return [] }
  getParentRow(): Row<TData> | undefined { return undefined }
  getParentRows(): Array<Row<TData>> { return [] }
}

interface RowCells<TData> {
  columns: Array<Column<TData>>
  list: Array<Cell<TData>>
  byColumnId: Record<string, Cell<TData>> | undefined
}

/** The cells of a row, made again when the columns are new. */
function cellsOf<TData>(row: TableRow<TData>): RowCells<TData> {
  const columns = row.table.getAllLeafColumns()
  if (row[cells]?.columns !== columns) row[cells] = { columns, list: columns.map((column) => new TableCell(row, column)), byColumnId: undefined }
  return row[cells]!
}

export class TableCell<TData> implements Cell<TData> {
  id: string
  row: Row<TData>
  column: Column<TData>;
  [context]: CellContext<TData> | undefined

  constructor(row: Row<TData>, column: Column<TData>) {
    this.id = `${row.id}_${column.id}`
    this.row = row
    this.column = column
    this[context] = undefined
  }

  get table(): Table<TData> { return this.row.table }

  getValue<TValue = unknown>(): TValue { return this.row.getValue(this.column.id) }
  renderValue<TValue = unknown>(): TValue { return this.getValue<TValue>() ?? this.table.options.renderFallbackValue }
  getContext(): CellContext<TData> {
    return (this[context] ??= {
      table: this.table,
      column: this.column,
      row: this.row,
      cell: this,
      getValue: <TValue = unknown>() => this.getValue<TValue>(),
      renderValue: <TValue = unknown>() => this.renderValue<TValue>(),
    })
  }
}
