// Decides which rows a table shows and in what order, and what has to be done again after a change.
import { DataRows, rowModel } from './rows.ts'
import type { PaginationState, Row, RowModel, Table } from './types.ts'

/** Rows go through these in this order. */
export type Stage = 'core' | 'filtered' | 'sorted'

export class Pipeline<TData> {
  readonly #table: Table<TData>
  #data: DataRows<TData> | undefined
  #page: { cut: PaginationState; model: RowModel<TData> } | undefined

  constructor(table: Table<TData>) { this.#table = table }

  get #rows(): DataRows<TData> { return (this.#data ??= new DataRows(this.#table)) }

  // Until there is sorting and filtering, every stage shows all rows in the order of the data.

  count(_stage: Stage): number { return this.#rows.count }

  /** The rows at places `from` to `to`, cut to the places that exist. Only these are created. */
  rows(stage: Stage, from = 0, to = Infinity): Array<Row<TData>> {
    const source = this.#rows, end = Math.min(Math.trunc(to), this.count(stage)), rows: Array<Row<TData>> = []
    for (let place = Math.max(0, Math.trunc(from)); place < end; place++) rows.push(source.row(place))
    return rows
  }

  model(_stage: Stage): RowModel<TData> { return this.#rows.model }

  /** The rows on one page of the last stage. */
  page(cut: PaginationState): RowModel<TData> {
    if (!this.count('sorted')) return this.model('sorted')
    if (this.#page?.cut === cut) return this.#page.model
    const { pageIndex, pageSize } = cut, from = pageIndex ? pageIndex * pageSize : 0, source = this.#rows
    const model = rowModel(this.rows('sorted', from, from + pageSize), () => source.model)
    this.#page = { cut, model }
    return model
  }

  /** Where a row is in the last stage, or -1. */
  place(row: Row<TData>): number { return this.#rows.has(row) ? row.index : -1 }

  changed(what: 'data' | 'columns' | 'sorting' | 'filters'): void {
    // As in TanStack, new column definitions change no rows. Values that were not read yet follow them by themselves.
    if (what === 'columns') return
    this.#page = undefined
    if (what === 'data') this.#data = undefined
  }
}
