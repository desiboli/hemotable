// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
// tests/implementation/features/row-sorting/createSortedRowModel.test.ts
import { describe } from 'vitest'
import { constructTable, expect, library, test } from '../table.ts'

const columns = [{ accessorKey: 'firstName', id: 'firstName' }, { accessorKey: 'age', id: 'age' }]
const data = [{ firstName: 'amy', age: 20 }, { firstName: 'bob', age: 40 }, { firstName: 'alice', age: 30 }]
const makeTable = (sorting: Array<object>, options?: object) => constructTable({ data, columns, initialState: { sorting }, ...options })
const names = (table: any, key = 'firstName') => table.getSortedRowModel().rows.map((row: any) => row.original[key])

describe('getSortedRowModel', () => {
  test('does not crash when the sorting state references a column that no longer exists', () => {
    const table = makeTable([{ id: 'thisColumnDoesNotExist', desc: false }])

    expect(() => table.getSortedRowModel()).not.toThrow()
  })

  test('falls back to the pre-sorted row order when only unknown columns are sorted', () => {
    expect(names(makeTable([{ id: 'thisColumnDoesNotExist', desc: false }]))).toEqual(['amy', 'bob', 'alice'])
  })

  test('returns the pre-sorted row model when only unknown columns are sorted', () => {
    const table = makeTable([{ id: 'thisColumnDoesNotExist', desc: false }])

    expect(table.getSortedRowModel()).toBe(table.getPreSortedRowModel())
  })

  test('still sorts by the remaining known columns when one sort entry is unknown', () => {
    expect(names(makeTable([{ id: 'thisColumnDoesNotExist', desc: false }, { id: 'age', desc: false }]))).toEqual(['amy', 'alice', 'bob'])
  })

  test('assigns display indexes in the final sorted order', () => {
    const table = makeTable([{ id: 'age', desc: false }])
    const shown = () => table.getRowModel().rows.map((row: any) => [row.original.firstName, row.getDisplayIndex()])

    expect(shown()).toEqual([['amy', 0], ['alice', 1], ['bob', 2]])

    table.setSorting([{ id: 'age', desc: true }])
    expect(shown()).toEqual([['bob', 0], ['alice', 1], ['amy', 2]])

    table.setSorting([])
    expect(shown()).toEqual([['amy', 0], ['bob', 1], ['alice', 2]])
  })

  describe('sortUndefined', () => {
    // amy and carl have undefined ages; dan (1) and bob (2) are defined
    const undefinedData = [{ firstName: 'amy' }, { firstName: 'bob', age: 2 }, { firstName: 'carl' }, { firstName: 'dan', age: 1 }]
    // Treats undefined as -Infinity, so that the outcome is clear when sortUndefined is false.
    const undefinedAwareSortFn = (rowA: any, rowB: any, columnId: string) => {
      const a = rowA.getValue(columnId) ?? -Infinity
      const b = rowB.getValue(columnId) ?? -Infinity
      return a === b ? 0 : a > b ? 1 : -1
    }
    const sortedNames = (sortUndefined: false | -1 | 1 | 'first' | 'last', desc: boolean) =>
      names(makeTable([{ id: 'age', desc }], { data: undefinedData, columns: [columns[0], { ...columns[1], sortUndefined, sortFn: undefinedAwareSortFn }] }))

    test('should sort undefined values last for sortUndefined: 1 ascending, first descending', () => {
      expect(sortedNames(1, false)).toEqual(['dan', 'bob', 'amy', 'carl'])
      expect(sortedNames(1, true)).toEqual(['amy', 'carl', 'bob', 'dan'])
    })

    test('should sort undefined values first for sortUndefined: -1 ascending, last descending', () => {
      expect(sortedNames(-1, false)).toEqual(['amy', 'carl', 'dan', 'bob'])
      expect(sortedNames(-1, true)).toEqual(['bob', 'dan', 'amy', 'carl'])
    })

    test('should sort undefined values first for sortUndefined: "first" regardless of direction', () => {
      expect(sortedNames('first', false)).toEqual(['amy', 'carl', 'dan', 'bob'])
      expect(sortedNames('first', true)).toEqual(['amy', 'carl', 'bob', 'dan'])
    })

    test('should sort undefined values last for sortUndefined: "last" regardless of direction', () => {
      expect(sortedNames('last', false)).toEqual(['dan', 'bob', 'amy', 'carl'])
      expect(sortedNames('last', true)).toEqual(['bob', 'dan', 'amy', 'carl'])
    })

    test('should let undefined values participate via the sortFn for sortUndefined: false', () => {
      expect(sortedNames(false, false)).toEqual(['amy', 'carl', 'dan', 'bob'])
      expect(sortedNames(false, true)).toEqual(['bob', 'dan', 'amy', 'carl'])
    })

    test('should keep the relative order of rows that are both undefined', () => {
      expect(sortedNames(1, false)).toEqual(['dan', 'bob', 'amy', 'carl'])
      expect(sortedNames(1, true)).toEqual(['amy', 'carl', 'bob', 'dan'])
    })
  })

  describe('invertSorting', () => {
    const inverted = (desc: boolean) => names(makeTable([{ id: 'age', desc }], { columns: [columns[0], { ...columns[1], invertSorting: true }] }))

    test('should invert an ascending sort when invertSorting is true', () => {
      expect(inverted(false)).toEqual(['bob', 'alice', 'amy'])
    })

    test('should double-negate back to ascending when invertSorting is combined with desc', () => {
      expect(inverted(true)).toEqual(['amy', 'alice', 'bob'])
    })
  })

  describe('stable sort', () => {
    const tiedData = [{ firstName: 'amy', age: 30 }, { firstName: 'bob', age: 30 }, { firstName: 'carl', age: 10 }, { firstName: 'dan', age: 30 }]

    test('should preserve original index order for equal sort keys ascending', () => {
      expect(names(makeTable([{ id: 'age', desc: false }], { data: tiedData }))).toEqual(['carl', 'amy', 'bob', 'dan'])
    })

    test('should preserve original index order for equal sort keys descending', () => {
      expect(names(makeTable([{ id: 'age', desc: true }], { data: tiedData }))).toEqual(['amy', 'bob', 'dan', 'carl'])
    })
  })

  const abc = ['a', 'b', 'c'].map((id) => ({ accessorKey: id, id }))

  describe('maxMultiSortColCount', () => {
    test('should not trim the sorting state applied by the model', () => {
      // a and b are constant, so only the 3rd sort entry can change the order.
      const table = makeTable([{ id: 'a', desc: false }, { id: 'b', desc: false }, { id: 'c', desc: true }], {
        data: [{ name: 'x', a: 1, b: 1, c: 1 }, { name: 'y', a: 1, b: 1, c: 3 }, { name: 'z', a: 1, b: 1, c: 2 }],
        columns: abc,
        maxMultiSortColCount: 2,
      })

      expect(names(table, 'name')).toEqual(['y', 'z', 'x'])
    })
  })

  describe('enableSorting: false columns', () => {
    test('should skip disabled columns in the sorting state while other sorted columns still apply', () => {
      // firstName desc would put bob first if it were applied.
      const table = makeTable([{ id: 'firstName', desc: true }, { id: 'age', desc: false }], { columns: [{ ...columns[0], enableSorting: false }, columns[1]] })

      expect(names(table)).toEqual(['amy', 'alice', 'bob'])
    })
  })

  describe('multi-sort', () => {
    test('should sort by 3 columns with mixed asc/desc directions', () => {
      const table = makeTable([{ id: 'a', desc: false }, { id: 'b', desc: true }, { id: 'c', desc: false }], {
        data: [
          { name: 'p', a: 2, b: 1, c: 1 },
          { name: 'q', a: 1, b: 2, c: 1 },
          { name: 'r', a: 1, b: 2, c: 2 },
          { name: 's', a: 1, b: 1, c: 5 },
          { name: 't', a: 2, b: 3, c: 9 },
        ],
        columns: abc,
      })

      expect(names(table, 'name')).toEqual(['q', 'r', 's', 't', 'p'])
    })
  })

  describe('manualSorting', () => {
    test('should toggle between identity and sorted output when manualSorting changes at runtime', () => {
      const table = makeTable([{ id: 'age', desc: false }], { manualSorting: true })

      expect(table.getSortedRowModel()).toBe(table.getPreSortedRowModel())

      table.setOptions((prev: any) => ({ ...prev, manualSorting: false }))

      expect(table.getSortedRowModel()).not.toBe(table.getPreSortedRowModel())
      expect(names(table)).toEqual(['amy', 'alice', 'bob'])

      table.setOptions((prev: any) => ({ ...prev, manualSorting: true }))

      expect(table.getSortedRowModel()).toBe(table.getPreSortedRowModel())
    })
  })

  test.each([[false, [1, 2, 3, NaN]], [true, [NaN, 3, 2, 1]]])('keeps valid dates in order around an invalid one (desc: %s)', (desc, expected) => {
    const table = makeTable([{ id: 'date', desc }], {
      data: [3, NaN, 1, 2].map((time) => ({ date: new Date(time) })),
      columns: [{ accessorKey: 'date', id: 'date', sortFn: library.sortFn_datetime }],
    })

    expect(names(table, 'date').map((date: Date) => date.getTime())).toEqual(expected)
  })
})
