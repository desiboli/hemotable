// Reads one column of the data, and notes what it holds.

export const Kind = { number: 1, string: 2, boolean: 4, date: 8, null: 16, undefined: 32, other: 64 } as const
const notNumbers = Kind.string | Kind.other

type Read = (row: number) => unknown

/** Kept for a value that was read and is undefined. */
const VOID = Symbol()

export class ColumnValues {
  readonly #rows: number
  #read: Read | undefined
  /** Has holes, because most rows of a long table are never read. */
  readonly #kept: Array<unknown> = []
  #seen: { kinds: number; numbers: Float64Array | undefined; missing: Uint8Array | undefined } | undefined

  constructor(rows: number, read: Read) {
    this.#rows = rows
    this.#read = read
  }

  /** Reads a row at most once. */
  read(row: number): unknown {
    const kept = this.#kept[row]
    if (kept !== undefined) return kept === VOID ? undefined : kept
    const value = this.#read?.(row)
    if (this.#read) this.#kept[row] = value === undefined ? VOID : value
    return value
  }

  /** The column definitions changed. Rows that were read keep their value, and the others are read like this, or not at all. */
  follow(read: Read | undefined): void {
    // Without a reader, what was noted counts the rows that were not read as undefined. With one, every row was read and kept, so it still holds.
    if (!this.#read) this.#seen = undefined
    this.#read = read
  }

  /** The bits of `Kind` for everything in the column. */
  kinds(): number { return this.#look().kinds }

  /** `null`, `undefined` and false are 0, true is 1, a date is its time. Only for a column that holds nothing else. */
  numbers(): Float64Array {
    const { numbers } = this.#look()
    if (!numbers) throw new Error('This column holds more than numbers. This is a bug in the table library.')
    return numbers
  }

  /** 1 where the value is undefined, or undefined if it never is. */
  missing(): Uint8Array | undefined { return this.#look().missing }

  #look() {
    if (this.#seen) return this.#seen
    const rows = this.#rows, numbers = new Float64Array(rows)
    let kinds = 0, missing: Uint8Array | undefined
    for (let row = 0; row < rows; row++) {
      const value = this.read(row)
      if (typeof value === 'number') { kinds |= Kind.number; numbers[row] = value }
      else if (typeof value === 'string') kinds |= Kind.string
      else if (value === null) kinds |= Kind.null
      else if (value === undefined) { kinds |= Kind.undefined; (missing ??= new Uint8Array(rows))[row] = 1 }
      else if (typeof value === 'boolean') { kinds |= Kind.boolean; numbers[row] = +value }
      else if (value instanceof Date) { kinds |= Kind.date; numbers[row] = value.getTime() }
      else kinds |= Kind.other
    }
    return (this.#seen = { kinds, numbers: kinds & notNumbers ? undefined : numbers, missing })
  }
}
