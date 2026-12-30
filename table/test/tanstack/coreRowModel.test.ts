// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
// tests/implementation/core/row-models/createCoreRowModel.test.ts
import { describe } from 'vitest'
import { constructTable, expect, test } from '../table.ts'
import { makeColumns, makePeople } from './people.ts'

const makeTable = (data: Array<any>, options?: object) => constructTable({ data, columns: makeColumns(data), ...options })

describe('rowsById', () => {
  test('should reference the same row objects as flatRows', () => {
    const { rowsById, flatRows } = makeTable(makePeople(4)).getCoreRowModel()

    expect(flatRows).toHaveLength(4)
    for (const row of flatRows) expect(rowsById[row.id]).toBe(row)
  })
})

describe('custom getRowId', () => {
  test('should keep both rows in flatRows but last-write-wins in rowsById for duplicate ids', () => {
    const table = makeTable(makePeople(3), { getRowId: (_originalRow: any, index: number) => (index < 2 ? 'dupe' : String(index)) })

    const { flatRows, rowsById } = table.getCoreRowModel()

    expect(flatRows.length).toBe(3)
    expect(Object.keys(rowsById).sort()).toEqual(['2', 'dupe'])
    expect(rowsById['dupe']).toBe(flatRows[1])
    expect(rowsById['dupe']).not.toBe(flatRows[0])
  })
})

describe('getSubRows edge cases', () => {
  test('should stay flat when nested raw data is used without getSubRows', () => {
    const model = makeTable(makePeople(2).map((person) => ({ ...person, subRows: makePeople(2) }))).getCoreRowModel()

    expect(model.flatRows.length).toBe(2)
    for (const row of model.rows) {
      expect(row.subRows).toEqual([])
      expect(row.originalSubRows).toBeUndefined()
    }
  })
})

describe('empty data', () => {
  test('should return empty rows, flatRows, and rowsById', () => {
    const model = makeTable([]).getCoreRowModel()

    expect(model.rows).toEqual([])
    expect(model.flatRows).toEqual([])
    expect(model.rowsById).toEqual({})
  })
})

describe('memoization', () => {
  test('should return the same model object across repeated calls', () => {
    const table = makeTable(makePeople(3))

    const first = table.getCoreRowModel()

    expect(table.getCoreRowModel()).toBe(first)
    expect(table.getCoreRowModel().rows[0]).toBe(first.rows[0])
  })

  test('should build a new model when the data array identity changes', () => {
    const data = makePeople(3)
    const table = makeTable(data)
    const first = table.getCoreRowModel()

    table.setOptions((old: any) => ({ ...old, data: [...data] }))
    const second = table.getCoreRowModel()

    expect(second).not.toBe(first)
    expect(second.rows[0]).not.toBe(first.rows[0])
    expect(second.rows.length).toBe(first.rows.length)
  })

  test('should preserve the cached model when setOptions keeps the same data reference', () => {
    const table = makeTable(makePeople(3))
    const first = table.getCoreRowModel()

    table.setOptions((old: any) => ({ ...old, renderFallbackValue: 'N/A' }))

    expect(table.getCoreRowModel()).toBe(first)
  })
})
