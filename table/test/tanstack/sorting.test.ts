// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
// tests/unit/features/row-sorting/rowSortingFeature.utils.test.ts
import { describe } from 'vitest'
import { callsOf, constructTable, expect, library, test, vi } from '../table.ts'

const { sortFns, sortFn_alphanumeric, sortFn_basic, sortFn_datetime, sortFn_text } = library
const updaterResult = (onChange: any, input: any) => callsOf(onChange)[0]?.[0](input)

describe('column.getAutoSortFn', () => {
  const data = [
    { plainText: 'apple', alphaNum: 'item1', createdAt: new Date('2024-01-01'), amount: 1 },
    { plainText: 'banana', alphaNum: 'item10', createdAt: new Date('2024-02-01'), amount: 2 },
  ]
  const autoOf = (id: string, rows: Array<any> = data) =>
    constructTable({ data: rows, columns: ['plainText', 'alphaNum', 'createdAt', 'amount'].map((key) => ({ accessorKey: key, id: key })) }).getColumn(id).getAutoSortFn()

  test('selects datetime for Date values', () => {
    expect(autoOf('createdAt')).toBe(sortFn_datetime)
  })

  test('selects alphanumeric for strings mixing text and numbers', () => {
    expect(autoOf('alphaNum')).toBe(sortFn_alphanumeric)
  })

  test('selects text for plain strings', () => {
    expect(autoOf('plainText')).toBe(sortFn_text)
  })

  test('falls back to basic for non-string, non-date values', () => {
    expect(autoOf('amount')).toBe(sortFn_basic)
  })

  test('falls back to basic when no rows exist', () => {
    expect(autoOf('plainText', [])).toBe(sortFn_basic)
  })
})

const people = [
  { firstName: 'amy', lastName: 'zulu', age: 20 },
  { firstName: 'bob', lastName: 'young', age: 40 },
  { firstName: 'alice', lastName: 'xi', age: 30 },
]
const personColumns = [
  { accessorKey: 'firstName', id: 'firstName' },
  { accessorKey: 'lastName', id: 'lastName' },
  { accessorKey: 'age', id: 'age' },
  // A display column, which has no accessor.
  { id: 'actions', header: 'Actions' },
]
const makeTable = (options?: object) => constructTable({ data: people, columns: personColumns, ...options })
const withOnChange = (options?: object) => {
  const onSortingChange = vi.fn()
  return { table: makeTable({ onSortingChange, ...options }), onSortingChange }
}

describe('default sorting state', () => {
  test('should return an empty array and a new instance each time', () => {
    const { table, onSortingChange } = withOnChange()
    expect(table.store.state.sorting).toEqual([])
    table.resetSorting(true)
    table.resetSorting(true)
    const [first, second] = callsOf(onSortingChange).map(([updater]) => updater([{ id: 'age', desc: true }]))
    expect([first, second]).toEqual([[], []])
    expect(first).not.toBe(second)
  })
})

describe('table.setSorting', () => {
  test('should route the updater through onSortingChange', () => {
    const { table, onSortingChange } = withOnChange()
    const newSorting = [{ id: 'age', desc: true }]

    table.setSorting(newSorting)

    expect(updaterResult(onSortingChange, [])).toEqual(newSorting)
  })
})

describe('table.resetSorting', () => {
  test('should reset to an empty array when defaultState is true', () => {
    const { table, onSortingChange } = withOnChange({ initialState: { sorting: [{ id: 'age', desc: true }] } })

    table.resetSorting(true)

    expect(updaterResult(onSortingChange, [{ id: 'age', desc: true }])).toEqual([])
  })

  test('should reset to the initial state by default', () => {
    const initialSorting = [{ id: 'age', desc: true }]
    const { table, onSortingChange } = withOnChange({ initialState: { sorting: initialSorting }, state: { sorting: [] } })

    table.resetSorting()

    expect(updaterResult(onSortingChange, [])).toEqual(initialSorting)
  })
})

describe('column.getIsSorted', () => {
  test('should return false when the column is not sorted', () => {
    expect(makeTable().getColumn('firstName').getIsSorted()).toBe(false)
  })

  test('should return the sort direction when sorted', () => {
    const table = makeTable({ initialState: { sorting: [{ id: 'firstName', desc: false }, { id: 'age', desc: true }] } })

    expect(table.getColumn('firstName').getIsSorted()).toBe('asc')
    expect(table.getColumn('age').getIsSorted()).toBe('desc')
  })
})

describe('column.getSortIndex', () => {
  test('should return the position in the sorting state', () => {
    const table = makeTable({ initialState: { sorting: [{ id: 'age', desc: true }, { id: 'firstName', desc: false }] } })

    expect(table.getColumn('age').getSortIndex()).toBe(0)
    expect(table.getColumn('firstName').getSortIndex()).toBe(1)
    expect(table.getColumn('lastName').getSortIndex()).toBe(-1)
  })
})

describe('column.getCanSort', () => {
  test('should return true for accessor columns by default', () => {
    expect(makeTable().getColumn('firstName').getCanSort()).toBe(true)
  })

  test('should return false for display columns without an accessor', () => {
    expect(makeTable().getColumn('actions').getCanSort()).toBe(false)
  })

  test('should return false when sorting is disabled globally', () => {
    expect(makeTable({ enableSorting: false }).getColumn('firstName').getCanSort()).toBe(false)
  })

  test('should return false when sorting is disabled for the column', () => {
    const table = makeTable({ columns: [{ accessorKey: 'firstName', id: 'firstName', enableSorting: false }] })

    expect(table.getColumn('firstName').getCanSort()).toBe(false)
  })
})

describe('column.getCanMultiSort', () => {
  test('should return true for accessor columns by default', () => {
    expect(makeTable().getColumn('firstName').getCanMultiSort()).toBe(true)
  })

  test('should respect the table-level enableMultiSort option', () => {
    expect(makeTable({ enableMultiSort: false }).getColumn('firstName').getCanMultiSort()).toBe(false)
  })

  test('should let the columnDef win over the table option', () => {
    const table = makeTable({ columns: [{ accessorKey: 'firstName', id: 'firstName', enableMultiSort: true }], enableMultiSort: false })

    expect(table.getColumn('firstName').getCanMultiSort()).toBe(true)
  })
})

describe('column.getAutoSortDir', () => {
  test('should return asc for string columns', () => {
    expect(makeTable().getColumn('firstName').getAutoSortDir()).toBe('asc')
  })

  test('should return desc for non-string columns', () => {
    expect(makeTable().getColumn('age').getAutoSortDir()).toBe('desc')
  })

  test('should return desc when there are no rows', () => {
    expect(makeTable({ data: [] }).getColumn('firstName').getAutoSortDir()).toBe('desc')
  })

  test('should skip leading nullish values when inferring the direction', () => {
    const data = [
      { firstName: null, lastName: 'young', age: 40 },
      { firstName: undefined, lastName: 'xi', age: 30 },
      { firstName: 'amy', lastName: 'zulu', age: 20 },
    ]

    expect(makeTable({ data }).getColumn('firstName').getAutoSortDir()).toBe('asc')
  })

  test('should return desc when all sampled values are nullish', () => {
    const data = [
      { firstName: null, lastName: 'young', age: 40 },
      { firstName: undefined, lastName: 'xi', age: 30 },
    ]

    expect(makeTable({ data }).getColumn('firstName').getAutoSortDir()).toBe('desc')
  })
})

describe('column.getFirstSortDir', () => {
  test('should derive from the auto sort direction by default', () => {
    const table = makeTable()

    expect(table.getColumn('firstName').getFirstSortDir()).toBe('asc')
    expect(table.getColumn('age').getFirstSortDir()).toBe('desc')
  })

  test('should respect the table-level sortDescFirst option', () => {
    expect(makeTable({ sortDescFirst: true }).getColumn('firstName').getFirstSortDir()).toBe('desc')
  })

  test('should let columnDef.sortDescFirst win over the table option', () => {
    const table = makeTable({ columns: [{ accessorKey: 'firstName', id: 'firstName', sortDescFirst: false }], sortDescFirst: true })

    expect(table.getColumn('firstName').getFirstSortDir()).toBe('asc')
  })
})

describe('column.getSortFn', () => {
  const sortFnOf = (sortFn: unknown) => makeTable({ columns: [{ accessorKey: 'firstName', id: 'firstName', sortFn }] }).getColumn('firstName').getSortFn()

  test('should return a function-valued sortFn directly', () => {
    const customSortFn = () => 0

    expect(sortFnOf(customSortFn)).toBe(customSortFn)
  })

  test('should delegate to the auto sort fn for "auto"', () => {
    expect(sortFnOf('auto')).toBe(sortFns.text)
  })

  test('should look up registered sort fn names', () => {
    expect(sortFnOf('datetime')).toBe(sortFns.datetime)
  })

  test('should fall back to basic for unknown sort fn names', () => {
    expect(sortFnOf('nope')).toBe(sortFn_basic)
  })
})

describe('column.getNextSortingOrder', () => {
  const byFirstName = (desc: boolean, options?: object) => makeTable({ ...options, initialState: { sorting: [{ id: 'firstName', desc }] } }).getColumn('firstName')

  test('should return the first sort direction when unsorted', () => {
    const table = makeTable()

    expect(table.getColumn('firstName').getNextSortingOrder()).toBe('asc')
    expect(table.getColumn('age').getNextSortingOrder()).toBe('desc')
  })

  test('should flip direction after the first sort direction', () => {
    expect(byFirstName(false).getNextSortingOrder()).toBe('desc')
  })

  test('should return false (remove) after the full cycle', () => {
    expect(byFirstName(true).getNextSortingOrder()).toBe(false)
  })

  test('should keep flipping when sorting removal is disabled', () => {
    expect(byFirstName(true, { enableSortingRemoval: false }).getNextSortingOrder()).toBe('asc')
  })

  test('should not remove in multi mode when enableMultiRemove is false', () => {
    expect(byFirstName(true, { enableMultiRemove: false }).getNextSortingOrder(true)).toBe('asc')
  })
})

describe('column.toggleSorting', () => {
  /** What sorting becomes after `firstName` is toggled. */
  const toggled = (sorting: Array<object>, args: Array<unknown> = [], options?: object) => {
    const { table, onSortingChange } = withOnChange({ initialState: { sorting }, ...options })
    table.getColumn('firstName').toggleSorting(...args)
    return updaterResult(onSortingChange, sorting)
  }

  test('should sort by the first direction from an unsorted state', () => {
    expect(toggled([])).toEqual([{ id: 'firstName', desc: false }])
  })

  test('should flip the direction when already sorted by the first direction', () => {
    expect(toggled([{ id: 'firstName', desc: false }])).toEqual([{ id: 'firstName', desc: true }])
  })

  test('should remove the sort at the end of the cycle', () => {
    expect(toggled([{ id: 'firstName', desc: true }])).toEqual([])
  })

  test('should apply an explicit desc value without cycling', () => {
    expect(toggled([], [true])).toEqual([{ id: 'firstName', desc: true }])
  })

  test('should replace the existing sort in single-sort mode', () => {
    expect(toggled([{ id: 'age', desc: true }])).toEqual([{ id: 'firstName', desc: false }])
  })

  test('should discard other sorts when toggling the last column in single-sort mode', () => {
    expect(toggled([{ id: 'age', desc: true }, { id: 'firstName', desc: false }], [undefined, false])).toEqual([{ id: 'firstName', desc: true }])
  })

  test('should append to the sorting state in multi mode', () => {
    expect(toggled([{ id: 'age', desc: true }], [undefined, true])).toEqual([{ id: 'age', desc: true }, { id: 'firstName', desc: false }])
  })

  test('should flip instead of removing in multi mode when enableMultiRemove is false', () => {
    expect(toggled([{ id: 'firstName', desc: true }], [undefined, true], { enableMultiRemove: false })).toEqual([{ id: 'firstName', desc: false }])
  })

  test('should remove at the end of the cycle in multi mode by default', () => {
    expect(toggled([{ id: 'age', desc: true }, { id: 'firstName', desc: true }], [undefined, true])).toEqual([{ id: 'age', desc: true }])
  })

  test('should ignore enableMultiRemove when the column cannot multi-sort', () => {
    // Falls back to sorting by one column, where enableSortingRemoval decides.
    expect(toggled([{ id: 'firstName', desc: true }], [undefined, true], { enableMultiRemove: false, enableMultiSort: false })).toEqual([])
  })

  test('should keep only the latest maxMultiSortColCount columns', () => {
    expect(toggled([{ id: 'age', desc: true }, { id: 'lastName', desc: false }], [undefined, true], { maxMultiSortColCount: 2 })).toEqual([
      { id: 'lastName', desc: false },
      { id: 'firstName', desc: false },
    ])
  })
})

describe('column.clearSorting', () => {
  test('should remove only this column from the sorting state', () => {
    const sorting = [{ id: 'age', desc: true }, { id: 'firstName', desc: false }]
    const { table, onSortingChange } = withOnChange({ initialState: { sorting } })

    table.getColumn('firstName').clearSorting()

    expect(updaterResult(onSortingChange, sorting)).toEqual([{ id: 'age', desc: true }])
  })
})

describe('column.getToggleSortingHandler', () => {
  test('should toggle sorting', () => {
    const { table, onSortingChange } = withOnChange()

    table.getColumn('firstName').getToggleSortingHandler()({})

    expect(updaterResult(onSortingChange, [])).toEqual([{ id: 'firstName', desc: false }])
  })

  test('should be a no-op when the column cannot sort', () => {
    const { table, onSortingChange } = withOnChange({ enableSorting: false })

    table.getColumn('firstName').getToggleSortingHandler()({})

    expect(onSortingChange).not.toHaveBeenCalled()
  })

  test('should consult isMultiSortEvent to decide on multi sorting', () => {
    const sorting = [{ id: 'age', desc: true }]
    const { table, onSortingChange } = withOnChange({ isMultiSortEvent: (e: any) => e.shiftKey === true, initialState: { sorting } })

    table.getColumn('firstName').getToggleSortingHandler()({ shiftKey: true })

    expect(updaterResult(onSortingChange, sorting)).toEqual([{ id: 'age', desc: true }, { id: 'firstName', desc: false }])
  })
})
