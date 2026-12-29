// Random tables, and whether TanStack 9.3.8 gives the same answers for them.
import { inspect, isDeepStrictEqual } from 'node:util'
import * as T from '@tanstack/table-core'
import * as own from '../src/index.ts'
import { constructFilterFn, constructSortFn, sortFns } from '../src/index.ts'
import { ours, theirs } from './table.ts'

interface Filters { columnFilters: Array<{ id: string; value: unknown }>; globalFilter: unknown }
/** `later` are the filters that `difference` sets after the ones in `options`. */
export interface Case { data: Array<any>; options: Record<string, any>; later: Array<Filters> }
type Random = ReturnType<typeof makeRandom>

/** Seeded with mulberry32, so that a seed names a case for good. */
function makeRandom(seed: number) {
  const next = () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
  const int = (max: number) => Math.floor(next() * max)
  return { next, int, chance: (of: number) => next() < of, pick: <V>(list: ReadonlyArray<V>) => list[int(list.length)]! }
}

const odd = {
  numbers: [NaN, 0, -0, Infinity, -Infinity, 1e-310, -1e-310, 1, 5, 5.5, -5, 1e15, 1e21, 2 ** 53],
  text: ['', ' ', 'a', 'A', 'b', '10', '9', '007', '7', 'item 2', 'Item 10', 'item 010', 'a\0', '1a', '9'.repeat(300), '123456789012345678', '-5', 'NaN'],
  script: ['é', 'É', 'e', 'İ', 'i', 'ß', 'SS', 'ΑΣ', 'ας', 'ασ', 'Σ1', 'я', 'Я10', 'я9', '日本', '٣', '\u{1F600}', '\u{1F600}2', '\uFFFD', '\uE000', '\u{10400}', '\u{10428}', '\u212A'],
  halves: ['\uD83D', '\uDE00', 'a\uD83D', '\uDE00b', '\uD83D1'],
}
const alphabet = 'aAbBzZ0019 -_\0\x01~', letters = 'aÅåÖößéяЖ日本\u{1F600}\uE000 19Z'
const kinds = {
  number: (r: Random) => (r.chance(0.7) ? (r.next() - 0.5) * 10 ** r.int(12) : r.pick(odd.numbers)),
  whole: (r: Random) => r.int(20) - 5,
  text: (r: Random) => (r.chance(0.7) ? Array.from({ length: r.int(12) }, () => r.pick([...alphabet])).join('') : r.pick(odd.text)),
  code: (r: Random) => `${r.pick(['item', 'Item', 'x'])}-${r.int(200)}`,
  script: (r: Random) => (r.chance(0.7) ? Array.from({ length: r.int(8) }, () => r.pick([...letters])).join('') : r.pick(odd.script)),
  half: (r: Random) => r.pick(odd.halves),
  boolean: (r: Random) => r.chance(0.5),
  date: (r: Random) => new Date(r.chance(0.1) ? NaN : r.int(r.chance(0.3) ? 50 : 1e6) * 1e6),
  null: () => null,
  undefined: () => undefined,
  other: (r: Random) => r.pick([10n, 3n, [1], {}]),
  list: (r: Random) => Array.from({ length: r.int(4) }, () => r.pick(['a', 'b', 'ab', 1, 5, null])),
}
type KindName = keyof typeof kinds
const main: Array<KindName> = ['number', 'number', 'whole', 'text', 'text', 'code', 'script', 'date', 'boolean']
const extra: Array<KindName> = ['null', 'undefined', 'undefined', 'half', 'number', 'text', 'boolean', 'date', 'other']

/** Custom functions that order any two values. */
const custom: Record<string, any> = {
  byLength: (a: any, b: any, id: string) => String(a.getValue(id)).length - String(b.getValue(id)).length,
  byIndex: (a: any, b: any) => (b.index % 7) - (a.index % 7),
  byKind: constructSortFn({ resolveDataValue: (value) => typeof value, sort: (a, b) => (a < b ? -1 : a > b ? 1 : 0) }),
  byEnd: constructSortFn({ ...sortFns.text, resolveDataValue: (value) => String(value).slice(-2) }),
  byList: constructSortFn({ resolveDataValue: (value) => [...String(value)], sort: (a, b) => (a.shift() ?? '').localeCompare(b.shift() ?? '', 'en') }),
}
const names = Object.keys(sortFns) as Array<keyof typeof sortFns>

/** All 22 built-in filter functions, by the name of their export. */
const filterFns = Object.fromEntries(Object.entries(own).filter(([name]) => name.startsWith('filterFn_'))) as Record<string, any>
const plain = (value: any) => String(value ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
const customFilters: Record<string, any> = {
  byLength: (row: any, id: string, value: unknown) => String(row.getValue(id)).length <= String(value).length,
  /** Leaves meta on some rows, and answers with more than true and false. */
  withMeta: (row: any, id: string, value: unknown, addMeta: any) => {
    if (row.index % 3) addMeta({ index: row.index, value })
    return [true, false, 0, 'yes', undefined, row.getValue(id) === value][row.index % 6]
  },
  plainText: constructFilterFn({ ...own.filterFn_includesString, resolveDataValue: plain, resolveFilterValue: plain }),
  byStart: constructFilterFn({ filter: (a, b, row) => a === b || row.index % 11 === 0, resolveDataValue: (value) => String(value)[0], resolveFilterValue: (value) => String(value)[0] }),
  /** Looks at what the filters before it said, and changes some of that. */
  forgiving: (row: any) => {
    const failed = Object.keys(row.columnFilters).filter((key) => row.columnFilters[key] === false)
    if (row.index % 4 === 0) for (const key of failed) row.columnFilters[key] = true
    return failed.length < 2
  },
}

/** The same options with TanStack's own built-in functions in the place of ours. */
const asTheirs = (options: any) => {
  const swap = (fn: unknown) => {
    const sort = names.find((key) => sortFns[key] === fn), filter = Object.keys(filterFns).find((key) => filterFns[key] === fn)
    return sort ? T.sortFns[sort] : filter ? (T as any)[filter] : fn
  }
  return {
    ...options,
    ...(options.globalFilterFn && { globalFilterFn: swap(options.globalFilterFn) }),
    columns: options.columns.map((column: any) => ({ ...column, ...(column.sortFn && { sortFn: swap(column.sortFn) }), ...(column.filterFn && { filterFn: swap(column.filterFn) }) })),
  }
}

/** A value for this filter function. Most are made from `likely`, which is in one of the rows, so that this row tends to pass. */
function filterValue(r: Random, name: string, likely: unknown, values: Array<unknown>): unknown {
  const value = () => (r.chance(0.8) || !values.length ? likely : r.pick(values))
  const end = () => (r.chance(0.2) ? r.pick(['', undefined, null, 'x']) : r.chance(0.2) ? String(value()) : value())
  if (/arr/i.test(name)) {
    const list = Array.from({ length: r.int(6) }, value)
    return r.chance(0.5) ? list.flatMap((item) => item as any) : list
  }
  if (/between|range/i.test(name)) return r.chance(0.05) ? value() : [end(), end()]
  if (/empty/i.test(name)) return r.chance(0.9)
  if (/than|equals$/i.test(name) && r.chance(0.8)) return r.chance(0.3) ? String(value()) : value()
  const text = String(value()), from = r.int(text.length), part = /equals|start/i.test(name) && r.chance(0.7) ? text : text.slice(/start/i.test(name) ? 0 : from, from + 1 + r.int(4))
  return r.chance(0.05) ? value() : r.chance(0.3) ? part.toUpperCase() : part
}

export function randomCase(seed: number, features: { sorting: boolean; filtering: boolean }): Case {
  const r = makeRandom(seed), count = [0, 1, 2, 7, 41, 300, 3000][seed % 7]!
  const ids = ['a', 'b', 'c', 'd', 'e'].slice(0, r.chance(0.5) ? 5 : 1 + r.int(5))
  const columns: Array<any> = [], pools: Record<string, Array<unknown>> = {}
  for (const id of ids) {
    const mix: Array<KindName> = [features.filtering && r.chance(0.1) ? 'list' : r.pick(main), ...extra.filter(() => r.chance(0.12))], size = r.chance(0.5) ? 1 + r.int(12) : r.chance(0.5) ? 1 + r.int(count + 12) : count + 1
    pools[id] = Array.from({ length: size }, () => kinds[r.chance(0.7) ? mix[0]! : r.pick(mix)](r))
    columns.push({
      ...(r.chance(0.3) ? { id, accessorFn: (row: any) => row[id] } : { accessorKey: id }),
      ...(r.chance(0.6) && { sortFn: r.chance(0.3) ? r.pick(Object.keys(custom)) : r.chance(0.2) ? custom[r.pick(Object.keys(custom))] : r.chance(0.3) ? sortFns[r.pick(names)] : r.pick([...names, 'auto']) }),
      ...(r.chance(0.6) && { sortUndefined: r.pick([false, 1, -1, 'first', 'last'] as const) }),
      ...(r.chance(0.2) && { invertSorting: true }),
      ...(r.chance(0.05) && { enableSorting: false }),
      ...(features.filtering && {
        ...(r.chance(0.85) && { filterFn: r.chance(0.2) ? r.pick(Object.keys(customFilters)) : r.chance(0.5) ? filterFns[r.pick(Object.keys(filterFns))] : r.pick([...Object.keys(own.filterFns), 'auto']) }),
        ...(r.chance(0.2) && { enableGlobalFilter: r.chance(0.5) }),
      }),
    })
  }
  const data = Array.from({ length: count }, () => Object.fromEntries(ids.map((id) => [id, r.pick(pools[id]!)])))
  const sorted = [...ids, 'gone'].sort(() => r.next() - 0.5).slice(0, r.int(5))
  const options: any = {
    columns, sortFns: custom,
    initialState: {
      sorting: features.sorting ? sorted.map((id) => ({ id, desc: r.chance(0.5) })) : [],
      ...(r.chance(0.5) && { pagination: { pageIndex: r.int(4), pageSize: r.pick([1, 5, 50, Infinity]) } }),
    },
  }
  if (!features.filtering) return settled({ data, options, later: [] })

  const table = ours({ data, columns, filterFns: customFilters }), global = r.chance(0.6) ? undefined : r.chance(0.3) ? r.pick(Object.keys(customFilters)) : filterFns[r.pick(Object.keys(filterFns))]
  const nameOf = (fn: unknown): string => [filterFns, customFilters].flatMap((all) => Object.keys(all).filter((name) => all[name] === fn))[0] ?? 'filterFn_includesString'
  const some = () => (count ? r.pick(data) : {}), valueOf = (id: string, row = some()) => filterValue(r, nameOf(table.getColumn(id)?.getFilterFn()), row[id], data.map((row) => row[id]))
  const filters = (): Filters => {
    const row = some()
    return {
      columnFilters: [...ids, 'gone'].sort(() => r.next() - 0.5).slice(0, r.int(4)).map((id) => ({ id, value: valueOf(id, row) })),
      globalFilter: r.chance(0.5) ? undefined : filterValue(r, nameOf(typeof global === 'string' ? customFilters[global] : global), row[r.pick(ids)], data.map((row) => row[r.pick(ids)])),
    }
  }
  Object.assign(options, { filterFns: customFilters, globalFilterFn: global ?? 'auto' })
  Object.assign(options.initialState, filters())
  const { columnFilters, globalFilter } = options.initialState, first = columnFilters[0]
  // One filter with another value, the same without it, and something else.
  const later = [{ columnFilters: first ? [{ id: first.id, value: valueOf(first.id) }, ...columnFilters.slice(1)] : [], globalFilter }, { columnFilters: columnFilters.slice(1), globalFilter }, filters()]
  return settled({ data, options, later })
}

/**
 * Takes values out of the columns until TanStack's sort functions do not contradict themselves on the rows that pass, with
 * any of the filters, because the outcome is then up to the browser. These are left out:
 * - `basic` answers "smaller" both ways round for `null` with 0, `true` with 1, two dates of the same time, text with most
 *   numbers, and an invalid date with anything.
 * - `datetime` ties text with every number that it is not a number for, although those numbers differ.
 * - Both do one of the two for `undefined`, which they only see when `sortUndefined` is false.
 */
function settled(c: Case): Case {
  const { data, options, later } = c
  for (let round = 0, found = true; found; round++) {
    found = false
    for (const filters of [undefined, ...later]) {
      const table = theirs(asTheirs({ ...options, data }))
      if (filters) setFilters(table, filters)
      let rows: Array<any>
      // The comparison ends at an error, so nobody sees the rows.
      try { rows = table.getFilteredRowModel().rows } catch { continue }
      // A row passes other filters with its new value, so this might go on for ever. What agrees on all rows agrees on some.
      const isLast = round > 4, passing = isLast ? data : rows.map((row) => row.original)
      for (const column of table.getAllColumns()) {
        const { sortFn, sortUndefined } = column.columnDef, sortFns = isLast && sortFn === 'auto' ? [T.sortFn_basic, T.sortFn_datetime] : [column.getSortFn()]
        for (const sortFn of sortFns) if ((sortFn === T.sortFn_basic || sortFn === T.sortFn_datetime) && unsettled(passing, column.id, sortUndefined, sortFn)) found = true
      }
    }
  }
  return c
}
/** Returns false if there was nothing to take out. */
function unsettled(data: Array<any>, id: string, sortUndefined: unknown, sortFn: any): boolean {
  const all = new Set<unknown>(data.map((row: any) => row[id]).filter((value: unknown) => value !== undefined || sortUndefined === false))
  if (['number', 'string'].some((type) => [...all].every((value) => typeof value === type))) return false
  const fits = agreeing(all, (a, b) => Math.sign(sortFn({ getValue: () => a }, { getValue: () => b }, id))), good = [...fits]
  const wrong = data.filter((row: any) => all.has(row[id]) && !fits.has(row[id]))
  if (!wrong.length) return false
  wrong.forEach((row: any, i: number) => { row[id] = good.length ? good[i % good.length] : null })
  return true
}

/** The values that can be put in one order, seen from both sides of each pair. */
function agreeing(all: Set<unknown>, compare: (a: unknown, b: unknown) => number): Set<unknown> {
  interface Placed { value: unknown; place: number }
  // All text can be put in one order, and so can all that compares like a number, except for the equal ones under `basic`.
  const kinds = { number: [] as Array<unknown>, text: [] as Array<unknown>, other: [] as Array<unknown> }, fits = new Set<unknown>()
  for (const value of all) {
    // Under `basic` an invalid date comes before 0 and 0 before it.
    const likeNumber = ['number', 'boolean'].includes(typeof value) || value === null || (value instanceof Date && compare(value, 0) !== compare(0, value))
    kinds[typeof value === 'string' ? 'text' : likeNumber ? 'number' : 'other'].push(value)
  }
  const placed: Array<Array<Placed>> = []
  // The larger kind goes first, so that it stays.
  for (const values of [...[kinds.number, kinds.text].sort((a, b) => b.length - a.length), ...kinds.other.map((value) => [value])]) {
    const own: Array<Placed> = [], others = placed.flat()
    placed.push(own)
    for (const value of values) {
      let at = 0
      for (let end = own.length; at < end; ) { const mid = (at + end) >> 1; if (compare(own[mid]!.value, value) < 0) at = mid + 1; else end = mid }
      // It must come after the values below some place and before those above it. Its neighbors stand for all of its own kind.
      let after = -Infinity, before = Infinity, tie: number | undefined, fit = value !== undefined
      for (const other of [own[at - 1], own[at], ...others]) {
        if (!other) continue
        const sign = compare(value, other.value)
        if (compare(other.value, value) !== -sign) fit = false
        if (sign > 0) after = Math.max(after, other.place)
        else if (sign < 0) before = Math.min(before, other.place)
        else if ((tie ??= other.place) !== other.place) fit = false
        if (!fit) break
      }
      if (!fit || (tie === undefined ? after >= before : after >= tie || tie >= before)) continue
      const place = tie ?? (after === -Infinity ? (before === Infinity ? 0 : before - 1) : before === Infinity ? after + 1 : (after + before) / 2)
      own.splice(at, 0, { value, place })
      fits.add(value)
    }
  }
  return fits
}

function setFilters(table: any, { columnFilters, globalFilter }: Filters): void {
  // TanStack keeps an old value if the new one only has equal content, and we do not.
  table.setColumnFilters([])
  table.setColumnFilters(columnFilters)
  table.setGlobalFilter(globalFilter)
}

const stop = 'threw an error'
/** Null when both libraries agree, at first and after a few changes that reuse what was sorted. */
export function difference(c: Case): string | null {
  const own = ours({ ...c.options, data: c.data }), other = theirs(asTheirs({ ...c.options, data: c.data }))
  // `inDateRange` throws an error on a BigInt, and TanStack returns undefined after that. It may throw where we do not, because
  // we look at the numbers first, and then ask about no other column of a row that passes the global filter.
  const attempt = (table: any): unknown => { try { return void table.getRowModel() } catch (error) { return String(error) } }
  const compare = (when: string): string | null => {
    const [error, wanted] = [own, other].map(attempt)
    if (error || wanted) return error === wanted || (!error && String(wanted).includes('BigInt')) ? stop : `${when}: ${error} and ${wanted} expected`
    for (const model of ['getFilteredRowModel', 'getSortedRowModel', 'getRowModel']) {
      const [got, want] = [own, other].map((table) => table[model]().rows.map((row: any) => row.id)), at = want.findIndex((id: string, i: number) => id !== got[i])
      if (at >= 0 || got.length !== want.length) return `${when}, ${model}: ${got.length} rows and ${want.length} expected, at ${at} row ${got[at]} and ${want[at]} expected`
    }
    const [got, want] = [own.getRowCount(), other.getRowCount?.() ?? other.getSortedRowModel().rows.length]
    if (got !== want) return `${when}, getRowCount: ${got} and ${want} expected`
    for (const name of ['columnFilters', 'columnFiltersMeta']) {
      const [got, want] = [own, other].map((table) => table.getCoreRowModel().rows.slice(0, 50).map((row: any) => row[name]))
      const at = want.findIndex((all: object, i: number) => !isDeepStrictEqual({ ...all }, { ...got[i] }))
      if (at >= 0) return `${when}, ${name} of row ${at}: ${inspect(got[at])} and ${inspect(want[at])} expected`
    }
    return null
  }
  const change = (work: (table: any) => void) => { work(own); work(other) }
  const steps: Array<[string, () => void]> = [
    ['at first', () => {}],
    ['other directions', () => change((table) => table.setSorting((old: any) => old.map(({ id, desc }: any, i: number) => ({ id, desc: i % 2 ? desc : !desc }))))],
    ['other order of columns', () => change((table) => table.setSorting((old: any) => [...old.slice(1), ...old.slice(0, 1)]))],
    ...c.later.map((filters, i): [string, () => void] => [`other filters ${i}`, () => change((table) => setFilters(table, filters))]),
    ['same rows in new data', () => change((table) => table.setOptions((old: any) => ({ ...old, data: c.data.slice() })))],
  ]
  for (const [when, step] of steps) {
    step()
    const found = compare(when)
    if (found) return found === stop ? null : found
  }
  return null
}
