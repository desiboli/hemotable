// Holds what the engine has of a table: the text and the ranks of its columns, which rows pass its filters, and their order.
import { EngineTable, type SortKey } from './engine/client.ts'
import type { Filter } from './features/filtering.ts'
import type { DataRows } from './rows.ts'
import { anything, engineSort, isConstructed } from './sortFns.ts'
import { sameItems } from './state.ts'
import type { ColumnDef, SortFn } from './types.ts'
import { ColumnValues } from './values.ts'

/**
 * Drops the engine tables of tables that nobody holds any more. It must not reach a table, its rows, its columns or its data,
 * or nothing would ever be collected.
 */
const collected = new FinalizationRegistry<EngineTable>((engine) => engine.drop())

/** How often work starts again because user code changed the table under it. */
export const TRIES = 10

/** One sorted column, with the options that it had when the order was decided. */
export interface Sort<TData> { id: string; desc: boolean; sortFn: SortFn<TData>; def: ColumnDef<TData> }

/** The rows that pass, or undefined if all do, and how they are sorted. */
export interface Sorted<TData> { sorts: ReadonlyArray<Sort<TData>>; passing: Uint32Array | undefined }

/** The ranks of a column, which count from 0 and are equal where rows tie. `by` is what they were made with, once they are there. */
interface Ranks { slot: number; by?: ReadonlyArray<unknown> }
/** The text of a column. `fits` is false if the engine cannot hold it. If it `isPlain`, it is the same for searching and sorting. */
interface Text { slot: number; fits?: boolean; isPlain?: boolean }
/** The rows that pass one filter, or whatever else it `holds`. */
interface Mark { slot: number; holds: unknown }

/**
 * The engine's copy of the rows of one `data` array, which gets a column when something first needs it. After a crash it is
 * lost, and another one has to take its place. Slots are taken before user code runs, because an accessor or a sort function
 * may read this same table, which takes more of them.
 */
export class EngineCopy<TData> {
  readonly #source: DataRows<TData>
  readonly #engine: EngineTable
  /** By column id. */
  readonly #ranks = new Map<string, Ranks>()
  /** By use, case and column id. */
  readonly #texts = new Map<string, Text>()
  readonly #marks = new Map<string, Mark>()
  /** The rows that its filters let pass, or undefined if all do. */
  #passing: Uint32Array | undefined
  /** The order that its rows are in. */
  #order: Sorted<TData> | undefined

  constructor(source: DataRows<TData>) {
    this.#source = source
    this.#engine = new EngineTable(source.length)
    collected.register(this, this.#engine, this.#engine)
  }

  /** Whether the engine has nothing of it any more. */
  get lost(): boolean { return this.#engine.lost }
  drop(): void {
    collected.unregister(this.#engine)
    this.#engine.drop()
  }

  /** Whether the engine can search a column. Copies its text for that. */
  canSearch(id: string, values: ColumnValues, fold: boolean): boolean { return this.#text(id, values, fold, true) >= 0 }

  /** The numbers of the rows that pass all of these filters. What one lets pass is kept under its key. */
  filter(filters: ReadonlyMap<string, Filter<TData>>): Uint32Array {
    // Before the first mark, because copying text may run user code, which may filter this same table.
    for (const { texts } of filters.values()) for (const text of texts) this.#text(text.id, text.values, text.fold, true)
    const marks = Array.from(filters, ([key, filter]) => this.#mark(key, filter, (slot) => {
      if (filter.passing || !filter.texts.length) this.#engine.setMark(slot, filter.passing ?? new Uint8Array(this.#source.length))
      filter.texts.forEach(({ id, values, fold }, i) => this.#engine.findText(slot, this.#text(id, values, fold, true), filter.value, !!filter.passing || i > 0))
    }))
    this.#order = undefined
    return (this.#passing = this.#engine.window('filtered', 0, this.#engine.filter(marks)))
  }

  /** The numbers of the rows in this order, `count` of them from a place on. Copies what the engine does not have. */
  sorted(order: Sorted<TData>, from: number, count: number): Uint32Array {
    const { passing } = order
    for (let tries = 0; this.#order !== order; tries++) {
      if (tries === TRIES) throw new Error('A sort function keeps sorting its own table in another way, so it never ends.')
      const ranked = order.sorts.map((sort) => { const ranks = this.#rank(sort, passing); return { ranks, by: ranks.by } })
      // While one column was ranked, user code may have had another one ranked in a different way.
      if (!ranked.every(({ ranks, by }) => ranks.by === by)) continue
      if (this.#passing !== passing) {
        this.#engine.filter(passing ? [this.#mark('passing', passing, (slot) => this.#engine.setMark(slot, bytes(passing, this.#source.length)))] : [])
        this.#passing = passing
      }
      this.#engine.sort(order.sorts.map((sort, i) => sortKey(sort, ranked[i]!.ranks.slot)))
      this.#order = order
    }
    return this.#engine.window('sorted', from, count)
  }

  /** The slot of a mark, which is only set when it holds something else. */
  #mark(key: string, holds: unknown, set: (slot: number) => void): number {
    let mark = this.#marks.get(key)
    if (!mark) this.#marks.set(key, (mark = { slot: this.#marks.size, holds: undefined }))
    if (mark.holds !== holds) {
      mark.holds = undefined
      set(mark.slot)
      mark.holds = holds
    }
    return mark.slot
  }

  /** Ranks a column, unless its ranks are still good. */
  #rank({ id, sortFn, def }: Sort<TData>, passing: Uint32Array | undefined): Ranks {
    // User code may have taken the column away before anything read it.
    const values = this.#source.values(id) ?? new ColumnValues(this.#source.length), how = engineSort(sortFn)
    // Only a function that gets the rows can read more than this column.
    const reads = how && [{ id }], reach = this.#source.reach(reads)
    // Whether the rows whose value is undefined stay out of the comparison.
    const apart = !!def.sortUndefined
    let own = this.#ranks.get(id)
    if (!own) this.#ranks.set(id, (own = { slot: this.#ranks.size }))
    // These functions take any value, so the text can be copied before anything asks what the column holds.
    if (how?.text === anything) this.#text(id, values, how.fold, false)
    const kinds = how ? values.kinds() : 0, missing = how && apart ? values.missing() : undefined, canRank = how && values.reach === true
    const isNumbers = canRank && !(kinds & ~how.numbers), text = canRank && !isNumbers && !(kinds & ~how.text) ? this.#text(id, values, how.fold, false) : -1
    // The engine ranks all rows, whatever passes, because a value's rank does not depend on the others. A sort function may
    // contradict itself, as some built-in ones do on mixed values, and then the rows that do not pass would change the order.
    const by = isNumbers || text >= 0 ? [how, missing] : [sortFn, apart, passing, ...(isConstructed(sortFn) ? [sortFn.sort, sortFn.resolveDataValue] : []), ...reach]
    if (own.by && sameItems(own.by, by)) return own

    if (isNumbers) this.#engine.rankNumbers(own.slot, values.numbers(), missing)
    else if (text >= 0) this.#engine.rankText(own.slot, text, how!.natural, missing)
    else {
      const { ranks, distinct } = compared(this.#source, values, id, sortFn, apart, passing)
      this.#engine.setRanks(own.slot, ranks, distinct)
    }
    // Good for no other sort if user code took a column away just now, because the rest of its rows counted as undefined.
    own.by = sameItems(reach, this.#source.reach(reads)) ? by : []
    return own
  }

  /**
   * The slot of a column's text, or -1 if the engine cannot hold it or nobody can read all of it now. To a search, dates and
   * all else that is not `null` or `undefined` have text too. To the sort functions only text and finite numbers have some.
   */
  #text(id: string, values: ColumnValues, fold: boolean, search: boolean): number {
    const key = `${+search}${+fold}${id}`, other = this.#texts.get(`${+!search}${+fold}${id}`)
    let text = this.#texts.get(key)
    if (!text) this.#texts.set(key, (text = other?.isPlain ? other : { slot: new Set(this.#texts.values()).size }))
    if (text.fits === undefined) {
      let isPlain = true, ready = 0, all: ArrayLike<unknown> | undefined
      const fits = this.#engine.setText(text.slot, (row) => {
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
export function bytes(rows: Uint32Array, count: number): Uint8Array {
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
