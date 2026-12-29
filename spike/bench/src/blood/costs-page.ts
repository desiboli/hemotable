import { makePeople } from '../data.ts'
import { find, load, lower, orderColumn, textIn } from './engine.ts'
import wasm from './hemo.wasm'
load(wasm as any)
declare const gc: () => void
const N = 100_000, data = makePeople(N) as Array<any>
class Row { index: number; original: any; table: any; constructor(t: any, i: number, o: any) { this.table = t; this.index = i; this.original = o } get id() { return String(this.index) } getValue(k: string) { return this.original[k] } }
class Cell { row: Row; column: any; constructor(r: Row, c: any) { this.row = r; this.column = c } getValue() { return this.row.original[this.column.key] } }
const ids = new Uint32Array(N), f64 = new Float64Array(N), codes = new Uint32Array(N)
// `read` stands for a column's accessor: a function that several kinds of column share, so it is not inlined away.
const readers: Record<string, (row: any) => any> = Object.fromEntries(Object.keys(data[0]).map((k) => [k, (row: any) => row[k]]))
const scan = (key: string, test: (v: any) => boolean) => { const read = readers[key]!; let m = 0; for (let i = 0; i < N; i++) if (test(read(data[i]))) ids[m++] = i; return m }
const dict = (key: string) => { const read = readers[key]!, map = new Map<any, number>(); for (let i = 0; i < N; i++) { const v = read(data[i]); let c = map.get(v); if (c === undefined) map.set(v, (c = map.size)); codes[i] = c } return map.size }
const rowsOf = (m: number) => { const out = new Array(m); for (let i = 0; i < m; i++) out[i] = new Row(null, ids[i]!, data[ids[i]!]); return out }
const columns = Object.keys(data[0]).slice(1).map((key) => ({ key }))
const team = new Map<string, number>(); for (const d of data) if (!team.has(d.team)) team.set(d.team, team.size)
const jobs: Record<string, () => unknown> = {
  'scan in JS: status === active': () => scan('status', (v) => v === 'active'),
  'scan in JS: score > 5000': () => scan('score', (v) => v > 5000),
  'scan in JS: name includes smi, any case': () => scan('name', (v) => String(v).toLowerCase().includes('smi')),
  'copy a number column': () => { const read = readers.score!; for (let i = 0; i < N; i++) f64[i] = read(data[i]); return f64[5] },
  'copy a text column to Blood (name)': () => { const t = textIn(N, (i) => data[i].name)!; t.free(); return t.size },
  'code a column with 4 values (status)': () => dict('status'),
  'code a column with 43,000 values (code)': () => dict('code'),
  'copy + lower-case + find smi in Blood': () => { const t = textIn(N, (i) => data[i].name)!; lower(t); const r = find(t, 'smi').length; t.free(); return r },
  'order a number column in Blood, copy included': () => orderColumn('number', N, (i) => data[i].score)!.distinct,
  'make 25,000 row objects': () => { for (let i = 0; i < 25_000; i++) ids[i] = i * 4; return rowsOf(25_000).length },
  'make 100,000 row objects': () => { for (let i = 0; i < N; i++) ids[i] = i; return rowsOf(N).length },
  'make 50 rows of 8 cells and read them': () => { let s = 0; for (let i = 0; i < 50; i++) { const r = new Row(null, i, data[i]); for (const c of columns) if (new Cell(r, c).getValue()) s++ } return s },
  'sum score by team in JS from data': () => { const sums = new Float64Array(40); for (let i = 0; i < N; i++) sums[team.get(data[i].team)!]! += data[i].score; return sums[3] },
}
const text = textIn(N, (i) => data[i].name)!; lower(text)
const greek = data.map((d) => d.name.replace('a', 'Å')) as Array<string>
let numbers = Float64Array.from(data, (d) => d.score)
jobs['number range over a column already copied, in JS'] = () => { let m = 0; const v = numbers; for (let i = 0; i < N; i++) if (v[i]! >= 2000 && v[i]! <= 8000) ids[m++] = i; return m }
jobs['number range from the data, in JS'] = () => scan('score', (v) => v >= 2000 && v <= 8000)
jobs['copy name, lower-cased in Blood (ASCII only)'] = () => { const t = textIn(N, (i) => data[i].name)!; lower(t); t.free(); return t.size }
jobs['copy name, each value lower-cased in JS'] = () => { const t = textIn(N, (i) => data[i].name.toLowerCase())!; t.free(); return t.size }
jobs['order name in Blood, lower-cased in Blood'] = () => orderColumn('text', N, (i) => data[i].name)!.distinct
jobs['order name in Blood, each value lower-cased in JS'] = () => orderColumn('textExact', N, (i) => data[i].name.toLowerCase())!.distinct
const enc = new TextEncoder(), room = new Uint8Array(4e6), lens = new Uint32Array(N)
jobs['encode a non-English column, each value lower-cased in JS'] = () => { let p = 0; for (let i = 0; i < N; i++) { p += enc.encodeInto(greek[i]!.toLowerCase(), room.subarray(p)).written; lens[i] = p } return p }
jobs['find smi in text already in Blood'] = () => find(text, 'smi').length
;(window as any).costs = () => Object.entries(jobs).map(([name, run]) => {
  let batch = 1; const warm = performance.now() + 150
  while (performance.now() < warm) { const t = performance.now(); for (let i = 0; i < batch; i++) run(); batch = Math.min(5000, Math.max(1, Math.ceil(2 / ((performance.now() - t) / batch)))) }
  const times: Array<number> = []; let value
  for (let s = 0; s < 21; s++) { gc(); const t = performance.now(); for (let i = 0; i < batch; i++) value = run(); times.push((performance.now() - t) / batch) }
  times.sort((a, b) => a - b)
  return { name, ms: times[10], min: times[0], max: times[20], value }
})
