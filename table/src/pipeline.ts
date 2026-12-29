// Decides which rows a table shows and in what order, and what has to be done again after a change.
import { EngineTable, type SortKey } from './engine/client.ts'
import { attempt } from './engine/instance.ts'
import { DataRows, rowModel } from './rows.ts'
import { anything, engineSort, isConstructed, toText } from './sortFns.ts'
import type { Column, ColumnDef, PaginationState, Row, RowModel, SortFn, SortingState, Table } from './types.ts'
import type { ColumnValues } from './values.ts'

/** Rows go through these in this order. */
export type Stage = 'core' | 'filtered' | 'sorted'

/** One sorted column, with the options that it had when the order was decided. */
interface Sort<TData> { id: string; desc: boolean; sortFn: SortFn<TData>; def: ColumnDef<TData> }

/** How the rows are sorted. As in TanStack, only new settings or rows make another one, and new column definitions do not. */
interface Order<TData> {
  sorting: SortingState
  passing: Uint32Array | undefined
  /** The columns that it was made from. */
  columns: Array<Column<TData>>
  /** Empty if the rows stay in the order of the data. */
  sorts: Array<Sort<TData>>
  /** Whether the rows were ever sorted like this. Until then, new columns make another order. */
  used: boolean
  model?: RowModel<TData>
  places?: Uint32Array
}

/** The ranks of a column, which count from 0 and are equal where rows tie. `by` is what they were made with, once they are there. */
interface Ranks { slot: number; by?: ReadonlyArray<unknown> }
/** The text of a column. `fits` is false if the engine cannot hold it. */
interface Text { slot: number; fits?: boolean }

/**
 * What the engine has of this table. Slots are taken before user code runs, because an accessor or a sort function may read
 * this same table, which takes more of them.
 */
interface Copy<TData> {
  engine: EngineTable
  /** By column id. */
  ranks: Map<string, Ranks>
  /** By column id and case. */
  texts: Map<string, Text>
  /** The order that its rows are in. */
  order: Order<TData> | undefined
}

const unsorted: SortingState = []
/** How often a read starts again because user code changed the table under it. */
const TRIES = 10

export class Pipeline<TData> {
  readonly #table: Table<TData>
  #data: DataRows<TData> | undefined
  #order: Order<TData> | undefined
  #page: { cut: PaginationState; order: Order<TData>; model: RowModel<TData> } | undefined
  #copy: Copy<TData> | undefined
  readonly #failed: () => void
  /** How many reads are running, one inside the other. */
  #reading = 0
  /** Whether `release` was called during one. */
  #releasing = false

  /** `failed` is called when a read throws an error. */
  constructor(table: Table<TData>, failed: () => void) {
    this.#table = table
    this.#failed = failed
  }

  get #rows(): DataRows<TData> { return (this.#data ??= new DataRows(this.#table)) }

  /**
   * The numbers of the rows that pass the filters, in the order of the data, or undefined if all do. This is the one place
   * that decides it. Everything after it starts again when it returns another array.
   */
  #passing(): Uint32Array | undefined { return undefined }

  count(stage: Stage): number { return (stage === 'core' ? undefined : this.#passing()?.length) ?? this.#rows.count }

  /**
   * Runs a read, which is all work that calls accessors or sort functions. Starts it again if they set new data meanwhile, so
   * that one read never mixes the two.
   */
  read<T>(work: (source: DataRows<TData>) => T): T {
    this.#reading++
    try {
      for (let tries = 0; tries < TRIES; tries++) {
        const source = this.#rows, result = work(source)
        if (source === this.#rows) return result
      }
      throw new Error('Every read of the table set new data, so it never ends. Do not set data in an accessor or a sort function.')
    } catch (error) {
      // Any option may repair it, so the next read looks at all of them again.
      this.#order = undefined
      this.#failed()
      throw error
    } finally {
      if (!--this.#reading && this.#releasing) {
        this.#releasing = false
        this.#drop()
      }
    }
  }

  /** The rows at places `from` to `to`, cut to the places that exist. Only these are created. */
  rows(stage: Stage, from = 0, to = Infinity): Array<Row<TData>> {
    return this.read((source) => {
      const rows: Array<Row<TData>> = []
      const start = Math.max(0, Math.trunc(from)), end = Math.min(Math.trunc(to), this.count(stage))
      if (!(start < end)) return rows
      const numbers = this.#numbers(stage, start, end)
      if (source === this.#rows) for (let i = start; i < end; i++) rows.push(source.row(numbers ? numbers[i - start]! : i))
      return rows
    })
  }

  model(stage: Stage): RowModel<TData> {
    return this.read((source) => {
      if (stage !== 'sorted') return source.model
      const order = this.#sorted()
      return order.sorts.length ? (order.model ??= rowModel(this.rows('sorted'), () => source.model)) : source.model
    })
  }

  /** The rows on one page of the last stage. */
  page(cut: PaginationState): RowModel<TData> {
    return this.read((source) => {
      if (!this.count('sorted')) return this.model('sorted')
      const order = this.#sorted()
      if (this.#page?.cut === cut && this.#page.order === order) return this.#page.model
      const { pageIndex, pageSize } = cut, from = pageIndex ? pageIndex * pageSize : 0
      const model = rowModel(this.rows('sorted', from, from + pageSize), () => source.model, true)
      this.#page = { cut, order, model }
      return model
    })
  }

  /** Where a row is in the last stage, or -1. */
  place(row: Row<TData>): number {
    return this.read((source) => {
      if (!source.has(row)) return -1
      const order = this.#sorted(), numbers = order.places ? undefined : this.#numbers('sorted', 0, this.count('sorted'))
      if (numbers) {
        // From 1, so that a row that is not there has 0.
        order.places = new Uint32Array(source.count)
        for (let i = 0; i < numbers.length; i++) order.places[numbers[i]!] = i + 1
      }
      return order.places ? order.places[row.index]! - 1 : row.index
    })
  }

  dataChanged(): void {
    this.#drop()
    this.#data = this.#order = this.#page = undefined
  }

  /** Gives up the engine's memory, once no read is using it. The next read that needs the engine copies everything again. */
  release(): void {
    if (this.#reading) this.#releasing = true
    else this.#drop()
  }

  #drop(): void {
    const copy = this.#copy
    this.#copy = undefined
    copy?.engine.drop()
  }

  /** The numbers of the rows at these places, or undefined if they are the places themselves. Wrong if user code set new data. */
  #numbers(stage: Stage, from: number, to: number): Uint32Array | undefined {
    if (stage === 'core') return undefined
    const source = this.#rows, order = stage === 'sorted' ? this.#sorted() : undefined
    if (!order?.sorts.length) return this.#passing()?.subarray(from, to)
    const query = order.sorts.map(({ id, desc }) => `${id} ${desc ? 'descending' : 'ascending'}`).join(', ')
    // New data takes the engine table away, so the second try would sort the new rows for nothing.
    return attempt(`sort by ${query}`, () => (source === this.#rows ? this.#sort(order).window('sorted', from, to - from) : new Uint32Array(0)))
  }

  /** How the rows are to be sorted now. */
  #sorted(): Order<TData> {
    const { options, store } = this.#table, sorting = options.manualSorting ? unsorted : store.state.sorting, passing = this.#passing()
    const old = this.#order
    if (old?.sorting === sorting && old.passing === passing && (old.used || old.columns === this.#table.getAllColumns())) return old
    const source = this.#rows, columns = this.#table.getAllColumns(), sorts: Array<Sort<TData>> = []
    if (this.count('filtered')) for (const { id, desc } of sorting) {
      const column = this.#table.getColumn(id)
      if (column?.getCanSort()) sorts.push({ id, desc, sortFn: column.getSortFn(), def: column.columnDef })
    }
    const order = { sorting, passing, columns, sorts, used: !sorts.length }
    // An accessor may have set new data while the sort functions were chosen.
    if (source === this.#rows) this.#order = order
    return order
  }

  /** Brings the engine's rows into this order, copying what it does not have. */
  #sort(order: Order<TData>): EngineTable {
    if (!this.#copy || this.#copy.engine.lost) this.#copy = { engine: new EngineTable(this.#rows.count), ranks: new Map(), texts: new Map(), order: undefined }
    const copy = this.#copy
    for (let tries = 0; copy.order !== order; tries++) {
      if (tries === TRIES) throw new Error('A sort function keeps sorting its own table in another way, so it never ends.')
      const ranked = order.sorts.map((sort) => { const ranks = this.#rank(copy, sort, order.passing); return { ranks, by: ranks.by } })
      // While one column was ranked, user code may have had another one ranked in a different way.
      if (!ranked.every(({ ranks, by }) => ranks.by === by)) continue
      copy.engine.sort(order.sorts.map((sort, i) => sortKey(sort, ranked[i]!.ranks.slot)))
      copy.order = order
    }
    order.used = true
    return copy.engine
  }

  /** Ranks a column, unless its ranks are still good. */
  #rank(copy: Copy<TData>, { id, sortFn, def }: Sort<TData>, passing: Uint32Array | undefined): Ranks {
    const { engine, ranks } = copy, values = this.#rows.values(id)!, how = engineSort(sortFn)
    // Whether the rows whose value is undefined stay out of the comparison.
    const apart = !!def.sortUndefined
    let own = ranks.get(id)
    if (!own) ranks.set(id, (own = { slot: ranks.size }))
    // These functions take any value, so the text can be copied before anything asks what the column holds.
    if (how?.text === anything) this.#text(copy, id, values, how.fold)
    const missing = how && apart ? values.missing() : undefined
    // What a built-in function makes of a row does not depend on the other rows, so it ranks them all, whatever passes.
    const by = how ? [how, missing] : [sortFn, apart, passing, ...(isConstructed(sortFn) ? [sortFn.sort, sortFn.resolveDataValue] : [])]
    if (own.by?.length === by.length && by.every((part, i) => part === own.by![i])) return own

    const kinds = how ? values.kinds() : 0
    let text = -1
    if (how && !(kinds & ~how.numbers)) engine.rankNumbers(own.slot, values.numbers(), missing)
    else if (how && !(kinds & ~how.text) && (text = this.#text(copy, id, values, how.fold)) >= 0) engine.rankText(own.slot, text, how.natural, missing)
    else {
      const { ranks, distinct } = compared(this.#rows, values, id, sortFn, apart, how ? undefined : passing)
      engine.setRanks(own.slot, ranks, distinct)
    }
    own.by = by
    return own
  }

  /** The slot of a column's text, as the text functions see it, or -1 if the engine cannot hold it. */
  #text({ engine, texts }: Copy<TData>, id: string, values: ColumnValues, fold: boolean): number {
    const key = `${+fold}${id}`
    let text = texts.get(key)
    if (!text) texts.set(key, (text = { slot: texts.size }))
    text.fits ??= engine.setText(text.slot, (row) => toText(values.next(row)), fold)
    return text.fits ? text.slot : -1
  }
}

function sortKey({ desc, def: { sortUndefined, invertSorting } }: Sort<any>, slot: number): SortKey {
  const down = !desc === !!invertSorting
  return { slot, desc: down, missingFirst: sortUndefined === 'first' || sortUndefined === (down ? 1 : -1) }
}

/** Ranks made by calling the sort function, for what the engine cannot compare itself. */
function compared<TData>(source: DataRows<TData>, values: ColumnValues, id: string, sortFn: SortFn<TData>, apart: boolean, passing: Uint32Array | undefined) {
  const rows: Array<number> = [], missing: Array<number> = []
  for (let i = 0; i < (passing?.length ?? source.count); i++) {
    const row = passing ? passing[i]! : i
    if (apart && values.read(row) === undefined) missing.push(row)
    else rows.push(row)
  }
  const compare = comparison(source, values, id, sortFn), ranks = new Uint32Array(source.count)
  let distinct = 0
  rows.sort(compare)
  rows.forEach((row, i) => {
    if (!i || compare(rows[i - 1]!, row)) distinct++
    ranks[row] = distinct - 1
  })
  for (const row of missing) ranks[row] = distinct
  return { ranks, distinct }
}

/** A sort function for row numbers. */
function comparison<TData>(source: DataRows<TData>, values: ColumnValues, id: string, sortFn: SortFn<TData>): (a: number, b: number) => number {
  if (!isConstructed(sortFn)) return (a, b) => sortFn(source.row(a), source.row(b), id)
  const { resolveDataValue } = sortFn, resolved: Array<unknown> = new Array(source.count)
  const read = (row: number): unknown => {
    if (!resolveDataValue) return values.read(row)
    const value = resolved[row] ?? resolveDataValue(values.read(row))
    // `sort` may use up an object, such as a list that it shifts, so it gets a new one each time.
    if (typeof value !== 'object' && typeof value !== 'function') resolved[row] = value
    return value
  }
  return (a, b) => sortFn.sort(read(a), read(b), source.row(a), source.row(b), id)
}
