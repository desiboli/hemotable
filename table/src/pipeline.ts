// Decides which rows a table shows and in what order, and what has to be done again after a change.
import { EngineTable, type SortKey } from './engine/client.ts'
import { attempt } from './engine/instance.ts'
import { DataRows, rowModel } from './rows.ts'
import { anything, engineSort, isConstructed, toText } from './sortFns.ts'
import type { ColumnDef, PaginationState, Row, RowModel, SortFn, SortingState, Table } from './types.ts'
import type { ColumnValues } from './values.ts'

/** Rows go through these in this order. */
export type Stage = 'core' | 'filtered' | 'sorted'

/** One sorted column, with the options that it had when the order was decided. */
interface Sort<TData> { id: string; desc: boolean; sortFn: SortFn<TData>; def: ColumnDef<TData> }

/** How the rows are sorted. As in TanStack, only new settings or rows make another one, and new column definitions do not. */
interface Order<TData> {
  sorting: SortingState
  passing: Uint32Array | undefined
  /** Empty if the rows stay in the order of the data. */
  sorts: Array<Sort<TData>>
  /** Whether the rows were ever sorted like this. */
  used: boolean
  model?: RowModel<TData>
  places?: Uint32Array
}

/** What the ranks of a column were made with. Ranks count from 0 and are equal where rows tie. */
interface Ranks { slot: number; by: ReadonlyArray<unknown> }

/** What the engine has of this table. */
interface Copy<TData> {
  engine: EngineTable
  /** By column id. */
  ranks: Map<string, Ranks>
  /** Slots by column id and case, or -1 for text that the engine cannot hold. */
  texts: Map<string, number>
  /** The order that its rows are in. */
  order: Order<TData> | undefined
}

const unsorted: SortingState = []

export class Pipeline<TData> {
  readonly #table: Table<TData>
  #data: DataRows<TData> | undefined
  #order: Order<TData> | undefined
  #page: { cut: PaginationState; order: Order<TData>; model: RowModel<TData> } | undefined
  #copy: Copy<TData> | undefined

  constructor(table: Table<TData>) { this.#table = table }

  get #rows(): DataRows<TData> { return (this.#data ??= new DataRows(this.#table)) }

  /**
   * The numbers of the rows that pass the filters, in the order of the data, or undefined if all do. This is the one place
   * that decides it. Everything after it starts again when it returns another array.
   */
  #passing(): Uint32Array | undefined { return undefined }

  count(stage: Stage): number { return (stage === 'core' ? undefined : this.#passing()?.length) ?? this.#rows.count }

  /** The rows at places `from` to `to`, cut to the places that exist. Only these are created. */
  rows(stage: Stage, from = 0, to = Infinity): Array<Row<TData>> {
    const source = this.#rows, rows: Array<Row<TData>> = []
    const start = Math.max(0, Math.trunc(from)), end = Math.min(Math.trunc(to), this.count(stage))
    if (!(start < end)) return rows
    const numbers = this.#numbers(stage, start, end)
    for (let i = start; i < end; i++) rows.push(source.row(numbers ? numbers[i - start]! : i))
    return rows
  }

  model(stage: Stage): RowModel<TData> {
    const source = this.#rows
    if (stage !== 'sorted') return source.model
    const order = this.#sorted()
    return order.sorts.length ? (order.model ??= rowModel(this.rows('sorted'), () => source.model)) : source.model
  }

  /** The rows on one page of the last stage. */
  page(cut: PaginationState): RowModel<TData> {
    if (!this.count('sorted')) return this.model('sorted')
    const order = this.#sorted()
    if (this.#page?.cut === cut && this.#page.order === order) return this.#page.model
    const { pageIndex, pageSize } = cut, from = pageIndex ? pageIndex * pageSize : 0, source = this.#rows
    const model = rowModel(this.rows('sorted', from, from + pageSize), () => source.model, true)
    this.#page = { cut, order, model }
    return model
  }

  /** Where a row is in the last stage, or -1. */
  place(row: Row<TData>): number {
    if (!this.#rows.has(row)) return -1
    const order = this.#sorted(), numbers = order.places ? undefined : this.#numbers('sorted', 0, this.count('sorted'))
    if (numbers) {
      // From 1, so that a row that is not there has 0.
      order.places = new Uint32Array(this.#rows.count)
      for (let i = 0; i < numbers.length; i++) order.places[numbers[i]!] = i + 1
    }
    return order.places ? order.places[row.index]! - 1 : row.index
  }

  changed(what: 'data' | 'columns'): void {
    if (what === 'data') {
      this.release()
      this.#data = this.#order = this.#page = undefined
    } else if (!this.#order?.used) this.#order = undefined
  }

  /** Gives up the engine's memory. The next read that needs the engine copies everything again. */
  release(): void {
    const copy = this.#copy
    this.#copy = undefined
    copy?.engine.drop()
  }

  /** The numbers of the rows at these places, or undefined if they are the places themselves. */
  #numbers(stage: Stage, from: number, to: number): Uint32Array | undefined {
    if (stage === 'core') return undefined
    const order = stage === 'sorted' ? this.#sorted() : undefined
    if (!order?.sorts.length) return this.#passing()?.subarray(from, to)
    const query = order.sorts.map(({ id, desc }) => `${id} ${desc ? 'descending' : 'ascending'}`).join(', ')
    return attempt(`sort by ${query}`, () => this.#sort(order).window('sorted', from, to - from))
  }

  /** How the rows are to be sorted now. */
  #sorted(): Order<TData> {
    const { options, store } = this.#table, sorting = options.manualSorting ? unsorted : store.state.sorting, passing = this.#passing()
    if (this.#order?.sorting === sorting && this.#order.passing === passing) return this.#order
    const sorts: Array<Sort<TData>> = []
    if (this.count('filtered')) for (const { id, desc } of sorting) {
      const column = this.#table.getColumn(id)
      if (column?.getCanSort()) sorts.push({ id, desc, sortFn: column.getSortFn(), def: column.columnDef })
    }
    return (this.#order = { sorting, passing, sorts, used: !sorts.length })
  }

  /** Brings the engine's rows into this order, copying what it does not have. */
  #sort(order: Order<TData>): EngineTable {
    if (!this.#copy || this.#copy.engine.lost) this.#copy = { engine: new EngineTable(this.#rows.count), ranks: new Map(), texts: new Map(), order: undefined }
    const copy = this.#copy
    if (copy.order !== order) {
      copy.engine.sort(order.sorts.map((sort) => this.#key(copy, sort, order.passing)))
      copy.order = order
      order.used = true
    }
    return copy.engine
  }

  #key(copy: Copy<TData>, { id, desc, sortFn, def }: Sort<TData>, passing: Uint32Array | undefined): SortKey {
    const { sortUndefined, invertSorting } = def, down = !desc === !!invertSorting
    const missingFirst = sortUndefined === 'first' || sortUndefined === (down ? 1 : -1)
    return { slot: this.#rank(copy, id, sortFn, !!sortUndefined, passing), desc: down, missingFirst }
  }

  /** Ranks a column, unless its ranks are still good. `apart` keeps the rows whose value is undefined out of the comparison. */
  #rank(copy: Copy<TData>, id: string, sortFn: SortFn<TData>, apart: boolean, passing: Uint32Array | undefined): number {
    const { engine, ranks } = copy, values = this.#rows.values(id)!, how = engineSort(sortFn)
    // These functions take any value, so the text can be copied before anything asks what the column holds.
    if (how?.text === anything) this.#text(copy, id, values, how.fold)
    const missing = how && apart ? values.missing() : undefined
    // What a built-in function makes of a row does not depend on the other rows, so it ranks them all, whatever passes.
    const by = how ? [how, missing] : [sortFn, apart, passing, ...(isConstructed(sortFn) ? [sortFn.sort, sortFn.resolveDataValue] : [])]
    const old = ranks.get(id), slot = old?.slot ?? ranks.size
    if (old && old.by.length === by.length && by.every((part, i) => part === old.by[i])) return slot

    const kinds = how ? values.kinds() : 0
    let text = -1
    if (how && !(kinds & ~how.numbers)) engine.rankNumbers(slot, values.numbers(), missing)
    else if (how && !(kinds & ~how.text) && (text = this.#text(copy, id, values, how.fold)) >= 0) engine.rankText(slot, text, how.natural, missing)
    else {
      const { ranks, distinct } = compared(this.#rows, values, id, sortFn, apart, how ? undefined : passing)
      engine.setRanks(slot, ranks, distinct)
    }
    ranks.set(id, { slot, by })
    return slot
  }

  /** The slot of a column's text, as the text functions see it. */
  #text({ engine, texts }: Copy<TData>, id: string, values: ColumnValues, fold: boolean): number {
    const key = `${+fold}${id}`
    let slot = texts.get(key)
    if (slot === undefined) {
      slot = engine.setText(texts.size, (row) => toText(values.next(row)), fold) ? texts.size : -1
      texts.set(key, slot)
    }
    return slot
  }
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
