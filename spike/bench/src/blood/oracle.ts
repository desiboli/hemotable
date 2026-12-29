// Differential test: Blood against TanStack 9.3.8's own sorted and filtered row models.
import { readFileSync } from 'node:fs'
import * as T from 'table-v9-latest'
import { storeReactivityBindings } from 'table-v9-latest/store-reactivity-bindings'
import { combine, find, load, lower, orderColumn, textIn } from './engine.ts'
import type { Kind } from './engine.ts'
load(readFileSync(new URL('./hemo.wasm', import.meta.url)))
let s = 99
const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0), s / 2 ** 32)
const int = (n: number) => Math.floor(rnd() * n)
const odd = [NaN, 0, -0, Infinity, -Infinity, 1e-310, -1e-310, 5, 5, -5, 1e15, 2 ** 53]
const num = () => (int(4) ? (rnd() - 0.5) * 10 ** int(12) : odd[int(odd.length)]!)
const alphabet = 'aAbBzZ0019 -_\0\x01~'
const digits = () => Array.from({ length: 1 + int(22) }, () => int(10)).join('')
const text = () => {
  let out = ''
  for (let n = int(5); n > 0; n--) out += int(3) ? Array.from({ length: int(9) }, () => alphabet[int(alphabet.length)]).join('') : digits()
  return out
}
const fns: Record<Kind, any> = { number: T.sortFn_basic, text: T.sortFn_text, textExact: T.sortFn_textCaseSensitive, natural: T.sortFn_alphanumeric, naturalExact: T.sortFn_alphanumericCaseSensitive }
const features: any = T.tableFeatures({ coreReactivityFeature: storeReactivityBindings(), rowSortingFeature: T.rowSortingFeature, sortedRowModel: T.createSortedRowModel(), columnFilteringFeature: T.columnFilteringFeature, filteredRowModel: T.createFilteredRowModel() } as any)
let checks = 0, bad = 0
for (let round = 0; round < 260; round++) {
  const n = [0, 1, 2, 7, 39, 41, 300, 3000, 9000][round % 9]!
  const pool = Array.from({ length: 1 + int(n * 2 + 1) }, () => ({ a: num(), b: text(), c: text(), d: new Date(int(1e9)) }))
  const data = Array.from({ length: n }, () => ({ ...pool[int(pool.length)]! })) as Array<any>
  const kinds = Object.keys(fns) as Array<Kind>
  const pick = () => { const kind = kinds[int(5)]!; return { kind, id: kind === 'number' ? 'a' : rnd() < 0.5 ? 'b' : 'c', desc: rnd() < 0.5 } }
  const seen = new Set<string>()
  const sorts = Array.from({ length: 1 + int(3) }, pick).filter((q) => !seen.has(q.id) && seen.add(q.id))
  const columns: any = sorts.map((q) => ({ id: q.id, accessorKey: q.id, sortFn: fns[q.kind] }))
  const table: any = T.constructTable({ data, columns, features, initialState: { sorting: sorts.map(({ id, desc }) => ({ id, desc })) } } as any)
  const want = table.getSortedRowModel().rows.map((r: any) => r.index)
  const orders = sorts.map((q) => orderColumn(q.kind, n, (i) => data[i][q.id])!)
  const got = [...combine(orders, sorts.map((q) => q.desc), n)!]
  checks++
  if (got.join() !== want.join()) { bad++; if (bad < 4) { const at = got.findIndex((g, i) => g !== want[i]); console.log('SORT DIFF n', n, JSON.stringify(sorts), 'at', at, JSON.stringify([data[got[at]!], data[want[at]]])) } }
  const needle = (data[int(n)]?.b ?? 'a').slice(int(3), 3 + int(4)) || 'a'
  const ft: any = T.constructTable({ data, columns: [{ id: 'b', accessorKey: 'b', filterFn: T.filterFn_includesString }], features, initialState: { columnFilters: [{ id: 'b', value: needle }] } } as any)
  const t = textIn(n, (i) => data[i].b)!; lower(t)
  const hits = [...find(t, needle.toLowerCase())].join(); t.free()
  checks++
  if (hits !== ft.getFilteredRowModel().rows.map((r: any) => r.index).join()) { bad++; if (bad < 4) console.log('FILTER DIFF', JSON.stringify(needle), n) }
}
console.log(`${checks} comparisons with TanStack 9.3.8, ${bad} different`)
process.exitCode = bad ? 1 : 0
