import { beforeEach, expect, test, vi } from 'vitest'
import { EngineTable } from '../src/engine/client.ts'
import { attempt, engine, memoryBytes, openTables, stop } from '../src/engine/instance.ts'
import { crash, fill } from './crash.ts'

const all = (t: EngineTable, n: number) => [...t.window('sorted', 0, n)]
const up = (slot: number) => ({ slot, desc: false, missingFirst: false })
const thrown = (work: () => unknown): any => { try { work() } catch (error) { return error } }

beforeEach(stop)

test('text in any script sorts and is found', () => {
  const words = ['Åsa', 'zoë', 'åsa', '😀', '日本', 'Abe']
  const t = new EngineTable(6)
  expect(t.setText(0, (i) => words[i]!, true)).toBe(true)
  t.rankText(0, 0, false)
  expect(t.sort([{ slot: 0, desc: false, missingFirst: false }])).toBe(6)
  expect(all(t, 6)).toEqual([5, 1, 0, 2, 4, 3])
  t.findText(0, 0, 'ås'); t.filter([0]); t.sort([])
  expect(all(t, 6)).toEqual([0, 2])
})
test('text with half a character is refused, even when the next row completes it', () => {
  expect(new EngineTable(2).setText(0, (i) => ['\uD83D', '\uDE00'][i]!, false)).toBe(false)
})
test('a reader may open another table halfway through', () => {
  const t = new EngineTable(50_000)
  t.setText(0, (i) => { if (i === 100) new EngineTable(1_000_000).rankNumbers(0, new Float64Array(1_000_000)); return String(i % 7) }, false)
  t.findText(0, 0, '3')
  expect(t.filter([0])).toBe(7143)
})
test('a crash starts a fresh engine and repeats the work once', () => {
  const old = new EngineTable(1)
  let runs = 0
  expect(attempt('sort by name', () => { if (++runs === 1) crash(); return 'done' })).toBe('done')
  expect([runs, old.lost]).toEqual([2, true])
})
test('a second crash is thrown with the query', () => {
  expect(() => attempt('sort by name', crash)).toThrow('sort by name')
  const crashed = thrown(() => attempt('sort by name', crash)).cause
  expect(crashed.message).toBe('The table engine crashed.')
  expect(crashed.cause).toBeInstanceOf(WebAssembly.RuntimeError)
})
test('an ordinary error passes through without a retry', () => {
  let runs = 0
  expect(() => attempt('q', () => { runs++; throw new Error('mine') })).toThrow('mine')
  expect(runs).toBe(1)
})
test('5,000 openings leave memory flat, and closing the last table drops the engine', () => {
  const use = () => { const t = new EngineTable(1000); t.rankNumbers(0, new Float64Array(1000)); t.drop() }
  const keep = new EngineTable(1)
  for (let i = 0; i < 100; i++) use()
  const before = memoryBytes()
  for (let i = 0; i < 5000; i++) use()
  expect(memoryBytes()).toBe(before)
  keep.drop()
  expect([openTables(), memoryBytes()]).toEqual([0, 0])
})
test('a browser without WebAssembly gets a clear error', () => {
  vi.stubGlobal('WebAssembly', undefined)
  expect(() => new EngineTable(1)).toThrow('needs WebAssembly')
  expect(() => attempt('q', () => new EngineTable(1))).toThrow('needs WebAssembly')
  vi.unstubAllGlobals()
})

test('a page whose security policy blocks WebAssembly is told what to allow', async () => {
  const blocked = new Error('blocked by CSP')
  vi.resetModules()
  vi.stubGlobal('WebAssembly', { Module: class { constructor() { throw blocked } } })
  const fresh = await import('../src/engine/client.ts')
  expect(() => new fresh.EngineTable(1)).toThrow(expect.objectContaining({ message: expect.stringContaining("'wasm-unsafe-eval' to script-src"), cause: blocked }))
  vi.unstubAllGlobals()
})
test('numbers sort in both directions, with missing values on either side', () => {
  const t = new EngineTable(5)
  t.rankNumbers(0, Float64Array.of(3, 0, -1, 3, 0), Uint8Array.of(0, 1, 0, 0, 1))
  const sorted = (desc: boolean, missingFirst: boolean) => { t.sort([{ slot: 0, desc, missingFirst }]); return all(t, 5) }
  expect(sorted(false, false)).toEqual([2, 0, 3, 1, 4])
  expect(sorted(true, false)).toEqual([0, 3, 2, 1, 4])
  expect(sorted(false, true)).toEqual([1, 4, 2, 0, 3])
  expect(sorted(true, true)).toEqual([1, 4, 0, 3, 2])
})
test('only the given part of a larger array is copied', () => {
  const t = new EngineTable(2)
  t.rankNumbers(0, Float64Array.of(9, 9, 2, 1, 9).subarray(2, 4))
  t.sort([up(0)])
  expect(all(t, 2)).toEqual([1, 0])
})
test('ranks and marks made in JavaScript combine with those of the engine', () => {
  const t = new EngineTable(6)
  t.setText(0, (i) => ['a10', 'a9', 'b1', 'a9', 'b2', 'c'][i]!, false)
  t.rankText(0, 0, true)
  t.setRanks(1, Uint32Array.of(0, 0, 0, 1, 1, 1), 2)
  expect(t.sort([{ ...up(1), desc: true }, up(0)])).toBe(6)
  expect(all(t, 6)).toEqual([3, 4, 5, 1, 0, 2])
  t.findText(0, 0, 'b'); t.findText(0, 0, 'c', true)
  t.setMark(1, Uint8Array.of(1, 0, 1, 0, 0, 0)); t.setMark(1, Uint8Array.of(0, 0, 0, 0, 0, 1), true)
  expect(t.filter([0, 1])).toBe(2)
  expect(t.sort([{ ...up(0), desc: true }])).toBe(2)
  expect(all(t, 6)).toEqual([5, 2])
  expect([...t.window('filtered', 0, 6)]).toEqual([2, 5])
})
test('a window is cut to the rows that exist', () => {
  const t = new EngineTable(5)
  expect([...t.window('filtered', 3, 1e9)]).toEqual([3, 4])
  expect([...t.window('filtered', 9, 2)]).toEqual([])
  expect([...t.window('filtered', -2, 5)]).toEqual([0, 1, 2])
  expect([...t.window('filtered', -9, 5)]).toEqual([])
  expect([...t.window('filtered', 0, NaN)]).toEqual([])
  expect([...t.window('filtered', 1, Infinity)]).toEqual([1, 2, 3, 4])
  expect([...new EngineTable(0).window('sorted', 0, 10)]).toEqual([])
})
test('long columns that mix scripts give the answers of plain JavaScript', () => {
  // ΟΔΟΣ ends in another letter when lower-cased alone, and İ grows by one unit. The rows with Plain fill whole batches.
  const some = ['Abe', 'zoë', 'ΟΔΟΣ', 'İzmir', '日本', '😀b', '\uFB01n', '', 'SMITH'], rows = 20_000
  const words = Array.from({ length: rows }, (_, i) => (i > 4000 && i < 13_000 ? 'Plain' : some[i % some.length]!) + (i * 7919) % 1000)
  for (const fold of [true, false]) {
    const seen = words.map((w) => (fold ? w.toLowerCase() : w)), t = new EngineTable(rows)
    expect(t.setText(0, (i) => words[i]!, fold)).toBe(true)
    t.rankText(0, 0, false); t.sort([up(0)])
    expect(all(t, rows)).toEqual(seen.map((_, i) => i).sort((a, b) => (seen[a]! < seen[b]! ? -1 : seen[a]! > seen[b]! ? 1 : a - b)))
    for (const needle of ['ς1', 'i̇z', '日', '😀b7', 'plain', 'P']) {
      t.findText(0, 0, needle); t.filter([0])
      expect([...t.window('filtered', 0, rows)], needle).toEqual(seen.flatMap((w, i) => (w.includes(needle) ? [i] : [])))
    }
  }
})
test('a column that is ASCII until its last row is copied right, and what was copied before that row is given back', () => {
  const rows = 10_000, words = Array.from({ length: rows }, (_, i) => (i === rows - 1 ? 'Åsa' : `Name ${i % 10}`)), t = new EngineTable(rows)
  for (const fold of [true, false]) {
    expect(t.setText(0, (i) => words[i]!, fold)).toBe(true)
    t.findText(0, 0, fold ? 'åsa' : 'Åsa'); t.filter([0])
    expect([...t.window('filtered', 0, rows)]).toEqual([rows - 1])
    t.findText(0, 0, fold ? 'name 7' : 'Name 7')
    expect(t.filter([0])).toBe(1000)
  }
  const before = memoryBytes()
  for (let i = 0; i < 200; i++) t.setText(0, (row) => words[row]!, true)
  expect(memoryBytes()).toBe(before)
})
test('half a character is refused wherever it stands', () => {
  const accepts = (...words: Array<string>) => new EngineTable(words.length).setText(0, (i) => words[i]!, true)
  expect(accepts('a\uD83Db')).toBe(false)
  expect(accepts('x', '\uDE00')).toBe(false)
  expect(accepts('x\uD83D', '', '\uDE00')).toBe(false)
  expect(accepts(...Array.from({ length: 4095 }, () => 'x'), '\uD83D', '\uDE00')).toBe(false)
  expect(accepts('😀', '😀')).toBe(true)
})
test('long text goes over in several parts, and every row keeps its own', () => {
  // Each long one starts a new part, some are longer than a part, and lower-casing makes İ longer.
  const long = (text: string, times: number) => text.repeat(times), marks = ['q0', 'q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7']
  const words = [long('x', 700_000), long('É', 600_000), '', long('İ', 600_000), long('Y', 1_500_000), long('😀', 400_000), 'Z', long('x', 700_000)].map((text, i) => text && text + marks[i])
  for (const [fold, some] of [[true, words], [false, words], [true, words.map((text) => text.replace(/[^\0-\x7f]/g, 'a'))]] as const) {
    const seen = some.map((text) => (fold ? text.toLowerCase() : text)), t = new EngineTable(some.length)
    expect(t.setText(0, (i) => some[i]!, fold)).toBe(true)
    t.rankText(0, 0, false); t.sort([up(0)])
    expect(all(t, some.length)).toEqual(seen.map((_, i) => i).sort((a, b) => (seen[a]! < seen[b]! ? -1 : seen[a]! > seen[b]! ? 1 : a - b)))
    for (const [row, mark] of marks.entries()) {
      t.findText(0, 0, mark); t.filter([0])
      expect([...t.window('filtered', 0, some.length)], mark).toEqual(some[row] ? [row] : [])
    }
  }
})
test('half a character is refused where a part of long text ends, and a whole one is not', () => {
  const x = 'x'.repeat(600_000), accepts = (...words: Array<string>) => new EngineTable(words.length).setText(0, (i) => words[i]!, true)
  expect(accepts(x + '\uD83D', '\uDE00' + x)).toBe(false)
  expect(accepts(x, x + '\uD83D', '', '\uDE00')).toBe(false)
  expect(accepts(x + x, '\uDE00')).toBe(false)
  expect(accepts(x + '😀', '😀' + x)).toBe(true)
})
test('rows whose text together is longer than any string can be are searched', () => {
  const shared = 'x'.repeat(140_000) + 'Needle', t = new EngineTable(4096)
  expect(t.setText(0, (i) => (i === 7 ? shared + 7 : shared), true)).toBe(true)
  t.findText(0, 0, 'needle7')
  expect([t.filter([0]), ...t.window('filtered', 0, 2)]).toEqual([1, 7])
})
test('a table can be dropped twice, and after its engine is gone', () => {
  const keep = new EngineTable(1), t = new EngineTable(1)
  t.drop(); t.drop()
  expect([openTables(), t.lost, keep.lost]).toEqual([1, true, false])
  // The engine gives the place of a dropped table to the next one, which must not be reachable through the old one.
  const next = new EngineTable(1)
  t.drop()
  expect(() => t.rankNumbers(0, new Float64Array(1))).toThrow('gone')
  expect([openTables(), next.lost]).toEqual([2, false])
  stop()
  const fresh = new EngineTable(1)
  next.drop()
  expect([openTables(), next.lost, fresh.lost]).toEqual([1, true, false])
})
test('work whose table was lost to a crash inside a reader is repeated', () => {
  let crashes = 0
  const inner = () => attempt('inner', () => { if (++crashes === 1) crash() })
  expect(attempt('outer', () => {
    const t = new EngineTable(3)
    t.setText(0, (i) => { if (i === 1) inner(); return 'cab'[i]! }, false)
    t.rankText(0, 0, false); t.sort([up(0)])
    return all(t, 3)
  })).toEqual([1, 2, 0])
})
test('a call the engine refuses is thrown with its name and code', () => {
  const t = new EngineTable(2)
  expect(() => t.rankNumbers(0, new Float64Array(3))).toThrow('ht_rank_numbers failed with -2')
  expect(() => t.filter([5])).toThrow('ht_filter failed with -1')
  expect(() => t.setMark(65_536, new Uint8Array(2))).toThrow('ht_mark_set failed with -1')
})
test('a refused call gives back the memory it borrowed', () => {
  const t = new EngineTable(2), refuse = () => { expect(() => t.rankNumbers(0, new Float64Array(100_000))).toThrow('failed with -2') }
  refuse()
  const before = memoryBytes()
  for (let i = 0; i < 100; i++) refuse()
  expect(memoryBytes()).toBe(before)
})
test('a search for half a character is refused and leaves the mark as it was', () => {
  const t = new EngineTable(3)
  t.setText(0, (i) => ['😀', '\uFFFD', 'x'][i]!, false)
  expect(t.findText(0, 0, 'x')).toBe(true)
  expect([t.findText(0, 0, '\uD83D'), t.findText(0, 0, '\uDE00')]).toEqual([false, false])
  expect(t.filter([0])).toBe(1)
  expect(t.findText(0, 0, '😀')).toBe(true)
})
test('running out of memory is thrown without a retry, and the engine lives on', () => {
  const t = new EngineTable(2 ** 32 - 1)
  for (const count of [2 ** 30 - 1, 2 ** 30, 2 ** 32 - 1]) {
    let runs = 0
    expect(() => attempt('q', () => { runs++; t.window('filtered', 0, count) })).toThrow('out of memory')
    expect([runs, t.lost]).toEqual([1, false])
  }
  expect([...t.window('filtered', 7, 2)]).toEqual([7, 8])
})

test('a crash halfway through a call drops the engine, also outside attempt', () => {
  const t = new EngineTable(100_000), other = new EngineTable(1), { x } = engine()
  fill(1_000_000)
  const crashed = thrown(() => t.rankNumbers(0, new Float64Array(100_000)))
  expect(crashed.message).toBe('The table engine crashed.')
  expect(crashed.cause).toBeInstanceOf(WebAssembly.RuntimeError)
  expect([t.lost, other.lost, memoryBytes()]).toEqual([true, true, 0])
  // Cleaning up on the dead engine must not hide why it died.
  expect(thrown(() => x.blood_free(0xfffffff0, 16))).toBe(crashed)
  new EngineTable(1).rankNumbers(0, new Float64Array(1))
})
test('work that drops its table on the way out is still repeated after a crash', () => {
  let runs = 0
  expect(attempt('q', () => {
    const t = new EngineTable(100_000)
    try {
      if (++runs === 1) fill(1_000_000)
      t.rankNumbers(0, new Float64Array(100_000))
      return t.sort([up(0)])
    } finally { t.drop() }
  })).toBe(100_000)
  expect([runs, openTables()]).toEqual([2, 0])
})
test('running out of stack inside the engine is a crash too', () => {
  const t = new EngineTable(3), values = new Float64Array(3)
  // Calls the engine at every depth on the way back, so some call gets in and then runs out.
  const dig = (): void => { try { dig() } catch { t.rankNumbers(0, values) } }
  thrown(dig)
  expect(t.lost).toBe(true)
  new EngineTable(3).rankNumbers(0, values)
})
test('a crash in an engine that was already replaced leaves the new one alone', () => {
  const { x, handle } = engine()
  stop()
  const t = new EngineTable(1)
  expect(() => x.ht_rank_numbers(handle, 0, 0, 0, 8, 0, 0)).toThrow('crashed')
  expect(t.lost).toBe(false)
})
test('a trap in WebAssembly of the user passes through, and the engine stays', () => {
  // One exported function, f, whose body is `unreachable`.
  const bytes = Uint8Array.of(0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 96, 0, 0, 3, 2, 1, 0, 7, 5, 1, 1, 102, 0, 0, 10, 5, 1, 3, 0, 0, 11)
  const { f } = new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports as { f(): string }
  const t = new EngineTable(1)
  let runs = 0
  expect(thrown(() => attempt('q', () => { runs++; t.setText(0, () => f(), false) }))).toBeInstanceOf(WebAssembly.RuntimeError)
  expect([runs, t.lost]).toEqual([1, false])
})
test('work that keeps using a lost table is thrown with the query', () => {
  const t = new EngineTable(1)
  t.drop()
  const error = thrown(() => attempt('sort by name', () => t.sort([])))
  expect(error.message).toContain('sort by name')
  expect(error.cause.message).toBe('The engine of this table is gone.')
})
