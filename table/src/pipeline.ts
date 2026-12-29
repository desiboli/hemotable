// Decides which rows a table shows and in what order, and what has to be done again after a change.
import { attempt } from './engine/instance.ts'
import { bytes, EngineCopy, type Sort, TRIES } from './engineCopy.ts'
import { ask, Filter, type FilterColumn, findNumbers, look } from './features/filtering.ts'
import { boundsOf, isBuiltIn, isInNumbers, searchFold } from './filterFns.ts'
import { DataRows, Pass, rowModel } from './rows.ts'
import { engineSort } from './sortFns.ts'
import { sameItems } from './state.ts'
import type { TableInstance } from './table.ts'
import type { Column, PaginationState, Row, RowModel, SortFnDef, SortingState, TableState } from './types.ts'
import { Kind } from './values.ts'

/** Rows go through these in this order. */
export type Stage = 'core' | 'filtered' | 'sorted'

/** What may be reset once a stage was computed again, in TanStack's order. */
const resets = { core: ['autoResetPageIndex', 'autoResetSorting'], filtered: ['autoResetPageIndex'], sorted: ['autoResetPageIndex'] } as const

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

/** How the rows are sorted. As in TanStack, only new settings or rows make another one, and new column definitions do not. */
interface Order<TData> {
  /** What was last given to sort by, as in `store.given`, and the filters that were given then. Undefined to decide it again. */
  given: SortingState | undefined
  filters: TableState | undefined
  /** All that decided it. Settings that are given anew but decide the same keep it. */
  by: ReadonlyArray<unknown>
  /** What the filters made, or undefined if there is nothing to filter. Another one makes another order, also with the same rows. */
  filtered: Passing<TData> | undefined
  passing: Uint32Array | undefined
  /** The columns that it was made from. */
  columns: Array<Column<TData>>
  /** Empty if the rows stay in the order of the data. */
  sorts: Array<Sort<TData>>
  /** Whether the rows were ever sorted like this. Until then, new columns make another order. */
  used: boolean
  /** Whether a function is called to compare the rows. The next time it may find values that it did not find before. */
  isCustom: boolean
  /** What was read of it. */
  model?: RowModel<TData>
  places?: Uint32Array
  page?: { cut: PaginationState; model: RowModel<TData> }
}

/** What decides the rows of a stage. */
type Stand<TData> = Pick<Order<TData>, 'sorts' | 'passing' | 'model'> & Partial<Pick<Order<TData>, 'used' | 'by'>>

const unsorted: SortingState = []
const hasSearch = ({ globalFilter }: TableState): boolean => globalFilter !== undefined && globalFilter !== null && globalFilter !== ''
const sameFilters = (a: TableState, b: TableState): boolean => a.columnFilters === b.columnFilters && Object.is(a.globalFilter, b.globalFilter)
export class Pipeline<TData> {
  readonly #table: TableInstance<TData>
  #data: DataRows<TData> | undefined
  #passed: Passing<TData> | undefined
  /** The second one is for `manualSorting`, so that switching that off again finds the first one. */
  #orders: Array<Order<TData> | undefined> = []
  /** The filtered models, by the rows that pass. */
  readonly #models = new WeakMap<Uint32Array, RowModel<TData>>()
  #copy: EngineCopy<TData> | undefined
  readonly #failed: () => void
  /** How many reads are running, one inside the other. */
  #reading = 0
  /** Whether `release` was called during one. */
  #releasing = false
  /** The stages that were computed since the last read that succeeded, and those that were computed before it. */
  readonly #made = new Set<Stage>()
  readonly #ran = new Set<Stage>()
  /** How often the table was released. */
  #lives = 0

  /** `failed` is called when a read throws an error. */
  constructor(table: TableInstance<TData>, failed: () => void) {
    this.#table = table
    this.#failed = failed
  }

  /** The rows of the data that the table has now. New data starts everything again. */
  get #rows(): DataRows<TData> {
    if (this.#data?.given === this.#table.options.data) return this.#data
    this.#drop()
    this.#passed = undefined
    this.#orders = []
    this.#made.add('core')
    return (this.#data = new DataRows(this.#table))
  }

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
        if (source !== this.#rows) continue
        if (this.#made.size && this.#reading === 1) this.#queueResets()
        return result
      }
      throw new Error('Every read of the table set new data, so it never ends. Do not set data in an accessor, a filter function or a sort function.')
    } catch (error) {
      // Any option may repair a sort, so the next read looks at all of them again. What the filters made was made without an error.
      for (const order of this.#orders) if (order) order.given = undefined
      this.#failed()
      throw error
    } finally {
      if (!--this.#reading && this.#releasing) this.release()
    }
  }

  /** As in TanStack, each stage that was computed again queues its own resets, and the first time does not count. */
  #queueResets(): void {
    const lives = this.#lives
    for (const stage of this.#made) {
      if (this.#ran.has(stage)) for (const reset of resets[stage]) queueMicrotask(() => { if (lives === this.#lives) this.#table[reset]() })
      this.#ran.add(stage)
    }
    this.#made.clear()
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
      if (order.page?.cut === cut) return order.page.model
      const { pageIndex, pageSize } = cut, from = pageIndex ? pageIndex * pageSize : 0
      const model = rowModel(this.#cut(source, order, from, from + pageSize), () => this.#filtered(source, order.passing), true)
      // It is empty if user code set new data meanwhile, and the order may go on with that.
      if (source === this.#rows) order.page = { cut, model }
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

  /** Gives up what the engine has of the old data. The next read finds the new. */
  dataChanged(): void { if (!this.#reading) this.#drop() }

  /**
   * Gives up the engine's memory and the resets that are queued, once no read is running. The next read that needs the engine
   * copies everything again.
   */
  release(): void {
    this.#releasing = this.#reading > 0
    if (this.#releasing) return
    this.#lives++
    this.#drop()
  }

  #drop(): void {
    const copy = this.#copy
    this.#copy = undefined
    copy?.drop()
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
    const columns = this.#table.getAllColumns()
    // New data takes the engine table away, so the second try would sort the new rows for nothing.
    const numbers = attempt(`sort by ${query}`, () => (source === this.#rows ? this.#copied(source).sorted(stand, from, to - from) : new Uint32Array(0)))
    stand.used = true
    // Some rows may have been compared without a column that user code took away meanwhile.
    if (columns !== this.#table.getAllColumns()) stand.by = []
    return numbers
  }

  /** What the filters let pass, or undefined if none is set or the table has no rows. */
  #passing(): Passing<TData> | undefined {
    const table = this.#table, { options, store: { state, given } } = table, source = this.#rows, old = this.#passed
    if (options.manualFiltering) return undefined
    let passed = old
    if (!old || !sameFilters(old.given, given)) {
      const columns = table.getAllColumns(), filters = source.length ? this.#filters(source, given) : []
      if (old && sameFilters(old.state, state) && filters.length === old.filters.length && filters.every((filter, i) => filter.isLike(old.filters[i]!))) old.given = given
      else {
        try {
          passed = { state, given, ...this.#filter(source, filters.map((filter) => old?.filters.find((other) => !other.isLoose && other.isLike(filter)) ?? filter)) }
        } catch (error) {
          // A filter had these rows filtered in another way, and after that went on to write on them.
          if (this.#passed !== old) this.#passed = undefined
          throw error
        }
        // Some rows may have been asked about without a column that user code took away meanwhile.
        if (columns !== table.getAllColumns()) for (const filter of filters) filter.forget()
      }
      // User code may have set new data, or had these rows filtered in another way.
      if (source === this.#rows) {
        if (passed !== old) this.#made.add('filtered')
        this.#passed = passed
        source.pass = passed!.pass
      }
    }
    // Other filters may have thrown an error since then, and the rows still show what those said.
    else if (!source.pass?.runs) source.pass = old.pass
    return source.length && (given.columnFilters.length || hasSearch(given)) ? passed : undefined
  }

  /** The filters that count with these settings. */
  #filters(source: DataRows<TData>, settings: TableState): Array<Filter<TData>> {
    const filters: Array<Filter<TData>> = [], table = this.#table
    for (const { id, value } of settings.columnFilters) {
      const column = table.getColumn(id), fn = column?.getFilterFn()
      if (fn) filters.push(new Filter(source, id, false, fn, value, [column!]))
    }
    if (!hasSearch(settings)) return filters
    const fn = table.getGlobalFilterFn(), columns = fn ? table.getAllLeafColumns().filter((column) => column.getCanGlobalFilter()) : []
    if (fn && columns.length) filters.push(new Filter(source, '', true, fn, settings.globalFilter, columns))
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
    const rows = attempt(`filter by ${[...last.keys()].join(', ')}`, () => (source === this.#rows ? this.#copied(source).filter(last) : new Uint32Array(0)))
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
    if (!attempt(`search ${id}`, () => source === this.#rows && this.#copied(source).canSearch(id, values, fold))) return false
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
    const source = this.#rows, filtered = this.#passing(), filters = filtered?.given, passing = filtered?.rows, table = this.#table, { options, store: { state, given } } = table
    const manual = +!!options.manualSorting, sorting = manual ? unsorted : given.sorting, columns = table.getAllColumns(), old = this.#orders[manual]
    const isAnew = old?.given !== sorting || old.filtered !== filtered || old.filters !== filters
    if (old && !isAnew && (old.used || old.columns === columns)) return old
    const sorts: Array<Sort<TData>> = []
    if ((passing ?? source).length) for (const { id, desc } of sorting) {
      const column = table.getColumn(id)
      if (column?.getCanSort()) sorts.push({ id, desc, sortFn: column.getSortFn(), def: column.columnDef })
    }
    const isCustom = !sorts.every(({ sortFn }) => engineSort(sortFn))
    const by = [manual || state.sorting, filtered, ...source.reach(isCustom ? undefined : sorts), ...sorts.flatMap(({ id, desc, sortFn, def }) => [id, desc, sortFn, (sortFn as Partial<SortFnDef<TData>>).sort, sortFn.resolveDataValue, def.sortUndefined, def.invertSorting])]
    const now = { given: sorting, filters, columns }, order = old && sameItems(old.by, by) ? Object.assign(old, now) : { ...now, by, filtered, passing, sorts, used: !sorts.length, isCustom }
    // A filter function may have set new data, or an accessor while the sort functions were chosen.
    if (source !== this.#rows) return order
    if (isAnew && order !== old && !manual) this.#made.add('sorted')
    return (this.#orders[manual] = order)
  }

  /** What the engine has of these rows, which is nothing if its table is lost. */
  #copied(source: DataRows<TData>): EngineCopy<TData> {
    if (this.#copy?.lost) this.#drop()
    if (this.#copy) return this.#copy
    // Its ranks are made again, and with other ones the pages read so far would not go with the next ones.
    for (const order of this.#orders) if (order?.isCustom) order.model = order.places = order.page = undefined
    return (this.#copy = new EngineCopy(source))
  }
}
