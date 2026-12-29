// Decides which rows a table shows and in what order, and what has to be done again after a change.
import { EngineTable, type SortKey } from './engine/client.ts'
import { attempt } from './engine/instance.ts'
import { ask, Filter, type FilterColumn, findNumbers, look } from './features/filtering.ts'
import { boundsOf, isBuiltIn, isInNumbers, searchFold } from './filterFns.ts'
import { DataRows, Pass, rowModel } from './rows.ts'
import { anything, engineSort, isConstructed } from './sortFns.ts'
import type { TableInstance } from './table.ts'
import type { Column, ColumnDef, PaginationState, Row, RowModel, SortFn, SortingState, TableState } from './types.ts'
import { ColumnValues, Kind } from './values.ts'

/** Rows go through these in this order. */
export type Stage = 'core' | 'filtered' | 'sorted'

/** Which rows pass. As in TanStack, only new settings or rows decide it again, and new column definitions do not. */
interface Passing<TData> {
  /** The settings that decided it, as `store.state` and `store.given` had them. */
  state: TableState
  given: TableState
  filters: ReadonlyArray<Filter<TData>>
  pass: Pass
  /** Undefined if all do. */
  rows: Uint32Array | undefined
}

/** One sorted column, with the options that it had when the order was decided. */
interface Sort<TData> { id: string; desc: boolean; sortFn: SortFn<TData>; def: ColumnDef<TData> }

/** How the rows are sorted. As in TanStack, only new settings or rows make another one, and new column definitions do not. */
interface Order<TData> {
  sorting: SortingState
  /** What the filters made, or undefined if none is set. Another one makes another order, also with the same rows. */
  filtered: Passing<TData> | undefined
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

/** What decides the rows of a stage. */
type Stand<TData> = Pick<Order<TData>, 'sorts' | 'passing' | 'model'> & { used?: boolean }

/** The ranks of a column, which count from 0 and are equal where rows tie. `by` is what they were made with, once they are there. */
interface Ranks { slot: number; by?: ReadonlyArray<unknown> }
/** The text of a column. `fits` is false if the engine cannot hold it. If it `isPlain`, it is the same for searching and sorting. */
interface Text { slot: number; fits?: boolean; isPlain?: boolean }
/** The rows that pass one filter, or whatever else it `holds`. */
interface Mark { slot: number; holds: unknown }

/**
 * What the engine has of this table. Slots are taken before user code runs, because an accessor or a sort function may read
 * this same table, which takes more of them.
 */
interface Copy<TData> {
  engine: EngineTable
  /** By column id. */
  ranks: Map<string, Ranks>
  /** By use, case and column id. */
  texts: Map<string, Text>
  marks: Map<string, Mark>
  /** The rows that its filters let pass, as in `Passing.rows`. */
  passing: Uint32Array | undefined
  /** The order that its rows are in. */
  order: Stand<TData> | undefined
}

const unsorted: SortingState = []
const hasSearch = ({ globalFilter }: TableState): boolean => globalFilter !== undefined && globalFilter !== null && globalFilter !== ''
const sameFilters = (a: TableState, b: TableState): boolean => a.columnFilters === b.columnFilters && Object.is(a.globalFilter, b.globalFilter)
/** How often a read starts again because user code changed the table under it. */
const TRIES = 10

export class Pipeline<TData> {
  readonly #table: TableInstance<TData>
  #data: DataRows<TData> | undefined
  #passed: Passing<TData> | undefined
  #order: Order<TData> | undefined
  #page: { cut: PaginationState; order: Order<TData>; model: RowModel<TData> } | undefined
  /** The filtered models, by the rows that pass. */
  readonly #models = new WeakMap<Uint32Array, RowModel<TData>>()
  #copy: Copy<TData> | undefined
  readonly #failed: () => void
  /** How many reads are running, one inside the other. */
  #reading = 0
  /** Whether `release` was called during one. */
  #releasing = false

  /** `failed` is called when a read throws an error. */
  constructor(table: TableInstance<TData>, failed: () => void) {
    this.#table = table
    this.#failed = failed
  }

  get #rows(): DataRows<TData> { return (this.#data ??= new DataRows(this.#table)) }

  count(stage: Stage): number { return this.read((source) => (this.#stage(stage).passing ?? source).length) }

  /**
   * Runs a read, which is all work that calls accessors, filter functions or sort functions. Starts it again if they set new
   * data meanwhile, so that one read never mixes the two.
   */
  read<T>(work: (source: DataRows<TData>) => T): T {
    this.#reading++
    try {
      for (let tries = 0; tries < TRIES; tries++) {
        const source = this.#rows, result = work(source)
        if (source === this.#rows) return result
      }
      throw new Error('Every read of the table set new data, so it never ends. Do not set data in an accessor, a filter function or a sort function.')
    } catch (error) {
      // Any option may repair it, so the next read looks at all of them again.
      this.#passed = this.#order = undefined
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
    return this.read((source) => this.#cut(source, this.#stage(stage), from, to))
  }

  model(stage: Stage): RowModel<TData> { return this.read((source) => (stage === 'core' ? source.model : this.#model(source, this.#stage(stage)))) }

  /** The rows on one page of the last stage. */
  page(cut: PaginationState): RowModel<TData> {
    return this.read((source) => {
      const order = this.#sorted()
      if (!(order.passing ?? source).length) return this.#model(source, order)
      if (this.#page?.cut === cut && this.#page.order === order) return this.#page.model
      const { pageIndex, pageSize } = cut, from = pageIndex ? pageIndex * pageSize : 0
      const model = rowModel(this.#cut(source, order, from, from + pageSize), () => this.#filtered(source, order.passing), true)
      // It is empty if user code set new data meanwhile, and the order may go on with that.
      if (source === this.#rows) this.#page = { cut, order, model }
      return model
    })
  }

  /** Where a row is in the last stage, or -1. */
  place(row: Row<TData>): number {
    return this.read((source) => {
      if (!source.has(row)) return -1
      const order = this.#sorted(), numbers = order.places ? undefined : this.#numbers(source, order, 0, source.length)
      if (source !== this.#rows) return -1
      if (numbers) {
        // From 1, so that a row that is not there has 0.
        order.places = new Uint32Array(source.length)
        for (let i = 0; i < numbers.length; i++) order.places[numbers[i]!] = i + 1
      }
      return order.places ? order.places[row.index]! - 1 : row.index
    })
  }

  dataChanged(): void {
    this.#drop()
    this.#data = this.#passed = this.#order = this.#page = undefined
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

  /** What decides the rows of a stage. The rest of a read keeps to it, because user code may change the settings meanwhile. */
  #stage(stage: Stage): Stand<TData> {
    if (stage === 'sorted') return this.#sorted()
    return { sorts: [], passing: stage === 'core' ? undefined : this.#passing()?.rows }
  }

  #cut(source: DataRows<TData>, stand: Stand<TData>, from: number, to: number): Array<Row<TData>> {
    const rows: Array<Row<TData>> = []
    const start = Math.max(0, Math.trunc(from)), end = Math.min(Math.trunc(to), (stand.passing ?? source).length)
    if (!(start < end)) return rows
    const numbers = this.#numbers(source, stand, start, end)
    if (source !== this.#rows) return rows
    if (numbers) return source.rows(numbers)
    for (let i = start; i < end; i++) rows.push(source.row(i))
    return rows
  }

  #model(source: DataRows<TData>, stand: Stand<TData>): RowModel<TData> {
    const filtered = () => this.#filtered(source, stand.passing)
    if (!stand.sorts.length) return filtered()
    if (stand.model) return stand.model
    const model = rowModel(this.#cut(source, stand, 0, Infinity), filtered)
    if (source === this.#rows) stand.model = model
    return model
  }

  #filtered(source: DataRows<TData>, passing: Uint32Array | undefined): RowModel<TData> {
    if (!passing) return source.model
    let model = this.#models.get(passing)
    if (!model) this.#models.set(passing, (model = rowModel(source.rows(passing))))
    return model
  }

  /** The numbers of the rows at these places, or undefined if they are the places themselves. Wrong if user code set new data. */
  #numbers(source: DataRows<TData>, stand: Stand<TData>, from: number, to: number): Uint32Array | undefined {
    if (!stand.sorts.length) return stand.passing?.subarray(from, to)
    const query = stand.sorts.map(({ id, desc }) => `${id} ${desc ? 'descending' : 'ascending'}`).join(', ')
    // New data takes the engine table away, so the second try would sort the new rows for nothing.
    return attempt(`sort by ${query}`, () => (source === this.#rows ? this.#sort(stand).window('sorted', from, to - from) : new Uint32Array(0)))
  }

  /** What the filters let pass, or undefined if none is set. */
  #passing(): Passing<TData> | undefined {
    const { options, store: { state, given } } = this.#table, old = this.#passed
    if (options.manualFiltering) return undefined
    let passed = old
    if (!old || !sameFilters(old.given, given)) {
      const source = this.#rows, filters = source.length ? this.#filters(source, given) : []
      if (old && sameFilters(old.state, state) && filters.length === old.filters.length && filters.every((filter, i) => filter.isStill(old.filters[i]!))) old.given = given
      else passed = { state, given, ...this.#filter(source, filters.map((filter) => old?.filters.find((other) => !other.isLoose && other.isLike(filter)) ?? filter)) }
      // User code may have set new data, or had these rows filtered in another way.
      if (source === this.#rows) {
        this.#passed = passed
        source.pass = passed!.pass
      }
    }
    return given.columnFilters.length || hasSearch(given) ? passed : undefined
  }

  /** The filters that count with these settings. */
  #filters(source: DataRows<TData>, settings: TableState): Array<Filter<TData>> {
    const filters: Array<Filter<TData>> = [], table = this.#table, all = table.getAllFlatColumns()
    for (const { id, value } of settings.columnFilters) {
      const column = table.getColumn(id), fn = column?.getFilterFn()
      if (fn) filters.push(new Filter(source, all, id, false, fn, value, [column!]))
    }
    if (!hasSearch(settings)) return filters
    const fn = table.getGlobalFilterFn(), columns = fn ? table.getAllLeafColumns().filter((column) => column.getCanGlobalFilter()) : []
    if (fn && columns.length) filters.push(new Filter(source, all, '', true, fn, settings.globalFilter, columns))
    return filters
  }

  /** Runs the filters that have no answers yet, and has the engine put all of them together. */
  #filter(source: DataRows<TData>, filters: Array<Filter<TData>>): Pick<Passing<TData>, 'filters' | 'pass' | 'rows'> {
    const pass = new Pass(filters, source.pass), made = (rows?: Uint32Array) => ({ filters, pass, rows }), asked: Array<number> = []
    filters.forEach((filter, step) => {
      if (filter.isDone) return
      filter.columns = filter.columns.filter((column) => !this.#knows(source, filter, column))
      if (!filter.columns.length) return
      filter.passing ??= new Uint8Array(source.length)
      asked.push(step)
    })
    const custom = asked.map((step) => filters[step]!).filter(({ fn }) => !isBuiltIn(fn))
    if (custom.length) this.#ask(source, pass, asked)
    else for (const step of asked) look(filters[step]!, source.length)
    if (source !== this.#rows) return made()
    for (const filter of filters) filter.isDone = true
    source.pass = pass
    pass.end()
    if (!filters.length) return made()

    // As in TanStack, the last filter of a column decides, and a column may share its flag with the global filter.
    const last = new Map(filters.map((filter) => [filter.isGlobal ? 'global' : `column ${filter.id}`, filter]))
    if (last.has('global') && last.has('column __global__')) for (let row = 0; row < source.length; row++) pass.shown.add(row)
    const rows = attempt(`filter by ${[...last.keys()].join(', ')}`, () => {
      if (source !== this.#rows) return new Uint32Array(0)
      const copy = this.#copied(source)
      // Before the first mark, because copying text may run user code, which may filter this same table.
      for (const { texts } of filters) for (const text of texts) this.#text(copy, text.id, text.values, text.fold, true)
      const marks = Array.from(last, ([key, filter]) => this.#mark(copy, key, filter, (slot) => {
        if (filter.passing || !filter.texts.length) copy.engine.setMark(slot, filter.passing ?? new Uint8Array(source.length))
        filter.texts.forEach(({ id, values, fold }, i) => copy.engine.findText(slot, this.#text(copy, id, values, fold, true), filter.value, !!filter.passing || i > 0))
      }))
      copy.order = undefined
      return (copy.passing = copy.engine.window('filtered', 0, copy.engine.filter(marks)))
    })
    if (!pass.shown.size) return made(rows)

    // Copying text again after a crash may have run user code, which had these rows filtered in another way.
    source.pass = pass
    // What a filter found or wrote on a row may depend on the other filters, so it has to run again with the next ones.
    for (const filter of custom) filter.isLoose = true
    const passing = bytes(rows, source.length)
    for (const row of pass.shown) passing[row] = +source.passes(row)
    return made(Uint32Array.from(passing.keys()).filter((row) => passing[row]))
  }

  /** Finds out what a filter says about a column without calling its function for each row. Returns false if that is not possible. */
  #knows(source: DataRows<TData>, filter: Filter<TData>, { id, values }: FilterColumn): boolean {
    const { fn, value } = filter, fold = searchFold(fn)
    if (!values) return false
    if (fold === undefined) {
      const bounds = boundsOf(fn, value)
      if (!bounds || values.kinds() & ~(bounds.dates ? Kind.number | Kind.date : Kind.number)) return false
      findNumbers((filter.passing ??= new Uint8Array(source.length)), values.numbers(), bounds, !!fn({ getValue: () => NaN } as unknown as Row<TData>, id, value))
      return true
    }
    // The engine skips rows without text, and cannot hold half a surrogate pair.
    if (typeof value !== 'string' || !value || !value.isWellFormed()) return false
    // No number has these letters, so the numbers do not have to become text.
    if (!isInNumbers(value, fold) && typeof values.first() === 'number' && !(values.kinds() & ~(Kind.number | Kind.null | Kind.undefined))) return true
    if (!attempt(`search ${id}`, () => source === this.#rows && this.#text(this.#copied(source), id, values, fold, true) >= 0)) return false
    filter.texts.push({ id, values, fold })
    return true
  }

  /** Calls the functions row by row, because a custom one gets the row, and may read and change what the ones before it said. */
  #ask(source: DataRows<TData>, pass: Pass, steps: Array<number>): void {
    const filters = pass.filters as ReadonlyArray<Filter<TData>>
    source.pass = pass
    try {
      for (let index = 0; index < source.length && source === this.#rows; index++) {
        const row = source.row(index)
        pass.row = index
        pass.step = 0
        for (const step of steps) {
          const filter = filters[step]!
          source.advance(pass, step)
          for (const column of filter.columns) {
            // One column of a global filter is enough, also one whose numbers were looked at before.
            if (filter.passing![index]) break
            filter.note(index, ask(source, filter, row, index, column))
          }
        }
        source.advance(pass, filters.length)
      }
    } catch (error) {
      pass.stop()
      throw error
    }
  }

  /** How the rows are to be sorted now. */
  #sorted(): Order<TData> {
    const source = this.#rows, filtered = this.#passing(), passing = filtered?.rows, { options, store } = this.#table, sorting = options.manualSorting ? unsorted : store.state.sorting
    const old = this.#order
    if (old?.sorting === sorting && old.filtered === filtered && (old.used || old.columns === this.#table.getAllColumns())) return old
    const columns = this.#table.getAllColumns(), sorts: Array<Sort<TData>> = []
    if ((passing ?? source).length) for (const { id, desc } of sorting) {
      const column = this.#table.getColumn(id)
      if (column?.getCanSort()) sorts.push({ id, desc, sortFn: column.getSortFn(), def: column.columnDef })
    }
    const order = { sorting, filtered, passing, columns, sorts, used: !sorts.length }
    // A filter function may have set new data, or an accessor while the sort functions were chosen.
    if (source === this.#rows) this.#order = order
    return order
  }

  /** What the engine has of these rows, which is nothing if its table is lost. */
  #copied(source: DataRows<TData>): Copy<TData> {
    if (!this.#copy || this.#copy.engine.lost) this.#copy = { engine: new EngineTable(source.length), ranks: new Map(), texts: new Map(), marks: new Map(), passing: undefined, order: undefined }
    return this.#copy
  }

  /** Brings the engine's rows into this order, copying what it does not have. */
  #sort(order: Stand<TData>): EngineTable {
    const source = this.#rows, copy = this.#copied(source), { passing } = order
    for (let tries = 0; copy.order !== order; tries++) {
      if (tries === TRIES) throw new Error('A sort function keeps sorting its own table in another way, so it never ends.')
      const ranked = order.sorts.map((sort) => { const ranks = this.#rank(copy, sort, passing); return { ranks, by: ranks.by } })
      // While one column was ranked, user code may have had another one ranked in a different way.
      if (!ranked.every(({ ranks, by }) => ranks.by === by)) continue
      if (copy.passing !== passing) {
        copy.engine.filter(passing ? [this.#mark(copy, 'passing', passing, (slot) => copy.engine.setMark(slot, bytes(passing, source.length)))] : [])
        copy.passing = passing
      }
      copy.engine.sort(order.sorts.map((sort, i) => sortKey(sort, ranked[i]!.ranks.slot)))
      copy.order = order
    }
    order.used = true
    return copy.engine
  }

  /** The slot of a mark, which is only set when it holds something else. */
  #mark({ marks }: Copy<TData>, key: string, holds: unknown, set: (slot: number) => void): number {
    let mark = marks.get(key)
    if (!mark) marks.set(key, (mark = { slot: marks.size, holds: undefined }))
    if (mark.holds !== holds) {
      mark.holds = undefined
      set(mark.slot)
      mark.holds = holds
    }
    return mark.slot
  }

  /** Ranks a column, unless its ranks are still good. */
  #rank(copy: Copy<TData>, { id, sortFn, def }: Sort<TData>, passing: Uint32Array | undefined): Ranks {
    // User code may have taken the column away before anything read it.
    const { engine, ranks } = copy, values = this.#rows.values(id) ?? new ColumnValues(this.#rows.length), { reach } = values, how = engineSort(sortFn)
    // Whether the rows whose value is undefined stay out of the comparison.
    const apart = !!def.sortUndefined
    let own = ranks.get(id)
    if (!own) ranks.set(id, (own = { slot: ranks.size }))
    // These functions take any value, so the text can be copied before anything asks what the column holds.
    if (how?.text === anything) this.#text(copy, id, values, how.fold, false)
    const kinds = how ? values.kinds() : 0, missing = how && apart ? values.missing() : undefined, canRank = how && values.reach === true
    const isNumbers = canRank && !(kinds & ~how.numbers), text = canRank && !isNumbers && !(kinds & ~how.text) ? this.#text(copy, id, values, how.fold, false) : -1
    // The engine ranks all rows, whatever passes, because a value's rank does not depend on the others. A sort function may
    // contradict itself, as some built-in ones do on mixed values, and then the rows that do not pass would change the order.
    const by = isNumbers || text >= 0 ? [how, missing] : [sortFn, apart, passing, reach, ...(isConstructed(sortFn) ? [sortFn.sort, sortFn.resolveDataValue] : [])]
    if (own.by?.length === by.length && by.every((part, i) => part === own.by![i])) return own

    if (isNumbers) engine.rankNumbers(own.slot, values.numbers(), missing)
    else if (text >= 0) engine.rankText(own.slot, text, how!.natural, missing)
    else {
      const { ranks, distinct } = compared(this.#rows, values, id, sortFn, apart, passing)
      engine.setRanks(own.slot, ranks, distinct)
    }
    // Good for no other sort if an accessor took its own column away just now, because the rest of its rows counted as undefined.
    own.by = values.reach === reach ? by : []
    return own
  }

  /**
   * The slot of a column's text, or -1 if the engine cannot hold it or nobody can read all of it now. To a search, dates and
   * all else that is not `null` or `undefined` have text too. To the sort functions only text and finite numbers have some.
   */
  #text({ engine, texts }: Copy<TData>, id: string, values: ColumnValues, fold: boolean, search: boolean): number {
    const key = `${+search}${+fold}${id}`, other = texts.get(`${+!search}${+fold}${id}`)
    let text = texts.get(key)
    if (!text) texts.set(key, (text = other?.isPlain ? other : { slot: new Set(texts.values()).size }))
    if (text.fits === undefined) {
      let isPlain = true, ready = 0, all: ArrayLike<unknown> | undefined
      const fits = engine.setText(text.slot, (row) => {
        // Text that was just read is still in the processor's cache.
        if (row === ready) all = values.all(ready = row + 4096)
        const value = all ? all[row] : values.next(row)
        if (typeof value === 'string') return value
        if (value == null) return ''
        if (typeof value === 'number' && isFinite(value)) return String(value)
        isPlain = false
        return search ? String(value) : ''
      }, fold)
      // Without an accessor this may be only a part of the text, also if the accessor took its own column away just now.
      if (values.reach !== true) return -1
      text.isPlain = fits && isPlain
      text.fits = fits
    }
    return text.fits ? text.slot : -1
  }
}

/** 1 for each of these rows. */
function bytes(rows: Uint32Array, count: number): Uint8Array {
  const all = new Uint8Array(count)
  for (const row of rows) all[row] = 1
  return all
}

function sortKey({ desc, def: { sortUndefined, invertSorting } }: Sort<any>, slot: number): SortKey {
  const down = !desc === !!invertSorting
  return { slot, desc: down, missingFirst: sortUndefined === 'first' || sortUndefined === (down ? 1 : -1) }
}

/** Ranks made by calling the sort function, for what the engine cannot compare itself. */
function compared<TData>(source: DataRows<TData>, values: ColumnValues, id: string, sortFn: SortFn<TData>, apart: boolean, passing: Uint32Array | undefined) {
  const rows: Array<number> = [], missing: Array<number> = []
  for (let i = 0; i < (passing ?? source).length; i++) {
    const row = passing ? passing[i]! : i
    if (apart && values.read(row) === undefined) missing.push(row)
    else rows.push(row)
  }
  const compare = comparison(source, values, id, sortFn), ranks = new Uint32Array(source.length)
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
  const { resolveDataValue } = sortFn, resolved: Array<unknown> = new Array(source.length)
  const read = (row: number): unknown => {
    if (!resolveDataValue) return values.read(row)
    const value = resolved[row] ?? resolveDataValue(values.read(row))
    // `sort` may use up an object, such as a list that it shifts, so it gets a new one each time.
    if (typeof value !== 'object' && typeof value !== 'function') resolved[row] = value
    return value
  }
  return (a, b) => sortFn.sort(read(a), read(b), source.row(a), source.row(b), id)
}
