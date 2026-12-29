// The planned engine, which keeps tables between calls: checked against plain JavaScript and timed against the spike.
import { readFileSync } from 'node:fs'
import * as spike from '../../bench/src/blood/engine.ts'
import { makePeople } from '../../bench/src/data.ts'
spike.load(readFileSync(new URL('../../engine/hemo.wasm', import.meta.url)))
const x: any = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(new URL('./engine.wasm', import.meta.url)))).exports
x.__wasm_call_ctors?.()
const E = x.ht_open(), enc = new TextEncoder()
const scratch = <T>(bytes: number, use: (at: number) => T) => { const n = Math.max(16, bytes), at = x.blood_alloc(n, 16) >>> 0; try { return use(at) } finally { x.blood_free(at, n) } }
const ok = (r: number) => { if (r < 0) throw new Error('engine ' + r); return r }
const ints = (v: Array<number>, use: (at: number, n: number) => number) => scratch(v.length * 4, (at) => { new Uint32Array(x.memory.buffer, at, v.length).set(v); return ok(use(at, v.length)) })
const octets = (v: Uint8Array | null, use: (at: number, n: number) => number) => (v ? scratch(v.length, (at) => { new Uint8Array(x.memory.buffer, at, v.length).set(v); return ok(use(at, v.length)) }) : ok(use(0, 0)))
const numbers = (t: number, slot: number, n: number, read: (i: number) => number, missing: Uint8Array | null = null) => scratch(n * 8, (at) => { const v = new Float64Array(x.memory.buffer, at, n); for (let i = 0; i < n; i++) v[i] = read(i); return octets(missing, (m, k) => x.ht_rank_numbers(E, t, slot, at, n, m, k)) })
/** Batches of values, lower-cased in JS only when a batch is not ASCII. `ends` counts UTF-16 units. */
const text = (t: number, slot: number, n: number, read: (i: number) => string, fold: boolean) => scratch((n + 1) * 4, (endsAt) => {
  let ends = new Uint32Array(x.memory.buffer, endsAt, n + 1), parts: Array<string> = [], units = 0, plain = true
  const fill = (lower: boolean) => { units = 0; parts = []; for (let i = 0; i < n; ) { const stop = Math.min(n, i + 4096); let part = ''; for (; i < stop; i++) { const raw = read(i), v = lower ? raw.toLowerCase() : raw; ends[i] = units; units += v.length; part += v } parts.push(part) } ends[n] = units }
  fill(false)
  const encode = () => { let need = 0; for (const p of parts) need += p.length * (plain ? 1 : 3); const at = x.blood_alloc(Math.max(16, need), 16) >>> 0, room = new Uint8Array(x.memory.buffer, at, need); let p = 0; for (const part of parts) { const { read, written } = enc.encodeInto(part, room.subarray(p)); if (read !== part.length || (plain && written !== part.length)) { x.blood_free(at, Math.max(16, need)); return null } p += written } return { at, p, need } }
  let bytes = encode()
  if (!bytes) { plain = false; ends = new Uint32Array(x.memory.buffer, endsAt, n + 1); if (fold) fill(true); bytes = encode()! ; ends = new Uint32Array(x.memory.buffer, endsAt, n + 1) }
  const r = ok(x.ht_text_set(E, t, slot, bytes.at, bytes.p, endsAt, n + 1, (plain && fold ? 1 : 0) | (plain ? 0 : 2)))
  x.blood_free(bytes.at, Math.max(16, bytes.need)); return r
})
const sort = (t: number, slots: Array<number>, flags: Array<number>) => ints(slots, (a, n) => ints(flags, (b) => x.ht_sort(E, t, a, n, b, n)))
const page = (t: number, stage: number, start: number, n: number) => scratch(n * 4, (at) => { const got = ok(x.ht_window(E, t, stage, start, at, n)); return new Uint32Array(x.memory.buffer, at, got).slice() })
const find = (t: number, mark: number, slot: number, needle: string, join = 0) => { const b = enc.encode(needle); return scratch(b.length, (at) => { new Uint8Array(x.memory.buffer, at, b.length).set(b); return ok(x.ht_mark_find(E, t, mark, slot, at, b.length, join)) }) }

// correctness against plain JS
let bad = 0, checks = 0
const cmp = (a: any, b: any) => (a < b ? -1 : a > b ? 1 : 0)
for (const n of [0, 1, 2, 41, 3000]) for (let round = 0; round < 20; round++) {
  const rnd = (k: number) => Math.floor(Math.random() * k), words = ['Åsa', 'åsa', 'Zoë', '日本', '😀x', '\uFB01', 'smith', 'SMITH', '', 'Σας', 'a1', 'A10']
  const data = Array.from({ length: n }, () => ({ a: rnd(9), b: words[rnd(12)]! + words[rnd(12)]!, c: Math.random() }))
  const t = ok(x.ht_table_new(E, n)); numbers(t, 0, n, (i) => data[i]!.a); text(t, 0, n, (i) => data[i]!.b, true); ok(x.ht_rank_text(E, t, 1, 0, 0, 0, 0)); for (let s = 2; s < 6; s++) numbers(t, s, n, (i) => data[i]!.c)
  const low = data.map((d) => d.b.toLowerCase()), needle = ['smi', 'å', '日', '😀', 'ς'][round % 5]!
  find(t, 0, 0, needle); const pass = ints([0], (a, k) => x.ht_filter(E, t, a, k)), d1 = round % 2
  const count = sort(t, [0, 1, 2, 3, 4, 5], [1, d1, 0, 1, 0, 1])
  const want = data.map((_, i) => i).filter((i) => low[i]!.includes(needle)).sort((p, q) => -cmp(data[p]!.a, data[q]!.a) || (d1 ? -1 : 1) * cmp(low[p], low[q]) || cmp(data[p]!.c, data[q]!.c) || p - q)
  checks++; if (count !== want.length || pass !== want.length || page(t, 1, 0, n).join() !== want.join()) { bad++; if (bad < 4) console.log('DIFF', n, needle, count, want.length) }
  ok(x.ht_table_drop(E, t))
}
// missing values, ranks from JS, marks from JS, and unsorting again
for (const n of [1, 5, 60, 2000]) for (const place of ['last', 'first', 1, -1] as const) for (const desc of [false, true]) {
  const v = Array.from({ length: n }, () => (Math.random() < 0.3 ? undefined : Math.floor(Math.random() * 9))), miss = Uint8Array.from(v, (a) => +(a === undefined)), t = ok(x.ht_table_new(E, n))
  const missingFirst = place === 'first' || (place === 1 && desc) || (place === -1 && !desc), flag = +desc | (+missingFirst << 1)
  const want = v.map((_, i) => i).sort((a, b) => { const p = v[a], q = v[b]; if (p === undefined || q === undefined) return p === q ? a - b : (p === undefined ? 1 : -1) * (missingFirst ? -1 : 1); return (desc ? q - p : p - q) || a - b }).join()
  numbers(t, 0, n, (i) => v[i] ?? 0, miss); sort(t, [0], [flag]); const one = page(t, 1, 0, n).join()
  ints(v.map((a) => a ?? 9), (a, k) => x.ht_rank_set(E, t, 1, a, k, 9)); sort(t, [1], [flag]); const two = page(t, 1, 0, n).join()
  octets(Uint8Array.from(v, (a) => +(a === 3)), (a, k) => x.ht_mark_set(E, t, 0, a, k, 0)); ints([0], (a, k) => x.ht_filter(E, t, a, k)); sort(t, [], []); const three = page(t, 1, 0, n).join()
  checks++; if (one !== want || two !== want || three !== v.flatMap((a, i) => (a === 3 ? [i] : [])).join()) { bad++; if (bad < 4) console.log('DIFF', n, place, desc) }
  ok(x.ht_table_drop(E, t))
}
console.log(checks, 'checks against plain JS,', bad, 'different')

const med = (f: () => void, k = 9) => { f(); f(); const t: Array<number> = []; for (let i = 0; i < k; i++) { const s = performance.now(); f(); t.push(performance.now() - s) } return t.sort((a, b) => a - b)[k >> 1]!.toFixed(2) + ' ms' }
for (const n of [100_000, 1_000_000]) {
  const data = makePeople(n) as Array<any>, sv = data.map((d) => d.name.replace('a', 'Å'))
  const fresh = (f: (t: number) => void) => () => { const t = ok(x.ht_table_new(E, n)); f(t); ok(x.ht_table_drop(E, t)) }
  console.log(`--- ${n} rows`)
  console.log('first sort, number, 50 rows   engine', med(fresh((t) => { numbers(t, 0, n, (i) => data[i].score); sort(t, [0], [0]); page(t, 1, 0, 50) })), '  spike', med(() => { spike.combine([spike.orderColumn('number', n, (i) => data[i].score)!], [false], n)!.slice(0, 50) }))
  console.log('first sort, text, 50 rows     engine', med(fresh((t) => { text(t, 0, n, (i) => data[i].name, true); ok(x.ht_rank_text(E, t, 0, 0, 0, 0, 0)); sort(t, [0], [0]); page(t, 1, 0, 50) })), '  spike', med(() => { spike.combine([spike.orderColumn('text', n, (i) => data[i].name)!], [false], n)!.slice(0, 50) }))
  const t = ok(x.ht_table_new(E, n)); text(t, 0, n, (i) => data[i].name, true); ok(x.ht_rank_text(E, t, 0, 0, 0, 0, 0)); let d = 0
  const order = spike.orderColumn('text', n, (i) => data[i].name)!
  console.log('flip direction                engine', med(() => { sort(t, [0], [(d ^= 1)]); page(t, 1, 0, 50) }), '  spike', med(() => { spike.combine([order], [true], n)!.slice(0, 50) }))
  const kept = spike.textIn(n, (i) => data[i].name)!; spike.lower(kept)
  console.log('one keystroke, sorted         engine', med(() => { find(t, 0, 0, 'smi'); ints([0], (a, k) => x.ht_filter(E, t, a, k)); sort(t, [0], [1]); page(t, 1, 0, 50) }), '  spike (search only)', med(() => { spike.find(kept, 'smi') }))
  kept.free()
  if (n === 100_000) console.log('copy text: ASCII', med(() => text(t, 1, n, (i) => data[i].name, true)), '  non-English, in batches', med(() => text(t, 1, n, (i) => sv[i], true)))
  ok(x.ht_table_drop(E, t))
}
console.log('memory', x.memory.buffer.byteLength >> 20, 'MB')
