// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
// tests/implementation/features/column-filtering/filteringRowState.test.ts
import { describe } from 'vitest'
import { constructTable, expect, library, test } from '../table.ts'

const { constructFilterFn, filterFn_equals } = library

// Rows, flags, meta and filter functions stay live while filters run and after that. User code can read, replace or copy
// any of them.
const column = (id: string, filterFn: any = 'equals', extra = {}) => ({ id, accessorKey: id, filterFn, ...extra })
const makeTable = (data: Array<any>, options?: object) => constructTable({ data, columns: [column('a'), column('b')], ...options })
const flags = (row: any) => ({ ...row.columnFilters })
const meta = (row: any) => ({ ...row.columnFiltersMeta })
const coreRows = (table: any): Array<any> => table.getCoreRowModel().flatRows
const filteredIds = (table: any) => table.getFilteredRowModel().rows.map((row: any) => row.id)
const copyRow = (row: any) => Object.assign(Object.create(Object.getPrototypeOf(row)), row)

describe('constructed filter fn parts', () => {
  test('calls filter and resolveDataValue as methods of the filter fn', () => {
    const fn: any = constructFilterFn({
      resolveDataValue(this: any, value: number) { return value + this.offset },
      filter(this: any, value: number, min: number) { return value >= min + this.bias },
    })
    fn.offset = 10
    fn.bias = 5
    const table = makeTable([{ a: 1 }, { a: 10 }], { columns: [column('a', fn)] })
    table.setColumnFilters([{ id: 'a', value: 10 }])
    expect(filteredIds(table)).toEqual(['1'])
  })

  test('uses a part that is replaced while rows are being filtered', () => {
    const fn: any = constructFilterFn({ filter: () => { fn.filter = () => false; return true } })
    const table = makeTable([{ a: 1 }, { a: 1 }, { a: 1 }], { columns: [column('a', fn)] })
    table.setColumnFilters([{ id: 'a', value: 1 }])
    expect(filteredIds(table)).toEqual(['0'])
  })
})

describe('row values during a filter pass', () => {
  test('uses a part that an accessor replaces when values are cached', () => {
    const original = filterFn_equals.filter
    const accessorFn = (item: any) => { filterFn_equals.filter = () => false; return item.a }
    const table = makeTable([{ a: 1, b: 1 }], { columns: [{ id: 'a', accessorFn, filterFn: 'includesString' }, column('b')] })
    coreRows(table)[0].getValue('b')
    table.setColumnFilters([{ id: 'a', value: '1' }, { id: 'b', value: 1 }])
    try { expect(filteredIds(table)).toEqual([]) } finally { filterFn_equals.filter = original }
  })
})

describe('flags during a filter pass', () => {
  const filterBoth = (data: Array<any>, fnA: (row: any) => boolean, fnB: (row: any) => boolean) => {
    const table = makeTable(data, { columns: [column('a', fnA), column('b', fnB)] })
    table.setColumnFilters([{ id: 'a', value: 1 }, { id: 'b', value: 1 }])
    return table
  }

  test('shows only the flags of filters that already ran', () => {
    const seen: Array<Array<string>> = []
    const record = (row: any) => { seen.push(Object.keys(row.columnFilters)); return true }
    filterBoth([{ a: 1 }, { a: 2 }], record, record).getFilteredRowModel()
    expect(seen).toEqual([[], ['a'], [], ['a']])
  })

  test('honors a flag that a later filter changes', () => {
    const table = filterBoth([{ a: 1 }, { a: 2 }], () => true, (row) => {
      if (row.id === '0') row.columnFilters.a = false
      return true
    })
    expect(filteredIds(table)).toEqual(['1'])
    expect(flags(coreRows(table)[0])).toEqual({ a: false, b: true })
  })

  test('honors a flag changed on a row that was already filtered', () => {
    const table = makeTable([{ a: 1 }, { a: 2 }], {
      columns: [column('a', (row: any) => {
        if (row.id === '1') coreRows(table)[0].columnFilters.a = true
        return row.id === '1'
      })],
    })
    table.setColumnFilters([{ id: 'a', value: 1 }])
    expect(filteredIds(table)).toEqual(['0', '1'])
  })

  test('ignores the result of a filter that replaces the dictionary', () => {
    const replacement: Record<string, boolean> = { a: true }
    const table = filterBoth([{ a: 1 }, { a: 1 }], (row) => {
      if (row.id === '0') row.columnFilters = replacement
      return false
    }, () => true)
    expect(filteredIds(table)).toEqual(['0'])
    expect(coreRows(table)[0].columnFilters).toBe(replacement)
    expect(replacement).toEqual({ a: true, b: true })
    expect(flags(coreRows(table)[1])).toEqual({ a: false, b: true })
  })

  test.each([
    ['wraps', (row: any) => { row.columnFilters = new Proxy(row.columnFilters, {}) }],
    ['swaps and restores', (row: any) => {
      const original = row.columnFilters
      row.columnFilters = {}
      row.columnFilters = original
    }],
  ])('keeps the result of a filter that %s the dictionary', (_name, change) => {
    const table = filterBoth([{ a: 1 }], (row) => { change(row); return false }, () => true)
    expect(filteredIds(table)).toEqual([])
    expect(flags(coreRows(table)[0])).toEqual({ a: false, b: true })
  })

  test('hides the previous flags from an accessor that reads its own row', () => {
    const accessorFn = (item: any, index: number) => (coreRows(table)[index].columnFilters.a === undefined ? item.a : 'stale')
    const table = makeTable([{ a: 'keep' }], { columns: [{ id: 'a', accessorFn, filterFn: 'includesString' }] })
    table.setColumnFilters([{ id: 'a', value: 'keep' }])
    expect(filteredIds(table)).toEqual(['0'])
  })

  test('reads flags and meta through a deep proxy without sharing them', () => {
    // As Vue's `ref(row)` and the Alpine adapter do, which wrap every nested object.
    const deepProxy = (value: any): any =>
      typeof value === 'object' && value !== null ? new Proxy(value, { get: (target, key, receiver) => deepProxy(Reflect.get(target, key, receiver)) }) : value
    const withMeta = (_row: any, _id: string, _value: any, addMeta: any) => { addMeta({ rank: 7 }); return true }
    const [row, other] = [1, 2].map(() => {
      const table = makeTable([{ a: 1 }], { columns: [column('a', withMeta)] })
      table.setColumnFilters([{ id: 'a', value: 1 }])
      table.getFilteredRowModel()
      return coreRows(table)[0]
    })
    const proxied = deepProxy(row)
    expect(proxied.columnFiltersMeta.a.rank).toBe(7)
    expect(proxied.columnFilters.a).toBe(true)
    proxied.columnFilters.b = false
    expect(flags(row)).toEqual({ a: true, b: false })
    expect(flags(other)).toEqual({ a: true })
    expect(meta(other)).toEqual({ a: { rank: 7 } })
  })

  test('shows the previous flags on rows the pass has not reached', () => {
    const seen: Array<unknown> = []
    const table = makeTable([{ a: 1 }, { a: 1 }], {
      columns: [column('a', (row: any, _id: string, value: number) => {
        if (row.id === '0') seen.push(flags(coreRows(table)[1]))
        return value === 1
      })],
    })
    for (const value of [1, 2]) {
      table.setColumnFilters([{ id: 'a', value }])
      table.getFilteredRowModel()
    }
    expect(seen).toEqual([{}, { a: true }])
  })

  test('leaves later rows untouched when a filter throws', () => {
    const table = makeTable([{ a: 1 }, { a: 1 }, { a: 1 }], {
      columns: [column('a', (row: any, _id: string, value: number) => {
        if (value === 2 && row.id === '1') throw new Error('filter failed')
        return value === 1
      })],
    })
    table.setColumnFilters([{ id: 'a', value: 1 }])
    table.getFilteredRowModel()
    table.setColumnFilters([{ id: 'a', value: 2 }])
    expect(() => table.getFilteredRowModel()).toThrow('filter failed')
    expect(coreRows(table).map(flags)).toEqual([{ a: false }, {}, { a: true }])
  })

  test('reads and writes the outer row from a filter pass on another table', () => {
    let outerRow: any
    const seen: Array<unknown> = []
    const inner = makeTable([{ a: 1 }], {
      columns: [column('a', () => {
        seen.push(flags(outerRow))
        outerRow.columnFilters.a = false
        return true
      })],
    })
    inner.setColumnFilters([{ id: 'a', value: 1 }])
    const outer = filterBoth([{ a: 1 }], () => true, (row) => {
      outerRow = row
      return inner.getFilteredRowModel().rows.length > 0
    })
    expect(filteredIds(outer)).toEqual([])
    expect(seen).toEqual([{ a: true }])
    expect(flags(coreRows(outer)[0])).toEqual({ a: false, b: true })
  })
})

describe('filter meta', () => {
  const withMeta = (fn: (row: any, addMeta: any) => void) => {
    const table = makeTable([{ a: 1 }], { columns: [column('a', (row: any, _id: string, _value: any, addMeta: any) => { fn(row, addMeta); return true })] })
    table.setColumnFilters([{ id: 'a', value: 1 }])
    return table
  }

  test('adds meta to a dictionary assigned during the pass', () => {
    const mine = {}
    const table = withMeta((row, addMeta) => { row.columnFiltersMeta = mine; addMeta({ rank: 5 }) })
    table.getFilteredRowModel()
    expect(coreRows(table)[0].columnFiltersMeta).toBe(mine)
    expect(mine).toEqual({ a: { rank: 5 } })
  })

  test('creates a dictionary when a filter cleared the meta first', () => {
    const table = withMeta((row, addMeta) => { row.columnFiltersMeta = null; addMeta({ rank: 5 }) })
    table.getFilteredRowModel()
    expect(meta(coreRows(table)[0])).toEqual({ a: { rank: 5 } })
  })

  test('writes meta added after a refilter to the current pass', () => {
    const saved: Array<any> = []
    const table = withMeta((_row, addMeta) => saved.push(addMeta))
    table.getFilteredRowModel()
    const before = coreRows(table)[0].columnFiltersMeta
    table.setColumnFilters([{ id: 'a', value: 2 }])
    table.getFilteredRowModel()
    saved[0]({ rank: 1 })
    expect(meta(coreRows(table)[0])).toEqual({ a: { rank: 1 } })
    expect({ ...before }).toEqual({})
  })

  test('keeps assigned empty values', () => {
    const table = withMeta(() => {})
    table.getFilteredRowModel()
    const row = coreRows(table)[0]
    row.columnFilters = undefined
    row.columnFiltersMeta = null
    expect(row.columnFilters).toBeUndefined()
    expect(row.columnFiltersMeta).toBeNull()
  })
})

describe('copied and replaced rows', () => {
  const metaFn = (row: any, id: string, value: any, addMeta: any) => { addMeta({ value }); return row.getValue(id) === value }
  const columns = [column('a', metaFn), column('b')]

  test('keeps flags and meta on a copy of a row', () => {
    const table = makeTable([{ a: 1 }, { a: 2 }], { columns })
    table.setColumnFilters([{ id: 'a', value: 1 }])
    table.getFilteredRowModel()
    const copies = table.getCoreRowModel().rows.map(copyRow)
    expect(copies.map(flags)).toEqual([{ a: true }, { a: false }])
    table.setColumnFilters([{ id: 'a', value: 2 }])
    table.getFilteredRowModel()
    expect(copies.map(flags)).toEqual([{ a: true }, { a: false }])
    expect(copies.map(meta)).toEqual([{ a: { value: 1 } }, { a: { value: 1 } }])
  })

  test('keeps flags and meta on rows whose data was replaced', () => {
    const table = makeTable([{ a: 1 }], { columns })
    table.setColumnFilters([{ id: 'a', value: 1 }])
    table.getFilteredRowModel()
    const old = coreRows(table)[0]
    table.setOptions((prev: any) => ({ ...prev, data: [{ a: 2 }] }))
    expect(filteredIds(table)).toEqual([])
    expect(coreRows(table)[0]).not.toBe(old)
    expect(flags(old)).toEqual({ a: true })
    expect(meta(old)).toEqual({ a: { value: 1 } })
  })

  test('serializes a kept row without rows the filter dropped', () => {
    const table = makeTable([{ a: 1 }, { a: 2, b: 'dropped-marker' }])
    table.setColumnFilters([{ id: 'a', value: 1 }])
    expect(JSON.stringify(table.getFilteredRowModel().rows[0])).not.toContain('dropped-marker')
  })
})

describe('filter values and ids', () => {
  test('keeps a column named __global__ apart from the global filter', () => {
    const table = makeTable([{ a: 'x' }, { a: 'y' }], {
      columns: [{ id: '__global__', accessorKey: 'a', filterFn: () => true, enableGlobalFilter: false }, column('b', 'equals', { enableGlobalFilter: true })],
      getColumnCanGlobalFilter: () => true,
      globalFilterFn: () => false,
    })
    table.setColumnFilters([{ id: '__global__', value: 1 }])
    table.setGlobalFilter('zzz')
    // Both filters share one flag, and a failed global search leaves a flag that is already true.
    expect(filteredIds(table)).toEqual(['0', '1'])
    expect(coreRows(table).map(flags)).toEqual([{ __global__: true }, { __global__: true }])
  })

  test('writes flags for a global filter without column filtering', () => {
    const table = makeTable([{ a: 'x' }, { a: 'y' }], { columns: [column('a')], globalFilterFn: 'includesString', getColumnCanGlobalFilter: () => true })
    table.setGlobalFilter('x')
    expect(filteredIds(table)).toEqual(['0'])
    expect(coreRows(table).map(flags)).toEqual([{ __global__: true }, { __global__: false }])
  })
})
