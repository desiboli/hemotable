// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
// tests/unit/fns/filterFns.test.ts
import { describe } from 'vitest'
import { constructTable, expect, library, test, vi } from '../table.ts'
import { makeColumns, threePeople } from './people.ts'

const {
  constructFilterFn, filterFns,
  filterFn_empty, filterFn_endsWith, filterFn_equals, filterFn_equalsString, filterFn_equalsStringSensitive, filterFn_greaterThan, filterFn_greaterThanOrEqualTo,
  filterFn_inDateRange, filterFn_inNumberRange, filterFn_includesString, filterFn_includesStringSensitive, filterFn_lessThan, filterFn_lessThanOrEqualTo,
  filterFn_notEmpty, filterFn_startsWith, filterFn_weakEquals,
} = library

/** Its first name is John, its id the text 1 and its age the number 30. */
const john = constructTable({ data: threePeople, columns: makeColumns(threePeople) }).getRowModel().rows[0]
const fakeRow = (value: unknown): any => ({ getValue: () => value })
const rowOf = (value: unknown) => constructTable({ data: [{ value }], columns: [{ accessorKey: 'value', id: 'value' }] }).getRowModel().rows[0]

describe('Filter Functions', () => {
  describe('Basic Filters', () => {
    describe('filterFn_equals', () => {
      test('should match exact values', () => { expect(filterFn_equals(john, 'firstName', 'John')).toBe(true) })
      test('should not match values with type coercion (e.g., "1" == 1)', () => { expect(filterFn_equals(john, 'id', 1)).toBe(false) })
      test('should handle null/undefined values', () => { expect(filterFn_equals(john, 'firstName', null)).toBe(false) })
      test('should correctly identify non-matches', () => { expect(filterFn_equals(john, 'firstName', 'Jane')).toBe(false) })
    })

    describe('filterFn_weakEquals', () => {
      test('should match exact values', () => { expect(filterFn_weakEquals(john, 'firstName', 'John')).toBe(true) })
      test('should match values with type coercion (e.g., "1" == 1)', () => { expect(filterFn_weakEquals(john, 'id', 1)).toBe(true) })
      test('should handle null/undefined values', () => { expect(filterFn_weakEquals(john, 'firstName', null)).toBe(false) })
      test('should correctly identify non-matches', () => { expect(filterFn_weakEquals(john, 'firstName', 'Jane')).toBe(false) })
    })
  })

  describe('String Filters', () => {
    describe('filterFn_includesStringSensitive', () => {
      test('should match case-sensitive substrings', () => { expect(filterFn_includesStringSensitive(john, 'firstName', 'John')).toBe(true) })
      test('should not match different case substrings', () => { expect(filterFn_includesStringSensitive(john, 'firstName', 'john')).toBe(false) })
      test('should handle partial matches', () => { expect(filterFn_includesStringSensitive(john, 'firstName', 'ohn')).toBe(true) })
      test('should stringify resolved filter values for row-model filtering', () => {
        expect(filterFn_includesStringSensitive.resolveFilterValue?.(123)).toBe('123')
        expect(filterFn_includesStringSensitive.resolveFilterValue?.('John')).toBe('John')
      })
    })

    // The table resolves the filter value once, before it tests any row. Direct calls do the same here.
    describe('filterFn_includesString', () => {
      const matches = (value: string) => filterFn_includesString(john, 'firstName', filterFn_includesString.resolveFilterValue!(value))

      test('should match case-insensitive substrings', () => { expect(matches('John')).toBe(true) })
      test('should match different case substrings', () => { expect(matches('jOhN')).toBe(true) })
      test('should handle partial matches', () => { expect(matches('OHN')).toBe(true) })
      test('should normalize resolved filter values for row-model filtering', () => {
        expect(filterFn_includesString.resolveFilterValue?.('JoH')).toBe('joh')
        expect(filterFn_includesString.resolveFilterValue?.(123)).toBe('123')
      })
    })

    describe('filterFn_equalsString', () => {
      const matches = (value: string) => filterFn_equalsString(john, 'firstName', filterFn_equalsString.resolveFilterValue!(value))

      test('should match exact strings', () => { expect(matches('John')).toBe(true) })
      test('should match case-insensitive exact strings', () => { expect(matches('jOhN')).toBe(true) })
      test('should not match partial strings', () => { expect(matches('ohn')).toBe(false) })
      test('should normalize resolved filter values for row-model filtering', () => {
        expect(filterFn_equalsString.resolveFilterValue?.('JoHn')).toBe('john')
        expect(filterFn_equalsString.resolveFilterValue?.(123)).toBe('123')
      })
    })

    describe('filterFn_equalsStringSensitive', () => {
      test('should match case-sensitive exact strings', () => { expect(filterFn_equalsStringSensitive(john, 'firstName', 'John')).toBe(true) })
      test('should not match case-insensitive exact strings', () => { expect(filterFn_equalsStringSensitive(john, 'firstName', 'john')).toBe(false) })
      test('should not match partial strings', () => { expect(filterFn_equalsStringSensitive(john, 'firstName', 'ohn')).toBe(false) })
      test('should stringify resolved filter values for row-model filtering', () => {
        expect(filterFn_equalsStringSensitive.resolveFilterValue?.(123)).toBe('123')
        expect(filterFn_equalsStringSensitive.resolveFilterValue?.('John')).toBe('John')
      })
    })
  })

  describe('Number Filters', () => {
    describe('numeric comparison filter metadata', () => {
      const comparisonFns = [filterFn_greaterThan, filterFn_greaterThanOrEqualTo, filterFn_lessThan, filterFn_lessThanOrEqualTo]

      test('does not transform filter values during row-model filtering', () => {
        for (const filterFn of comparisonFns) expect(filterFn.resolveFilterValue).toBeUndefined()
      })

      test('auto-removes only empty comparison filter values', () => {
        for (const filterFn of comparisonFns) {
          for (const value of [30, '30', 0]) expect(filterFn.autoRemove?.(value)).toBe(false)
          for (const value of [null, undefined, '']) expect(filterFn.autoRemove?.(value)).toBe(true)
        }
      })
    })

    describe('filterFn_greaterThan', () => {
      test('should match greater than values', () => { expect(filterFn_greaterThan(john, 'age', 29)).toBe(true) })
      test('should not match equal values', () => { expect(filterFn_greaterThan(john, 'age', 30)).toBe(false) })
      test('should not match less than values', () => { expect(filterFn_greaterThan(john, 'age', 31)).toBe(false) })
      test('should match strings greater than numbers', () => { expect(filterFn_greaterThan(john, 'age', '29')).toBe(true) })
      test('should not match strings less than numbers', () => { expect(filterFn_greaterThan(john, 'age', '31')).toBe(false) })
      test('should match strings greater than other strings', () => { expect(filterFn_greaterThan(john, 'firstName', 'a')).toBe(true) })
      test('should not match strings less than other strings', () => { expect(filterFn_greaterThan(john, 'firstName', 'z')).toBe(false) })
      test('should not match strings equal to other strings', () => { expect(filterFn_greaterThan(john, 'firstName', 'John')).toBe(false) })
    })

    describe('filterFn_greaterThanOrEqualTo', () => {
      test('should match greater than values', () => { expect(filterFn_greaterThanOrEqualTo(john, 'age', 29)).toBe(true) })
      test('should match equal values', () => { expect(filterFn_greaterThanOrEqualTo(john, 'age', 30)).toBe(true) })
      test('should not match less than values', () => { expect(filterFn_greaterThanOrEqualTo(john, 'age', 31)).toBe(false) })
      test('should match strings greater than to numbers', () => { expect(filterFn_greaterThanOrEqualTo(john, 'age', '29')).toBe(true) })
      test('should not match strings less than numbers', () => { expect(filterFn_greaterThanOrEqualTo(john, 'age', '31')).toBe(false) })
      test('should match strings greater than other strings', () => { expect(filterFn_greaterThanOrEqualTo(john, 'firstName', 'a')).toBe(true) })
      test('should not match strings less than other strings', () => { expect(filterFn_greaterThanOrEqualTo(john, 'firstName', 'z')).toBe(false) })
      test('should match strings equal to other strings', () => { expect(filterFn_greaterThanOrEqualTo(john, 'firstName', 'John')).toBe(true) })
    })

    describe('filterFn_lessThan', () => {
      test('should match less than values', () => { expect(filterFn_lessThan(john, 'age', 31)).toBe(true) })
      test('should not match equal values', () => { expect(filterFn_lessThan(john, 'age', 30)).toBe(false) })
      test('should not match greater than values', () => { expect(filterFn_lessThan(john, 'age', 29)).toBe(false) })
      test('should match strings less than numbers', () => { expect(filterFn_lessThan(john, 'age', '31')).toBe(true) })
      test('should match strings less than other strings', () => { expect(filterFn_lessThan(john, 'firstName', 'z')).toBe(true) })
      test('should not match strings equal to other strings', () => { expect(filterFn_lessThan(john, 'firstName', 'John')).toBe(false) })
      test('should not match strings greater than other strings', () => { expect(filterFn_lessThan(john, 'firstName', 'a')).toBe(false) })
    })

    describe('filterFn_lessThanOrEqualTo', () => {
      test('should match less than values', () => { expect(filterFn_lessThanOrEqualTo(john, 'age', 31)).toBe(true) })
      test('should match equal values', () => { expect(filterFn_lessThanOrEqualTo(john, 'age', 30)).toBe(true) })
      test('should not match greater than values', () => { expect(filterFn_lessThanOrEqualTo(john, 'age', 29)).toBe(false) })
      test('should match strings less than to numbers', () => { expect(filterFn_lessThanOrEqualTo(john, 'age', '31')).toBe(true) })
      test('should not match strings greater than numbers', () => { expect(filterFn_lessThanOrEqualTo(john, 'age', '29')).toBe(false) })
      test('should match strings less than to other strings', () => { expect(filterFn_lessThanOrEqualTo(john, 'firstName', 'z')).toBe(true) })
      test('should not match strings greater than other strings', () => { expect(filterFn_lessThanOrEqualTo(john, 'firstName', 'a')).toBe(false) })
      test('should match strings equal to other strings', () => { expect(filterFn_lessThanOrEqualTo(john, 'firstName', 'John')).toBe(true) })
    })

    describe('equal values compared the way greaterThan compares them', () => {
      test('treats a numeric string filter value as equal to the number', () => {
        expect(filterFn_greaterThanOrEqualTo(john, 'age', '30')).toBe(true)
        expect(filterFn_lessThan(john, 'age', '30')).toBe(false)
      })

      test('treats two Date instances with the same time as equal', () => {
        const row = fakeRow(new Date(2024, 0, 15)), filterValue = new Date(2024, 0, 15)
        expect(filterFn_greaterThanOrEqualTo(row, 'date', filterValue)).toBe(true)
        expect(filterFn_lessThan(row, 'date', filterValue)).toBe(false)
      })

      test('treats strings that differ only in case as equal', () => {
        expect(filterFn_greaterThanOrEqualTo(john, 'firstName', 'john')).toBe(true)
        expect(filterFn_lessThan(john, 'firstName', 'john')).toBe(false)
      })

      test('does not treat a blank value as equal to 0', () => {
        for (const value of [null, undefined, '', ' ']) {
          expect(filterFn_greaterThanOrEqualTo(fakeRow(value), 'x', 0)).toBe(false)
          expect(filterFn_lessThan(fakeRow(value), 'x', 0)).toBe(true)
          expect(filterFns.betweenInclusive(fakeRow(value), 'x', [0, 10])).toBe(false)
        }
      })

      test('applies the same equality to range endpoints', () => {
        expect(filterFns.betweenInclusive(john, 'age', ['30', '40'])).toBe(true)
        expect(filterFns.between(john, 'age', ['20', '30'])).toBe(false)
      })
    })
  })

  describe('Range Filters', () => {
    describe('filterFns.between', () => {
      const { between } = filterFns

      test('matches values strictly between both endpoints', () => {
        expect(between(john, 'age', [29, 31])).toBe(true)
        expect(between(john, 'age', [30, 31])).toBe(false)
        expect(between(john, 'age', [29, 30])).toBe(false)
      })

      test('treats blank endpoints as open-ended', () => {
        for (const range of [[undefined, 31], ['', 31], [29, undefined], [29, '']]) expect(between(john, 'age', range)).toBe(true)
      })

      test('enforces a negative max when the min endpoint is blank', () => {
        expect(between(john, 'age', [undefined, -1])).toBe(false)
        expect(between(john, 'age', ['', -1])).toBe(false)
      })

      test('preserves reversed-range behavior after the lower bound passes', () => {
        expect(between(john, 'age', [29, 20])).toBe(true)
        expect(between(john, 'age', [31, 20])).toBe(false)
      })
    })

    describe('filterFns.betweenInclusive', () => {
      const { betweenInclusive } = filterFns

      test('matches values inclusively between both endpoints', () => {
        expect(betweenInclusive(john, 'age', [29, 31])).toBe(true)
        expect(betweenInclusive(john, 'age', [30, 31])).toBe(true)
        expect(betweenInclusive(john, 'age', [29, 30])).toBe(true)
        expect(betweenInclusive(john, 'age', [31, 40])).toBe(false)
      })

      test('treats blank endpoints as open-ended', () => {
        for (const range of [[undefined, 30], ['', 30], [30, undefined], [30, '']]) expect(betweenInclusive(john, 'age', range)).toBe(true)
      })

      test('enforces a negative max when the min endpoint is blank', () => {
        expect(betweenInclusive(john, 'age', [undefined, -1])).toBe(false)
        expect(betweenInclusive(john, 'age', ['', -1])).toBe(false)
      })

      test('preserves reversed-range behavior after the lower bound passes', () => {
        expect(betweenInclusive(john, 'age', [30, 20])).toBe(true)
        expect(betweenInclusive(john, 'age', [31, 20])).toBe(false)
      })
    })

    for (const name of ['between', 'betweenInclusive', 'inNumberRange'] as const) {
      describe(`filterFns.${name}.autoRemove`, () => {
        const autoRemove = filterFns[name].autoRemove!

        test('should auto-remove when both endpoints are undefined', () => { expect(autoRemove([undefined, undefined])).toBe(true) })
        test('should auto-remove when both endpoints are null', () => { expect(autoRemove([null, null])).toBe(true) })
        test('should auto-remove when both endpoints are empty strings', () => { expect(autoRemove(['', ''])).toBe(true) })
        test('should NOT auto-remove when both endpoints are valid numbers', () => { expect(autoRemove([5, 10])).toBe(false) })
        test('should NOT auto-remove when lower bound is 0 (falsy number)', () => { expect(autoRemove([0, 10])).toBe(false) })
        test('should NOT auto-remove when only one endpoint is provided', () => {
          expect(autoRemove([undefined, 10])).toBe(false)
          expect(autoRemove([5, undefined])).toBe(false)
        })
        if (name !== 'inNumberRange') {
          test('should NOT auto-remove a scalar value passed instead of a range tuple', () => { expect(autoRemove(99)).toBe(false) })
          return
        }
        test('should NOT auto-remove a non-empty scalar number passed instead of a range tuple', () => {
          expect(autoRemove(99)).toBe(false)
          expect(autoRemove(0)).toBe(false)
        })
        test('should auto-remove an empty-string scalar (matches existing testFalsy behavior)', () => { expect(autoRemove('')).toBe(true) })
      })
    }

    describe('filterFn_inNumberRange', () => {
      const passes = (value: unknown, range: Array<unknown>) => filterFn_inNumberRange(fakeRow(value), 'age', filterFn_inNumberRange.resolveFilterValue!(range))

      test('should match numbers inside the range and on the inclusive boundaries', () => {
        for (const value of [15, 0, 20]) expect(passes(value, [0, 20])).toBe(true)
      })
      test('should not match numbers outside the range', () => {
        for (const value of [25, -5]) expect(passes(value, [0, 20])).toBe(false)
      })
      test('should not match nullish or blank values in a zero-spanning range', () => {
        // null is at least 0 and at most 20 to JavaScript.
        for (const value of [null, undefined, '']) expect(passes(value, [0, 20])).toBe(false)
      })
      test('should not match booleans, numeric strings, or NaN', () => {
        for (const value of [true, false, '15', NaN]) expect(passes(value, [0, 20])).toBe(false)
      })
      test('should keep matching real numbers in open-ended ranges while excluding empty values', () => {
        expect(passes(-5, ['', 20])).toBe(true)
        expect(passes(null, ['', 20])).toBe(false)
        expect(passes(500, [0, ''])).toBe(true)
      })
    })
  })

  describe('Array Filters', () => {
    const spiedRow = (value: unknown) => {
      const row = rowOf(value)
      return { row, spy: vi.spyOn(row, 'getValue') }
    }

    describe('filterFns.arrHas', () => {
      const { arrHas } = filterFns

      test('matches scalar values against any filter value', () => {
        const { row, spy } = spiedRow('b')
        expect(arrHas(row, 'value', ['a', 'b'])).toBe(true)
        expect(spy).toHaveBeenCalledTimes(1)
      })
      test('does not match when no filter value equals the scalar value', () => { expect(arrHas(rowOf('c'), 'value', ['a', 'b'])).toBe(false) })
    })

    describe('filterFns.arrIncludes', () => {
      const { arrIncludes } = filterFns

      test('matches array values that include any filter value', () => {
        const { row, spy } = spiedRow(['a', 'b'])
        expect(arrIncludes(row, 'value', ['z', 'b'])).toBe(true)
        expect(spy).toHaveBeenCalledTimes(1)
      })
      test('matches string values that include any filter value', () => { expect(arrIncludes(rowOf('hello'), 'value', ['zz', 'ell'])).toBe(true) })
      test('does not match when no filter value is included', () => { expect(arrIncludes(rowOf(['a', 'b']), 'value', ['x', 'y'])).toBe(false) })
      test('does not throw or match for nullish row values', () => {
        expect(arrIncludes(rowOf(null), 'value', ['a'])).toBe(false)
        expect(arrIncludes(rowOf(undefined), 'value', ['a'])).toBe(false)
      })
    })

    describe('filterFns.arrIncludesAll', () => {
      const { arrIncludesAll } = filterFns

      test('matches array values that include every filter value', () => { expect(arrIncludesAll(rowOf(['a', 'b', 'c']), 'value', ['a', 'c'])).toBe(true) })
      test('does not match when any filter value is missing', () => { expect(arrIncludesAll(rowOf(['a', 'b']), 'value', ['a', 'c'])).toBe(false) })
      test('does not match non-array row values', () => { expect(arrIncludesAll(rowOf('abc'), 'value', ['a'])).toBe(false) })
    })

    describe('filterFns.arrIncludesSome', () => {
      const { arrIncludesSome } = filterFns

      test('matches array values that include at least one filter value', () => { expect(arrIncludesSome(rowOf(['a', 'b']), 'value', ['z', 'b'])).toBe(true) })
      test('does not match when no filter value is included', () => { expect(arrIncludesSome(rowOf(['a', 'b']), 'value', ['x', 'y'])).toBe(false) })
      test('does not match non-array row values', () => { expect(arrIncludesSome(rowOf('abc'), 'value', ['a'])).toBe(false) })
    })

    describe('filterFns.arrHas.autoRemove', () => {
      const autoRemove = filterFns.arrHas.autoRemove!

      test('should auto-remove when the filter value is undefined', () => { expect(autoRemove(undefined)).toBe(true) })
      test('should auto-remove when the filter value is null', () => { expect(autoRemove(null)).toBe(true) })
      test('should auto-remove when the filter value is an empty string', () => { expect(autoRemove('')).toBe(true) })
      test('should auto-remove when the filter value is an empty array', () => { expect(autoRemove([])).toBe(true) })
      test('should NOT auto-remove when the filter value is a non-empty array', () => { expect(autoRemove(['a'])).toBe(false) })
    })
  })
})

describe('Number Range Filters', () => {
  describe('filterFn_inNumberRange', () => {
    const resolve = filterFn_inNumberRange.resolveFilterValue!

    test('should match values inclusively within the range', () => {
      expect(filterFn_inNumberRange(john, 'age', [29, 31])).toBe(true)
      expect(filterFn_inNumberRange(john, 'age', [30, 30])).toBe(true)
      expect(filterFn_inNumberRange(john, 'age', [31, 40])).toBe(false)
      expect(filterFn_inNumberRange(john, 'age', [10, 29])).toBe(false)
    })
    test('should coerce string endpoints in resolveFilterValue', () => { expect(resolve(['29', '31'])).toEqual([29, 31]) })
    test('should treat null and non-numeric endpoints as open-ended', () => {
      expect(resolve([null, 31])).toEqual([-Infinity, 31])
      expect(resolve([29, 'abc'])).toEqual([29, Infinity])
    })
    test('should swap reversed ranges', () => { expect(resolve([31, 29])).toEqual([29, 31]) })
    test('should auto-remove only fully empty ranges', () => {
      const autoRemove = filterFn_inNumberRange.autoRemove!
      for (const value of [undefined, [null, null], ['', '']]) expect(autoRemove(value)).toBe(true)
      for (const value of [[5, undefined], [undefined, 10], [0, 10]]) expect(autoRemove(value)).toBe(false)
    })
  })
})

describe('constructFilterFn', () => {
  const normalize = (value: any) => String(value ?? '').toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
  // The comparison and `autoRemove` of a built-in function, with other resolvers.
  const includesStringIgnoreDiacritics = constructFilterFn({ ...filterFn_includesString, resolveFilterValue: normalize, resolveDataValue: normalize })

  test('matches data with diacritics against plain filter text', () => {
    const row = rowOf('Éric Bernard')
    expect(includesStringIgnoreDiacritics(row, 'value', includesStringIgnoreDiacritics.resolveFilterValue!('eric'))).toBe(true)
    // The function it was made from does not.
    expect(filterFn_includesString(row, 'value', filterFn_includesString.resolveFilterValue!('eric'))).toBe(false)
  })

  test('matches filter text with diacritics against plain data', () => {
    expect(includesStringIgnoreDiacritics(rowOf('Zoe Smith'), 'value', includesStringIgnoreDiacritics.resolveFilterValue!('Zoë'))).toBe(true)
  })

  test('inherits the base autoRemove behavior through the spread', () => {
    expect(includesStringIgnoreDiacritics.autoRemove!('')).toBe(true)
    expect(includesStringIgnoreDiacritics.autoRemove!('x')).toBe(false)
  })

  test('honors resolveDataValue assigned after creation', () => {
    const upperCaseEquals = constructFilterFn({ ...filterFn_equalsStringSensitive })
    upperCaseEquals.resolveDataValue = (value: any) => String(value).toUpperCase()
    expect(upperCaseEquals(rowOf('john'), 'value', 'JOHN')).toBe(true)
  })

  test('applies both resolvers when filtering through the table row model', () => {
    const table = constructTable({
      data: [{ name: 'Enrico Toccacelo' }, { name: 'Éric Bernard' }, { name: 'Eric Brandon' }, { name: null }],
      columns: [{ accessorKey: 'name', id: 'name', filterFn: includesStringIgnoreDiacritics }],
      initialState: { columnFilters: [{ id: 'name', value: 'ERIC' }] },
    })
    expect(table.getFilteredRowModel().rows.map((row: any) => row.original.name)).toEqual(['Éric Bernard', 'Eric Brandon'])
  })
})

describe('filterFn_startsWith / filterFn_endsWith', () => {
  test('matches prefixes case-insensitively', () => {
    const resolve = filterFn_startsWith.resolveFilterValue!
    expect(filterFn_startsWith(john, 'firstName', resolve('JO'))).toBe(true)
    expect(filterFn_startsWith(john, 'firstName', resolve('ohn'))).toBe(false)
  })
  test('matches suffixes case-insensitively', () => {
    const resolve = filterFn_endsWith.resolveFilterValue!
    expect(filterFn_endsWith(john, 'firstName', resolve('HN'))).toBe(true)
    expect(filterFn_endsWith(john, 'firstName', resolve('Jo'))).toBe(false)
  })
  test('auto-removes empty filter values', () => {
    expect(filterFn_startsWith.autoRemove!('')).toBe(true)
    expect(filterFn_endsWith.autoRemove!(undefined)).toBe(true)
    expect(filterFn_startsWith.autoRemove!('j')).toBe(false)
  })
})

describe('filterFn_empty / filterFn_notEmpty', () => {
  test('treats nullish and whitespace-only values as empty', () => {
    for (const value of [null, undefined, '', '   ', []]) expect(filterFn_empty(rowOf(value), 'value', true)).toBe(true)
  })
  test('treats real values as not empty, including falsy ones', () => {
    for (const value of ['x', 0, false]) expect(filterFn_empty(rowOf(value), 'value', true)).toBe(false)
  })
  test('mirrors empty with notEmpty', () => {
    expect(filterFn_notEmpty(rowOf(null), 'value', true)).toBe(false)
    expect(filterFn_notEmpty(rowOf('x'), 'value', true)).toBe(true)
  })
  test('auto-removes only when the flag is turned off or blank', () => {
    for (const filterFn of [filterFn_empty, filterFn_notEmpty]) {
      for (const value of [false, undefined, '']) expect(filterFn.autoRemove!(value)).toBe(true)
      expect(filterFn.autoRemove!(true)).toBe(false)
    }
  })
})

describe('range filters given a value that is not an array', () => {
  test.each([
    ['between', [undefined, undefined]],
    ['betweenInclusive', [undefined, undefined]],
    ['inNumberRange', [-Infinity, Infinity]],
    ['inDateRange', [-Infinity, Infinity]],
  ] as const)('%s leaves the range open', (name, openRange) => {
    for (const value of ['30', 30, true, new Date('2026-01-01')]) expect(filterFns[name].resolveFilterValue!(value)).toEqual(openRange)
  })
})

describe('filterFn_inDateRange', () => {
  const resolve = filterFn_inDateRange.resolveFilterValue!
  const passes = (value: unknown, range: unknown) => filterFn_inDateRange(rowOf(value), 'value', range)
  const min = new Date('2026-01-01'), max = new Date('2026-01-31')

  test('coerces Date, string, and timestamp endpoints to timestamps', () => {
    expect(resolve([min, max])).toEqual([min.getTime(), max.getTime()])
    expect(resolve(['2026-01-01', max.getTime()])).toEqual([min.getTime(), max.getTime()])
  })
  test('treats blank or invalid endpoints as open-ended and swaps reversed ranges', () => {
    expect(resolve([null, null])).toEqual([-Infinity, Infinity])
    expect(resolve([min, ''])).toEqual([min.getTime(), Infinity])
    expect(resolve(['not a date', min])).toEqual([-Infinity, min.getTime()])
    expect(resolve([max, min])).toEqual([min.getTime(), max.getTime()])
  })
  test('matches Date, string, and timestamp row values inside the range', () => {
    const range = resolve([new Date('2026-01-05'), new Date('2026-01-15')])
    for (const value of [new Date('2026-01-10'), '2026-01-10', new Date('2026-01-10').getTime()]) expect(passes(value, range)).toBe(true)
    expect(passes(new Date('2026-01-20'), range)).toBe(false)
  })
  test('never matches rows without a valid date', () => {
    const everything = resolve([null, null])
    expect(passes(null, everything)).toBe(false)
    expect(passes('nope', everything)).toBe(false)
  })
  test('auto-removes only fully blank ranges', () => {
    expect(filterFn_inDateRange.autoRemove!(undefined)).toBe(true)
    expect(filterFn_inDateRange.autoRemove!([null, null])).toBe(true)
    expect(filterFn_inDateRange.autoRemove!([new Date(0), null])).toBe(false)
  })
})

describe('filter fn registry', () => {
  test('registers the case-sensitive string equality filter fn', () => { expect(filterFns.equalsStringSensitive).toBe(filterFn_equalsStringSensitive) })
  test('registers the new built-in filter fns', () => {
    expect(filterFns.startsWith).toBe(filterFn_startsWith)
    expect(filterFns.endsWith).toBe(filterFn_endsWith)
    expect(filterFns.empty).toBe(filterFn_empty)
    expect(filterFns.notEmpty).toBe(filterFn_notEmpty)
    expect(filterFns.inDateRange).toBe(filterFn_inDateRange)
  })
})

describe('auto filter fn for date columns', () => {
  const table = constructTable({
    data: [
      { name: 'too early', when: new Date('2026-01-01') },
      { name: 'in range', when: new Date('2026-01-10') },
      { name: 'no date', when: null },
      { name: 'too late', when: new Date('2026-01-20') },
    ],
    columns: [{ accessorKey: 'name', id: 'name' }, { accessorKey: 'when', id: 'when', filterFn: 'auto' }],
    initialState: { columnFilters: [{ id: 'when', value: [new Date('2026-01-05'), new Date('2026-01-15')] }] },
  })

  test('resolves inDateRange for Date-valued columns', () => { expect(table.getColumn('when').getAutoFilterFn()).toBe(filterFns.inDateRange) })
  test('filters date rows through the table row model', () => { expect(table.getFilteredRowModel().rows.map((row: any) => row.original.name)).toEqual(['in range']) })
})
