// Does engine state survive between calls, what does a call cost, does dropping free memory, what does a trap leave?
import { readFileSync } from 'node:fs'
const mod = new WebAssembly.Module(readFileSync(new URL('./probes.wasm', import.meta.url)))
console.log('imports', WebAssembly.Module.imports(mod).length)
const start = () => { const x = new WebAssembly.Instance(mod).exports; x.__wasm_call_ctors?.(); return x }
let x = start()
const put = (engine, table, n, at) => {
  const p = x.blood_alloc(n * 8, 16) >>> 0
  const v = new Float64Array(x.memory.buffer, p, n)
  for (let i = 0; i < n; i++) v[i] = at + i
  const c = x.pb_column_add(engine, table, p, n)
  x.blood_free(p, n * 8)
  return c
}
const engine = x.pb_open()
console.log('handle', typeof engine, engine !== 0n)
// 5,000 tables alive in one box, five times the 1,024 handles wasm32 allows
const ids = []
for (let t = 0; t < 5000; t++) { const id = x.pb_table_new(engine); put(engine, id, 20, t * 100); ids.push(id) }
console.log('5,000 live tables, all readable:', ids.every((id, t) => x.pb_get(engine, id, 0, 7) === t * 100 + 7))
for (const id of ids) x.pb_table_drop(engine, id)
// open, fill and drop a 1,000-row, 5-column table 20,000 times: memory must stay flat
const size = () => (x.memory.buffer.byteLength / 1024).toFixed(0) + ' KB'
const cycle = (n) => { for (let i = 0; i < n; i++) { const id = x.pb_table_new(engine); for (let c = 0; c < 5; c++) put(engine, id, 1000, i); x.pb_table_drop(engine, id) } }
cycle(100); const before = size(); cycle(20000); console.log('memory after 100 opens', before, 'after 20,100', size())
// cost of one call that takes the box, reads one value and puts it back
const id = x.pb_table_new(engine); put(engine, id, 1000, 0)
let sum = 0; const N = 2e6
for (let r = 0; r < 3; r++) { const t = performance.now(); for (let i = 0; i < N; i++) sum += x.pb_get(engine, id, 0, i % 1000); console.log('one stateful call', ((performance.now() - t) / N * 1e6).toFixed(0), 'ns') }
// trap
try { x.pb_get(engine, id, 0, 5000); console.log('NO TRAP') } catch (e) { console.log('trap:', e.constructor.name, '-', e.message) }
let after; try { after = x.pb_get(engine, id, 0, 7) } catch (e) { after = 'threw ' + e.message }
console.log('same engine after the trap reads', after, '(-1 = box is lost)')
let fresh; try { const e2 = x.pb_open(); const t2 = x.pb_table_new(e2); put(e2, t2, 10, 0); fresh = x.pb_get(e2, t2, 0, 7) } catch (e) { fresh = 'threw ' + e.message }
console.log('new engine in the same instance reads', fresh)
const t0 = performance.now(); x = start(); const e3 = x.pb_open(); const t3 = x.pb_table_new(e3); put(e3, t3, 10, 0)
console.log('new instance reads', x.pb_get(e3, t3, 0, 7), 'after', (performance.now() - t0).toFixed(2), 'ms')
