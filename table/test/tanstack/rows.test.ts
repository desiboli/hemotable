// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
// tests/unit/core/rows/coreRowsFeature.utils.test.ts
import { describe } from 'vitest'
import { constructTable, expect, test, vi } from '../table.ts'
import { makeColumns, makePeople } from './people.ts'

const makeTable = (rowCount: number, options?: object) => {
  const data = makePeople(rowCount)
  return constructTable({ data, columns: makeColumns(data), ...options })
}
const firstRow = (options?: object) => makeTable(1, options).getRowModel().rows[0]

describe('row.getAllCells', () => {
  test('should build one cell per leaf column in leaf column order', () => {
    const table = makeTable(1)
    const row = table.getRowModel().rows[0]

    const cells = row.getAllCells()

    expect(cells.map((cell: any) => cell.column.id)).toEqual(table.getAllLeafColumns().map((column: any) => column.id))
    expect(cells.every((cell: any) => cell.row === row)).toBe(true)
  })

  test('should reuse cell instances across calls', () => {
    const row = firstRow()

    const firstCells = row.getAllCells()
    const secondCells = row.getAllCells()

    expect(firstCells).toHaveLength(7)
    for (let i = 0; i < firstCells.length; i++) expect(secondCells[i]).toBe(firstCells[i])
  })
})

describe('row.getValue', () => {
  test('should read and cache the accessor value', () => {
    const row = firstRow()

    const value = row.getValue('firstName')

    expect(typeof value).toBe('string')
    expect(row.getValue('firstName')).toBe(value)
  })

  test('should return undefined for unknown columns', () => {
    expect(firstRow().getValue('not-a-column')).toBeUndefined()
  })
})

describe('row.getUniqueValues', () => {
  test('should wrap the accessor value in an array by default', () => {
    const row = firstRow()

    expect(row.getUniqueValues('firstName')).toEqual([row.getValue('firstName')])
  })

  test('should prefer getUniqueValues and cache the result per row', () => {
    const getUniqueValues = vi.fn(() => ['x', 'y'])
    const row = firstRow({ columns: [{ accessorKey: 'firstName', id: 'firstName', getUniqueValues }] })

    expect(row.getUniqueValues('firstName')).toEqual(['x', 'y'])
    expect(row.getUniqueValues('firstName')).toEqual(['x', 'y'])
    expect(getUniqueValues).toHaveBeenCalledTimes(1)
  })

  test('should return undefined for unknown columns', () => {
    expect(firstRow().getUniqueValues('not-a-column')).toBeUndefined()
  })
})

describe('row.renderValue', () => {
  test('should return the accessor value when present', () => {
    const row = firstRow()

    expect(row.renderValue('firstName')).toBe(row.getValue('firstName'))
  })

  test('should fall back to renderFallbackValue for nullish values', () => {
    const row = firstRow({ columns: [{ id: 'nothing', accessorFn: () => null }], renderFallbackValue: 'N/A' })

    expect(row.renderValue('nothing')).toBe('N/A')
  })
})

describe('row.getAllCellsByColumnId', () => {
  test('should key this row cells by column id', () => {
    const table = makeTable(1)
    const row = table.getRowModel().rows[0]

    const cellsById = row.getAllCellsByColumnId()

    expect(Object.keys(cellsById)).toEqual(table.getAllLeafColumns().map((column: any) => column.id))
    expect(cellsById['firstName'].column.id).toBe('firstName')
    expect(cellsById['firstName'].row).toBe(row)
  })
})

describe('table.getRowId', () => {
  test('should default to the row index for root rows', () => {
    expect(makeTable(2).getRowId(makePeople(1)[0], 1)).toBe('1')
  })

  test('should join parent ids with a dot for child rows', () => {
    const table = makeTable(3)

    expect(table.getRowId(makePeople(1)[0], 2, table.getRow('1'))).toBe('1.2')
  })

  test('should prefer options.getRowId', () => {
    const table = makeTable(2, { getRowId: (originalRow: any) => originalRow.id })

    expect(Object.keys(table.getCoreRowModel().rowsById)).toEqual(makePeople(2).map((person) => person.id))
  })
})

describe('row relationships', () => {
  test('row_getParentRow should return undefined for a root row', () => {
    expect(makeTable(1).getRow('0').getParentRow()).toBeUndefined()
  })

  test('row_getParentRows should return nothing for a root row', () => {
    expect(makeTable(2).getRow('1').getParentRows()).toEqual([])
  })

  test('row_getLeafRows should return nothing for a row without sub-rows', () => {
    expect(makeTable(1).getRow('0').getLeafRows()).toEqual([])
  })
})

describe('table.getRow', () => {
  test('should find rows by id', () => {
    const table = makeTable(3)

    expect(table.getRow('1').id).toBe('1')
    expect(table.getRow('2', true).id).toBe('2')
  })

  test('should throw for unknown row ids', () => {
    expect(() => makeTable(1).getRow('not-a-row')).toThrow()
  })
})
