// Design A: TanStack 9.3.8 with only its sorted row model replaced.
import { combine, orderColumn } from '../blood/engine.ts'
import { createTable as v9 } from './v9.ts'
import type { Kind } from '../blood/engine.ts'
import type { Driver } from '../types.ts'

const bloodSorted = (lib: any) => (table: any) =>
  lib.tableMemo({
    table,
    fnName: 'table.getSortedRowModel',
    memoDeps: () => [table.atoms.sorting?.get(), table.getPreSortedRowModel()],
    fn: () => {
      const pre = table.getPreSortedRowModel()
      const sorting = table.atoms.sorting?.get()
      const { rows } = pre
      const n = rows.length
      if (!n || !sorting?.length) return pre
      const kinds = new Map<unknown, Kind>([
        [lib.sortFns.basic, 'number'], [lib.sortFns.datetime, 'number'], [lib.sortFns.text, 'text'],
        [lib.sortFns.textCaseSensitive, 'textExact'], [lib.sortFns.alphanumeric, 'natural'],
        [lib.sortFns.alphanumericCaseSensitive, 'naturalExact'],
      ])
      const orders = sorting.map(({ id }: any) => {
        const column = table.getColumn(id)
        const kind = kinds.get(column.getSortFn())
        const read = column.accessorFn
        const order = kind && orderColumn(kind, n, (i) => read(rows[i].original, rows[i].index))
        if (!order) throw new Error(`Blood cannot sort ${id}`)
        return order
      })
      const perm = combine(orders, sorting.map((s: any) => s.desc), n)!
      const sorted = new Array(n)
      for (let i = 0; i < n; i++) sorted[i] = rows[perm[i]!]
      return { rows: sorted, flatRows: sorted.slice(), rowsById: pre.rowsById }
    },
  })

export const createTable: Driver = (lib, config) =>
  v9({ ...lib, createSortedRowModel: () => bloodSorted(lib) }, config)
