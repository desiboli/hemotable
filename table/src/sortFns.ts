// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
// The built-in sort functions, and which of their work the engine does.
import type { CreatedSortFn, SortFn, SortFnDef } from './types.ts'
import { Kind } from './values.ts'

/** Splits text into its numbers and what is between them. */
export const reSplitAlphaNumeric = /([0-9]+)/gm

const constructed = new WeakSet<SortFn<any>>()

/**
 * Makes a sort function from a comparison of two values. `resolveDataValue` prepares each value first, and must depend on
 * nothing else, because its result is used again. The definition stays on the function, so `{ ...sortFn_text, sort }` makes
 * a variant.
 */
export function constructSortFn<TData = any>(def: SortFnDef<TData>): CreatedSortFn<TData> {
  const sortFn: CreatedSortFn<any> = Object.assign((rowA: any, rowB: any, columnId: string) => {
    let a = rowA.getValue(columnId), b = rowB.getValue(columnId)
    const { resolveDataValue } = sortFn
    if (resolveDataValue) { a = resolveDataValue(a); b = resolveDataValue(b) }
    return sortFn.sort(a, b, rowA, rowB, columnId)
  }, def)
  constructed.add(sortFn)
  return sortFn
}

/** Whether calling it does the same as passing what its `resolveDataValue` returns to its `sort`. Having both does not prove that. */
export const isConstructed = <TData>(sortFn: SortFn<TData>): sortFn is CreatedSortFn<TData> => constructed.has(sortFn)

/** Numbers inside the text count as numbers: `item2` comes before `item10`. Ignores case. */
export const sortFn_alphanumeric = /* @__PURE__ */ constructSortFn({ resolveDataValue: toLowerCase, sort: compareAlphanumeric })
export const sortFn_alphanumericCaseSensitive = /* @__PURE__ */ constructSortFn({ resolveDataValue: toText, sort: compareAlphanumeric })
/** Ignores case. */
export const sortFn_text = /* @__PURE__ */ constructSortFn({ resolveDataValue: toLowerCase, sort: compareText })
export const sortFn_textCaseSensitive = /* @__PURE__ */ constructSortFn({ resolveDataValue: toText, sort: compareText })
/** Invalid dates come after valid ones. */
export const sortFn_datetime = /* @__PURE__ */ constructSortFn({
  resolveDataValue: (value) => (value instanceof Date ? value.getTime() : value),
  // Two dates that are the same time are not `===`. An invalid one is NaN, which is neither `>` nor `<` anything.
  sort: (a, b) => (a > b ? 1 : a < b ? -1 : Number(Number.isNaN(a)) - Number(Number.isNaN(b))),
})
export const sortFn_basic = /* @__PURE__ */ constructSortFn({
  sort: (a, b) => {
    if (a === b) return 0
    if (a > b) return 1
    // Without this, NaN would come before every other value and every other value before it.
    if (Number.isNaN(a)) return Number.isNaN(b) ? 0 : 1
    return -1
  },
})

export const sortFns = {
  alphanumeric: sortFn_alphanumeric,
  alphanumericCaseSensitive: sortFn_alphanumericCaseSensitive,
  basic: sortFn_basic,
  datetime: sortFn_datetime,
  text: sortFn_text,
  textCaseSensitive: sortFn_textCaseSensitive,
}

/** The kinds of values that the engine orders like a built-in function does, as numbers or as text. */
export interface EngineSort { numbers: number; text: number; fold: boolean; natural: boolean }

export const anything = ~0
const dates = Kind.number | Kind.date | Kind.null | Kind.undefined, texts = Kind.string | Kind.undefined
const text = (fold: boolean, natural: boolean): EngineSort => ({ numbers: 0, text: anything, fold, natural })
// With the members that the functions have now, because anyone can replace them.
const inEngine = ([
  [sortFn_alphanumeric, text(true, true)],
  [sortFn_alphanumericCaseSensitive, text(false, true)],
  [sortFn_text, text(true, false)],
  [sortFn_textCaseSensitive, text(false, false)],
  [sortFn_datetime, { numbers: dates, text: texts, fold: false, natural: false }],
  [sortFn_basic, { numbers: dates | Kind.boolean, text: texts, fold: false, natural: false }],
] as const).map(([{ sort, resolveDataValue }, how]) => ({ sort, resolveDataValue, how }))

/** What the engine can do for a function, or undefined if it is not built in or no longer does what the built-in one did. */
export function engineSort(sortFn: SortFn<any>): EngineSort | undefined {
  if (!isConstructed(sortFn)) return undefined
  return inEngine.find(({ sort, resolveDataValue }) => sort === sortFn.sort && resolveDataValue === sortFn.resolveDataValue)?.how
}

/** What the text functions make of a value: everything but text and finite numbers is empty. */
export function toText(value: unknown): string {
  return typeof value === 'string' ? value : typeof value === 'number' && isFinite(value) ? String(value) : ''
}
function toLowerCase(value: unknown): string { return toText(value).toLowerCase() }

function compareText(a: any, b: any): number { return a === b ? 0 : a > b ? 1 : -1 }

/** Only the codes of 0 to 9 differ from 48 by at most 9 in this way. */
const isDigit = (code: number) => (code ^ 48) <= 9

/** Compares run by run, where a run is all digits or has none. Reads both strings once, up to the run that decides. */
function compareAlphanumeric(a: string, b: string): number {
  const aLength = a.length, bLength = b.length
  let i = 0, j = 0
  while (i < aLength && j < bLength) {
    let aCode = a.charCodeAt(i), bCode = b.charCodeAt(j)
    if (!isDigit(aCode)) {
      if (aCode !== bCode) {
        // Past the start both are inside text, so a digit ends the shorter run, which comes first. At the start, a number comes after text.
        if (isDigit(bCode)) return i ? 1 : -1
        return aCode > bCode ? 1 : -1
      }
      i++
      j++
      continue
    }
    if (!isDigit(bCode)) return i ? -1 : 1

    const aStart = i, bStart = j
    let aNumber = aCode - 48, bNumber = bCode - 48
    while (++i < aLength && isDigit((aCode = a.charCodeAt(i)))) aNumber = aNumber * 10 + aCode - 48
    while (++j < bLength && isDigit((bCode = b.charCodeAt(j)))) bNumber = bNumber * 10 + bCode - 48
    // Adding digit by digit is exact up to 15 digits. If only one number is longer, it is the larger one.
    if (aNumber >= 1e15 && bNumber >= 1e15) {
      const aDigits = a.slice(aStart, i).replace(/^0+/, ''), bDigits = b.slice(bStart, j).replace(/^0+/, '')
      if (aDigits !== bDigits) return (aDigits.length === bDigits.length ? aDigits > bDigits : aDigits.length > bDigits.length) ? 1 : -1
    } else if (aNumber !== bNumber) return aNumber > bNumber ? 1 : -1
  }
  return runsLeft(a, i) - runsLeft(b, j)
}

/** Counts the runs from `at` on. The rest of a run of text that the other string has less of decides alone, so it counts as one. */
function runsLeft(value: string, at: number): number {
  let count = 0, wasDigit = at ? isDigit(value.charCodeAt(at - 1)) : undefined
  for (; at < value.length; at++) {
    const digit = isDigit(value.charCodeAt(at))
    if (digit !== wasDigit) count++
    else if (!count) return 1
    wasDigit = digit
  }
  return count
}
