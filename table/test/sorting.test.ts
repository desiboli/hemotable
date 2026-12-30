import { constructTable, expect, library, test } from './table.ts'
import { columns, ids, people } from './helpers.ts'

const scores = [{ v: 2 }, { v: undefined }, { v: 1 }, { v: 2 }]
const byV = (desc: boolean, column: object = {}) => ids(constructTable({ data: scores, columns: [{ accessorKey: 'v', ...column }], initialState: { sorting: [{ id: 'v', desc }] } }))
test('ties keep data order and undefined goes where sortUndefined says', () => {
  expect([byV(false), byV(true)]).toEqual(['2 0 3 1', '1 0 3 2'])
  expect([byV(false, { sortUndefined: 'first' }), byV(true, { sortUndefined: 'first' })]).toEqual(['1 2 0 3', '1 0 3 2'])
  expect([byV(false, { sortUndefined: 'last' }), byV(true, { sortUndefined: 'last' })]).toEqual(['2 0 3 1', '0 3 2 1'])
  expect([byV(false, { sortUndefined: -1 }), byV(true, { sortUndefined: -1 })]).toEqual(['1 2 0 3', '0 3 2 1'])
  expect([byV(false, { invertSorting: true }), byV(true, { invertSorting: true })]).toEqual(['1 0 3 2', '2 0 3 1'])
})
test('the automatic sort is chosen again when rows arrive later', () => {
  const table = constructTable({ data: [], columns: [{ accessorKey: 'code' }], initialState: { sorting: [{ id: 'code', desc: false }] } })
  expect(ids(table)).toBe('')
  table.setOptions((old: any) => ({ ...old, data: [{ code: 'a10' }, { code: 'a9' }, { code: 'A1' }] }))
  expect(ids(table)).toBe('2 1 0')
})
test('sorting by an unknown column is ignored', () => {
  const table = constructTable({ data: people, columns, initialState: { sorting: [{ id: 'gone', desc: true }, { id: 'age', desc: false }] } })
  expect(ids(table)).toBe('1 0 2')
})
test('clicking a header goes through the same steps', () => {
  const table = constructTable({ data: people, columns })
  const age = table.getColumn('age'), name = table.getColumn('name')
  const seen = [1, 2, 3].map(() => { age.toggleSorting(); return [age.getIsSorted(), ids(table)] })
  expect(seen).toEqual([['desc', '0 2 1'], ['asc', '1 0 2'], [false, '0 1 2']])
  name.toggleSorting(); expect(name.getIsSorted()).toBe('asc')
  age.toggleSorting(undefined, true)
  expect(table.store.state.sorting).toEqual([{ id: 'name', desc: false }, { id: 'age', desc: true }])
})
test('a custom sort may read another table while it runs', () => {
  const v = [{ accessorKey: 'v' }]
  const lookup = constructTable({ data: [{ v: 3 }, { v: 1 }, { v: 2 }], columns: v, initialState: { sorting: [{ id: 'v', desc: false }] } })
  const place = (row: any) => lookup.getRowModel().rows.findIndex((other: any) => other.id === row.id)
  const table = constructTable({ data: [{ v: 'a' }, { v: 'b' }, { v: 'c' }], columns: [{ accessorKey: 'v', sortFn: (a: any, b: any) => place(a) - place(b) }], initialState: { sorting: [{ id: 'v', desc: false }] } })
  expect(ids(table)).toBe('1 2 0')
})
test('half a surrogate pair sorts as in JavaScript', () => {
  const data = ['\uDE00', '\uD83D', '\u{1F600}', 'z', '\uE000'].map((v) => ({ v }))
  expect(ids(constructTable({ data, columns: [{ accessorKey: 'v', sortFn: 'textCaseSensitive' }], initialState: { sorting: [{ id: 'v', desc: false }] } }))).toBe('3 1 2 0 4')
})

// Not in the spike.
test('the automatic choices look at the first 10 rows', () => {
  const auto = (empty: number) => {
    const column = constructTable({ data: [...Array.from({ length: empty }, () => ({})), { v: 'a1' }], columns: [{ accessorKey: 'v' }] }).getColumn('v')
    return [column.getAutoSortDir(), column.getAutoSortFn().sort === library.sortFns.alphanumeric.sort]
  }
  expect([auto(9), auto(10)]).toEqual([['asc', true], ['desc', false]])
})
