// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
// tests/implementation/features/row-pagination/createPaginatedRowModel.test.ts
import { describe } from 'vitest'
import { constructTable, expect, test } from '../table.ts'

const makeFlatData = (count: number) => Array.from({ length: count }, (_, i) => ({ firstName: `person-${i}` }))
const createTable = ({ data = makeFlatData(5), pageIndex = 0, pageSize = 2, ...options }: any = {}) =>
  constructTable({
    data,
    columns: [{ accessorKey: 'firstName', id: 'firstName' }],
    ...options,
    initialState: { pagination: { pageIndex, pageSize } },
  })
const pageIds = (table: any) => table.getPaginatedRowModel().rows.map((row: any) => row.id)

describe('getPaginatedRowModel', () => {
  describe('slice math', () => {
    test('should return the first page for pageIndex 0', () => {
      expect(pageIds(createTable({ pageSize: 2, pageIndex: 0 }))).toEqual(['0', '1'])
    })

    test('should return a last partial page', () => {
      expect(pageIds(createTable({ pageSize: 2, pageIndex: 2 }))).toEqual(['4'])
    })

    test('should return full pages at an exact page boundary (rows % pageSize === 0)', () => {
      expect(pageIds(createTable({ data: makeFlatData(4), pageSize: 2, pageIndex: 1 }))).toEqual(['2', '3'])
    })

    test('should return no rows for an out-of-range pageIndex', () => {
      expect(createTable({ pageSize: 2, pageIndex: 5 }).getPaginatedRowModel().rows).toEqual([])
    })

    test('should return all rows when pageSize is larger than the dataset', () => {
      expect(pageIds(createTable({ pageSize: 10, pageIndex: 0 }))).toEqual(['0', '1', '2', '3', '4'])
    })

    test('should return all rows when pageSize is Infinity', () => {
      expect(pageIds(createTable({ pageSize: Infinity, pageIndex: 0 }))).toEqual(['0', '1', '2', '3', '4'])
    })
  })

  describe('empty pre-paginated model', () => {
    test('should return the pre-model identity when there is no data', () => {
      const table = createTable({ data: [] })

      expect(table.getPaginatedRowModel()).toBe(table.getPrePaginatedRowModel())
      expect(table.getPaginatedRowModel().rows).toEqual([])
    })
  })

  describe('rowsById passthrough', () => {
    test('should pass through the whole pre-model rowsById map, not just the page', () => {
      const table = createTable({ pageSize: 2 })

      const preModel = table.getPrePaginatedRowModel()
      const paginatedModel = table.getPaginatedRowModel()

      expect(paginatedModel.rowsById).toBe(preModel.rowsById)
      expect(paginatedModel.rowsById['2']).toBeDefined()
    })
  })

  describe('manualPagination', () => {
    test('should return the pre-model identity when manualPagination is true', () => {
      const table = createTable({ pageSize: 2, pageIndex: 1, manualPagination: true })

      expect(table.getPaginatedRowModel()).toBe(table.getPrePaginatedRowModel())
      expect(pageIds(table)).toEqual(['0', '1', '2', '3', '4'])
    })
  })
})
