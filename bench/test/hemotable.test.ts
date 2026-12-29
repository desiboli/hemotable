import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as tanstack from 'table-v9-latest'
import * as store from 'table-v9-latest/store-reactivity-bindings'
import * as hemotable from '../../table/src/index.ts'
import { createTable } from '../src/drivers/hemotable.ts'
import { createTable as createTanstack } from '../src/drivers/v9.ts'
import { fingerprint } from '../src/fingerprint.ts'
import { scenarios } from '../src/scenarios/index.ts'
import { step1 } from '../src/step1.ts'
import type { Driver, Lib, Scenario } from '../src/types.ts'

/** As in TanStack's own test/scenarios.test.ts. */
const runScenario = (scenario: Scenario, driver: Driver, lib: Lib) => {
  const size = Math.min(500, scenario.sizes.at(-1)!)
  const { prepare, run } = scenario.setup({ size, major: 9, lib, create: (config) => driver(lib, config) })
  return run(prepare())
}

for (const id of step1) {
  test(`${id} returns the same output as TanStack`, async () => {
    const scenario = scenarios.find((item) => item.id === id)
    assert.ok(scenario, 'there is no such scenario')
    const theirs = fingerprint(await runScenario(scenario, createTanstack, { ...tanstack, ...store }))
    const ours = fingerprint(await runScenario(scenario, createTable, hemotable))
    assert.equal(ours, theirs)
    assert.notEqual(ours, fingerprint([]), 'the output is empty')
  })
}
