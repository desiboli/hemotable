import { makePeople } from '../data.ts'
declare const gc: () => void
class Row { table: any; index: number; constructor(t: any, i: number) { this.table = t; this.index = i } get id() { return String(this.index) } get original() { return this.table.data[this.index] } getValue(k: string) { return this.table.data[this.index][k] } }
const mid = (t: Array<number>) => t.sort((a, b) => a - b)[t.length >> 1]!
;(window as any).rows = () => [10_000, 100_000, 1_000_000].map((n) => {
  const table = { data: makePeople(n) as Array<any> }, order = Uint32Array.from({ length: n }, (_, i) => i)
  for (let i = n - 1, s = 7; i > 0; i--) { s = (Math.imul(s, 1103515245) + 12345) >>> 0; const j = s % (i + 1), t = order[i]!; order[i] = order[j]!; order[j] = t }
  const make: Array<number> = [], read: Array<number> = []; let keep: Array<Row> = [], sum = 0
  for (let r = 0; r < 15; r++) {
    keep = []; gc()
    let t = performance.now(); const out = new Array<Row>(n); for (let i = 0; i < n; i++) out[i] = new Row(table, order[i]!); make.push(performance.now() - t); keep = out
    t = performance.now(); for (const row of out) sum += row.getValue('score'); read.push(performance.now() - t)
  }
  return { n, make: mid(make), read: mid(read), kept: keep.length, sum: sum > 0 }
})
