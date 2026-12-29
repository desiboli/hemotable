// Some of the scenarios again under a stricter rule, to show what our table gains from work that it leaves for later or did before
// the clock started. TanStack's own files stay as they are: these wrap a scenario and return what it returns.
import { scenarios } from './scenarios/index.ts'
import { step1 } from './step1.ts'
import type { Scenario, Table } from './types.ts'

/** The scenarios with these ids. */
export const scenariosOf = (ids: ReadonlyArray<string>) => ids.map((id) => scenarios.find((scenario) => scenario.id === id)!)

const models = ['getCoreRowModel', 'getPreFilteredRowModel', 'getFilteredRowModel', 'getPreSortedRowModel', 'getSortedRowModel', 'getPrePaginatedRowModel', 'getPaginatedRowModel', 'getRowModel']

/**
 * Every row model that a scenario asks for while the clock runs also has its `rowsById` and `flatRows` read. TanStack makes both
 * lists together with the rows, and we make each when it is first read. No scenario reads them.
 */
export const withLists = scenariosOf(step1).map((scenario): Scenario => ({
  ...scenario,
  id: `${scenario.id}+lists`,
  sizes: scenario.sizes.slice(-1),
  setup: (context) => {
    let isTimed = false
    const read = (table: Table) => {
      for (const name of models) {
        const get = table[name]
        if (get) table[name] = () => {
          const model = get.call(table)
          if (isTimed) { void model.rowsById; void model.flatRows }
          return model
        }
      }
      return table
    }
    const { prepare, run } = scenario.setup({ ...context, create: (config) => read(context.create(config)) })
    return { prepare: () => { isTimed = false; return prepare() }, run: (state) => { isTimed = true; return run(state) } }
  },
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
