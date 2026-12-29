// Random tables, and whether TanStack 9.3.8 gives the same answers for them.
import * as T from '@tanstack/table-core'
import { constructSortFn, sortFns } from '../src/index.ts'
import { ours, theirs } from './table.ts'

export interface Case { data: Array<any>; options: Record<string, unknown> }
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

/** The same options with TanStack's own built-in functions in the place of ours. */
const asTheirs = (options: any) => ({
  ...options,
  columns: options.columns.map((column: any) => {
    const name = names.find((key) => sortFns[key] === column.sortFn)
    return name ? { ...column, sortFn: T.sortFns[name] } : column
  }),
})

export function randomCase(seed: number, features: { sorting: boolean; filtering: boolean }): Case {
  const r = makeRandom(seed), count = [0, 1, 2, 7, 41, 300, 3000][seed % 7]!
  const ids = ['a', 'b', 'c', 'd', 'e'].slice(0, r.chance(0.5) ? 5 : 1 + r.int(5))
  const columns: Array<any> = [], pools: Record<string, Array<unknown>> = {}
  for (const id of ids) {
    const mix = [r.pick(main), ...extra.filter(() => r.chance(0.12))], size = r.chance(0.5) ? 1 + r.int(12) : r.chance(0.5) ? 1 + r.int(count + 12) : count + 1
    pools[id] = Array.from({ length: size }, () => kinds[r.chance(0.7) ? mix[0]! : r.pick(mix)](r))
    columns.push({
      ...(r.chance(0.3) ? { id, accessorFn: (row: any) => row[id] } : { accessorKey: id }),
      ...(r.chance(0.6) && { sortFn: r.chance(0.3) ? r.pick(Object.keys(custom)) : r.chance(0.2) ? custom[r.pick(Object.keys(custom))] : r.chance(0.3) ? sortFns[r.pick(names)] : r.pick([...names, 'auto']) }),
      ...(r.chance(0.6) && { sortUndefined: r.pick([false, 1, -1, 'first', 'last'] as const) }),
      ...(r.chance(0.2) && { invertSorting: true }),
      ...(r.chance(0.05) && { enableSorting: false }),
    })
  }
  const data = Array.from({ length: count }, () => Object.fromEntries(ids.map((id) => [id, r.pick(pools[id]!)])))
  const sorted = [...ids, 'gone'].sort(() => r.next() - 0.5).slice(0, r.int(5))
  const options = {
    columns, sortFns: custom,
    initialState: {
      sorting: features.sorting ? sorted.map((id) => ({ id, desc: r.chance(0.5) })) : [],
      ...(r.chance(0.5) && { pagination: { pageIndex: r.int(4), pageSize: r.pick([1, 5, 50, Infinity]) } }),
    },
  }
  columns.forEach((column, i) => settle({ ...options, data }, ids[i]!, column))
  return { data, options }
}

/**
 * Takes values out of a column until TanStack's sort function for it does not contradict itself, because the outcome is then
 * up to the browser. These are left out:
 * - `basic` answers "smaller" both ways round for `null` with 0, `true` with 1, two dates of the same time, text with most
 *   numbers, and an invalid date with anything.
 * - `datetime` ties text with every number that it is not a number for, although those numbers differ.
 * - Both do one of the two for `undefined`, which they only see when `sortUndefined` is false.
 */
function settle(options: any, id: string, { sortUndefined = 1 }: any): void {
  const { data } = options
  for (;;) {
    // Which function `auto` means depends on the first values.
    const sortFn = theirs(asTheirs(options)).getColumn(id).getSortFn()
    if (sortFn !== T.sortFn_basic && sortFn !== T.sortFn_datetime) return
    const all = new Set<unknown>(data.map((row: any) => row[id]).filter((value: unknown) => value !== undefined || sortUndefined === false))
    if (['number', 'string'].some((type) => [...all].every((value) => typeof value === type))) return
    const fits = agreeing(all, (a, b) => Math.sign(sortFn({ getValue: () => a }, { getValue: () => b }, id))), good = [...fits]
    const wrong = data.filter((row: any) => all.has(row[id]) && !fits.has(row[id]))
    if (!wrong.length) return
    wrong.forEach((row: any, i: number) => { row[id] = good.length ? good[i % good.length] : null })
  }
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

/** Null when both libraries agree, at first and after a few changes that reuse what was sorted. */
export function difference(c: Case): string | null {
  const own = ours({ ...c.options, data: c.data }), other = theirs(asTheirs({ ...c.options, data: c.data }))
  const compare = (when: string): string | null => {
    for (const model of ['getFilteredRowModel', 'getSortedRowModel', 'getRowModel']) {
      const [got, want] = [own, other].map((table) => table[model]().rows.map((row: any) => row.id)), at = want.findIndex((id: string, i: number) => id !== got[i])
      if (at >= 0 || got.length !== want.length) return `${when}, ${model}: ${got.length} rows and ${want.length} expected, at ${at} row ${got[at]} and ${want[at]} expected`
    }
    const [got, want] = [own.getRowCount(), other.getRowCount?.() ?? other.getSortedRowModel().rows.length]
    return got === want ? null : `${when}, getRowCount: ${got} and ${want} expected`
  }
  const change = (work: (table: any) => void) => { work(own); work(other) }
  const steps: Array<[string, () => void]> = [
    ['at first', () => {}],
    ['other directions', () => change((table) => table.setSorting((old: any) => old.map(({ id, desc }: any, i: number) => ({ id, desc: i % 2 ? desc : !desc }))))],
    ['other order of columns', () => change((table) => table.setSorting((old: any) => [...old.slice(1), ...old.slice(0, 1)]))],
    ['same rows in new data', () => change((table) => table.setOptions((old: any) => ({ ...old, data: c.data.slice() })))],
  ]
  for (const [when, step] of steps) {
    step()
    const found = compare(when)
    if (found) return found
  }
  return null
}
