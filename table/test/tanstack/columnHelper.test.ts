// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.
// tests/unit/helpers/columnHelper.test.ts. It imports our own types, which are part of what it checks.
import { describe, expect, expectTypeOf, test } from 'vitest'
import { constructTable, createColumnHelper } from '../../src/index.ts'

type Person = { firstName: string; lastName: string }

const helper = createColumnHelper<Person>()

describe('createColumnHelper', () => {
  test('accessor should create an accessorKey column def from a key', () => {
    expect(helper.accessor('firstName', { header: 'First Name' })).toEqual({ accessorKey: 'firstName', header: 'First Name' })
  })

  test('accessor should create an accessorFn column def from a function', () => {
    const accessorFn = (row: Person) => row.lastName.toUpperCase()

    expect(helper.accessor(accessorFn, { id: 'lastName' })).toEqual({ accessorFn, id: 'lastName' })
  })

  test('display and group should return the column def unchanged', () => {
    const displayDef = { id: 'actions', header: 'Actions' }
    const groupDef = { id: 'name', header: 'Name', columns: helper.columns([helper.accessor('firstName', {})]) }

    expect(helper.display(displayDef)).toBe(displayDef)
    expect(helper.group(groupDef)).toBe(groupDef)
  })

  test('columns should return the array unchanged', () => {
    const columns = [helper.accessor('firstName', {}), helper.accessor('lastName', { id: 'lastName' })]

    expect(helper.columns(columns)).toBe(columns)
  })

  test('helper-built column defs should resolve values on a real table', () => {
    const columns = helper.columns([
      helper.accessor('firstName', {}),
      helper.accessor((row) => row.lastName.toUpperCase(), { id: 'shouty' }),
      helper.display({ id: 'actions', header: 'Actions' }),
    ])
    const table = constructTable<Person>({ columns, data: [{ firstName: 'Tanner', lastName: 'Linsley' }] })
    const row = table.getRowModel().rows[0]!

    expect(table.getAllLeafColumns().map((column) => column.id)).toEqual(['firstName', 'shouty', 'actions'])
    expect(row.getValue('firstName')).toBe('Tanner')
    expect(row.getValue('shouty')).toBe('LINSLEY')
    expect(row.getValue('actions')).toBeUndefined()
  })

  test('should resolve numeric accessor keys for tuple rows', () => {
    type TupleRow = [string, number]
    const tupleHelper = createColumnHelper<TupleRow>()
    const firstColumn = tupleHelper.accessor(0, {
      cell: (info) => {
        expectTypeOf(info.getValue()).toEqualTypeOf<string>()
        return info.getValue()
      },
    })
    const secondColumn = tupleHelper.accessor(1, {})
    const table = constructTable<TupleRow>({ columns: tupleHelper.columns([firstColumn, secondColumn]), data: [['Alice', 42]] })
    const row = table.getRowModel().rows[0]!

    expect(table.getAllLeafColumns().map((column) => column.id)).toEqual(['0', '1'])
    expect(row.getValue('0')).toBe('Alice')
    expect(row.getValue('1')).toBe(42)
  })

  test('should preserve undefined for optional deep accessor keys', () => {
    type DeepPerson = { user: { salary?: { amount: number } } }
    const deepHelper = createColumnHelper<DeepPerson>()
    const column = deepHelper.accessor('user.salary.amount', {
      cell: (info) => {
        // `salary` is optional, so the resolved deep value can be `undefined`
        expectTypeOf(info.getValue()).toEqualTypeOf<number | undefined>()
        return info.getValue()
      },
    })
    const table = constructTable<DeepPerson>({ columns: deepHelper.columns([column]), data: [{ user: { salary: { amount: 42 } } }] })
    const row = table.getRowModel().rows[0]!

    expect(table.getAllLeafColumns().map((c) => c.id)).toEqual(['user_salary_amount'])
    expect(row.getValue('user_salary_amount')).toBe(42)
  })
})
