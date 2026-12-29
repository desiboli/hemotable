// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
// tests/unit/core/columns/coreColumnsFeature.utils.test.ts
import { describe } from 'vitest'
import { constructTable, expect, test } from '../table.ts'

const columns = [
  {
    id: 'group',
    header: 'Group',
    columns: [
      { accessorKey: 'a', id: 'a' },
      { accessorKey: 'b', id: 'b' },
    ],
  },
  { accessorKey: 'c', id: 'c' },
]
const data = [{ a: 'a1', b: 'b1', c: 'c1' }]
const makeTable = (options?: object) => constructTable({ columns, data, ...options })
const idsOf = (list: Array<{ id: string }>) => list.map((column) => column.id)

describe('table.getAllColumns', () => {
  test('should build the nested column tree from column defs', () => {
    const allColumns = makeTable().getAllColumns()

    expect(idsOf(allColumns)).toEqual(['group', 'c'])
    expect(idsOf(allColumns[0].columns)).toEqual(['a', 'b'])
    expect(allColumns[0].columns[0].parent?.id).toBe('group')
    expect(allColumns[0].columns[0].depth).toBe(1)
  })

  test('should preserve ordering, parents, depths, and leaf children across three levels', () => {
    const deepColumns = [
      {
        id: 'outer',
        columns: [
          {
            id: 'inner',
            columns: [
              { accessorKey: 'a', id: 'a' },
              { accessorKey: 'b', id: 'b' },
            ],
          },
          { accessorKey: 'c', id: 'c' },
        ],
      },
    ]

    const [outer] = makeTable({ columns: deepColumns }).getAllColumns()
    const [inner, c] = outer.columns
    const [a, b] = inner.columns

    expect(idsOf(outer.columns)).toEqual(['inner', 'c'])
    expect(idsOf(inner.columns)).toEqual(['a', 'b'])
    expect([outer.depth, inner.depth, a.depth, b.depth, c.depth]).toEqual([0, 1, 2, 2, 1])
    expect(inner.parent).toBe(outer)
    expect(c.parent).toBe(outer)
    expect(a.parent).toBe(inner)
    expect(b.parent).toBe(inner)
    expect(a.columns).toEqual([])
    expect(b.columns).toEqual([])
    expect(c.columns).toEqual([])
  })
})

describe('column.getFlatColumns', () => {
  test('should flatten a group column with itself first', () => {
    expect(idsOf(makeTable().getColumn('group').getFlatColumns())).toEqual(['group', 'a', 'b'])
  })

  test('should return only itself for a leaf column', () => {
    expect(idsOf(makeTable().getColumn('c').getFlatColumns())).toEqual(['c'])
  })
})

describe('column.getLeafColumns', () => {
  test('should return the descendants of a group column', () => {
    expect(idsOf(makeTable().getColumn('group').getLeafColumns())).toEqual(['a', 'b'])
  })

  test('should return only itself for a leaf column', () => {
    expect(idsOf(makeTable().getColumn('c').getLeafColumns())).toEqual(['c'])
  })
})

describe('table.getAllFlatColumns / table.getAllFlatColumnsById', () => {
  test('should include group and leaf columns', () => {
    const table = makeTable()

    expect(idsOf(table.getAllFlatColumns())).toEqual(['group', 'a', 'b', 'c'])

    const byId = table.getAllFlatColumnsById()
    expect(Object.keys(byId)).toEqual(['group', 'a', 'b', 'c'])
    expect(byId['a'].id).toBe('a')
  })
})

describe('table.getAllLeafColumns / table.getAllLeafColumnsById', () => {
  test('should exclude group columns', () => {
    const table = makeTable()

    expect(idsOf(table.getAllLeafColumns())).toEqual(['a', 'b', 'c'])

    const byId = table.getAllLeafColumnsById()
    expect(Object.keys(byId)).toEqual(['a', 'b', 'c'])
    expect(byId['group']).toBeUndefined()
  })
})

describe('leaf column order across optional features', () => {
  test('should keep definition order without the ordering or grouping features', () => {
    expect(idsOf(makeTable().getAllLeafColumns())).toEqual(['a', 'b', 'c'])
    expect(idsOf(makeTable().getColumn('group').getLeafColumns())).toEqual(['a', 'b'])
  })
})

describe('table.getColumn', () => {
  test('should find group and leaf columns by id', () => {
    const table = makeTable()

    expect(table.getColumn('group')?.id).toBe('group')
    expect(table.getColumn('b')?.id).toBe('b')
  })

  test('should return undefined for unknown column ids', () => {
    expect(makeTable().getColumn('missing')).toBeUndefined()
  })
})

describe('table.getDefaultColumnDef', () => {
  test('should render accessor keys as the default header', () => {
    const { header } = makeTable().getDefaultColumnDef()

    expect(header({ header: { column: { columnDef: { accessorKey: 'a' } } } })).toBe('a')
    expect(header({ header: { column: { columnDef: { accessorFn: () => 1, id: 'fn-col' } } } })).toBe('fn-col')
    expect(header({ header: { column: { columnDef: {} } } })).toBeNull()
  })

  test('should stringify values in the default cell renderer', () => {
    const { cell } = makeTable().getDefaultColumnDef()

    expect(cell({ renderValue: () => 42 })).toBe('42')
    expect(cell({ renderValue: () => null })).toBeNull()
  })

  test('should let options.defaultColumn win', () => {
    expect(makeTable({ defaultColumn: { header: 'custom header' } }).getDefaultColumnDef().header).toBe('custom header')
  })
})
