// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
// The settings of a table: who owns each one, how it changes and who hears about it.
import type { Observer, OnChangeFn, TableOptions, TableState, TableStore, Updater } from './types.ts'

/**
 * What TanStack has and we do not have yet. The step that adds one takes its name out.
 * Not here are their `on…Change`, `manual…` and `autoReset…`: those are about work that we do not do, so leaving it undone is right.
 * Nor are `key` and `debug…`, which change no answer.
 */
const later = new Set([
  'getSubRows', 'filterFromLeafRows', 'maxLeafRowFilterDepth',
  'expanded', 'enableExpanding', 'getIsRowExpanded', 'getRowCanExpand', 'paginateExpandedRows',
  'grouping', 'enableGrouping', 'groupedColumnMode', 'aggregationFns',
  'rowSelection', 'enableRowSelection', 'enableMultiRowSelection', 'enableSubRowSelection', 'enableRowRangeSelection', 'isRowRangeSelectionEvent',
  'rowPinning', 'enableRowPinning', 'keepPinnedRows',
  'columnOrder',
  'columnVisibility', 'enableHiding',
  'columnPinning', 'enableColumnPinning',
  'columnSizing',
  'columnResizing', 'enableColumnResizing', 'columnResizeMode', 'columnResizeDirection',
  'cellSelection', 'enableCellSelection', 'enableCellRangeSelection', 'enableCellSelectionDrag', 'enableMultiCellRangeSelection', 'isCellRangeSelectionEvent', 'isMultiCellRangeSelectionEvent',
  'enableCellSpanning',
])

type Plain = Record<PropertyKey, unknown>
export const isPlain = (value: unknown): value is Plain => {
  if (typeof value !== 'object' || value === null) return false
  const proto = Object.getPrototypeOf(value)
  return Array.isArray(value) || proto === Object.prototype || proto === null
}

/** What TanStack has and we leave out for good, with what to use instead. */
const never: Record<string, string> = {
  features: "every feature is always on, and sortFns, filterFns and aggregationFns go straight into the table's options",
  atoms: 'use state and the on…Change options, such as onPaginationChange',
  mergeOptions: 'setOptions puts new options over the old ones, so merge them there, as in setOptions((old) => merge(old, next))',
}

/** Whether a value asks for nothing, as `false` and `{ top: [], bottom: [] }` do. For visibility it is `true` that asks for nothing. */
const isEmpty = (value: unknown, nothing: boolean): boolean =>
  value === undefined || value === null || value === '' || value === nothing || (isPlain(value) && Object.values(value).every((inner) => isEmpty(inner, nothing)))

/** Throws if the options ask for something that we do not have. */
export function checkOptions(options: TableOptions<any>): void {
  for (const name in never) if ((options as unknown as Plain)[name] !== undefined) throw new Error(`There is no ${name} option: ${never[name]}.`)
  for (const settings of [options, options.state, options.initialState]) {
    for (const [name, value] of Object.entries(settings ?? {})) {
      if (later.has(name) && !isEmpty(value, name === 'columnVisibility')) throw new Error(`${name} is not supported yet`)
    }
  }
}

export const functionalUpdate = <T>(updater: Updater<T>, old: T): T => (typeof updater === 'function' ? (updater as (old: T) => T)(old) : updater)

/** Copies lists and plain objects, so that nobody else can change them. */
export function cloneState<T>(value: T): T {
  if (Array.isArray(value)) return value.map(cloneState) as T
  return isPlain(value) ? Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, cloneState(inner)])) as T : value
}

const isShown = (value: object, key: PropertyKey): boolean => Object.prototype.propertyIsEnumerable.call(value, key)
export const keysOf = (value: object): Array<PropertyKey> => Reflect.ownKeys(value).filter((key) => isShown(value, key))

/** Whether two lists hold the same items. */
export const sameItems = (a: ReadonlyArray<unknown>, b: ReadonlyArray<unknown>): boolean => a.length === b.length && a.every((item, i) => Object.is(item, b[i]))

/** Compares settings by what they hold, as deep as TanStack does. What is deeper, and a date unless `byTime`, must be the same object. */
function same(a: unknown, b: unknown, depth = 3, byTime = false): boolean {
  if (Object.is(a, b)) return true
  if (byTime && a instanceof Date && b instanceof Date) return Object.is(a.getTime(), b.getTime())
  if (!depth || !isPlain(a) || !isPlain(b) || Array.isArray(a) !== Array.isArray(b) || (Array.isArray(a) && a.length !== b.length)) return false
  const keys = keysOf(a)
  return keys.length === keysOf(b).length && keys.every((key) => isShown(b, key) && same(a[key], b[key], depth - 1, byTime))
}

interface Listener { next: ((state: TableState) => void) | undefined; seen: TableState; busy: boolean }

export class Store implements TableStore {
  readonly #initial: TableState
  /** What the table keeps itself. A controlled value is copied here too, for when its owner lets go. */
  #own: TableState
  #controlled: Partial<TableState> = {}
  #given: TableState
  #state: TableState
  readonly #listeners = new Set<Listener>()

  constructor(initial: TableState, controlled?: Partial<TableState>) {
    this.#initial = initial
    this.#own = this.#given = this.#state = cloneState(initial)
    this.control(controlled)
  }

  /** Stays the same object while the settings hold the same, so that a view that gives new ones with each render comes to rest. */
  get state(): TableState { return this.#state }
  /**
   * The settings that were given last. Filters need these, because they may compare the objects in a value with `===`. A new
   * list also says that somebody gave it anew, whatever it holds.
   */
  get given(): TableState { return this.#given }

  subscribe(observerOrFn: Observer<TableState> | ((state: TableState) => void)): { unsubscribe(): void } {
    const next = typeof observerOrFn === 'object' ? observerOrFn.next?.bind(observerOrFn) : observerOrFn?.bind(undefined)
    const listener = { next, seen: this.#state, busy: false }
    this.#listeners.add(listener)
    return { unsubscribe: () => { this.#listeners.delete(listener) } }
  }

  /** Takes the values that the caller owns from now on. One that is undefined means the initial value. */
  control(state: Partial<TableState> = {}): void {
    this.#controlled = Object.fromEntries(Object.entries(state).map(([key, value]) => [key, value === undefined ? this.#initial[key as keyof TableState] : value]))
    this.#own = { ...this.#own, ...this.#controlled }
    this.#refresh()
  }

  /** What `change` returns is new unless it is the same object. */
  set<K extends keyof TableState>(key: K, change: (old: TableState[K]) => TableState[K]): void {
    this.#own = { ...this.#own, [key]: change(this.#own[key]) }
    this.#refresh([key])
  }

  /** As in TanStack, listeners also hear of equal settings, because their objects are new and filters may compare those. */
  reset(): void {
    this.#own = cloneState(this.#initial)
    this.#refresh(Object.keys(this.#own))
  }

  /** `set` are the settings that the table was told to change. */
  #refresh(set: ReadonlyArray<string> = []): void {
    const old = this.#state as unknown as Plain, before = this.#given as unknown as Plain, next: Plain = { ...this.#own, ...this.#controlled }
    this.#given = { ...next } as unknown as TableState
    let changed = false
    for (const key of new Set([...Object.keys(old), ...Object.keys(next)])) {
      // A view may give all settings anew with each render, so lists and dates inside a filter value count by what they hold.
      if (set.includes(key) ? Object.is(before[key], next[key]) : same(old[key], next[key], 5, true)) next[key] = old[key]
      else changed = true
    }
    if (!changed) return
    this.#state = next as unknown as TableState
    // A listener may change a setting again. That nested change reaches the others first, so they skip this one.
    for (const listener of this.#listeners) {
      if (listener.busy || listener.seen === this.#state) continue
      listener.seen = this.#state
      listener.busy = true
      try { listener.next?.(this.#state) } finally { listener.busy = false }
    }
  }
}

/** Changes a setting, or asks its owner to. Who applies the change gets their old object back if the new one holds the same. */
export function setState<K extends keyof TableState>(table: { options: TableOptions<any>; store: Store }, key: K, updater: Updater<TableState[K]>): void {
  const change = (old: TableState[K]) => { const next = functionalUpdate(updater, old); return same(old, next) ? old : next }
  const onChange = (table.options as unknown as Record<string, OnChangeFn<TableState[K]> | undefined>)[`on${key[0]!.toUpperCase()}${key.slice(1)}Change`]
  if (onChange) onChange(change)
  else table.store.set(key, change)
}
