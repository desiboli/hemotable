// One table inside the engine: copies columns in, and row numbers out.
import { type EngineExports, LostTable, engine, running, stop } from './instance.ts'

export interface SortKey { slot: number; desc: boolean; missingFirst: boolean }
type Call = Exclude<keyof EngineExports, 'memory' | 'blood_alloc' | 'blood_free' | 'ht_open' | 'ht_table_new'>
type Column = Uint8Array | Uint32Array | Float64Array
/** What a call returns instead of running if it was given text that is not ASCII. */
const NOT_ASCII = -1

const encoder = new TextEncoder()
const none = new Uint8Array(0)
/** Text goes over in parts of this many rows, or fewer if together they would have more than `LONG` UTF-16 units. */
const BATCH = 4096
/** Far below the longest string that a browser allows, because lower-casing can make a text longer. */
const LONG = 2 ** 20

function alloc(x: EngineExports, bytes: number): number {
  // A larger number would wrap around to a small one.
  const at = bytes < 2 ** 32 ? x.blood_alloc(bytes, 16) >>> 0 : 0
  if (!at) throw new Error(`The table engine is out of memory: it needs ${bytes} more bytes.`)
  return at
}

/** The engine only refuses what this package should never ask, so that is a bug here. */
function checked(call: string, result: number): number {
  if (result < 0) throw new Error(`${call} failed with ${result}. This is a bug in the table library.`)
  return result
}

/**
 * What each call sees: a new mark counts from the next `filter`. After new ranks or a `filter`, call `sort` before
 * reading 'sorted'.
 */
export class EngineTable {
  readonly #rows: number
  readonly #table: number

  constructor(rows: number) {
    const { x, handle, tables } = engine()
    this.#rows = rows
    this.#table = checked('ht_table_new', x.ht_table_new(handle, rows))
    tables.add(this)
  }

  /** Its engine is gone, or it was dropped: make a new one. */
  get lost(): boolean { return !running?.tables.has(this) }

  /**
   * Copies a text column, lower-cased when `fold` is set. Returns false, and copies nothing, if a value has half of
   * a surrogate pair, which UTF-8 cannot hold.
   */
  setText(slot: number, read: (row: number) => string, fold: boolean): boolean {
    const rows = this.#rows, ends = new Uint32Array(rows + 1), parts: Array<string> = [], borders: Array<number> = [], flags = +fold
    let units = 0
    for (let from = 0; from < rows; from += BATCH) {
      const to = Math.min(rows, from + BATCH)
      let text = ''
      for (let i = from; i < to; i++) {
        const value = read(i)
        if (text.length + value.length > LONG && text) { parts.push(text); borders.push(i); text = '' }
        text += value; units += value.length; ends[i + 1] = units
      }
      parts.push(text); borders.push(to)
    }
    // The engine lower-cases ASCII itself.
    if (this.#call('ht_text_set', slot, parts, ends, flags) !== NOT_ASCII) return true

    const encoded: Array<Uint8Array> = []
    let from = 0, start = 0
    units = 0
    for (const [n, text] of parts.entries()) {
      const to = borders[n]!
      let part = encoder.encode(text)
      // A part that is ASCII is right as it is, unless lower-casing gave an earlier one another length.
      if (part.length === text.length && units === start) units += text.length
      else {
        // Two halves in neighboring rows look whole in `text`. The first of them then ends its row.
        if (!text.isWellFormed()) return false
        for (let i = from; i < to; i++) if ((text.charCodeAt(ends[i + 1]! - start - 1) & 0xfc00) === 0xd800) return false
        if (fold) {
          let lower = '', end = 0
          for (let i = from; i < to; i++) {
            const value = text.slice(end, end = ends[i + 1]! - start).toLowerCase()
            lower += value; units += value.length; ends[i + 1] = units
          }
          part = encoder.encode(lower)
        } else units += text.length
      }
      encoded.push(part)
      start += text.length
      from = to
    }
    // 2 says that `ends` counts UTF-16 units and not bytes.
    this.#call('ht_text_set', slot, encoded, ends, flags | 2)
    return true
  }

  rankNumbers(slot: number, values: Float64Array, missing: Uint8Array = none): void { this.#call('ht_rank_numbers', slot, values, missing) }
  rankText(slot: number, text: number, natural: boolean, missing: Uint8Array = none): void { this.#call('ht_rank_text', slot, text, +natural, missing) }
  /** Ranks made in JavaScript, from 0 to `distinct` - 1. A missing row holds `distinct`. */
  setRanks(slot: number, ranks: Uint32Array, distinct: number): void { this.#call('ht_rank_set', slot, ranks, distinct) }
  /** Replaces a mark, or with `join` adds the rows that pass to it. */
  setMark(mark: number, pass: Uint8Array, join = false): void { this.#call('ht_mark_set', mark, pass, +join) }
  /**
   * Marks the rows whose text contains `needle`. If the text was folded, the needle must be lower-cased already. An empty
   * needle is the caller's job, because the engine skips rows without text. Returns false, and leaves the mark as it was,
   * if the needle has half of a surrogate pair.
   */
  findText(mark: number, text: number, needle: string, join = false): boolean {
    if (!needle.isWellFormed()) return false
    this.#call('ht_mark_find', mark, text, encoder.encode(needle), +join)
    return true
  }
  /** Keeps the rows that pass every mark, and returns how many there are. */
  filter(marks: ReadonlyArray<number>): number { return this.#call('ht_filter', Uint32Array.from(marks)) }
  sort(keys: ReadonlyArray<SortKey>): number {
    return this.#call('ht_sort', Uint32Array.from(keys, (k) => k.slot), Uint32Array.from(keys, (k) => +k.desc | (+k.missingFirst << 1)))
  }

  /** The row numbers at places `from` to `from + count`, cut to the places that exist. */
  window(stage: 'filtered' | 'sorted', from: number, count: number): Uint32Array {
    const { x, handle } = this.#engine(), start = Math.max(0, from), room = Math.min(from + count, this.#rows) - start
    // Also when `room` is NaN.
    if (!(room > 0)) return new Uint32Array(0)
    const at = alloc(x, room * 4)
    try {
      const got = checked('ht_window', x.ht_window(handle, this.#table, stage === 'sorted' ? 1 : 0, start, at, room))
      return new Uint32Array(x.memory.buffer, at, got).slice()
    } finally { x.blood_free(at, room * 4) }
  }

  drop(): void {
    if (this.lost) return
    this.#call('ht_table_drop')
    const { tables } = this.#engine()
    tables.delete(this)
    if (!tables.size) stop()
  }

  #engine() {
    if (!running?.tables.has(this)) throw new LostTable('The engine of this table is gone.')
    return running
  }

  /**
   * Copies arrays into engine memory for the length of one call, which gets the address and length of each. A list is
   * copied as one array. Its strings must be ASCII, and are written there without a copy in between.
   */
  #call(name: Call, ...args: Array<number | Column | ReadonlyArray<string | Uint8Array>>): number {
    const { x, handle } = this.#engine(), passed: Array<number> = [], lent: Array<[at: number, bytes: number]> = []
    try {
      for (const arg of args) {
        if (typeof arg === 'number') { passed.push(arg); continue }
        const parts = Array.isArray(arg) ? arg as Array<string | Uint8Array> : [arg as Column]
        let bytes = 0, length = 0
        for (const part of parts) { bytes += typeof part === 'string' ? part.length : part.byteLength; length += part.length }
        if (!bytes) { passed.push(0, 0); continue }
        let at = alloc(x, bytes)
        lent.push([at, bytes])
        passed.push(at, length)
        const memory = new Uint8Array(x.memory.buffer)
        for (const part of parts) {
          if (typeof part !== 'string') { memory.set(new Uint8Array(part.buffer, part.byteOffset, part.byteLength), at); at += part.byteLength; continue }
          // Any other character takes more bytes than it has units, so the text does not fit.
          if (encoder.encodeInto(part, memory.subarray(at, at += part.length)).read < part.length) return NOT_ASCII
        }
      }
      return checked(name, x[name](handle, this.#table, ...passed))
    } finally { for (const [at, bytes] of lent) x.blood_free(at, bytes) }
  }
}
