import { constructTable, expect, test } from './table.ts'
import { columns, ids, people, values } from './helpers.ts'

const filtered = (data: Array<any>, column: object, value: unknown) =>
  ids(constructTable({ data, columns: [{ accessorKey: 'v', ...column }], initialState: { columnFilters: [{ id: 'v', value }] } }))
test('search ignores case in every script', () => {
  const words = values('Smith', 'SMÖRGÅS', 'smörja', 'ΟΔΟΣ', null, undefined, '日本語', 'İzmir')
  expect(['smi', 'ÖR', 'οδος', '本', 'i\u0307z', 'zz'].map((v) => filtered(words, { filterFn: 'includesString' }, v))).toEqual(['0', '1 2', '3', '6', '7', ''])
})
test('number ranges', () => {
  const nums = values(1, 5, 10, undefined, 20)
  expect(filtered(nums, { filterFn: 'inNumberRange' }, [5, 10])).toBe('1 2')
  expect(filtered(nums, { filterFn: 'inNumberRange' }, [10, 5])).toBe('1 2')
  expect(filtered(nums, { filterFn: 'between' }, [1, 20])).toBe('1 2')
  expect(filtered(nums, { filterFn: 'betweenInclusive' }, [5, ''])).toBe('1 2 4')
})
test('global search passes a row on a hit in any text or number column', () => {
  const table = constructTable({ data: people, columns })
  const seen = ['ome', '25', 'å', 'zz', ''].map((v) => { table.setGlobalFilter(v); return ids(table) })
  expect(seen).toEqual(['2', '1', '1', '', '0 1 2'])
})
test('setting an empty value removes the filter', () => {
  const table = constructTable({ data: people, columns })
  table.getColumn('name').setFilterValue('a')
  expect([ids(table), table.store.state.columnFilters.length]).toEqual(['2', 1])
  table.getColumn('name').setFilterValue('')
  expect([ids(table), table.store.state.columnFilters.length]).toEqual(['0 1 2', 0])
})
test('a custom sort sees only passing rows and what the filter left on them', () => {
  const compared = new Set<string>()
  const table = constructTable({
    data: values('b', 'a', 'skip', 'c'),
    columns: [{
      accessorKey: 'v',
      filterFn: (row: any, id: string, _: unknown, addMeta: any) => { addMeta({ score: row.getValue(id).charCodeAt(0) }); return row.getValue(id) !== 'skip' },
      sortFn: (a: any, b: any, id: string) => { compared.add(a.id).add(b.id); return b.columnFiltersMeta[id].score - a.columnFiltersMeta[id].score },
    }],
    initialState: { columnFilters: [{ id: 'v', value: 'x' }], sorting: [{ id: 'v', desc: false }] },
  })
  expect(ids(table)).toBe('3 0 1')
  expect([...compared].sort()).toEqual(['0', '1', '3'])
})
test('a filter can change which automatic sort is chosen', () => {
  const data = [...Array.from({ length: 10 }, (_, i) => ({ kind: 'x', code: i === 0 ? 'B' : 'b' })), { kind: 'y', code: 'a10' }, { kind: 'y', code: 'a9' }]
  const table = constructTable({ data, columns: [{ accessorKey: 'kind' }, { accessorKey: 'code' }], initialState: { sorting: [{ id: 'code', desc: false }] } })
  expect(ids(table).slice(0, 5)).toBe('10 11')
  table.setColumnFilters([{ id: 'kind', value: 'y' }])
  expect(ids(table)).toBe('11 10')
})
test('a filter on an unknown column is ignored', () => {
  const table = constructTable({ data: people, columns, initialState: { columnFilters: [{ id: 'gone', value: 'x' }] } })
  expect(ids(table)).toBe('0 1 2')
})
