// Design B: a prototype table that only builds row objects for the page being drawn.
// It covers sorting, one text filter per column and pages. Nothing else.
import { combine, find, lower, orderColumn, textIn } from '../blood/engine.ts'
import type { Kind, Order, Text } from '../blood/engine.ts'
import type { Driver } from '../types.ts'

const kinds: Record<string, Kind> = { basic: 'number', datetime: 'number', text: 'text', textCaseSensitive: 'textExact', alphanumeric: 'natural', alphanumericCaseSensitive: 'naturalExact' }
const texts = new FinalizationRegistry<Text>((text) => text.free())

class Row {
  subRows: Array<never> = []
  table: BloodTable; index: number; id: string; original: any
  constructor(table: BloodTable, index: number) {
    this.table = table; this.index = index; this.id = String(index); this.original = table.data[index]
  }
  getValue(id: string) { return this.original[this.table.columns.get(id).accessorKey] }
  getAllCells() { return [...this.table.columns.values()].map((column) => ({ column, row: this, getValue: () => this.getValue(column.id) })) }
}

class BloodTable {
  data: Array<any>; columns: Map<string, any>; state: any
  orders = new Map<string, Order>(); texts = new Map<string, Text>()
  order: { key: string; perm: Uint32Array | null } = { key: '', perm: null }
  model: { rows: Array<Row> } | undefined; count = 0
  constructor({ data, columns, state = {} }: any) {
    this.data = data; this.state = { sorting: [], columnFilters: [], ...state }
    this.columns = new Map(columns.map((c: any) => [c.id, c]))
  }
  setSorting(sorting: any) { this.state.sorting = sorting; this.model = undefined }
  setColumnFilters(filters: any) { this.state.columnFilters = filters; this.model = undefined }
  private sorted() {
    const { sorting } = this.state, n = this.data.length, key = JSON.stringify(sorting)
    if (this.order.key === key) return this.order.perm
    const orders = sorting.map(({ id }: any) => {
      let order = this.orders.get(id)
      if (!order) {
        const { accessorKey, sortFn } = this.columns.get(id), { data } = this
        order = orderColumn(kinds[sortFn]!, n, (i) => data[i][accessorKey]) ?? undefined
        if (!order) throw new Error(`Blood cannot sort ${id}`)
        this.orders.set(id, order)
      }
      return order
    })
    const perm = orders.length ? combine(orders, sorting.map((s: any) => s.desc), n) : null
    this.order = { key, perm }
    return perm
  }
  private filtered(perm: Uint32Array | null) {
    let shown = perm
    const n = this.data.length
    for (const { id, value } of this.state.columnFilters) {
      const { accessorKey, filterFn } = this.columns.get(id), { data } = this
      if (filterFn !== 'includesString') throw new Error(`Blood cannot filter ${id}`)
      let text = this.texts.get(id)
      if (!text) {
        text = textIn(n, (i) => data[i][accessorKey]) ?? undefined
        if (!text) throw new Error(`Blood cannot filter ${id}`)
        lower(text); this.texts.set(id, text); texts.register(this, text)
      }
      const hits = find(text, value.toLowerCase())
      if (!shown) { shown = hits; continue }
      const keep = new Uint8Array(n)
      for (let i = 0; i < hits.length; i++) keep[hits[i]!] = 1
      const next = new Uint32Array(hits.length)
      let m = 0
      for (let i = 0; i < shown.length; i++) { const row = shown[i]!; if (keep[row]) next[m++] = row }
      shown = next.subarray(0, m)
    }
    return shown
  }
  getRowCount() { this.getRowModel(); return this.count }
  getRowModel() {
    if (this.model) return this.model
    const shown = this.filtered(this.sorted())
    this.count = shown ? shown.length : this.data.length
    const { pageIndex, pageSize } = this.state.pagination
    const from = pageIndex * pageSize, to = Math.min(this.count, from + pageSize)
    const rows: Array<Row> = []
    for (let i = from; i < to; i++) rows.push(new Row(this, shown ? shown[i]! : i))
    return (this.model = { rows })
  }
}
export const createTable: Driver = (_lib, config) => new BloodTable(config)
