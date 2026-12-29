// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
// The built-in filter functions, and which of their work takes less than calling them for every row.
import type { CreatedFilterFn, FilterFn, FilterFnDef } from './types.ts'

const constructed = new WeakSet<FilterFn<any>>()

/**
 * Makes a filter function from a comparison of a value with the filter value. The table passes the filter value through
 * `resolveFilterValue` once, and each value through `resolveDataValue`. The definition stays on the function, so
 * `{ ...filterFn_includesString, resolveDataValue }` makes a variant.
 */
export function constructFilterFn<TData = any>(def: FilterFnDef<TData>): CreatedFilterFn<TData> {
  const filterFn: CreatedFilterFn<any> = Object.assign((row: any, columnId: string, filterValue: any, addMeta?: any) => {
    const value = row.getValue(columnId)
    return filterFn.filter(filterFn.resolveDataValue ? filterFn.resolveDataValue(value) : value, filterValue, row, columnId, addMeta)
  }, def)
  constructed.add(filterFn)
  return filterFn
}

/** Whether calling it does the same as passing what its `resolveDataValue` returns to its `filter`. */
export const isConstructed = <TData>(filterFn: FilterFn<TData>): filterFn is CreatedFilterFn<TData> => constructed.has(filterFn)

const isBlank = (value: any): boolean => value === undefined || value === null || value === ''
const isBlankFlag = (value: any): boolean => isBlank(value) || value === false
const isBlankRange = (value: any): boolean => isBlank(value) || (Array.isArray(value) && isBlank(value[0]) && isBlank(value[1]))
const isBlankList = (value: any): boolean => isBlank(value) || !value?.length
const toText = (value: any): string => String(value)
const toLowerCase = (value: any): string => String(value).toLowerCase()
const dataText = (value: any): string | undefined => (value == null ? undefined : String(value))
const dataLowerCase = (value: any): string | undefined => (value == null ? undefined : String(value).toLowerCase())

const includes = (value: any, text: any): boolean => Boolean(value?.includes(text))
const equals = (value: any, other: any): boolean => value === other

export const filterFn_equals = /* @__PURE__ */ constructFilterFn({ filter: equals, autoRemove: isBlank })
/** Compares with `==`, so the text `1` equals the number. */
export const filterFn_weakEquals = /* @__PURE__ */ constructFilterFn({ filter: (value, other) => value == other, autoRemove: isBlank })

export const filterFn_includesStringSensitive = /* @__PURE__ */ constructFilterFn({ filter: includes, autoRemove: isBlank, resolveFilterValue: toText, resolveDataValue: dataText })
/** Ignores case, as all text functions do whose names do not say otherwise. */
export const filterFn_includesString = /* @__PURE__ */ constructFilterFn({ filter: includes, autoRemove: isBlank, resolveFilterValue: toLowerCase, resolveDataValue: dataLowerCase })
export const filterFn_equalsString = /* @__PURE__ */ constructFilterFn({ filter: equals, autoRemove: isBlank, resolveFilterValue: toLowerCase, resolveDataValue: dataLowerCase })
export const filterFn_equalsStringSensitive = /* @__PURE__ */ constructFilterFn({ filter: equals, autoRemove: isBlank, resolveFilterValue: toText, resolveDataValue: dataText })
export const filterFn_startsWith = /* @__PURE__ */ constructFilterFn({ filter: (value, text) => Boolean(value?.startsWith(text)), autoRemove: isBlank, resolveFilterValue: toLowerCase, resolveDataValue: dataLowerCase })
export const filterFn_endsWith = /* @__PURE__ */ constructFilterFn({ filter: (value, text) => Boolean(value?.endsWith(text)), autoRemove: isBlank, resolveFilterValue: toLowerCase, resolveDataValue: dataLowerCase })

/** `null`, `undefined`, and what is only spaces as text. The filter value only turns the filter on or off. */
export const filterFn_empty = /* @__PURE__ */ constructFilterFn({ filter: isEmpty, autoRemove: isBlankFlag })
export const filterFn_notEmpty = /* @__PURE__ */ constructFilterFn({ filter: (value) => !isEmpty(value), autoRemove: isBlankFlag })

/** Compares numbers if both sides are some, and text without case if not. */
export const filterFn_greaterThan = /* @__PURE__ */ constructFilterFn({ filter: isGreater, autoRemove: isBlank })
export const filterFn_greaterThanOrEqualTo = /* @__PURE__ */ constructFilterFn({ filter: isAtLeast, autoRemove: isBlank })
export const filterFn_lessThan = /* @__PURE__ */ constructFilterFn({ filter: isLess, autoRemove: isBlank })
export const filterFn_lessThanOrEqualTo = /* @__PURE__ */ constructFilterFn({ filter: isAtMost, autoRemove: isBlank })

/** An end that is empty text or `undefined` is open. A first end above the second one makes the second open. */
export const filterFn_between = /* @__PURE__ */ constructFilterFn({ filter: isBetween, resolveFilterValue: toRange, autoRemove: isBlankRange })
export const filterFn_betweenInclusive = /* @__PURE__ */ constructFilterFn({ filter: isBetweenInclusive, resolveFilterValue: toRange, autoRemove: isBlankRange })
/** Only passes numbers. Both ends belong to the range, one that is not a number is open, and they may come in either order. */
export const filterFn_inNumberRange = /* @__PURE__ */ constructFilterFn({
  filter: isNumberInRange,
  resolveFilterValue: (value) => { const [min, max] = toRange(value); return inOrder(toNumber(min), toNumber(max)) },
  autoRemove: isBlankRange,
})
/** The same for dates, times in milliseconds and text that is a date. */
export const filterFn_inDateRange = /* @__PURE__ */ constructFilterFn({
  filter: isInRange,
  resolveFilterValue: (value) => { const [min, max] = toRange(value); return inOrder(toTime(min), toTime(max)) },
  resolveDataValue: toTime,
  autoRemove: isBlankRange,
})

/** The value is one of a list. */
export const filterFn_arrHas = /* @__PURE__ */ constructFilterFn({
  filter: (value, list) => {
    for (let i = 0; i < list.length; i++) if (value === list[i]) return true
    return false
  },
  autoRemove: isBlankList,
})
/** The value is a list or text that has one of a list. */
export const filterFn_arrIncludes = /* @__PURE__ */ constructFilterFn({ filter: (value, list) => (typeof value === 'string' || Array.isArray(value)) && hasSome(value, list), autoRemove: isBlankList })
export const filterFn_arrIncludesAll = /* @__PURE__ */ constructFilterFn({
  filter: (value, list) => {
    if (!Array.isArray(value)) return false
    for (let i = 0; i < list.length; i++) if (!value.includes(list[i])) return false
    return true
  },
  autoRemove: isBlankList,
})
export const filterFn_arrIncludesSome = /* @__PURE__ */ constructFilterFn({ filter: (value, list) => Array.isArray(value) && hasSome(value, list), autoRemove: isBlankList })

/** The functions that a column definition can name. As in TanStack, the four that compare with one value are not among them. */
export const filterFns = {
  arrHas: filterFn_arrHas,
  arrIncludes: filterFn_arrIncludes,
  arrIncludesAll: filterFn_arrIncludesAll,
  arrIncludesSome: filterFn_arrIncludesSome,
  between: filterFn_between,
  betweenInclusive: filterFn_betweenInclusive,
  empty: filterFn_empty,
  endsWith: filterFn_endsWith,
  equals: filterFn_equals,
  equalsString: filterFn_equalsString,
  equalsStringSensitive: filterFn_equalsStringSensitive,
  inDateRange: filterFn_inDateRange,
  inNumberRange: filterFn_inNumberRange,
  includesString: filterFn_includesString,
  includesStringSensitive: filterFn_includesStringSensitive,
  notEmpty: filterFn_notEmpty,
  startsWith: filterFn_startsWith,
  weakEquals: filterFn_weakEquals,
}

// Anyone can replace the members of a function, so what follows looks at those that it has now.
const parts = new Set<unknown>([...Object.values(filterFns), filterFn_greaterThan, filterFn_greaterThanOrEqualTo, filterFn_lessThan, filterFn_lessThanOrEqualTo].flatMap((fn) => [fn.filter, fn.resolveDataValue]))
/** Whether it only looks at the value. Every other function may want the row. */
export const isBuiltIn = <TData>(fn: FilterFn<TData>): fn is CreatedFilterFn<TData> => isConstructed(fn) && parts.has(fn.filter) && parts.has(fn.resolveDataValue)

const byItems = new Set<unknown>([filterFn_arrHas, filterFn_arrIncludes, filterFn_arrIncludesAll, filterFn_arrIncludesSome, filterFn_between, filterFn_betweenInclusive, filterFn_inDateRange, filterFn_inNumberRange].map((fn) => fn.filter))
/** Whether it only looks at what is in a list that is its filter value, and not at which list that is. */
export const isByItems = (fn: FilterFn<any>): boolean => isConstructed(fn) && byItems.has(fn.filter)

/** For a function that searches text: whether it lower-cases the text first. Undefined for any other function. */
export function searchFold(fn: FilterFn<any>): boolean | undefined {
  if (!isConstructed(fn) || fn.filter !== includes) return undefined
  return fn.resolveDataValue === dataLowerCase ? true : fn.resolveDataValue === dataText ? false : undefined
}
/** What such a function says about a value. */
export const isFound = (value: unknown, needle: string, fold: boolean): boolean => includes(fold ? dataLowerCase(value) : dataText(value), needle)
/** Whether some number has this in its text. */
export const isInNumbers = (needle: string, fold: boolean): boolean =>
  /^[\d.e+-]*$/.test(needle) || ['NaN', '-Infinity'].some((text) => (fold ? text.toLowerCase() : text).includes(needle))

/** The numbers that pass: those between `min` and `max`, which only pass themselves if they are in. A date may count as its time. */
export interface Bounds { min: number; minIn: boolean; max: number; maxIn: boolean; dates: boolean }
/** What a number function lets pass with this filter value, or undefined for another function or a value that is not a number. */
export function boundsOf(fn: FilterFn<any>, value: any): Bounds | undefined {
  if (!isConstructed(fn)) return undefined
  const { filter, resolveDataValue } = fn, bounds = { min: -Infinity, minIn: true, max: Infinity, maxIn: true, dates: filter === isInRange && resolveDataValue === toTime }
  if (resolveDataValue && !bounds.dates) return undefined
  if (filter === isGreater || filter === isAtLeast) { bounds.min = Number(value); bounds.minIn = filter === isAtLeast }
  else if (filter === isLess || filter === isAtMost) { bounds.max = Number(value); bounds.maxIn = filter === isAtMost }
  else if (!Array.isArray(value)) return undefined
  else if (filter === isNumberInRange || bounds.dates) {
    if (typeof value[0] !== 'number' || typeof value[1] !== 'number') return undefined
    bounds.min = value[0]
    bounds.max = value[1]
  } else if (filter === isBetween || filter === isBetweenInclusive) {
    const [min, max] = value
    if (!isOpen(min)) { bounds.min = Number(min); bounds.minIn = filter === isBetweenInclusive }
    if (!isOpen(max) && !(!isOpen(min) && Number(min) > Number(max))) { bounds.max = Number(max); bounds.maxIn = filter === isBetweenInclusive }
  } else return undefined
  return Number.isNaN(bounds.min) || Number.isNaN(bounds.max) ? undefined : bounds
}

function isEmpty(value: any): boolean { return value == null || (typeof value !== 'number' && String(value).trim() === '') }

function hasSome(value: any, list: any): boolean {
  for (let i = 0; i < list.length; i++) if (value.includes(list[i])) return true
  return false
}

const toNumber = (value: any): number => (typeof value !== 'number' ? parseFloat(value) : value)
/** Anything can be set as a filter value, and only a list is a range. */
function toRange(value: any): [any, any] { return Array.isArray(value) ? value as [any, any] : [undefined, undefined] }
function inOrder(from: number, to: number): [number, number] {
  const min = Number.isNaN(from) ? -Infinity : from, max = Number.isNaN(to) ? Infinity : to
  return min > max ? [max, min] : [min, max]
}
function toTime(value: any): number {
  if (value instanceof Date) return value.getTime()
  if (typeof value === 'number') return value
  // `new Date(null)` is 1970.
  if (value == null || value === '') return NaN
  return typeof value === 'string' ? Date.parse(value) : new Date(value).getTime()
}
// Reading by index takes half the time of `const [min, max] = range`.
function isInRange(value: any, range: any): boolean { return value >= range[0] && value <= range[1] }
function isNumberInRange(value: any, range: any): boolean { return typeof value === 'number' && isInRange(value, range) }

function compare(value: any, other: any, orEqual: boolean): boolean {
  const a = value == null ? 0 : Number(value), b = Number(other)
  // An empty value counts as 0, but `>= 0` must not keep rows without a value.
  if (!Number.isNaN(a) && !Number.isNaN(b)) return a > b || (orEqual && a === b && !isEmpty(value))
  const text = String(value ?? '').toLowerCase().trim(), otherText = String(other).toLowerCase().trim()
  return orEqual ? text >= otherText : text > otherText
}
function isGreater(value: any, other: any): boolean { return compare(value, other, false) }
function isAtLeast(value: any, other: any): boolean { return value === other || compare(value, other, true) }
function isLess(value: any, other: any): boolean { return !isAtLeast(value, other) }
function isAtMost(value: any, other: any): boolean { return !isGreater(value, other) }

const isOpen = (end: unknown): boolean => end === '' || end === undefined
function isWithin(value: any, [min, max]: [any, any], ends: boolean): boolean {
  if (!isOpen(min) && !(ends ? isAtLeast(value, min) : isGreater(value, min))) return false
  if (isOpen(max) || (!isOpen(min) && Number(min) > Number(max))) return true
  return ends ? isAtMost(value, max) : isLess(value, max)
}
function isBetween(value: any, range: any): boolean { return isWithin(value, range, false) }
function isBetweenInclusive(value: any, range: any): boolean { return isWithin(value, range, true) }
