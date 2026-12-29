import { beforeEach, expect, test, vi } from 'vitest'
import { EngineTable } from '../src/engine/client.ts'
import { attempt, memoryBytes, openTables, stop } from '../src/engine/instance.ts'
import { crash } from './crash.ts'

const all = (t: EngineTable, n: number) => [...t.window('sorted', 0, n)]
const up = (slot: number) => ({ slot, desc: false, missingFirst: false })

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
  expect(() => new EngineTable(1)).toThrow('hemotable needs WebAssembly')
  expect(() => attempt('q', () => new EngineTable(1))).toThrow('hemotable needs WebAssembly')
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
test('half a character is refused wherever it stands', () => {
  const accepts = (...words: Array<string>) => new EngineTable(words.length).setText(0, (i) => words[i]!, true)
  expect(accepts('a\uD83Db')).toBe(false)
  expect(accepts('x', '\uDE00')).toBe(false)
  expect(accepts('x\uD83D', '', '\uDE00')).toBe(false)
  expect(accepts(...Array.from({ length: 4095 }, () => 'x'), '\uD83D', '\uDE00')).toBe(false)
  expect(accepts('😀', '😀')).toBe(true)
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
test('running out of memory is thrown without a retry, and the engine lives on', () => {
  const t = new EngineTable(2 ** 32 - 1)
  for (const count of [2 ** 30 - 1, 2 ** 30, 2 ** 32 - 1]) {
    let runs = 0
    expect(() => attempt('q', () => { runs++; t.window('filtered', 0, count) })).toThrow('out of memory')
    expect([runs, t.lost]).toEqual([1, false])
  }
  expect([...t.window('filtered', 7, 2)]).toEqual([7, 8])
})
