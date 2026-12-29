// Some of the scenarios again under a stricter rule, to show what our table gains from work that it leaves for later or did before
// the clock started. TanStack's own files stay as they are: these wrap a scenario and return what it returns.
import { scenarios } from './scenarios/index.ts'
import { pageScenarios } from './scenarios/pages.ts'
import { step1 } from './step1.ts'
import type { Scenario, Table } from './types.ts'

/** The scenarios with these ids. */
export const scenariosOf = (ids: ReadonlyArray<string>) => ids.map((id) => scenarios.find((scenario) => scenario.id === id)!)

const models = ['getCoreRowModel', 'getPreFilteredRowModel', 'getFilteredRowModel', 'getPreSortedRowModel', 'getSortedRowModel', 'getPrePaginatedRowModel', 'getPaginatedRowModel', 'getRowModel']

/** A scenario whose tables also read more. `change` replaces methods of a table, and can ask whether the clock runs. */
const reading = (scenario: Scenario, name: string, change: (table: Table, isTimed: () => boolean) => void): Scenario => ({
  ...scenario,
  id: `${scenario.id}+${name}`,
  setup: (context) => {
    let isTimed = false
    const create: typeof context.create = (config) => {
      const table = context.create(config)
      change(table, () => isTimed)
      return table
    }
    const { prepare, run } = scenario.setup({ ...context, create })
    return { prepare: () => { isTimed = false; return prepare() }, run: (state) => { isTimed = true; return run(state) } }
  },
})

/**
 * Every row model that a scenario asks for while the clock runs also has its `rowsById` and `flatRows` read. TanStack makes both
 * lists together with the rows, and we make each when it is first read. No scenario reads them.
 */
export const withLists = scenariosOf(step1).map((scenario) => reading({ ...scenario, sizes: scenario.sizes.slice(-1) }, 'lists', (table, isTimed) => {
  for (const name of models) {
    const get = table[name]
    if (get) table[name] = () => {
      const model = get.call(table)
      if (isTimed()) { void model.rowsById; void model.flatRows }
      return model
    }
  }
}))

/**
 * The page tasks as in an app that also shows how many rows match. Each change is followed by reading the page once, so the
 * number is read there. TanStack has made all these rows already, and we make them for it.
 */
export const withRows = pageScenarios.map((scenario) => reading(scenario, 'rows', (table, isTimed) => {
  const get = table.getRowModel
  table.getRowModel = () => {
    const model = get.call(table)
    if (isTimed()) void table.getFilteredRowModel().rows.length
    return model
  }
}))

/** Those of TanStack's scenarios that read only one page of a longer table. We make row objects when they are read, and TanStack makes all of them. */
export const onePage: ReadonlyArray<string> = ['search-as-you-type', 'refresh-data', 'growing-log', 'open-and-close']

/** The scenarios whose table was sorted before the clock starts. We keep that order, and the text that was copied for it. TanStack sorts again. */
export const saved: ReadonlyArray<string> = ['search-as-you-type', 'page-flip', 'page-filter', 'page-filter-intl']

/** Those without it. TanStack's table has no `dispose`, and nothing to give up. */
export const withoutSaved = scenariosOf(saved).map((scenario): Scenario => ({
  ...scenario,
  id: `${scenario.id}+fresh`,
  setup: (context) => {
    const { prepare, run } = scenario.setup(context)
    return { prepare: () => { const table = prepare(); table.dispose?.(); return table }, run }
  },
}))
