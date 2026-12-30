// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
// tests/implementation/features/column-filtering/filteringDifferential.test.ts
import { describe } from 'vitest'
import { constructTable, expect, library, test } from '../table.ts'

const { constructFilterFn } = library

// Filters seeded random rows with random filters, and compares everything with a plain reference: the rows, the lists, the
// flags on kept and dropped rows, and the meta.
interface Item { id: string; name: string | null; status: string; age: number | undefined; tags: Array<string> }

function makeRandom(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function makeItems(random: () => number, count: number): Array<Item> {
  const pick = <T>(list: Array<T>) => list[Math.floor(random() * list.length)]!
  return Array.from({ length: count }, (_, i) => ({
    id: String(i),
    name: random() < 0.1 ? null : pick(['Ann', 'Bob', 'cara', 'DAN', 'Anna 7', '', 'bobby']),
    status: pick(['active', 'pending', 'archived']),
    age: random() < 0.1 ? undefined : Math.floor(random() * 50),
    tags: ['x', 'y', 'z'].filter(() => random() < 0.4),
  }))
}

const metaFilter = (row: any, columnId: string, value: any, addMeta: any) => {
  const cell = String(row.getValue(columnId) ?? '')
  // Only even lengths, so that some rows have none.
  if (cell.length % 2 === 0) addMeta({ checked: cell })
  return cell.toLowerCase().includes(String(value).toLowerCase())
}
const constructedFilter = constructFilterFn({
  filter: (value, max) => value <= max,
  resolveDataValue: (value) => value ?? 0,
  resolveFilterValue: (value) => Number(value),
})

type Check = (item: Item, value: any) => boolean
const includes = (key: 'name' | 'status'): Check => (item, value) => item[key] != null && item[key].toLowerCase().includes(String(value).toLowerCase())
const COLUMNS: Record<string, { filterFn: string; key: keyof Item; check: Check; values: Array<any> }> = {
  name: { filterFn: 'includesString', key: 'name', check: includes('name'), values: ['an', 'BOB', 'zzz', 7] },
  status: { filterFn: 'equals', key: 'status', check: (item, value) => item.status === value, values: ['active', 'pending', 'nope'] },
  age: { filterFn: 'inNumberRange', key: 'age', check: (item, [min, max]) => item.age !== undefined && item.age >= min && item.age <= max, values: [[10, 40], [0, 5]] },
  tags: { filterFn: 'arrIncludesSome', key: 'tags', check: (item, value) => item.tags.some((tag) => value.includes(tag)), values: [['x'], ['y', 'z'], ['none']] },
  meta: { filterFn: 'meta', key: 'name', check: (item, value) => (item.name ?? '').toLowerCase().includes(String(value).toLowerCase()), values: ['a', 'bob'] },
  constructed: { filterFn: 'constructed', key: 'age', check: (item, value) => (item.age ?? 0) <= Number(value), values: ['20', 45] },
}
const COLUMN_IDS = Object.keys(COLUMNS)

describe('filtered row model matches the reference on random rows', () => {
  for (let seed = 1; seed <= 24; seed++) {
    test(`seed ${seed}`, () => {
      const random = makeRandom(seed), data = makeItems(random, 40)
      const table = constructTable({
        data,
        filterFns: { meta: metaFilter, constructed: constructedFilter },
        getRowId: (item: Item) => item.id,
        globalFilterFn: seed % 3 === 0 ? 'meta' : 'includesString',
        getColumnCanGlobalFilter: (column: any) => column.id === 'name' || column.id === 'status',
        columns: COLUMN_IDS.map((id) => ({ id, accessorFn: (item: Item) => item[COLUMNS[id]!.key], filterFn: COLUMNS[id]!.filterFn })),
      })

      // One state after the other on one table, so that later ones find what earlier ones left.
      for (let step = 0; step < 6; step++) {
        const filters = COLUMN_IDS.filter(() => random() < 0.35).map((id) => {
          const { values } = COLUMNS[id]!
          return { id, value: values[Math.floor(random() * values.length)] }
        })
        const globalFilter = ['', 'a', 'ACT', 'zzz'][Math.floor(random() * 4)]!
        table.setColumnFilters(filters)
        table.setGlobalFilter(globalFilter)
        expect(table.store.state.columnFilters).toEqual(filters)

        const flagsFor = (item: Item) => {
          const flags: Record<string, boolean> = {}
          for (const { id, value } of filters) flags[id] = COLUMNS[id]!.check(item, value)
          if (globalFilter) flags.__global__ = [item.name, item.status].some((cell) => (cell ?? '').toLowerCase().includes(globalFilter.toLowerCase()))
          return flags
        }
        const model = table.getFilteredRowModel(), expected = data.filter((item) => Object.values(flagsFor(item)).every(Boolean)).map(({ id }) => id)
        expect(model.rows.map((row: any) => row.id)).toEqual(expected)
        expect(model.flatRows.map((row: any) => row.id)).toEqual(expected)
        expect(Object.keys(model.rowsById).sort()).toEqual([...expected].sort())
        for (const row of model.flatRows) expect(model.rowsById[row.id]).toBe(row)

        table.getCoreRowModel().flatRows.forEach((row: any, i: number) => {
          const item = data[i]!, meta: Record<string, unknown> = {}, name = item.name ?? ''
          expect({ ...row.columnFilters }).toEqual(flagsFor(item))
          if (filters.some((filter) => filter.id === 'meta') && name.length % 2 === 0) meta.meta = { checked: name }
          if (globalFilter && table.options.globalFilterFn === 'meta') {
            // A global filter stops at the first column that matches.
            for (const id of ['name', 'status'] as const) {
              const cell = item[id] ?? ''
              if (cell.length % 2 === 0) meta[id] = { checked: cell }
              if (cell.toLowerCase().includes(globalFilter.toLowerCase())) break
            }
          }
          expect({ ...row.columnFiltersMeta }).toEqual(meta)
        })
      }
    })
  }
})

describe('filtering keeps the row value contract', () => {
  const entries = () => [{ label: 'keep one' }, { label: 'drop' }, { label: 'keep two' }]
  const makeTable = (accessorFn: any = (item: any) => item.label) =>
    constructTable({ data: entries(), columns: [{ id: 'label', accessorFn, filterFn: 'includesString' }, { id: 'other', accessorFn: (item: any) => item.label.length, filterFn: 'inNumberRange' }] })

  test('runs an accessor once per row across filtering, refiltering and rendering', () => {
    let calls = 0
    const table = makeTable((item: any) => { calls++; return item.label })
    for (const value of ['k', 'ke', 'keep']) {
      table.getColumn('label').setFilterValue(value)
      table.setGlobalFilter(value)
      expect(table.getFilteredRowModel().rows).toHaveLength(2)
    }
    for (const row of table.getCoreRowModel().rows) row.getValue('label')
    expect(calls).toBe(3)
  })

  test('passes the original row and its index to the accessor', () => {
    const seen: Array<unknown> = []
    const table = makeTable((item: any, index: number) => { seen.push([item, index]); return item.label })
    table.getColumn('other').setFilterValue([0, 100])
    table.getColumn('label').setFilterValue('keep')
    table.getFilteredRowModel()
    expect(seen).toEqual(table.options.data.map((item: any, i: number) => [item, i]))
  })

  test('reads replaced columns and data', () => {
    const table = makeTable()
    table.getColumn('label').setFilterValue('keep')
    expect(table.getFilteredRowModel().rows).toHaveLength(2)
    table.setOptions((old: any) => ({ ...old, data: entries().slice(0, 2), columns: [{ id: 'label', accessorFn: (item: any) => `${item.label} keep`, filterFn: 'includesString' }] }))
    expect(table.getFilteredRowModel().rows).toHaveLength(2)
  })

  test('treats special property names as plain column ids', () => {
    const ids = ['__proto__', 'constructor', 'hasOwnProperty', 'toString']
    const table = constructTable({ data: entries(), columns: ids.map((id) => ({ id, accessorFn: (item: any) => item.label, filterFn: 'includesString' })) })
    expect(table.getCoreRowModel().rows[0].columnFilters.constructor).toBeUndefined()
    table.setColumnFilters(ids.map((id) => ({ id, value: 'keep' })))
    expect(table.getFilteredRowModel().rows).toHaveLength(2)
    const dropped = table.getCoreRowModel().rows[1]
    expect(Object.keys(dropped.columnFilters).sort()).toEqual([...ids].sort())
    for (const id of ids) expect(dropped.columnFilters[id]).toBe(false)
    expect(dropped.columnFiltersMeta.constructor).toBeUndefined()
  })
})

describe('filter flags and meta belong to one row and one filter pass', () => {
  const build = () => constructTable({ data: [{ name: 'a' }, { name: 'b' }, { name: 'ab' }], columns: [{ accessorKey: 'name', filterFn: 'includesString' }] })

  test('does not share writes to flags or meta between rows', () => {
    const table = build()
    for (const value of [undefined, 'a', undefined]) {
      table.getColumn('name').setFilterValue(value)
      table.getFilteredRowModel()
      const [first, second] = table.getCoreRowModel().rows
      first.columnFiltersMeta.name = { rank: 1 }
      first.columnFilters.extra = false
      expect(first.columnFiltersMeta.name).toEqual({ rank: 1 })
      expect(first.columnFilters.extra).toBe(false)
      expect(second.columnFiltersMeta.name).toBeUndefined()
      expect(second.columnFilters.extra).toBeUndefined()
    }
  })

  test('replaces flags instead of mutating the ones from the previous pass', () => {
    const table = build(), row = table.getCoreRowModel().rows[0]
    table.getColumn('name').setFilterValue('a')
    table.getFilteredRowModel()
    const before = row.columnFilters
    expect(before.name).toBe(true)
    table.getColumn('name').setFilterValue('b')
    table.getFilteredRowModel()
    expect(row.columnFilters.name).toBe(false)
    expect(before.name).toBe(true)
  })

  test('records meta added after the filter function returned on the same row', () => {
    const later: Array<() => void> = []
    const deferred = (row: any, columnId: string, value: any, addMeta: any) => {
      later.push(() => addMeta({ late: row.getValue(columnId) }))
      return row.getValue(columnId).includes(value)
    }
    const table = constructTable({ data: [{ name: 'a' }, { name: 'b' }], columns: [{ accessorKey: 'name', filterFn: deferred }], initialState: { columnFilters: [{ id: 'name', value: 'a' }] } })
    table.getFilteredRowModel()
    for (const run of later) run()
    expect(table.getCoreRowModel().rows.map((row: any) => row.columnFiltersMeta.name)).toEqual([{ late: 'a' }, { late: 'b' }])
  })

  test('calls every column filter for every row, in filter order', () => {
    const calls: Array<string> = []
    const spy = (pass: boolean) => (row: any, columnId: string) => { calls.push(`${row.id}:${columnId}`); return pass }
    const table = constructTable({
      data: [{ name: 'a' }, { name: 'b' }],
      columns: [{ id: 'one', accessorKey: 'name', filterFn: spy(false) }, { id: 'two', accessorKey: 'name', filterFn: spy(true) }],
      initialState: { columnFilters: [{ id: 'two', value: 1 }, { id: 'one', value: 1 }] },
    })
    expect(table.getFilteredRowModel().rows).toHaveLength(0)
    expect(calls).toEqual(['0:two', '0:one', '1:two', '1:one'])
  })

  test('stores non-boolean results as returned and drops only on false', () => {
    const table = constructTable({
      data: [{ name: '' }, { name: 'b' }],
      columns: [{ accessorKey: 'name', filterFn: (row: any) => row.getValue('name') }],
      initialState: { columnFilters: [{ id: 'name', value: 1 }] },
    })
    expect(table.getFilteredRowModel().rows).toHaveLength(2)
    expect(table.getCoreRowModel().rows.map((row: any) => row.columnFilters.name)).toEqual(['', 'b'])
  })
})
