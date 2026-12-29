// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
// tests/unit/core/cells/coreCellsFeature.utils.test.ts
import { describe } from 'vitest'
import { constructTable, expect, test } from '../table.ts'

const makeTable = () =>
  constructTable({
    columns: [
      { accessorKey: 'firstName', id: 'firstName' },
      { accessorKey: 'nickname', id: 'nickname' },
    ],
    data: [{ firstName: 'Tanner', nickname: null }],
    renderFallbackValue: 'N/A',
  })
const getCell = (columnId: string) => makeTable().getRowModel().rows[0].getAllCellsByColumnId()[columnId]

describe('cell.getValue', () => {
  test('should read the accessor value for the cell', () => {
    expect(getCell('firstName').getValue()).toBe('Tanner')
  })
})

describe('cell.renderValue', () => {
  test('should return the accessor value when present', () => {
    expect(getCell('firstName').renderValue()).toBe('Tanner')
  })

  test('should fall back to renderFallbackValue for nullish values', () => {
    expect(getCell('nickname').renderValue()).toBe('N/A')
  })
})

describe('cell.getContext', () => {
  test('should expose the table, column, row, and cell with bound value helpers', () => {
    const table = makeTable()
    const row = table.getRowModel().rows[0]
    const cell = row.getAllCellsByColumnId()['firstName']

    const context = cell.getContext()

    expect(context.table).toBe(cell.table)
    expect(context.column).toBe(cell.column)
    expect(context.row).toBe(row)
    expect(context.cell).toBe(cell)
    expect(context.getValue()).toBe('Tanner')
    expect(context.renderValue()).toBe('Tanner')
  })
})
