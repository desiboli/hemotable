import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as tanstack from 'table-v9-latest'
import * as store from 'table-v9-latest/store-reactivity-bindings'
import { memoryBytes, stop } from '../../table/src/engine/instance.ts'
import * as hemotable from '../../table/src/index.ts'
import { createTable } from '../src/drivers/hemotable.ts'
import { createTable as createTanstack } from '../src/drivers/v9.ts'
import { fingerprint } from '../src/fingerprint.ts'
import { scenarios } from '../src/scenarios/index.ts'
import { pageScenarios } from '../src/scenarios/pages.ts'
import { step1 } from '../src/step1.ts'
import { onePage, saved, withLists, withoutSaved, withRows } from '../src/variants.ts'
import type { Driver, Lib, Scenario } from '../src/types.ts'

const contenders: Array<[Driver, Lib]> = [[createTanstack, { ...tanstack, ...store }], [createTable, hemotable]]
const open = (scenario: Scenario, [driver, lib]: [Driver, Lib], create = (config: any) => driver(lib, config)) =>
  scenario.setup({ size: Math.min(500, scenario.sizes.at(-1)!), major: 9, lib, create })
const original = (id: string) => scenarios.find((scenario) => scenario.id === id.split('+')[0])!

for (const scenario of [...withLists, ...withRows, ...withoutSaved]) {
  test(`${scenario.id} returns what the scenario itself returns`, async () => {
    for (const contender of contenders) {
      const [plain, variant] = await Promise.all([original(scenario.id), scenario].map(async (each) => {
        const { prepare, run } = open(each, contender)
        return fingerprint(await run(prepare()))
      }))
      assert.equal(variant, plain)
    }
  })
}

test('both lists of every model are read while the clock runs, and none before', async () => {
  assert.deepEqual(withLists.map(({ id }) => id), step1.map((id) => `${id}+lists`))
  for (const scenario of withLists) for (const [driver, lib] of contenders) {
    let isTimed = false
    // TanStack reads its own lists, also before.
    const asked = new Set<object>(), read = { rowsById: new Set<object>(), flatRows: new Set<object>() }, early: Array<string> = []
    const { prepare, run } = open(scenario, [driver, lib], (config) => {
      const table = driver(lib, config)
      for (const name of ['getCoreRowModel', 'getFilteredRowModel', 'getSortedRowModel', 'getRowModel']) {
        const get = table[name]
        if (get) table[name] = () => {
          const model = get.call(table)
          if (isTimed) asked.add(model)
          return new Proxy(model, { get: (target, key) => {
            if (key === 'rowsById' || key === 'flatRows') { if (isTimed) read[key].add(target); else if (lib === hemotable) early.push(key) }
            return target[key]
          } })
        }
      }
      return table
    })
    const state = prepare()
    isTimed = true
    await run(state)
    assert.ok(asked.size, `${scenario.id} asks for no model`)
    assert.deepEqual([read.rowsById, read.flatRows, early], [asked, asked, []], scenario.id)
  }
})

test('the number of rows that match is read after each change while the clock runs, and never before', async () => {
  assert.deepEqual(withRows.map(({ id, sizes }) => [id, sizes]), pageScenarios.map(({ id, sizes }) => [`${id}+rows`, sizes]))
  for (const scenario of withRows) {
    const logs = await Promise.all(contenders.map(async ([driver, lib]) => {
      const log: Array<string | number> = []
      let data: Array<any> = []
      const { prepare, run } = open(scenario, [driver, lib], (config) => {
        const table = driver(lib, config), { getRowModel, getFilteredRowModel } = table
        data = config.data
        // TanStack asks for the filtered rows itself while it makes the page.
        let isInside = false
        table.getRowModel = () => { isInside = true; const model = getRowModel.call(table); isInside = false; log.push('page'); return model }
        table.getFilteredRowModel = () => {
          const model = getFilteredRowModel.call(table)
          return isInside ? model : { get rows() { log.push(model.rows.length); return model.rows } }
        }
        return table
      })
      const state = prepare()
      log.push('clock')
      await run(state)
      const texts = { 'page-filter+rows': ['s', 'sm', 'smi', 'smit'], 'page-filter-intl+rows': ['s', 'sm', 'smí', 'smít'] }[scenario.id] ?? ['']
      const expected = texts.flatMap((text) => ['page', data.filter(({ name }) => name.toLowerCase().includes(text)).length])
      assert.deepEqual(log, [...(state ? ['page'] : []), 'clock', ...expected], scenario.id)
      return log
    }))
    assert.deepEqual(logs[0], logs[1])
  }
})

test('the scenarios labelled as saved work are those that leave something in the engine before the clock starts', () => {
  const found = [...step1, ...scenarios.map(({ id }) => id).filter((id) => id.startsWith('page-'))].filter((id) => {
    stop()
    const table = open(original(id), contenders[1]!).prepare()
    const isSaved = memoryBytes() > 0
    table?.dispose()
    return isSaved
  })
  // This one gets new data with each step, which takes away all that was saved.
  assert.deepEqual(found.toSorted(), [...saved, 'refresh-data'].toSorted())
})

test('the scenarios labelled as reading one page are those in which we do not make all rows', () => {
  const found = [...step1, ...pageScenarios.map(({ id }) => id)].filter((id) => {
    let table: any
    const made = new Set<unknown>()
    const { prepare, run } = original(id).setup({ size: 1_000, major: 9, lib: hemotable, create: (config) => (table = createTable(hemotable, { ...config, options: { ...config.options, getRowId: (row: unknown, i: number) => { made.add(row); return String(i) } } })) })
    void run(prepare())
    return !table.options.data.every((row: unknown) => made.has(row))
  })
  assert.deepEqual(found.toSorted(), [...onePage, ...pageScenarios.map(({ id }) => id)].toSorted())
})

test('nothing is left in the engine of a table without saved work', () => {
  for (const scenario of withoutSaved) {
    stop()
    open(scenario, contenders[1]!).prepare()
    assert.equal(memoryBytes(), 0, scenario.id)
  }
})
