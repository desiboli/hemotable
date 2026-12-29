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
  /** Values of single rows. A map, because writing far apart in an array is slow, and a sorted page reads rows from all over. */
  readonly #kept = new Map<number, unknown>()
  /** No row from here on is in `#kept`. */
  #keptTo = 0

  // Reading the whole column fills these. An accessor that throws stops it at `#done`, and the next try goes on from there.
  #done = 0
  #numbers: Float64Array | undefined
  /** The values of the rows before `#done`. Not there while `#numbers` says it all, because a list makes an object of each number. */
  #list: Array<unknown> | undefined
  #missing: Uint8Array | undefined
  #kinds = 0

  constructor(rows: number, read: Read, keyed?: Keyed) {
    this.#rows = rows
    this.#read = read
    this.#keyed = keyed
  }

  /** Reads a row at most once. */
  read(row: number): unknown {
    if (row < this.#done) return (this.#list ?? this.#numbers!)[row]
    const kept = this.#kept.get(row)
    if (kept !== undefined || !this.#read || this.#kept.has(row)) return kept
    const value = this.#read(row)
    this.#kept.set(row, value)
    this.#keptTo = Math.max(this.#keptTo, row + 1)
    return value
  }

  /** The same for a loop over every row from the first. What it notes on the way saves the methods below another loop. */
  next(row: number): unknown {
    if (row !== this.#done || !this.#read) return this.read(row)
    const keyed = this.#keyed, isKept = row < this.#keptTo && this.#kept.has(row)
    return this.#note(row, isKept ? this.#kept.get(row) : keyed ? keyed.records[row][keyed.key] : this.#read(row))
  }

  /** Adds the value of the row at `#done`, and returns it. */
  #note(row: number, value: unknown): unknown {
    // To read that row, its accessor may have had the table read the whole column.
    if (row < this.#done) return this.read(row)
    const kind = kindOf(value)
    this.#kinds |= kind
    if (kind & countable) (this.#numbers ??= new Float64Array(this.#rows))[row] = +(value as number | boolean | Date)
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
    // Rows that nobody can read now count as undefined, but only until there is a reader again.
    if (this.#done < this.#rows && !this.#read) return new ColumnValues(this.#rows, (row) => this.read(row)).#whole()
    while (this.#done < this.#rows) {
      if (this.#keyed && !this.#list && this.#done >= this.#keptTo) this.#readNumbers(this.#keyed)
      else this.next(this.#done)
    }
    this.#kept.clear()
    return this
  }

  /** Reads on until a value is not a number. Does what `next` does, but a column of numbers takes half the time. */
  #readNumbers({ records, key }: Keyed): void {
    const numbers = (this.#numbers ??= new Float64Array(this.#rows))
    let row = this.#done, value: unknown
    try {
      while (row < numbers.length && typeof (value = records[row][key]) === 'number') numbers[row++] = value
    } finally {
      if (row > this.#done) {
        this.#kinds |= Kind.number
        this.#done = row
      }
    }
    // Reading it again would run a getter twice.
    if (row < numbers.length) this.#note(row, value)
  }

  /** A new list that starts with the numbers of the rows so far. */
  #listed(rows: number): Array<unknown> {
    const list: Array<unknown> = new Array(this.#rows)
    for (let row = 0; row < rows; row++) list[row] = this.#numbers![row]
    return list
  }
}
