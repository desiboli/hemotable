// Not TanStack's: what a person waits for in a large table that draws 50 rows at a time. The first five come from the spike.
import { makePeople } from '../data.ts'
import { firstPage, makeColumns, readRows } from './shared.ts'
import type { Scenario, Table } from '../types.ts'
const sizes = [10_000, 100_000, 1_000_000]
const columns = makeColumns({ name: { sortFn: 'text', filterFn: 'includesString' }, code: { sortFn: 'alphanumeric' }, score: { sortFn: 'basic' }, status: { sortFn: 'text' } })
const uses = ['filter', 'sort', 'page'] as const
const make = (id: string, title: string, sorting: Array<unknown>, prepareFirst: boolean, run: (table: Table) => unknown, rename?: (name: string) => string): Scenario => ({
  id, title, group: 'real-use', unit: 'rows', sizes,
  setup: ({ size, create }) => {
    const data = makePeople(size)
    if (rename) for (const person of data) person.name = rename(person.name)
    const table = () => create({ data, columns, uses: [...uses], state: { sorting, pagination: firstPage } })
    return prepareFirst
      ? { prepare: () => { const t = table(); readRows(t); return t }, run }
      : { prepare: () => null, run: () => run(table()) }
  },
})
const sortByName = (t: Table) => { t.setSorting([{ id: 'name', desc: false }]); return readRows(t) }
const type = (texts: Array<string>) => (t: Table) => texts.map((value) => { t.setColumnFilters([{ id: 'name', value }]); return readRows(t) })
const accented = (s: string) => s.replace('i', 'í').replace('a', 'å').replace('o', 'ö')
export const pageScenarios = [
  make('page-open', 'Open a table sorted by name', [{ id: 'name', desc: false }], false, readRows),
  make('page-sort-number', 'First click: sort by score', [], true, (t) => { t.setSorting([{ id: 'score', desc: false }]); return readRows(t) }),
  make('page-sort-text', 'First click: sort by name', [], true, sortByName),
  make('page-flip', 'Flip the sort direction', [{ id: 'name', desc: false }], true, (t) => { t.setSorting([{ id: 'name', desc: true }]); return readRows(t) }),
  make('page-filter', 'Type "smit" in a filter, sorted by score', [{ id: 'score', desc: false }], true, type(['s', 'sm', 'smi', 'smit'])),
  make('page-sort-intl', 'First click: sort by name, with accents', [], true, sortByName, accented),
  make('page-filter-intl', 'Type "smít" in a filter, sorted by score', [{ id: 'score', desc: false }], true, type(['s', 'sm', 'smí', 'smít']), accented),
]
