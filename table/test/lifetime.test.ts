// When a table gives up its memory in the engine, and that it works again after that.
import v8 from 'node:v8'
import vm from 'node:vm'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { EngineTable } from '../src/engine/client.ts'
import { host, memoryBytes, openTables, stop } from '../src/engine/instance.ts'
import { crash } from './crash.ts'
import { columns, ids, numbered, people, settle, values } from './helpers.ts'
import { constructTable } from './table.ts'

const byName = (desc = false) => [{ id: 'name', desc }]
const sorted = (options: object = {}) => constructTable({ data: people, columns, initialState: { sorting: byName() }, ...options })
const change = (table: any, options: object) => table.setOptions((old: any) => ({ ...old, ...options }))
const memory = () => [openTables(), memoryBytes()]
const { server } = host

beforeEach(() => { stop(); host.server = false })
afterEach(() => { host.server = server; vi.restoreAllMocks() })

test('a disposed table gives up its memory and can be read again', () => {
  const table = sorted()
  expect(ids(table)).toBe('2 0 1')
  table.dispose(); table.dispose()
  expect(memory()).toEqual([0, 0])
  table.setSorting(byName(true))
  expect(ids(table)).toBe('1 0 2')
  table.dispose()
})
test('a table that was never read, or is not sorted, can be disposed too', () => {
  const { dispose } = sorted(), plain = constructTable({ data: people, columns })
  dispose(); plain.getRowModel(); plain.dispose()
  expect([ids(plain), memory()]).toEqual(['0 1 2', [0, 0]])
})
test.each<[string, (table: any) => unknown]>([
  ['dispose()', (table) => table.dispose()], ['a crash', () => expect(crash).toThrow('crashed')], ['the end of a task on a server', () => settle()],
])('all pages agree after %s, also if a custom sort function finds more values by then', async (_, end) => {
  host.server = true
  const byB = (a: any, b: any) => (a.getValue('b') ?? 0) - (b.getValue('b') ?? 0), a = { accessorKey: 'a', sortFn: byB }
  const table = constructTable({ data: [2, 5, 3, 4, 6, 1].map((b) => ({ a: 1, b })), columns: [a], initialState: { sorting: [{ id: 'a', desc: false }], pagination: { pageIndex: 0, pageSize: 2 } } })
  const read = (pageIndex: number) => { table.setPageIndex(pageIndex); return ids(table) }
  const whole = () => table.getSortedRowModel().rows.map((row: any) => row.id).join(' '), places = () => table.getCoreRowModel().rows.map((row: any) => row.getDisplayIndex()).join(' ')
  expect([ids(table), whole(), places()]).toEqual(['0 1', '0 1 2 3 4 5', '0 1 2 3 4 5'])
  change(table, { columns: [a, { accessorKey: 'b' }] })
  await end(table)
  expect(table.getVisibleRows(2, 6).map((row: any) => row.id).join(' ')).toBe('2 3 1 4')
  expect([ids(table), read(1), read(2), read(0), whole(), places()]).toEqual(['5 0', '2 3', '1 4', '5 0', '5 0 2 3 1 4', '1 4 2 3 5 0'])
})
test('a table that is sorted by a built-in function keeps its models when its memory is taken again', () => {
  const table = sorted({ initialState: { sorting: byName(), pagination: { pageIndex: 0, pageSize: 2 } } }), models = () => [table.getSortedRowModel(), table.getRowModel()], before = models()
  table.dispose()
  expect([table.getVisibleRows(2, 3)[0].id, openTables()]).toEqual(['1', 1])
  models().forEach((model, i) => expect(model).toBe(before[i]))
})
test('disposing one table leaves the others their data and their order', () => {
  const [first, second] = [sorted({ initialState: { sorting: byName(), pagination: { pageIndex: 0, pageSize: 2 } } }), sorted()]
  expect([ids(first), ids(second), openTables()]).toEqual(['2 0', '2 0 1', 2])
  const work = (['setText', 'rankText', 'sort'] as const).map((name) => vi.spyOn(EngineTable.prototype, name))
  second.dispose()
  first.nextPage()
  expect([ids(first), openTables(), memoryBytes() > 0]).toEqual(['1', 1, true])
  expect(work.map((call) => call.mock.calls.length)).toEqual([0, 0, 0])
  expect([ids(second), first.dispose(), openTables()]).toEqual(['2 0 1', undefined, 0])
})
test('a table can be disposed by its own sort function, filter function and accessor', () => {
  let live = true
  const end = () => { if (live) table.dispose() }
  const byAge = (a: any, b: any) => { end(); return a.getValue('age') - b.getValue('age') }
  const table = constructTable({
    data: numbered(6), columns: [{ id: 'age', sortFn: byAge, accessorFn: (row: any) => { end(); return row.age } }, { accessorKey: 'name', filterFn: (row: any) => { end(); return row.index > 1 } }],
    initialState: { sorting: [{ id: 'age', desc: true }], columnFilters: [{ id: 'name', value: 1 }], pagination: { pageIndex: 0, pageSize: 3 } },
  })
  expect([ids(table), memory()]).toEqual(['5 4 3', [0, 0]])
  live = false
  table.nextPage()
  expect([ids(table), openTables()]).toEqual(['2', 1])
})
test('a table can be disposed by its own subscriber, also during a read', () => {
  const table = sorted(), other = sorted()
  table.store.subscribe(table.dispose)
  expect([ids(table), ids(other), openTables()]).toEqual(['2 0 1', '2 0 1', 2])
  table.setSorting(byName(true))
  expect([openTables(), ids(table), openTables()]).toEqual([1, '1 0 2', 2])
  let done = false
  const sortFn = (a: any, b: any) => { if (!done) { done = true; reading.setGlobalFilter(''); reading.setGlobalFilter('m') } return a.index - b.index }
  const reading = constructTable({ data: people, columns: [{ accessorKey: 'name', sortFn }], initialState: { sorting: byName(true) } })
  reading.store.subscribe(reading.dispose)
  expect([ids(reading), openTables()]).toEqual(['2 1 0', 2])
  expect([ids(reading), openTables()]).toEqual(['2 0', 3])
})
test('all tables can be disposed after one of them crashed the engine', () => {
  const tables = [sorted(), sorted(), sorted({ initialState: { columnFilters: [{ id: 'name', value: 'm' }] } })]
  expect(tables.map(ids)).toEqual(['2 0 1', '2 0 1', '0 2'])
  expect(crash).toThrow('crashed')
  expect(memory()).toEqual([0, 0])
  // Only one of them is read again, so the others are lost when they are disposed.
  tables[0].setSorting(byName(true))
  expect([ids(tables[0]), openTables()]).toEqual(['1 0 2', 1])
  for (const table of tables.toReversed()) table.dispose()
  expect(memory()).toEqual([0, 0])
  for (const table of tables) table.setSorting([{ id: 'age', desc: true }])
  expect([...tables.map(ids), openTables()]).toEqual(['0 2 1', '0 2 1', '0 2', 3])
  for (const table of tables) table.dispose()
  expect(memory()).toEqual([0, 0])
})
test('replaced data leaves the engine at once', () => {
  const table = sorted()
  table.getRowModel()
  change(table, { data: numbered(12) })
  expect(memory()).toEqual([0, 0])
  expect([table.getRowModel().rows.length, openTables()]).toEqual([12, 1])
})

v8.setFlagsFromString('--expose_gc')
const gc = vm.runInNewContext('gc') as () => void
/** Waits until nobody holds a table in the engine. */
const collected = async (left = 0) => { for (let i = 0; i < 20 && openTables() > left; i++) { gc(); await settle() } }
test('a table nobody holds is collected', async () => {
  (() => { ids(sorted()) })()
  await collected()
  expect(memory()).toEqual([0, 0])
})
test('a table nobody holds is collected, whatever happened to it', async () => {
  const stays = sorted();
  (() => {
    let done = false
    const visit = (table: any) => { if (!done) { done = true; change(table, { data: numbered(4) }); table.getRowCount() } }
    const lives: Array<(table: any) => void> = [
      (table) => change(table, { data: numbered(30) }), (table) => { table.setColumnFilters([{ id: 'name', value: 'a' }]); ids(table); table.setGlobalFilter('4') },
      (table) => { table.dispose(); ids(table) }, () => { expect(crash).toThrow('crashed') }, (table) => table.store.subscribe(() => ids(table)), (table) => { table.setSorting([]); table.setPageIndex(1); ids(table); table.setSorting(byName()) },
      (table) => change(table, { columns: [{ accessorKey: 'name', sortFn: (a: any, b: any) => { visit(table); return a.index - b.index } }, { accessorKey: 'age', filterFn: () => true }] }),
    ]
    for (const live of lives) {
      const table = sorted({ initialState: { sorting: byName(), pagination: { pageIndex: 0, pageSize: 2 } } })
      ids(table); live(table); table.setSorting(byName(true)); ids(table); table.getRow('0').getAllCells()[0].getValue()
    }
  })()
  expect([ids(stays), openTables() > 1]).toEqual(['2 0 1', true])
  await collected(1)
  expect([openTables(), ids(stays)]).toEqual([1, '2 0 1'])
  stays.dispose()
  expect(memory()).toEqual([0, 0])
})
test('a disposed table that is collected leaves the tables that came after it alone', async () => {
  (() => { const table = sorted(); ids(table); table.dispose() })()
  const table = sorted()
  expect(ids(table)).toBe('2 0 1')
  for (let i = 0; i < 5; i++) { gc(); await settle() }
  expect(openTables()).toBe(1)
  table.dispose()
})
test('many tables that nobody disposes are all collected', async () => {
  let most = 0
  for (let round = 0; round < 5; round++) {
    (() => { for (let i = 0; i < 200; i++) ids(sorted()) })()
    most = Math.max(most, openTables())
    await collected()
    expect(memory()).toEqual([0, 0])
  }
  expect(most).toBe(200)
})

test('on a server the memory is given up when the task ends', async () => {
  host.server = true
  const table = sorted()
  expect([ids(table), openTables()]).toEqual(['2 0 1', 1])
  await settle()
  expect([memory(), ids(table)]).toEqual([[0, 0], '2 0 1'])
  table.setSorting(byName(true))
  expect([ids(table), openTables()]).toEqual(['1 0 2', 1])
  await settle()
  expect(memory()).toEqual([0, 0])
})
test('on a server many tables are gone after their task, although somebody still holds them', async () => {
  host.server = true
  const tables = Array.from({ length: 300 }, () => sorted())
  for (const table of tables) ids(table)
  expect(openTables()).toBe(300)
  await settle()
  expect(memory()).toEqual([0, 0])
  tables[7].setSorting(byName(true))
  expect([ids(tables[7]), ids(tables[8])]).toEqual(['1 0 2', '2 0 1'])
})
test('on a server a table may be disposed, read again or get new data before its task ends', async () => {
  host.server = true
  const table = sorted(), other = sorted()
  ids(table); ids(other); table.dispose(); other.dispose()
  table.setSorting(byName(true))
  expect([ids(table), openTables()]).toEqual(['1 0 2', 1])
  change(other, { data: values('b', 'a').map(({ v }) => ({ name: v })) })
  expect([ids(other), openTables()]).toEqual(['1 0', 2])
  // A promise does not end the task.
  await undefined
  expect(openTables()).toBe(2)
  await settle()
  table.setSorting(byName()); other.setSorting(byName(true))
  expect([memory(), ids(table), ids(other)]).toEqual([[0, 0], '2 0 1', '0 1'])
})
test('on a server no timer keeps the process alive', () => {
  host.server = true
  const timers: Array<NodeJS.Timeout> = [], start = globalThis.setTimeout
  vi.spyOn(globalThis, 'setTimeout').mockImplementation(((...args: Parameters<typeof start>) => { const timer = start(...args); timers.push(timer); return timer }) as typeof start)
  for (let i = 0; i < 3; i++) ids(sorted())
  expect(timers.map((timer) => timer.hasRef())).toEqual([false])
})
