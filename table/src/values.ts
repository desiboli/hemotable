// Reads one column of the data, and notes what it holds.

export const Kind = { number: 1, string: 2, boolean: 4, date: 8, null: 16, undefined: 32, other: 64 } as const
const notNumbers = Kind.string | Kind.other, countable = Kind.number | Kind.boolean | Kind.date

function kindOf(value: unknown): number {
  if (typeof value === 'string') return Kind.string
  if (typeof value === 'number') return Kind.number
  if (value === null) return Kind.null
  if (value === undefined) return Kind.undefined
  if (typeof value === 'boolean') return Kind.boolean
  return value instanceof Date ? Kind.date : Kind.other
}

type Read = (row: number) => unknown

/** Says that a row's value is only `records[row][key]`. Reading that in place is about twice as fast as calling an accessor. */
export interface Keyed { records: ReadonlyArray<any>; key: PropertyKey }

export class ColumnValues {
  readonly #rows: number
  #read: Read | undefined
  #keyed: Keyed | undefined
  /** The values of the first rows, as long as they are read one after the other. */
  #first: Array<unknown> = []
  /** Values of other single rows. A map, because writing far apart in an array is slow, and a sorted page reads rows from all over. */
  readonly #kept = new Map<number, unknown>()
  /** No row from here on is in `#kept`. */
  #keptTo = 0
  /** 1 for the rows in `#kept`, once something reads the whole column. */
  #isKept: Uint8Array | undefined

  // Reading the whole column fills these. An accessor that throws stops it at `#done`, and the next try goes on from there.
  #done = 0
  #numbers: Float64Array | undefined
  /** The values of the rows before `#done`. Not there while `#numbers` says it all, because a list makes an object of each number. */
  #list: Array<unknown> | undefined
  #missing: Uint8Array | undefined
  #kinds = 0

  constructor(rows: number, read?: Read, keyed?: Keyed) {
    this.#rows = rows
    this.#read = read
    this.#keyed = keyed
  }

  /** True if every row can be read. If not, how many were, so that a change shows. */
  get reach(): number | true { return !!this.#read || this.#done === this.#rows || this.#done + this.#first.length + this.#kept.size }

  /** Reads a row at most once. */
  read(row: number): unknown {
    if (row < this.#done) return (this.#list ?? this.#numbers!)[row]
    const first = this.#first
    if (row < first.length) return first[row]
    const isKept = row < this.#keptTo && this.#kept.has(row)
    if (!isKept && !this.#read) return undefined
    const value = isKept ? this.#kept.get(row) : this.#read!(row)
    // Its accessor may have read rows as well, also this one.
    if (row <= first.length) {
      first[row] = value
      if (isKept) this.#kept.delete(row)
    } else if (!isKept) {
      this.#kept.set(row, value)
      this.#keptTo = Math.max(this.#keptTo, row + 1)
      if (this.#isKept) this.#isKept[row] = 1
    }
    return value
  }
  /** Whether a row was read alone. */
  #has(row: number): boolean { return row < this.#first.length || (row < this.#keptTo && this.#kept.has(row)) }

  /** The same for a loop over every row from the first. What it notes on the way saves the methods below another loop. */
  next(row: number): unknown {
    if (row !== this.#done || !this.#read) return this.read(row)
    const keyed = this.#keyed
    return this.#note(row, this.#has(row) ? this.read(row) : keyed ? keyed.records[row][keyed.key] : this.#read(row))
  }

  /** The first value that is not `null` or `undefined`. */
  first(): unknown {
    for (let row = 0; row < this.#rows; row++) {
      const value = this.next(row)
      if (value != null) return value
    }
    return undefined
  }

  /** Adds the value of the row at `#done`, and returns it. */
  #note(row: number, value: unknown): unknown {
    // To read that row, its accessor may have had the table read the whole column.
    if (row < this.#done) return this.read(row)
    const kind = kindOf(value)
    this.#kinds |= kind
    // A conversion with `+` takes a date much longer.
    if (kind & countable) (this.#numbers ??= new Float64Array(this.#rows))[row] = kind === Kind.date ? (value as Date).getTime() : +(value as number | boolean)
    if (kind === Kind.undefined) (this.#missing ??= new Uint8Array(this.#rows))[row] = 1
    if (this.#list || kind !== Kind.number) (this.#list ??= this.#listed(row))[row] = value
    this.#done = row + 1
    return value
  }

  /** The column definitions changed. Rows that were read keep their value, and the others are read like this, or not at all. */
  follow(read: Read | undefined, keyed?: Keyed): void {
    this.#read = read
    this.#keyed = keyed
  }

  /** The bits of `Kind` for everything in the column. */
  kinds(): number { return this.#whole().#kinds }

  /**
   * The values of the rows before `to`, or undefined if that means calling an accessor. A loop then does so row by row with
   * `next`. A later call may return another list, because text after numbers starts a new one.
   */
  all(to = this.#rows): ArrayLike<unknown> | undefined {
    const end = Math.min(to, this.#rows)
    if (this.#done < end && this.#keyed) this.#readTo(end)
    return this.#done < end ? undefined : this.#list ?? this.#numbers
  }

  /** `null`, `undefined` and false are 0, true is 1, a date is its time. Only for a column that holds nothing else. */
  numbers(): Float64Array {
    const whole = this.#whole()
    if (whole.#kinds & notNumbers) throw new Error('This column holds more than numbers. This is a bug in the table library.')
    return (whole.#numbers ??= new Float64Array(this.#rows))
  }

  /** 1 where the value is undefined, or undefined if it never is. */
  missing(): Uint8Array | undefined { return this.#whole().#missing }

  /** This column once every row was read. */
  #whole(): ColumnValues {
    this.#readTo(this.#rows)
    // Rows that nobody can read now count as undefined, but only until there is a reader again.
    return this.#done < this.#rows ? new ColumnValues(this.#rows, (row) => this.read(row)).#whole() : this
  }

  #readTo(to: number): void {
    // An accessor may take its own column away.
    while (this.#done < to && this.#read) {
      const keyed = this.#keyed, stop = keyed ? this.#nextKept(to) : this.#done
      if (stop === this.#done) this.next(this.#done)
      else if (this.#list) this.#readRest(keyed!, this.#list, stop)
      else this.#readNumbers(keyed!, stop)
    }
    if (this.#done < this.#rows) return
    this.#first = []
    this.#kept.clear()
    this.#isKept = undefined
  }

  /** The first row from `#done` on that is in `#kept`, or `to`. */
  #nextKept(to: number): number {
    if (this.#done < this.#first.length) return this.#done
    if (this.#done >= this.#keptTo) return to
    if (!this.#isKept) {
      this.#isKept = new Uint8Array(this.#rows)
      for (const row of this.#kept.keys()) this.#isKept[row] = 1
    }
    const row = this.#isKept.indexOf(1, this.#done)
    return row < 0 ? to : Math.min(row, to)
  }

  /** Reads on until a value is not a number. Does what `next` does, but a column of numbers takes half the time. */
  #readNumbers({ records, key }: Keyed, to: number): void {
    const numbers = (this.#numbers ??= new Float64Array(this.#rows))
    let row = this.#done, value: unknown
    try {
      while (row < to && typeof (value = records[row][key]) === 'number') numbers[row++] = value
    } finally { this.#haveRead(row, Kind.number) }
    // Reading it again would run a getter twice.
    if (row < to) this.#note(row, value)
  }

  /** The same for a column that holds more than numbers. This one is fast for text. */
  #readRest({ records, key }: Keyed, list: Array<unknown>, to: number): void {
    let row = this.#done
    try {
      for (; row < to; row++) {
        const value = records[row][key]
        if (typeof value === 'string') { list[row] = value; continue }
        this.#haveRead(row, Kind.string)
        this.#note(row, value)
      }
    } finally { this.#haveRead(row, Kind.string) }
  }

  /** Raises `#done`, after rows that all have values of one kind. */
  #haveRead(rows: number, kind: number): void {
    if (rows <= this.#done) return
    this.#kinds |= kind
    this.#done = rows
  }

  /** A new list that starts with the numbers of the rows so far. */
  #listed(rows: number): Array<unknown> {
    const list: Array<unknown> = new Array(this.#rows)
    for (let row = 0; row < rows; row++) list[row] = this.#numbers![row]
    return list
  }
}
