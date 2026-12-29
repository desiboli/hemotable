import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import * as tanstack from 'table-v9-latest'
import * as store from 'table-v9-latest/store-reactivity-bindings'
import { constructTable } from '../../table/src/index.ts'
import { page } from '../src/readme.ts'
import { scenarios } from '../src/scenarios/index.ts'
import { pageScenarios } from '../src/scenarios/pages.ts'
import { step1 } from '../src/step1.ts'
import { isSwapped } from '../src/summary.ts'
import { withLists, withoutSaved, withRows } from '../src/variants.ts'
import type { Scenario } from '../src/types.ts'

const folder = path.join(import.meta.dirname, '../out/step-1')

test('the results page is what the files next to it give', () => {
  assert.equal(readFileSync(path.join(folder, 'README.md'), 'utf8'), page(folder))
})

/** These were measured before the order was swapped. Empty this list after the full run. */
const unswapped: ReadonlyArray<string> = ['scenarios.json', 'pages.json']
for (const file of ['scenarios.json', 'lists.json', 'pages.json', 'rows.json', 'fresh.json'])
  test(`${unswapped.includes(file) ? 'not yet: ' : ''}each contender goes first in half of the runs of every case in ${file}`, () => {
    assert.equal(isSwapped(JSON.parse(readFileSync(path.join(folder, file), 'utf8')).rows), !unswapped.includes(file))
  })

// All that follows uses files that are made here, so that new measurements do not change it.
const about = { startedAt: '2026-01-01T10:00:00.000Z', finishedAt: '2026-01-01T11:00:00.000Z', machine: 'M', cores: 8, system: 'S 1', chromium: '1.0', tanstack: '9.3.8', table: 'aaa' }
const time = (ms: number) => ({ ms, min: ms, max: ms, samples: 5, hash: 1 })
/** TanStack takes twice as long as we do, everywhere. */
const rowsOf = (all: ReadonlyArray<Scenario>) => all.flatMap(({ id, title, unit, sizes }) => sizes.map((size) => (
  { id, title, unit, size, load: 2, tanstack: time(2), hemotable: time(1), again: { hemotable: time(1), tanstack: time(2) }, same: true })))
const gate = () => ({ ...about, size: 100_000, limit: 1.2, passed: true, tasks: ['page-open', 'page-flip'].map((id) => ({ id, load: [2], ratio: 1, spike: [1], hemotable: [1], same: true })) })
const colds = () => [100, 1_000, 10_000, 100_000].map((size) => ({ size, load: 2, tanstack: [2], hemotable: [1], engine: [1], again: { tanstack: [2], hemotable: [1], engine: [1] } }))
const made = (): Record<string, any> => ({
  'scenarios.json': { ...about, rows: rowsOf(step1.map((id) => scenarios.find((scenario) => scenario.id === id)!)) },
  'lists.json': { ...about, rows: rowsOf(withLists) },
  'pages.json': { ...about, rows: rowsOf(pageScenarios) },
  'rows.json': { ...about, rows: rowsOf(withRows) },
  'fresh.json': { ...about, rows: rowsOf(withoutSaved) },
  'cold-start.json': { ...about, pages: 1, rows: colds() },
  'kept-table.json': { ...about, rows: (['tanstack', 'hemotable'] as const).map((role) => ({ id: 'core-flat', size: 1_000, role, load: 2, asIs: [2], kept: [1] })) },
  'gate-1.json': gate(),
  'size.json': { startedAt: about.startedAt, table: 'aaa', tanstack: '9.3.8', bytes: { hemotable: 3_000, tanstack: { 'Core table only': 500, 'Sort, filter and paginate': 1_000, Everything: 2_000 } } },
})
/** The page about these files with something changed. */
function pageOf(change: (files: Record<string, any>) => void = () => {}): string {
  const files = made(), to = mkdtempSync(path.join(os.tmpdir(), 'bench-'))
  change(files)
  try {
    for (const [file, data] of Object.entries(files)) writeFileSync(path.join(to, file), JSON.stringify(data))
    return page(to)
  } finally { rmSync(to, { recursive: true }) }
}
/** Gives a case of a file these times of ours, one for each pass. TanStack takes 2. */
function set({ rows }: any, id: string, first: number, second = first): void {
  const row = rows.findLast((each: any) => each.id === id)
  row.hemotable = time(first)
  row.again.hemotable = time(second)
}
const line = (text: string, start: string) => text.split('\n').find((each) => each.startsWith(start)) ?? assert.fail(`No line starts with ${start}`)

for (const file of ['scenarios.json', 'lists.json', 'pages.json', 'rows.json', 'fresh.json', 'cold-start.json', 'kept-table.json', 'gate-1.json'])
  test(`no page is written if ${file} was not finished`, () => {
    assert.throws(() => pageOf((files) => { delete files[file].finishedAt }), new RegExp(`${file} was not finished`))
  })

for (const [file, at, missing] of [['scenarios.json', 2, 'search-as-you-type 10000'], ['lists.json', 41, 'filter-inDateRange\\+lists 100000'], ['pages.json', 4, 'page-sort-number 100000'], ['rows.json', 20, 'page-filter-intl\\+rows 1000000'], ['fresh.json', 13, 'page-filter-intl\\+fresh 1000000'], ['cold-start.json', 1, 'page-open 1000']] as const) {
  test(`no page is written if ${file} lacks a case`, () => {
    assert.throws(() => pageOf((files) => { files[file].rows.splice(at, 1) }), new RegExp(`${file}.*${missing}`))
  })
  test(`no page is written if ${file} has a case twice`, () => {
    assert.throws(() => pageOf((files) => { files[file].rows.splice(at, 0, files[file].rows[at]) }), new RegExp(file))
  })
}

test('no page is written without a run of the gate, or from files of two browsers', () => {
  assert.throws(() => pageOf((files) => { delete files['gate-1.json'] }), /no run of the gate/)
  assert.throws(() => pageOf((files) => { files['lists.json'].chromium = '2.0' }), /differ in chromium/)
})

test('if we win everything, the page names no loss', () => {
  const text = pageOf()
  assert.match(line(text, "| 42 of TanStack's 71 scenarios"), /\| 42 \| 0 \| 0 \|/)
  for (const kind of ['In its scenarios, at any size', 'With both lists read', 'In the page tasks', 'In the page tasks with all rows read', 'Without saved work', 'In the first table of a new page'])
    assert.deepEqual(text.split('\n').filter((each) => each.startsWith(`- **${kind}:**`)), [`- **${kind}:** none.`, `- **${kind}:** none.`])
})

test('the page stays true when a win turns into a loss', () => {
  const text = pageOf((files) => { for (const id of ['growing-log+lists', 'paginate+lists']) set(files['lists.json'], id, 4, 5) })
  assert.match(line(text, '| **The same, with the lists'), /\| 40 \| 0 \| \*\*2\*\* \|/)
  assert.match(line(text, '- **With both lists read:**'), /`growing-log` at 100,000 rows at start \(2\.00 and 2\.50\), `paginate` at 200,000 rows \(2\.00 and 2\.50\)/)
  assert.match(line(text, '- **`growing-log`'), / At 100,000 rows at start, TanStack takes 2\.00 and 2\.00 times as long as we do\. With both lists read, we take 2\.00 and 2\.50 times as long as TanStack\./)
  assert.match(line(text, '**`paginate`'), / At 200,000 rows, we take 2\.00 and 2\.50 times as long as TanStack\. Without the lists, TanStack takes 2\.00 and 2\.00 times as long as we do\./)
})

test('the page tasks with all rows read have their own count, table and losses', () => {
  const text = pageOf((files) => { set(files['rows.json'], 'page-flip+rows', 4, 5); set(files['rows.json'], 'page-open+rows', 1, 3) })
  const counts = text.split('\n').filter((each) => /^\| .*\d+ cases \|/.test(each))
  assert.match(counts[counts.findIndex((each) => each.startsWith('| 7 page tasks')) + 1]!, /getFilteredRowModel\(\)\.rows\.length.*\| 19 \| 1 \| \*\*1\*\* \|/)
  assert.match(line(text, '- **In the page tasks with all rows read:**'), /`page-flip` at 1,000,000 rows \(2\.00 and 2\.50\)/)
  assert.match(text, /in only one of the passes[^#]*\*\*In the page tasks with all rows read:\*\* `page-open` at 1,000,000 rows \(0\.50 and 1\.50\)/)
  const section = text.split('\n## ').find((each) => each.startsWith('Page tasks with all rows read'))!
  assert.equal(section.match(/^\| `page-/gm)!.length, withRows.reduce((sum, { sizes }) => sum + sizes.length, 0))
  assert.match(line(section, '| `page-flip` (saved work) | 1,000,000 rows'), /\| 0\.50 \| 0\.40 \|.*\| \*\*TanStack\*\* \| 2\.00 and 2\.00 \|$/)
  assert.doesNotMatch(text, /For the page tasks it was not measured|all rows read\.$/m)
})

test('the page also gives growing-log at its smallest size', () => {
  const text = pageOf((files) => { const row = files['scenarios.json'].rows.find((each: any) => each.id === 'growing-log'); row.hemotable = time(1.6); row.again.hemotable = time(1.25) })
  assert.match(line(text, '- **`growing-log`'), / At 100 rows at start, TanStack takes 1\.25 and 1\.60 times as long as we do\./)
})

test('the page says who is slower in each pass if the passes do not agree', () => {
  const text = pageOf((files) => { set(files['lists.json'], 'paginate+lists', 4, 1) })
  assert.match(line(text, '**`paginate`'), /we take 2\.00 times as long as TanStack in the first pass, and TanStack takes 2\.00 times as long as we do in the second\./)
})

test('no sentence about these two scenarios takes a win or a loss for granted', () => {
  for (const start of ['- **`growing-log`', '**`paginate`']) assert.doesNotMatch(line(pageOf(), start), /\b(gain|most|only [\d.]+)\b/)
})

test('the page names every case that was slower in one pass, in every table', () => {
  const text = pageOf((files) => { set(files['pages.json'], 'page-open', 3, 1); set(files['fresh.json'], 'page-flip+fresh', 1, 4) })
  assert.match(text, /in only one of the passes[^#]*\*\*In the page tasks:\*\* `page-open` at 1,000,000 rows \(1\.50 and 0\.50\)/)
  assert.match(text, /in only one of the passes[^#]*\*\*Without saved work:\*\* `page-flip` at 1,000,000 rows \(0\.50 and 2\.00\)/)
})

test('the page lists every run of the gate that failed, and takes one from another system', () => {
  const failed = { passed: false, tasks: [{ id: 'page-open', load: [2], ratio: 1.25, spike: [1], same: true }, { id: 'page-flip', load: [2], ratio: 1, spike: [1], same: true }] }
  const text = pageOf((files) => {
    files['gate-2.json'] = { ...gate(), ...failed, table: 'bbb', system: 'S 2', chromium: '2.0' }
    files['gate-10.json'] = { ...gate(), ...failed, table: 'ccc' }
  })
  assert.equal(line(text, '- **Runs that failed:**'), '- **Runs that failed:** run 2 with `bbb`, run 10 with `ccc`.')
  assert.match(line(text, '| 1 |'), /M, S 1, Chromium 1\.0 .* passed/)
  assert.match(line(text, '| 2 |'), /M, S 2, Chromium 2\.0 .*\*\*1\.250\*\*.*\*\*failed\*\*, too slow in `page-open` \|$/)
  assert.equal(line(pageOf(), '- **Runs that failed:**'), '- **Runs that failed:** none.')
})

test('the page gives the reason of a failed run of the gate', () => {
  const text = pageOf((files) => { const run = files['gate-1.json']; run.passed = false; run.tasks[1].same = false })
  assert.match(line(text, '| 1 |'), /\| \*\*failed\*\*, other output in `page-flip` \|$/)
  const both = pageOf((files) => { const run = files['gate-1.json']; run.passed = false; run.tasks[0].ratio = 2; for (const task of run.tasks) task.same = false })
  assert.match(line(both, '| 1 |'), /\| \*\*failed\*\*, too slow in `page-open`, other output in `page-open` and `page-flip` \|$/)
})

test('the page says at which sizes the first table of a page is slower', () => {
  const start = "- **The engine's start"
  assert.match(line(pageOf(), start), / By the 10% rule, we were not slower than TanStack at any of these sizes\.$/)
  assert.doesNotMatch(pageOf(), /Small tables lose/)
  const slow = (...some: Array<number>) => pageOf((files) => { for (const i of some) { const row = files['cold-start.json'].rows[i]; row.hemotable = [3]; row.again.hemotable = [4] } })
  const text = slow(0)
  assert.match(line(text, start), / By the 10% rule, we were slower at 1 of these 4 sizes: we took 1\.50 and 2\.00 times as long as TanStack at 100 rows\.$/)
  assert.match(line(slow(0, 1, 2), start), / at 3 of these 4 sizes: we took 1\.50 and 2\.00 times as long as TanStack at 100 rows, 1\.50 and 2\.00 times at 1,000 rows, and 1\.50 and 2\.00 times at 10,000 rows\.$/)
  assert.match(line(text, '| The first table of a new page'), /\| 3 \| 0 \| \*\*1\*\* \|/)
})

test('both passes of the cold start count, by the same rule as elsewhere', () => {
  const slowOnce = ({ 'cold-start.json': { rows } }: Record<string, any>) => { rows[1].hemotable = [3] }
  const text = pageOf(slowOnce)
  assert.match(line(text, '| The first table of a new page'), /\| 3 \| 1 \| 0 \|/)
  assert.match(text, /in only one of the passes[^#]*\*\*In the first table of a new page:\*\* 1,000 rows \(1\.50 and 0\.50\)/)
  assert.doesNotMatch(text, /in one pass so far/)
  // An old file has only one.
  const old = pageOf((files) => { slowOnce(files); for (const row of files['cold-start.json'].rows) delete row.again })
  assert.match(line(old, '| The first table of a new page'), /\| 3 \| 0 \| \*\*1\*\* \|/)
  assert.match(old, /in one pass so far/)
})

test('the page gives the load, and no reason for it', () => {
  const text = pageOf((files) => { files['lists.json'].rows[0].load = 0.1; files['cold-start.json'].rows[0].load = 13.9 })
  assert.match(line(text, '- **Load.**'), /0\.10 to 13\.90 .*8 cores/)
  assert.doesNotMatch(text, /Other apps/)
})

test('the download size is compared with what comes closest, and the page names what ours lacks', () => {
  assert.match(pageOf(), /\*\*3\.00 times as large\*\*/)
  const text = pageOf((files) => { files['size.json'].bytes.hemotable = 900 })
  assert.match(text, /\*\*0\.90 times as large\*\*/)
  assert.doesNotMatch(text, /We lose here|the same features/)
  assert.match(line(text, '- **That part of TanStack does more**'), /headers.*nested rows.*`getRowsInDisplayOrder`.*`mergeOptions`.*atoms/)
  assert.match(line(text, '- **"Everything"'), /headers.*none of these/)
})

test('what the page says ours lacks is there in TanStack and not in ours', () => {
  const data = [{ a: 1 }], columns = [{ id: 'a', accessorKey: 'a' }]
  const theirs = tanstack.constructTable({ data, columns, features: tanstack.tableFeatures({ coreReactivityFeature: store.storeReactivityBindings() }) } as any), ours = constructTable({ data, columns })
  for (const name of ['getHeaderGroups', 'getFooterGroups', 'getRowsInDisplayOrder', 'getMaxSubRowDepth', 'atoms']) assert.deepEqual([name, name in theirs, name in ours], [name, true, false])
  let merged = 0
  const mergeOptions = (old: object, next: object) => { merged++; return { ...old, ...next } }
  tanstack.constructTable({ data, columns, features: tanstack.tableFeatures({ coreReactivityFeature: store.storeReactivityBindings() }), mergeOptions } as any).setOptions((old: any) => ({ ...old }))
  assert.ok(merged)
  assert.throws(() => constructTable({ data, columns, mergeOptions } as any), /no mergeOptions option/)
  assert.throws(() => constructTable({ data, columns, getSubRows: () => [] } as any), /getSubRows is not supported yet/)
})

test('getRow makes and keeps the lists that the page says', () => {
  assert.match(line(pageOf(), '**`table.getRow(id)`'), /When all filters are cleared, that is the list of all rows, which we make only once until the data changes\./)
  const table: any = constructTable({ data: [{ a: 'x' }, { a: 'y' }, { a: 'xy' }], columns: [{ accessorKey: 'a', filterFn: 'includesString' }], state: { pagination: { pageIndex: 0, pageSize: 1 } }, autoResetAll: false })
  const list = () => table.getRowModel().rowsById, all = list(), search = (value: string) => table.setColumnFilters([{ id: 'a', value }])
  search('x')
  const some = list()
  assert.deepEqual([Object.keys(all), Object.keys(some)], [['0', '1', '2'], ['0', '2']])
  assert.equal(table.getRow('1').original.a, 'y')
  table.setSorting([{ id: 'a', desc: true }])
  assert.equal(list(), some)
  search('y')
  assert.notEqual(list(), some)
  search('')
  assert.equal(list(), all)
})

test('the page names the cases that kept-table.json does not have', () => {
  assert.match(line(pageOf(), 'Not measured yet:'), /`filter-arrIncludes` at 100,000, `filter-arrIncludesSome` at 100,000\./)
})
