// Probe: does "lower-case in JS, then compare bytes in Blood" give TanStack's exact order for any text?
// UTF-8 byte order and JS order only disagree about emoji and other pairs against U+E000 to U+FFFF. Moving the
// two lead bytes of that range above the four-byte ones repairs it (--no-repair shows the difference it makes). Strings with a broken half pair stay in JS.
import { readFileSync } from 'node:fs'
import * as T from 'table-v9-latest'
import { storeReactivityBindings } from 'table-v9-latest/store-reactivity-bindings'
const x: any = new WebAssembly.Instance(new WebAssembly.Module(readFileSync(new URL('../../../probes/text/text.wasm', import.meta.url)))).exports
x.__wasm_call_ctors?.()
const enc = new TextEncoder()
let s = 7
const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0), s / 2 ** 32)
const int = (n: number) => Math.floor(rnd() * n)
const letters = ['a', 'A', 'z', 'Z', 'å', 'Å', 'ä', 'Ä', 'ö', 'Ö', 'é', 'É', 'e\u0301', 'ß', 'ẞ', 'İ', 'ı', 'Σ', 'σ', 'ς', 'ΑΣ', 'ΑΣ ', 'Ж', 'ж', '日', '本', '한', 'ا', '\u05D0', '\uD7FF', '\uE000', '\uF8FF', '\uFB01', '\uFFFD', '\uFFFF', '😀', '👩‍👩‍👧', '𐐀', '𐐨', '\u{10FFFF}', '0', '7', '10', '007', '٣', '²', ' ', '-', '\0']
const word = () => { let out = ''; for (let n = int(6); n > 0; n--) out += letters[int(letters.length)]; return out }
const modes = [['text', T.sortFn_text, 0, true], ['textExact', T.sortFn_textCaseSensitive, 0, false], ['natural', T.sortFn_alphanumeric, 2, true], ['naturalExact', T.sortFn_alphanumericCaseSensitive, 2, false]] as const
const features: any = T.tableFeatures({ coreReactivityFeature: storeReactivityBindings(), rowSortingFeature: T.rowSortingFeature, sortedRowModel: T.createSortedRowModel() } as any)
function order(values: Array<string>, mode: number, lower: boolean) {
  const n = values.length, parts = values.map((v) => enc.encode(lower ? v.toLowerCase() : v))
  const total = parts.reduce((a, p) => a + p.length, 0)
  const at = x.blood_alloc(total + 8 + 16, 16) >>> 0, endsAt = x.blood_alloc((n + 1) * 4 + 16, 16) >>> 0, out = x.blood_alloc(n * 8 + 16, 16) >>> 0
  const bytes = new Uint8Array(x.memory.buffer, at, total), ends = new Uint32Array(x.memory.buffer, endsAt, n + 1)
  let p = 0
  parts.forEach((part, i) => { ends[i] = p; bytes.set(part, p); p += part.length })
  ends[n] = p
  if (!process.argv.includes('--no-repair')) for (let i = 0; i < total; i++) if (bytes[i]! === 0xee || bytes[i]! === 0xef) bytes[i]! += 10
  const ok = x.ht_order_text(at, total + 8, endsAt, n + 1, mode, out, n, out + n * 4, n) >>> 0
  const perm = [...new Uint32Array(x.memory.buffer, out, n)]
  x.blood_free(at, total + 24); x.blood_free(endsAt, (n + 1) * 4 + 16); x.blood_free(out, n * 8 + 16)
  if (ok === 0xffffffff) throw new Error('failed')
  return perm
}
let checks = 0, bad = 0
for (let round = 0; round < 400; round++) {
  const [name, sortFn, mode, lower] = modes[round % 4]!
  const data = Array.from({ length: [2, 30, 300, 3000][int(4)]! }, () => ({ a: word() }))
  const table: any = T.constructTable({ data, columns: [{ id: 'a', accessorKey: 'a', sortFn }], features, initialState: { sorting: [{ id: 'a', desc: false }] } } as any)
  const want = table.getSortedRowModel().rows.map((r: any) => r.index), got = order(data.map((d) => d.a), mode, lower)
  checks++
  const i = got.findIndex((g, k) => g !== want[k])
  if (i >= 0 && bad++ < 6) console.log('DIFF', name, JSON.stringify([data[got[i]!]!.a, data[want[i]]!.a]))
}
console.log(`${checks} non-English sorts compared with TanStack 9.3.8, ${bad} different`)
