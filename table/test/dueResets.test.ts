// When the automatic resets run, how often, and what may happen before they do.
import { afterEach, beforeEach, describe } from 'vitest'
import { host } from '../src/engine/instance.ts'
import { numbered, settle } from './helpers.ts'
import { callsOf, constructTable, expect, test, vi } from './table.ts'

const page = (pageIndex: number, pageSize = 5) => ({ pageIndex, pageSize })
const byAge = (desc = true) => [{ id: 'age', desc }], only = (value: unknown) => [{ id: 'name', value }]
const columns = [{ accessorKey: 'name', filterFn: 'includesString' }, { accessorKey: 'age', sortFn: 'basic' }]
const change = (table: any, options: object) => table.setOptions((old: any) => ({ ...old, ...options }))
const pageOf = (table: any) => table.store.state.pagination.pageIndex
/** On page 2, and read once. */
const open = async (options: object = {}) => {
  const table = constructTable({ data: numbered(30), columns, initialState: { pagination: page(2) }, ...options })
  table.getRowModel()
  await settle()
  return table
}
/** What the app hears about pages and sorting, without changing anything. */
const told = () => {
  const heard: Array<string> = []
  return { heard, onPaginationChange: (updater: any) => { heard.push(`page ${updater(page(2)).pageIndex}`) }, onSortingChange: (updater: any) => { heard.push(`sorting ${updater(byAge()).length}`) } }
}

const { server } = host
beforeEach(() => { host.server = false })
afterEach(() => { host.server = server })

test('each step that is done again asks for its own resets, in the order of TanStack', async () => {
  const data = numbered(30), cases: Array<[object, (table: any) => unknown, Array<string>]> = [
    [{}, (t) => change(t, { data: numbered(20) }), ['page 0', 'sorting 0', 'page 0', 'page 0']],
    [{}, (t) => t.setColumnFilters(only('row')), ['page 0', 'page 0']],
    [{}, (t) => t.setColumnFilters(only('nobody')), ['page 0', 'page 0']],
    [{}, (t) => change(t, { state: { sorting: byAge(false) } }), ['page 0']],
    [{ data }, (t) => { change(t, { data: numbered(3) }); change(t, { data }) }, []],
    [{}, (t) => { t.setColumnFilters(only('row')); t.setColumnFilters([]) }, ['page 0']],
    // Without rows there is nothing to sort in another way.
    [{ data: [] }, (t) => t.setColumnFilters(only('row')), ['page 0']],
    [{ manualFiltering: true }, (t) => t.setColumnFilters(only('row')), []],
    [{ manualFiltering: true }, (t) => change(t, { data: numbered(20) }), ['page 0', 'sorting 0', 'page 0']],
    [{ manualSorting: true }, (t) => change(t, { state: { sorting: byAge(false) } }), []],
    [{ manualSorting: true }, (t) => change(t, { data: numbered(20) }), ['page 0', 'sorting 0', 'page 0']],
    // Switching a step off and on again does not change what it did before.
    [{}, (t) => { change(t, { manualSorting: true }); t.getRowModel(); change(t, { manualSorting: false }) }, []],
    [{}, (t) => { change(t, { manualFiltering: true }); t.getRowModel(); change(t, { manualFiltering: false }) }, []],
    // The first time that a step runs is no change.
    [{ manualSorting: true }, (t) => change(t, { manualSorting: false }), []],
    [{ manualFiltering: true }, (t) => change(t, { manualFiltering: false }), []],
  ]
  for (const [options, act, expected] of cases) {
    const { heard, ...callbacks } = told(), table = await open({ autoResetSorting: true, state: { sorting: byAge() }, ...callbacks, ...options })
    expect(heard, String(act)).toEqual([])
    act(table)
    table.getRowModel()
    expect(heard, String(act)).toEqual([])
    await settle()
    expect(heard, String(act)).toEqual(expected)
    table.getRowModel()
    await settle()
    expect(heard, String(act)).toEqual(expected)
  }
})
test('any read of the rows that needs a step counts, and one that does not is no reason', async () => {
  const cases: Array<[(table: any) => unknown, number]> = [
    [(t) => t.getRowCount(), 0], [(t) => t.getSortedRowModel(), 0], [(t) => t.getFilteredRowModel(), 0], [(t) => t.getPageCount(), 0], [(t) => t.getRow('1'), 0],
    [(t) => t.getCoreRowModel(), 2], [(t) => t.store.state, 2], [(t) => t.getAllColumns(), 2],
  ]
  for (const [read, expected] of cases) {
    const table = await open()
    table.setColumnFilters(only('row'))
    read(table)
    await settle()
    expect(pageOf(table), String(read)).toBe(expected)
  }
})
test('the options of the moment when a reset runs decide', async () => {
  for (const [before, after, expected] of [[{}, { autoResetPageIndex: false }, 2], [{ autoResetAll: false }, { autoResetAll: true }, 0], [{ manualPagination: true }, { manualPagination: false }, 0], [{}, { autoResetAll: undefined }, 0]] as Array<[object, object, number]>) {
    const table = await open(before)
    table.setSorting(byAge())
    table.getRowModel()
    change(table, after)
    await settle()
    expect(pageOf(table)).toBe(expected)
  }
})
test('a reset looks at the page of then, and keeps its size', async () => {
  const table = await open()
  table.setSorting(byAge()); table.getRowModel(); table.setPagination(page(4, 3))
  await settle()
  expect(table.store.state.pagination).toEqual(page(0, 3))
  // On the first page there is nothing to say.
  const onPaginationChange = vi.fn(), quiet = vi.fn(), first = await open({ initialState: { pagination: page(0) }, onPaginationChange })
  first.store.subscribe(quiet)
  first.setSorting(byAge()); first.getRowModel()
  await settle()
  expect([callsOf(onPaginationChange).length, quiet.mock.calls.length]).toEqual([0, 1])
})
test('an owner that takes the reset at once hears of it once', async () => {
  const seen: Array<number> = []
  const onPaginationChange = (updater: any) => { const next = updater(table.store.state.pagination); seen.push(next.pageIndex); change(table, { state: { pagination: next } }) }
  const table = await open({ state: { pagination: page(2) }, onPaginationChange })
  change(table, { data: numbered(20) })
  expect(table.getRowModel().rows[0].id).toBe('10')
  await settle()
  expect([seen, table.getRowModel().rows[0].id]).toEqual([[0], '0'])
})
test('reset() counts as a change, as in TanStack, so that the initial page only lasts until the rows are read', async () => {
  const table = await open()
  table.setPageIndex(4); table.reset()
  expect(pageOf(table)).toBe(2)
  table.getRowModel()
  await settle()
  expect(pageOf(table)).toBe(0)
})
test('tables without pages have none after new data either', async () => {
  const table = await open({ initialState: {}, autoResetAll: true }), quiet = vi.fn()
  table.store.subscribe(quiet)
  change(table, { data: numbered(3) })
  table.getRowModel()
  await settle()
  expect([table.store.state.pagination, quiet.mock.calls.length]).toEqual([undefined, 0])
})
test('a view that gives equal settings with each render stays on its page', async () => {
  const render = () => ({ columns: columns.map((column) => ({ ...column })), state: { sorting: byAge(), columnFilters: only('row'), globalFilter: '1' } })
  const table = await open(render())
  for (let i = 0; i < 3; i++) {
    change(table, render()); table.getRowModel()
    await settle()
    expect(pageOf(table)).toBe(2)
  }
  change(table, { ...render(), state: { ...render().state, globalFilter: '2' } }); table.getRowModel()
  await settle()
  expect(pageOf(table)).toBe(0)
})

const years = (a: any, b: any) => a.getValue('age') - b.getValue('age'), grown = (row: any, id: string) => row.getValue(id) !== 3
test.each<[string, object, object, boolean]>([
  ['nothing sorted', { sorting: [] }, {}, false],
  ['a built-in sort function', { sorting: byAge() }, {}, false],
  ['a custom sort function', { sorting: byAge() }, { sortFn: years }, true],
  ['a built-in filter', { columnFilters: [{ id: 'age', value: [0, 28] }] }, {}, false],
  ['a built-in filter and a built-in sort function', { columnFilters: [{ id: 'age', value: [0, 28] }], sorting: byAge() }, {}, false],
  ['a custom filter', { columnFilters: [{ id: 'age', value: 1 }] }, { filterFn: grown }, true],
  ['a built-in global filter', { columnFilters: [], globalFilter: '2' }, {}, false],
  ['a custom global filter', { columnFilters: [], globalFilter: '2' }, { globalFilterFn: grown }, true],
])('with %s, given anew but equal, a column that has nothing to do with it does not reset the page', async (_, settings, { globalFilterFn, ...own }: any, isCustom) => {
  const age = { accessorKey: 'age', sortFn: 'basic', filterFn: 'inNumberRange', ...own }, name = { accessorKey: 'name' }, note = { id: 'note', accessorFn: (row: any) => row.age, enableGlobalFilter: false }
  const render = (...columns: Array<object>) => ({ columns, state: structuredClone(settings) }), table = await open({ data: numbered(200), globalFilterFn, ...render(name, age, note) })
  const stays = async (...columns: Array<object>) => {
    const model = table.getRowModel()
    change(table, render(...columns))
    const isKept = table.getRowModel() === model
    await settle()
    expect(pageOf(table)).toBe(isKept ? 2 : 0)
    table.setPageIndex(2)
    return isKept
  }
  expect([await stays(note, age, name), await stays(name, note, age, { id: 'buttons' }), await stays(name, age, note)]).toEqual([true, true, true])
  // A custom function may read any column that has values.
  expect([await stays(name, age), await stays(note, name, age)]).toEqual([!isCustom, !isCustom])
})
test('new columns alone are no change of the order, also if nothing was sorted by the old ones yet', async () => {
  const sortedBy = (invertSorting: boolean) => [{ accessorKey: 'age', sortFn: 'basic', invertSorting }]
  const table = constructTable({ data: numbered(30), columns: sortedBy(false), initialState: { pagination: page(2), sorting: byAge() } })
  expect(table.getRowCount()).toBe(30)
  await settle()
  change(table, { columns: sortedBy(true) }); table.getRowModel()
  await settle()
  expect(pageOf(table)).toBe(2)
})

/** Lets errors that nobody caught reach the test, and not the process. */
async function uncaught(work: () => unknown): Promise<Array<string>> {
  const errors: Array<string> = [], others = process.listeners('uncaughtException'), keep = (error: Error) => { errors.push(error.message) }
  process.removeAllListeners('uncaughtException')
  process.on('uncaughtException', keep)
  try {
    await work()
    await settle()
  } finally {
    process.off('uncaughtException', keep)
    for (const other of others) process.on('uncaughtException', other)
  }
  return errors
}
describe('errors', () => {
  test('a subscriber or an owner that throws in a reset does not stop the next one', async () => {
    let broken = true, calls = 0
    const table = await open(), { unsubscribe } = table.store.subscribe((state: any) => { if (broken && state.pagination.pageIndex === 0) throw new Error('bad subscriber') })
    table.setSorting(byAge())
    expect(await uncaught(() => { table.getRowModel() })).toEqual(['bad subscriber'])
    expect(pageOf(table)).toBe(0)
    broken = false
    table.setPageIndex(3); table.setSorting([])
    expect(await uncaught(() => { table.getRowModel() })).toEqual([])
    expect(pageOf(table)).toBe(0)
    unsubscribe()
    const owned = await open({ state: { pagination: page(2) }, onPaginationChange: () => { calls++; throw new Error(`bad owner ${calls}`) } })
    owned.setSorting(byAge())
    expect(await uncaught(() => { owned.getRowModel() })).toEqual(['bad owner 1'])
    owned.setSorting([])
    expect(await uncaught(() => { owned.getRowModel() })).toEqual(['bad owner 2'])
  })
  test('a read that fails is no first computation, and one that succeeds after it is', async () => {
    const broken = { columns: [columns[0], { accessorKey: 'age', sortFn: () => { throw new Error('bad pair') } }] }
    const table = constructTable({ data: numbered(30), ...broken, initialState: { pagination: page(2), sorting: byAge() } })
    expect(() => table.getRowModel()).toThrow('bad pair')
    await settle()
    change(table, { columns }); table.getRowModel()
    await settle()
    expect(pageOf(table)).toBe(2)
    table.setSorting(byAge(false)); table.getRowModel()
    await settle()
    expect(pageOf(table)).toBe(0)
  })
  test('an error that has nothing to do with the rows leaves the page alone', async () => {
    const table = await open({ columns: [...columns, { id: 'x', accessorFn: (row: any) => row.gone.age }], initialState: { pagination: page(2), sorting: byAge(), columnFilters: only('row') } }), model = table.getRowModel()
    expect(() => table.getColumn('x').toggleSorting()).toThrow(TypeError)
    expect(table.getRowModel()).toBe(model)
    await settle()
    expect(pageOf(table)).toBe(2)
  })
})

describe('dispose', () => {
  test('a reset that was queued before it is dropped, and later ones run', async () => {
    const { heard, ...callbacks } = told(), quiet = vi.fn()
    for (const options of [{ autoResetSorting: true }, { autoResetSorting: true, ...callbacks }]) {
      const table: any = await open(options)
      table.setSorting(byAge(false)); change(table, { data: numbered(20) }); table.getRowModel()
      table.store.subscribe(quiet)
      heard.length = 0
      table.dispose()
      await settle()
      expect([pageOf(table), heard, quiet.mock.calls.length]).toEqual([2, [], 0])
    }
    const table: any = await open()
    table.dispose()
    table.setSorting(byAge()); table.getRowModel()
    await settle()
    expect(pageOf(table)).toBe(0)
  })
  test('during a read it also drops the resets of that read', async () => {
    let live = false
    const table: any = await open({ columns: [{ accessorKey: 'name', filterFn: () => { if (live) table.dispose(); return true } }, columns[1]] })
    live = true
    table.setColumnFilters(only('x')); table.getRowModel()
    await settle()
    expect(pageOf(table)).toBe(2)
  })
  test('one reset may dispose the table before the next one runs', async () => {
    const heard: Array<string> = [], table: any = await open({
      autoResetSorting: true, state: { pagination: page(2), sorting: byAge() },
      onPaginationChange: () => { heard.push('page'); table.dispose() }, onSortingChange: () => { heard.push('sorting') },
    })
    change(table, { data: numbered(20) }); table.getRowModel()
    await settle()
    expect(heard).toEqual(['page'])
  })
})
