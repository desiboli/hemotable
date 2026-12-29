// Spike: the JS side of the Blood kernels. Copies columns in, copies orders out.
const enc = new TextEncoder()
let x: any
export function load(bytes: BufferSource) {
  x = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports
  x.__wasm_call_ctors?.()
}
const alloc = (bytes: number) => {
  const at = x.blood_alloc(Math.max(16, bytes), 16) >>> 0
  if (!at) throw new Error('Blood is out of memory')
  return at
}
const u32 = (at: number, n: number) => new Uint32Array(x.memory.buffer, at, n)

export interface Order { perm: Uint32Array; rank: Uint32Array; distinct: number }
export type Kind = 'number' | 'text' | 'textExact' | 'natural' | 'naturalExact'
const modes = { textExact: 0, text: 1, naturalExact: 2, natural: 3 }

/** Copies strings into wasm. Returns null if one is not an ASCII string, which the spike leaves to JS. */
export function textIn(n: number, read: (i: number) => unknown) {
  const endsAt = alloc((n + 1) * 4)
  let ends = u32(endsAt, n + 1)
  let total = 0
  const parts: Array<string> = []
  for (let i = 0; i < n; ) {
    const stop = Math.min(n, i + 4096)
    let part = ''
    for (; i < stop; i++) {
      const value = read(i)
      if (typeof value !== 'string') { x.blood_free(endsAt, Math.max(16, (n + 1) * 4)); return null }
      ends[i] = total
      total += value.length
      part += value
    }
    parts.push(part)
  }
  ends[n] = total
  const size = total + 8
  const at = alloc(size)
  const bytes = new Uint8Array(x.memory.buffer, at, total)
  let p = 0
  for (const part of parts) {
    const { read: r, written } = enc.encodeInto(part, bytes.subarray(p))
    if (r !== part.length || written !== part.length) {
      x.blood_free(at, Math.max(16, size)); x.blood_free(endsAt, Math.max(16, (n + 1) * 4))
      return null
    }
    p += written
  }
  return { at, size, endsAt, n, free() { x.blood_free(at, Math.max(16, size)); x.blood_free(endsAt, Math.max(16, (n + 1) * 4)) } }
}

export function orderColumn(kind: Kind, n: number, read: (i: number) => unknown): Order | null {
  const outAt = alloc(n * 8)
  let distinct: number
  if (kind === 'number') {
    const at = alloc(n * 8)
    const values = new Float64Array(x.memory.buffer, at, n)
    let ok = true
    for (let i = 0; i < n; i++) {
      const value = read(i)
      if (typeof value === 'number') values[i] = value
      else if (value instanceof Date) values[i] = value.getTime()
      else { ok = false; break }
    }
    distinct = ok ? x.ht_order_f64(at, n, outAt, n, outAt + n * 4, n) >>> 0 : 0xffffffff
    x.blood_free(at, Math.max(16, n * 8))
  } else {
    const text = textIn(n, read)
    distinct = text ? x.ht_order_text(text.at, text.size, text.endsAt, n + 1, modes[kind], outAt, n, outAt + n * 4, n) >>> 0 : 0xffffffff
    text?.free()
  }
  const result = distinct === 0xffffffff ? null
    : { perm: u32(outAt, n).slice(), rank: u32(outAt + n * 4, n).slice(), distinct }
  x.blood_free(outAt, Math.max(16, n * 8))
  return result
}

/** Row order for one or more columns. A single ascending column already is its own order. */
export function combine(orders: Array<Order>, desc: Array<boolean>, n: number): Uint32Array | null {
  if (orders.length === 1 && !desc[0]) return orders[0]!.perm
  const k = orders.length
  const size = (n * k + k * 2 + n) * 4
  const at = alloc(size)
  orders.forEach((o, c) => u32(at + c * n * 4, n).set(o.rank))
  const distinctAt = at + n * k * 4, descAt = distinctAt + k * 4, permAt = descAt + k * 4
  u32(distinctAt, k).set(orders.map((o) => o.distinct))
  u32(descAt, k).set(desc.map(Number))
  const ok = x.ht_order_ranks(at, n * k, distinctAt, k, descAt, k, permAt, n) >>> 0
  const perm = ok === 0xffffffff ? null : u32(permAt, n).slice()
  x.blood_free(at, Math.max(16, size))
  return perm
}

export type Text = NonNullable<ReturnType<typeof textIn>>
export const lower = (t: Text) => x.ht_lower(t.at, t.size)
/** Row indexes whose text contains `needle`, ascending. */
export function find(t: Text, needle: string): Uint32Array {
  const bytes = enc.encode(needle)
  const needleAt = alloc(bytes.length), outAt = alloc(t.n * 4)
  new Uint8Array(x.memory.buffer, needleAt, bytes.length).set(bytes)
  const count = x.ht_find(t.at, t.size, t.endsAt, t.n + 1, needleAt, bytes.length, outAt, t.n) >>> 0
  const rows = u32(outAt, count).slice()
  x.blood_free(needleAt, Math.max(16, bytes.length)); x.blood_free(outAt, Math.max(16, t.n * 4))
  return rows
}
