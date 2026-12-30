// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
// Rows and cells. Each is created when it is first read, and kept until the data changes.
import { keyOf } from './columns.ts'
import type { TableInstance } from './table.ts'
import type { Cell, CellContext, Column, FilterMeta, Row, RowModel, Table, TableOptions } from './types.ts'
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
  /** One of those, and its id. */
  #near: ColumnValues | undefined
  #nearId: string | undefined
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
    // The one at hand may be undefined, and have got values since.
    return (id === this.#nearId ? this.#near : undefined) ?? this.#now.get(id) ?? this.#find(id)
  }
  /** The same, and has the column at hand from then on, because a sort or filter function will ask for it with every row. */
  near(id: string): ColumnValues | undefined {
    this.#near = this.get(id)
    this.#nearId = id
    return this.#near
  }
  /** The ids of all columns that something was read of, also of those that are gone. */
  get ids(): Array<string> { return [...new Set([...this.#now.keys(), ...this.#before.keys()])] }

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
    this.#near = this.#nearId = undefined
    this.#columns = this.#table.options.columns
  }
}

/** What one filter said about each row. */
export interface Answers {
  /** The column id. The global filter has another name in `columnFilters`, which a column may have as its id. */
  readonly id: string
  readonly isGlobal: boolean
  answer(row: number): unknown
  /** What it gave to `addMeta`, by the id of the column that it looked at. The lists have holes. */
  readonly meta: Map<string, Array<unknown>>
  /** Whether all of this is there. While filters run, it is so for those that keep it from an earlier pass. */
  readonly isDone: boolean
}

const GLOBAL = '__global__'
let passes = 0

/** One run of all filters. Rows show what it said about them, and while it goes on also how far it is. */
export class Pass {
  /** A number, because an object that is read through a proxy is not equal to itself. */
  readonly id = ++passes
  readonly filters: ReadonlyArray<Answers>
  /** The row that it is at. The rows before that one have all their answers, and those after it show the pass `before`. */
  row = -1
  /** How many filters that row has the answers of. */
  step = 0
  before: Pass | undefined
  /** The rows that handed out their dictionaries while filters still ran. A filter may have written there, so what they hold now counts. */
  readonly shown = new Set<number>()
  runs = true
  /** How many answers the dictionary of the row that it is at has got. */
  told = 0
  /** The dictionary that the filter that runs now replaced. As in TanStack, its answer still goes there. */
  replaced: Record<string, unknown> | undefined

  constructor(filters: ReadonlyArray<Answers>, before: Pass | undefined) {
    this.filters = filters
    this.before = before
  }

  /** Writes the next answer into a dictionary. */
  tell(flags: Record<string, unknown>, step: number, row: number): void {
    const { id, isGlobal } = this.filters[step]!, answer = this.filters[step]!.answer(row)
    if (!isGlobal) flags[id] = answer
    // As in TanStack, a column with this id shares its flag.
    else if (answer || flags[GLOBAL] !== true) flags[GLOBAL] = answer
  }

  end(): void {
    this.runs = false
    this.row = Infinity
    this.before = undefined
  }
  /** Stops at the row that it is at, because a filter threw an error. */
  stop(): void {
    this.runs = false
    // Those are not seen again, and a filter that always throws would add one with each read.
    while (this.before && this.before.row <= this.row) this.before = this.before.before
  }
}

/** The dictionaries of a row, made when one of them is first read. */
interface Results { pass: number; flags: Record<string, any>; meta: Record<string, any> }
function copyMeta({ meta }: Answers, row: number, made: Results): void {
  for (const [id, list] of meta) if (row in list) (made.meta ??= Object.create(null))[id] = list[row]
}

/** The rows of one `data` array. New data gets a new one, and rows that somebody still holds keep reading the old. */
export class DataRows<TData> {
  readonly table: Table<TData>
  readonly length: number
  readonly #options: TableOptions<TData>
  /** The array that the table got. Somebody may have edited it since. */
  readonly given: ReadonlyArray<TData>
  readonly #data: ReadonlyArray<TData>
  /** Has holes, because most rows of a long table are never read. */
  readonly #rows: Array<TableRow<TData>> = []
  readonly #values: ReadColumns<TData>
  readonly #uniqueValues: ReadColumns<TData>
  #model: RowModel<TData> | undefined
  /** The last run of the filters. */
  pass: Pass | undefined
  /** Rows hold this function and not the object, because private fields do not work behind a proxy such as Vue's. */
  readonly self = (): DataRows<TData> => this

  constructor(table: Table<TData>) {
    // A copy, so that rows keep to their records when somebody edits the array.
    const { options } = table, data = options.data.slice()
    this.table = table
    this.length = data.length
    this.#options = options
    this.given = options.data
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
    return (this.#rows[index] = new TableRow(this.self, rowId(this.#options, original, index), index, original))
  }

  rows(numbers: Uint32Array): Array<Row<TData>> {
    const rows: Array<Row<TData>> = new Array(numbers.length)
    for (let i = 0; i < numbers.length; i++) rows[i] = this.row(numbers[i]!)
    return rows
  }

  has(row: Row<TData>): boolean { return (row as TableRow<TData>)[source]?.() === this }

  /** Every row, in the order of the data. */
  get model(): RowModel<TData> {
    if (this.#model) return this.#model
    const rows: Array<Row<TData>> = []
    for (let i = 0; i < this.length; i++) rows.push(this.row(i))
    return (this.#model = rowModel(rows))
  }

  /**
   * Undefined for a column that never had values. A column that is gone still returns what was read of it, so whether
   * there is such a column now is for `table.getColumn(columnId)?.accessorFn` to say.
   */
  values(columnId: string): ColumnValues | undefined { return this.#values.near(columnId) }
  /**
   * How much of these columns can be read now, whatever place they have, or of all columns, with those that are gone. What
   * user code said about the values of the rows is good for as long as this stays the same, because it may have read any of
   * them. It does not show a change of what else a row gives: `getAllCells`, and `renderValue` with `renderFallbackValue`.
   */
  reach(columns?: ReadonlyArray<{ id: string }>): Array<string> {
    const now = (columns ?? this.table.getAllFlatColumns()).map(({ id }) => id)
    const reachOf = (from: ReadColumns<TData>, ids: ReadonlyArray<string>) => ids.flatMap((id) => {
      const reach = from.get(id)?.reach
      // To user code a column without values looks the same as none.
      return reach ? `${reach} ${id}` : []
    })
    const gone = columns ? [] : [this.#values, this.#uniqueValues].flatMap((from) => reachOf(from, from.ids.filter((id) => !now.includes(id))))
    return [...reachOf(this.#values, now), ...gone].sort()
  }
  value(columnId: string, row: number): unknown { return this.#values.get(columnId)?.read(row) }
  uniqueValues(columnId: string, row: number): unknown { return this.#uniqueValues.get(columnId)?.read(row) }

  /** The pass whose results a row shows. */
  #passOf(index: number): Pass | undefined {
    let { pass } = this
    while (pass && index > pass.row) pass = pass.before
    return pass
  }
  /** Makes the dictionaries of a row, unless it has those of its pass. */
  results(index: number): Results {
    const row = this.row(index) as TableRow<TData>, pass = this.#passOf(index)
    if (row[results]?.pass === (pass?.id ?? 0)) return row[results]
    // They inherit nothing, so that no column id is taken.
    const made: Results = { pass: pass?.id ?? 0, flags: Object.create(null), meta: Object.create(null) }
    row[results] = made
    if (!pass) return made
    const isNow = index === pass.row, steps = isNow ? pass.step : pass.filters.length
    try {
      for (let step = 0; step < steps; step++) pass.tell(made.flags, step, index)
    } catch (error) {
      // The `toString` of a value may throw. The next one who reads this starts again.
      row[results] = undefined
      throw error
    }
    for (const filter of isNow ? pass.filters.slice(0, steps + 1) : pass.filters) copyMeta(filter, index, made)
    if (pass.runs) pass.shown.add(index)
    if (isNow) pass.told = steps
    return made
  }
  /** Takes the pass on to a filter of the row that it is at. */
  advance(pass: Pass, step: number): void {
    if (this.pass !== pass) {
      // A filter had these same rows filtered in another way. If an error stopped that, it still shows this pass after its rows.
      for (let other = this.pass; other; other = other.before) if (other.before === pass) other.before = pass.before
      pass.before = this.pass
      this.pass = pass
    }
    if (pass.shown.has(pass.row)) {
      const made = (this.row(pass.row) as TableRow<TData>)[results]
      if (made?.pass === pass.id) for (; pass.told < step; pass.told++) {
        pass.tell(pass.replaced ?? made.flags, pass.told, pass.row)
        pass.replaced = undefined
        // The others have just written theirs themselves.
        if (pass.filters[pass.told]!.isDone) copyMeta(pass.filters[pass.told]!, pass.row, made)
      }
    }
    pass.step = step
  }
  /** Whether the results that a row shows let it pass. */
  passes(index: number): boolean {
    const { flags } = this.results(index)
    return !flags || !this.pass!.filters.some(({ id, isGlobal }) => flags[isGlobal ? GLOBAL : id] === false)
  }
  addMeta(filter: Answers, index: number, columnId: string, meta: unknown): void {
    const pass = this.#passOf(index), isIn = pass?.filters.includes(filter)
    if (isIn) {
      let list = filter.meta.get(columnId)
      if (!list) filter.meta.set(columnId, (list = new Array(this.length)))
      list[index] = meta
      if ((this.row(index) as TableRow<TData>)[results]?.pass !== pass!.id) return
    }
    // The filter may be from an earlier pass, or have taken the dictionary away.
    const made = this.results(index)
    made.meta ??= Object.create(null)
    made.meta[columnId] = meta
  }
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
const source = Symbol('source'), results = Symbol('results'), cells = Symbol('cells'), context = Symbol('context')

export class TableRow<TData> implements Row<TData> {
  id: string
  index: number
  original: TData
  depth: number
  subRows: Array<Row<TData>>
  readonly [source]: () => DataRows<TData>;
  [results]: Results | undefined;
  [cells]: RowCells<TData> | undefined

  constructor(from: () => DataRows<TData>, id: string, index: number, original: TData) {
    this.id = id
    this.index = index
    this.original = original
    this.depth = 0
    this.subRows = []
    this[source] = from
    this[results] = undefined
    this[cells] = undefined
  }

  get table(): Table<TData> { return this[source]().table }

  get columnFilters(): Record<string, boolean> { return resultsOf(this).flags }
  set columnFilters(flags) {
    const made = resultsOf(this), { pass } = this[source]()
    if (pass?.runs && pass.row === this.index && pass.id === made.pass) pass.replaced ??= made.flags
    this[results] = { ...made, flags }
  }
  get columnFiltersMeta(): Record<string, FilterMeta> { return resultsOf(this).meta }
  set columnFiltersMeta(meta) { this[results] = { ...resultsOf(this), meta } }

  getValue<TValue>(columnId: string): TValue { return this[source]().value(columnId, this.index) as TValue }
  renderValue<TValue>(columnId: string): TValue { return this.getValue<TValue>(columnId) ?? this.table.options.renderFallbackValue }
  getUniqueValues<TValue>(columnId: string): Array<TValue> { return this[source]().uniqueValues(columnId, this.index) as Array<TValue> }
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

/** What a row shows. A copy that somebody made of a row keeps what it had, and the row itself follows the last pass. */
function resultsOf<TData>(row: TableRow<TData>): Results {
  const made = row[source]().results(row.index)
  return (row[results] ??= made)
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
