// Added for the spike: what a person waits for in a large table that draws 50 rows at a time.
import { makePeople } from '../data.ts'
import { firstPage, makeColumns, readRows } from './shared.ts'
import type { Scenario, Table } from '../types.ts'
const sizes = [10_000, 100_000, 1_000_000]
const columns = makeColumns({ name: { sortFn: 'text', filterFn: 'includesString' }, code: { sortFn: 'alphanumeric' }, score: { sortFn: 'basic' }, status: { sortFn: 'text' } })
const uses = ['filter', 'sort', 'page'] as const
const make = (id: string, title: string, sorting: Array<unknown>, prepareFirst: boolean, run: (table: Table) => unknown): Scenario => ({
  id, title, group: 'real-use', unit: 'rows', sizes,
  setup: ({ size, create }) => {
    const data = makePeople(size)
    const table = () => create({ data, columns, uses: [...uses], state: { sorting, pagination: firstPage } })
    return prepareFirst
      ? { prepare: () => { const t = table(); readRows(t); return t }, run }
      : { prepare: () => null, run: () => run(table()) }
  },
})
export const pageScenarios = [
  make('page-open', 'Open a table sorted by name', [{ id: 'name', desc: false }], false, readRows),
  make('page-sort-number', 'First click: sort by score', [], true, (t) => { t.setSorting([{ id: 'score', desc: false }]); return readRows(t) }),
  make('page-sort-text', 'First click: sort by name', [], true, (t) => { t.setSorting([{ id: 'name', desc: false }]); return readRows(t) }),
  make('page-flip', 'Flip the sort direction', [{ id: 'name', desc: false }], true, (t) => { t.setSorting([{ id: 'name', desc: true }]); return readRows(t) }),
  make('page-filter', 'Type "smit" in a filter, sorted by score', [{ id: 'score', desc: false }], true, (t) =>
    ['s', 'sm', 'smi', 'smit'].map((value) => { t.setColumnFilters([{ id: 'name', value }]); return readRows(t) })),
]
