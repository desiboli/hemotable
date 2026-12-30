# Blood Table Step 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A working table library that opens, sorts, filters, searches and pages, gives TanStack Table's answers, and is no more than 20% slower than the spike.

**Architecture:** JavaScript owns the data, the settings and the row objects. One Blood engine per page, compiled to WebAssembly and embedded in the package, owns sorting and text search. For each table the engine keeps a rank per row for every sorted column and a pass/fail mark per row for every filter, so changing one setting redoes only that part.

**Tech Stack:** Blood 0.0.26, Clang 23.1.8, TypeScript 6.0.3, Vitest 5, Node 26. TanStack's own benchmark harness (esbuild, Playwright).

**Spec:** [2026-12-29-blood-table-design.md](../specs/2026-12-29-blood-table-design.md). Read it first. This plan covers step 1 of its section 11. Steps 2 to 5 get their own plans, because each step's check can change what comes next. A roadmap is at the end.

> **Changed on 2026-12-30, after this plan was done:** the name is `hemotable`, the download may take 33 KB in step 1 and 50 KB in the end, and the engine is embedded as denser text than base64. Below, the plan still says what was true when it was carried out.

## Global Constraints

- **Reference:** TanStack Table 9.3.8, commit `fd32d8eaf8140fc2c1eba45fa923d50c171a0cf4`. Where this plan is silent on behavior, its source decides.
- **Names:** if TanStack v9 has a name for something, use that name with that meaning, or do not have it.
- **The engine has no imports.** Only integers, handles and flat arrays cross. An expected failure returns a negative number.
- **No second path.** If Blood does a job, no JavaScript version of it exists, not even for small tables.
- **User code never runs while a view of engine memory is open.** Accessors and custom functions may read another table, which can grow the memory and detach the view. Read values first, then copy.
- **Toolchain:** Blood 0.0.26 exactly. Release builds use Clang 23.1.8 or later. Native tests use the system clang.
- **`table/` has no runtime dependencies.** Its TypeScript is `strict` and `erasableSyntaxOnly`, with `.ts` in import paths, so Node and the benchmarks can run the source directly.
- **License:** every file copied or translated from TanStack starts with `// From TanStack Table 9.3.8, MIT. See LICENSE-TANSTACK.`
- **Size:** at most 40 KB (Brotli) for everything, engine included.
- **Working name:** `hemotable` appears only in the two package names, the Blood namespace and the `ht_` prefix, so that renaming stays cheap.
- **Git:** commit locally after each task. Never push.

## Review Focus

Five things the spec implies but does not spell out, most likely first. Each has a test in the task named.

1. A table opens with no rows and the data arrives later. Automatic sort and filter choices must be made again. (Task 4)
2. A table is disposed and then read again, as React's StrictMode does. It works, and copies its data again. (Task 6)
3. Saved settings name a column that no longer exists. That entry is ignored. (Tasks 4 and 5)
4. An accessor throws on one bad row. The error reaches the caller and the table works once the cause is gone. TanStack 9.3.8 gets this wrong: `getRowModel()` returns `undefined` from then on. (Task 4)
5. The data shrinks while the user is on a later page and resets are off. The page is empty and nothing crashes. (Task 3)

## What already exists

- `spike/probes/engine/`: the step 1 engine as a skeleton. 9 native tests and 132 comparisons with plain JavaScript pass, and building it twice gives identical bytes.
- `spike/bench/test/behaviour/`: 21 tests in four files (`core`, `sorting`, `filtering`, `resets`) that **pass against TanStack 9.3.8**. The tasks below copy them unchanged. Only `table.ts` differs, because it decides which library is tested.
- `spike/bench/`: TanStack's harness, and the spike's driver to compare with.

## Files

```
engine/src/order.blood        sorting numbers and text into ranks
engine/src/table.blood        one table: columns, marks, filter, sort, window
engine/src/exports.blood      thin wasm exports over table.blood
toolchain/build-engine.sh     builds the engine, embeds it, or checks the committed copy
table/src/engine/wasm.ts      generated: the engine as base64, committed
table/src/engine/instance.ts  the one engine per page: start, crash, drop
table/src/engine/client.ts    one table inside the engine: copying in and out
table/src/types.ts            public types
table/src/state.ts            settings, updaters, subscribe
table/src/columns.ts          column definitions to columns
table/src/rows.ts             rows and cells
table/src/values.ts           reads a column once and notes what it holds
table/src/pipeline.ts         filter, sort, page: decides what to redo
table/src/sortFns.ts          built-in sort functions (translated)
table/src/filterFns.ts        built-in filter functions (translated)
table/src/features/{sorting,filtering,pagination}.ts   table and column methods
table/src/table.ts            constructTable
table/src/index.ts            public exports
bench/                        TanStack's harness, our driver, results
```

---

### Task 1: Repository and engine

**Files:**
- Create: `engine/package.blood`, `engine/src/{order,table,exports,table_tests}.blood`, `toolchain/build-engine.sh`, `toolchain/embed.mjs`, `table/src/engine/wasm.ts` (generated), `LICENSE-TANSTACK` (from `spike/bench/LICENSE`)
- Modify: `toolchain/setup.sh`, `.gitignore`

**Interfaces:**
- Produces: `export const wasm: string` (base64) in `wasm.ts`, and these exports. Pointers and lengths are `number`, `engine` is a `bigint`. `-1` is not found, `-2` is a wrong length.

```
ht_open() -> u64                                  ht_close(engine) -> bool
ht_table_new(engine, rows) -> i32                 ht_table_drop(engine, table) -> i32
ht_text_set(engine, table, slot, bytes: [u8], ends: [u32], flags) -> i32
ht_rank_numbers(engine, table, slot, vals: [f64], missing: [u8]) -> i32
ht_rank_text(engine, table, slot, text, natural_order, missing: [u8]) -> i32
ht_rank_set(engine, table, slot, ranks: [u32], distinct) -> i32
ht_mark_set(engine, table, mark, pass: [u8], join) -> i32
ht_mark_find(engine, table, mark, text, needle: [u8], join) -> i32
ht_filter(engine, table, marks: [u32]) -> i32
ht_sort(engine, table, slots: [u32], flags: [u32]) -> i32
ht_window(engine, table, stage, start, mut out: [u32]) -> i32
blood_alloc(bytes, align) -> ptr (0 when full)    blood_free(ptr, bytes)
```

  `ends` has one entry more than there are rows and starts with 0. Text flags: 1 lower-cases ASCII, 2 says `ends` counts UTF-16 units. Sort flags: 1 is descending, 2 puts missing rows first. `join` 1 adds hits to a mark instead of replacing it. `stage` 0 is filtered, 1 is sorted. `missing` may be empty. In `ht_rank_set` a missing row holds `distinct`. After `ht_filter`, call `ht_sort` before `ht_window`.

- [ ] **Step 1: Start the repository**

```bash
git init -b main && git add -A && git status --short | wc -l && git commit -m "add design, spike and toolchain"
```
Expected: about 90 files, none from `.toolchain/` or `node_modules/`.

- [ ] **Step 2: Copy the package file and the tests, and see them refused**

```bash
mkdir -p engine/src && cp spike/probes/engine/package.blood engine/ && cp spike/probes/engine/src/table_tests.blood engine/src/
. toolchain/env.sh && cd engine && blood test
```
Expected: refused, because `new_table` is unknown.

- [ ] **Step 3: Copy `order.blood`, `table.blood` and `exports.blood` from the same folder, and run again**

Expected: `passed=9 failed=0`.

- [ ] **Step 4: Write `toolchain/build-engine.sh`**

It builds with `BLOOD_CC="$WASM_CC" blood build hemotable.root --cdylib --target wasm32-unknown-unknown --opt s --lto full`. Then `embed.mjs` writes `wasm.ts` with a "generated, do not edit" line. `--check` builds to a temporary file and exits 1 with "The committed engine does not match its source. Run toolchain/build-engine.sh." if the bytes differ.

Run: `sh toolchain/build-engine.sh && sh toolchain/build-engine.sh --check; echo $?`
Expected: `0`. Change one character in `wasm.ts`, and `--check` gives `1`. Rebuild.

- [ ] **Step 5: Let `toolchain/setup.sh` fetch TanStack's source** into `.toolchain/tanstack`, with `git fetch --depth 1 https://github.com/TanStack/table <commit>` and a checkout of that commit. Skip it when the folder already has the commit. Add `dist/` and `*.tgz` to `.gitignore`.

Run: `sh toolchain/setup.sh && git -C .toolchain/tanstack log -1 --format=%H`
Expected: the commit in Global Constraints.

- [ ] **Step 6: Commit** as `add the engine and its build`.

---

### Task 2: Engine client

**Files:**
- Create: `table/package.json`, `table/tsconfig.json`, `table/src/engine/{instance,client}.ts`
- Test: `table/test/engine.test.ts`, `table/test/crash.ts`

**Interfaces:**
- Consumes: `wasm` and the exports from Task 1.
- Produces:

```ts
// instance.ts
export const host: { server: boolean }        // no window and no web worker; tests set it
export function engine(): { x: EngineExports; handle: bigint }   // starts one if none runs
export function attempt<T>(query: string, work: () => T): T      // one retry after a crash
export function openTables(): number
export function memoryBytes(): number          // 0 when no engine runs
export function stop(): void                   // drops the engine; every open table becomes lost
// client.ts
export interface SortKey { slot: number; desc: boolean; missingFirst: boolean }
export class EngineTable {
  constructor(rows: number)
  readonly lost: boolean                       // its engine is gone: make a new one
  setText(slot: number, read: (row: number) => string, fold: boolean): boolean
  rankNumbers(slot: number, values: Float64Array, missing?: Uint8Array): void
  rankText(slot: number, text: number, natural: boolean, missing?: Uint8Array): void
  setRanks(slot: number, ranks: Uint32Array, distinct: number): void
  setMark(mark: number, pass: Uint8Array, join?: boolean): void
  findText(mark: number, text: number, needle: string, join?: boolean): void
  filter(marks: ReadonlyArray<number>): number
  sort(keys: ReadonlyArray<SortKey>): number
  window(stage: 'filtered' | 'sorted', from: number, count: number): Uint32Array
  drop(): void
}
```

- [ ] **Step 1: Set up the package.** Name `hemotable`, `"type": "module"`, `"sideEffects": false`. Dev dependencies: `vitest@^5.1.2`, `typescript@6.0.3`, `@tanstack/table-core@9.3.8`. Scripts: `test` is `vitest run`, `types` is `tsc --noEmit`.

- [ ] **Step 2: Write the failing tests**

```ts
// crash.ts: a null slice with a length traps
export const crash = () => { const { x, handle } = engine(); return x.ht_rank_numbers(handle, 0, 0, 0, 8, 0, 0) }
// engine.test.ts
const all = (t: EngineTable, n: number) => [...t.window('sorted', 0, n)]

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
  expect(() => new EngineTable(1)).toThrow('needs WebAssembly')
  vi.unstubAllGlobals()
})
```
`beforeEach(stop)` gives every test a fresh engine.

- [ ] **Step 3: Run `npx vitest run test/engine.test.ts`.** Expected: FAIL, `instance.ts` not found.

- [ ] **Step 4: Implement `instance.ts`**

The module is compiled once and synchronously. If the page's Content Security Policy blocks that, the error says to add `'wasm-unsafe-eval'` to `script-src`. A crash is a `WebAssembly.RuntimeError`: drop the instance, mark its tables `lost`, run `work` again. A second crash throws `Error` with the query in its message and the crash as `cause`. `blood_alloc` returning 0 throws "out of memory", without a retry.

- [ ] **Step 5: Implement `client.ts`**

`spike/probes/engine/probe.ts` has a working `text` function to start from. Differences: `setText` reads every value before it opens engine memory, and joins values in batches of 4,096. A batch that is not plain ASCII is encoded with `ends` in UTF-16 units, and lower-cased value by value with `toLowerCase()` when `fold` is set. `isWellFormed()` on a joined batch misses halves in neighboring rows, so in such a batch also refuse a value that starts with a low half or ends with a high half.

- [ ] **Step 6: Run the tests and `npm run types`.** Expected: 8 passed, no type errors.

- [ ] **Step 7: Commit** as `add the engine client`.

---

### Task 3: Table, rows and pages

**Files:**
- Create: `table/src/{types,state,columns,rows,values,pipeline,table,index}.ts`, `table/src/features/pagination.ts`
- Test: `table/test/{table,helpers}.ts`, `table/test/{core,visible}.test.ts`, `table/test/tanstack/{coreRowModel,columns,rows,cells,pagination,paginatedRowModel}.test.ts`, `table/test/tanstack/SKIPPED.md`

**Interfaces:**
- Produces:

```ts
export function constructTable<TData>(options: TableOptions<TData>): Table<TData>
export function createColumnHelper<TData>(): ColumnHelper<TData>
export type Updater<T> = T | ((old: T) => T)
// table.store: { readonly state: TableState; subscribe(fn: (state: TableState) => void): { unsubscribe(): void } }

// values.ts
export const Kind = { number: 1, string: 2, boolean: 4, date: 8, null: 16, undefined: 32, other: 64 } as const
export class ColumnValues {
  constructor(rows: number, read: (row: number) => unknown)
  read(row: number): unknown      // an accessorFn runs at most once per row
  kinds(): number                 // Kind bits of everything in the column
  numbers(): Float64Array         // null and false are 0, true is 1, a date is its time
  missing(): Uint8Array | undefined   // 1 where the value is undefined
}

// pipeline.ts
export type Stage = 'core' | 'filtered' | 'sorted'
export class Pipeline<TData> {
  count(stage: Stage): number
  rows(stage: Stage, from?: number, to?: number): Array<Row<TData>>
  changed(what: 'data' | 'columns' | 'sorting' | 'filters'): void
  release(): void                 // gives up engine memory; the next read copies again
}
```

  Each file in `features/` exports `tableMethods` and `columnMethods`, plain objects whose methods use `this`. `table.ts` and `columns.ts` copy them onto the prototypes once.

- Methods in this task. **Table:** `options`, `initialState`, `store`, `setOptions`, `reset`, `getAllColumns`, `getAllFlatColumns`, `getAllLeafColumns`, the `…ById` versions of the last two, `getDefaultColumnDef`, `getColumn`, `getRow`, `getRowId`, `getCoreRowModel`, `getPreFilteredRowModel`, `getFilteredRowModel`, `getPreSortedRowModel`, `getSortedRowModel`, `getPrePaginatedRowModel`, `getPaginatedRowModel`, `getRowModel`, `getVisibleRows(from, to)`, `getRowCount`, and all pagination methods except the automatic reset (Task 6). **Table options:** `data`, `columns`, `defaultColumn`, `state`, `initialState`, `getRowId`, `meta`, `renderFallbackValue`, `onPaginationChange`, `manualPagination`, `pageCount`, `rowCount`. **Column:** `id`, `columnDef`, `depth`, `parent`, `columns`, `accessorFn`, `getFlatColumns`, `getLeafColumns`. **Row:** `id`, `index`, `original`, `depth`, `subRows`, `getValue`, `renderValue`, `getUniqueValues`, `getAllCells`, `getAllCellsByColumnId`, `getDisplayIndex`, `getLeafRows`, `getParentRow`, `getParentRows`. **Cell:** `id`, `row`, `column`, `getValue`, `renderValue`, `getContext`.

- [ ] **Step 1: Copy the behavior tests**

`core.test.ts` and `helpers.ts` come unchanged from `spike/bench/test/behaviour/`. `table/test/table.ts` exports the same names as the spike's version, taking `test`, `vi` and `expect` from Vitest and `constructTable` from `../src/index.ts`. Its `callsOf(f)` returns `f.mock.calls`. With `AGAINST=tanstack` set, it uses TanStack's `constructTable` as the spike's version does.

Run: `AGAINST=tanstack npx vitest run test/core.test.ts`. Expected: 6 passed.
Run: `npx vitest run test/core.test.ts`. Expected: FAIL.

- [ ] **Step 2: Write the tests for what TanStack does not have**, in `visible.test.ts`

```ts
test('getVisibleRows creates only the rows it returns', () => {
  const made: Array<string> = []
  const table = constructTable({ data: numbered(1000), columns, getRowId: (_: any, i: number) => { made.push(String(i)); return String(i) } })
  expect(table.getVisibleRows(500, 503).map((row: any) => row.index)).toEqual([500, 501, 502])
  expect(made).toEqual(['500', '501', '502'])
  expect(table.getVisibleRows(998, 2000)).toHaveLength(2)
  expect(table.getVisibleRows(500, 501)[0]).toBe(table.getRowModel().rows[500])
})
test('a setting that comes in a later step is refused, not ignored', () => {
  expect(() => constructTable({ data: [], columns, initialState: { grouping: ['name'] } })).toThrow('grouping is not supported yet')
  expect(() => constructTable({ data: [], columns, getSubRows: (r: any) => r.children })).toThrow('getSubRows is not supported yet')
})
test('no engine starts for a table that neither sorts nor searches', () => {
  constructTable({ data: numbered(100), columns }).getRowModel().rows[5]!.getValue('name')
  expect(memoryBytes()).toBe(0)
})
```

- [ ] **Step 3: Translate TanStack's tests**

| From `packages/table-core/tests/` | Tests | To |
|---|---|---|
| `implementation/core/row-models/createCoreRowModel.test.ts` | 18 | `coreRowModel` |
| `unit/core/columns/coreColumnsFeature.utils.test.ts` | 16 | `columns` |
| `unit/core/rows/coreRowsFeature.utils.test.ts` | 21 | `rows` |
| `unit/core/cells/coreCellsFeature.utils.test.ts` | 4 | `cells` |
| `unit/features/row-pagination/rowPaginationFeature.utils.test.ts` | 52 | `pagination` |
| `implementation/features/row-pagination/createPaginatedRowModel.test.ts` | 16 | `paginatedRowModel` |

Rules for every translation in this plan: keep the expected values. Call methods where TanStack calls `table_*`, `column_*` or `row_*` functions. Skip a test only if it is about nested rows, grouping, a later feature, or TanStack's internals (static functions, feature registration, memo identity). List every skipped test in `SKIPPED.md` with its name and one of those reasons. **A test that fails because our answer differs is never skipped.**

- [ ] **Step 4: Implement the files.** Decisions the tests do not show:
  - Column id: `id`, else `accessorKey` with every `.` replaced by `_`, else a string `header`. A dotted `accessorKey` reads into nested objects.
  - Settings: a key in `options.state` wins over the internal value. `undefined` there falls back to `initialState`. A setter calls `on<Name>Change` with the updater, and without that option writes the internal value. A value equal to the current one notifies nobody.
  - Pages are on exactly when `store.state.pagination` is defined.
  - Rows are created on first read and kept by index until the data changes. `flatRows` and `rowsById` are getters that build on first use, because the benchmarks and most apps never read them.
  - Create `Row` and `Cell` with classes whose fields are always set in the same order. `core-flat` creates 200,000 of them on the clock.

- [ ] **Step 5: Run `npx vitest run && npm run types`.** Expected: all pass.

- [ ] **Step 6: Commit** as `add tables, rows and pages`.

---

### Task 4: Sorting

**Files:**
- Create: `table/src/sortFns.ts`, `table/src/features/sorting.ts`
- Modify: `table/src/{pipeline,types,index}.ts`
- Test: `table/test/{sorting,recovery,random}.test.ts`, `table/test/random.ts`, `table/test/tanstack/{sortFns,sorting,sortedRowModel}.test.ts`

**Interfaces:**
- Consumes: `EngineTable`, `attempt` (Task 2). `ColumnValues`, `Pipeline` (Task 3).
- Produces: `sortFns`, `constructSortFn`, the six `sortFn_*` functions, the column and table sorting methods, and the options `sortFns`, `sortUndefined`, `invertSorting`, `enableSorting`, `enableMultiSort`, `enableSortingRemoval`, `enableMultiRemove`, `manualSorting`, `sortDescFirst`, `maxMultiSortColCount`, `isMultiSortEvent`, `onSortingChange`.

```ts
// test/random.ts
export interface Case { data: Array<any>; options: Record<string, unknown> }
export function randomCase(seed: number, features: { sorting: boolean; filtering: boolean }): Case
export function difference(c: Case): string | null   // null when both libraries agree
```

- [ ] **Step 1: Copy `sorting.test.ts`.** With `AGAINST=tanstack`: 6 passed. Without: FAIL.

- [ ] **Step 2: Write `recovery.test.ts`**

```ts
test('an error in an accessor reaches the caller, and the table works once it is fixed', () => {
  let broken = true
  const table = constructTable({
    data: numbered(3), initialState: { sorting: [{ id: 'x', desc: true }] },
    columns: [{ id: 'x', sortFn: 'basic', accessorFn: (r: any) => { if (broken && r.age === 1) throw new Error('bad row'); return r.age } }],
  })
  expect(() => table.getRowModel()).toThrow('bad row')
  broken = false
  expect(ids(table)).toBe('2 1 0')
})
test('a table survives an engine crash between two reads', () => {
  const table = constructTable({ data: people, columns, initialState: { sorting: [{ id: 'age', desc: false }] } })
  expect(ids(table)).toBe('1 0 2')
  let crashed = false
  attempt('crash on purpose', () => { if (!crashed) { crashed = true; crash() } })
  table.setSorting([{ id: 'name', desc: false }])
  expect(ids(table)).toBe('2 0 1')
})
```
`crash` comes from `table/test/crash.ts` (Task 2).

- [ ] **Step 3: Write the random comparison**

`difference` builds the same case with both libraries and compares the ids from `getFilteredRowModel`, `getSortedRowModel` and `getRowModel`, plus `getRowCount()`. The generator starts from `spike/bench/src/blood/oracle.ts` and adds: `undefined` with every `sortUndefined`, `invertSorting`, automatic sort functions, booleans, dates, columns that mix kinds, non-English text, half characters, custom sort functions, 0 to 4 sorted columns, and row counts 0, 1, 2, 7, 41, 300 and 3,000. It must not generate what the spec calls contradictory: under `basic`, whether named or chosen automatically, `null` with 0, text with numbers, `true` with 1, equal dates, or `undefined` with `sortUndefined: false`.

```ts
const cases = Number(process.env.CASES ?? 500)
test(`${cases} random tables sort as in TanStack`, () => {
  for (let seed = 1; seed <= cases; seed++) expect(difference(randomCase(seed, { sorting: true, filtering: false })), `seed ${seed}`).toBe(null)
})
```

- [ ] **Step 4: Translate** `unit/fns/sortFns.test.ts` (57), `unit/features/row-sorting/rowSortingFeature.utils.test.ts` (52) and `implementation/features/row-sorting/createSortedRowModel.test.ts` (26). Run everything. Expected: FAIL.

- [ ] **Step 5: Translate `sortFns.ts`** from `features/row-sorting/sortFns.ts`, comparators included. They serve direct calls and the ranks path below. A function counts as built in only while its `sort` and `resolveDataValue` are the originals.

- [ ] **Step 6: Implement sorting in the pipeline.** How a column gets its ranks:

| Sort function | Column holds only | Path |
|---|---|---|
| `basic` | numbers, booleans, dates, `null`, `undefined` | `rankNumbers` |
| `basic` | text, `undefined` | `setText` as is, `rankText` |
| `datetime` | numbers, dates, `null`, `undefined` | `rankNumbers` |
| `datetime` | text, `undefined` | `setText` as is, `rankText` |
| the four text functions | anything `setText` accepts | `setText` of the function's own `toString`, lower-cased unless case-sensitive, then `rankText`, natural for the alphanumeric two |
| anything else, custom functions, or `setText` returned false | | Sort row numbers in JavaScript with the comparator, number the distinct places, `setRanks` |

  For the last row, the comparator runs once in ascending order. Neighbors that compare as 0 share a rank. A custom function gets only the rows that pass the filters, and runs again when those change. All other ranks cover every row and stay until the data changes.

  With `down = desc !== invertSorting`, each key's `desc` is `down`, and `missingFirst` is:

| `sortUndefined` | `missingFirst` |
|---|---|
| `'first'` / `'last'` | `true` / `false` |
| `1` (default) / `-1` | `down` / `!down` |
| `false` | no missing rows: `undefined` counts as `null` |

  Wrap the whole computation in `attempt(query, …)`, where `query` names the columns and directions, never their values. If the engine table is `lost`, forget what was copied and copy again.

- [ ] **Step 7: Run `npx vitest run && CASES=5000 npx vitest run test/random.test.ts`.** Expected: all pass. If a seed fails, reduce it to a small case, add that to `sorting.test.ts`, and fix the cause.

- [ ] **Step 8: Commit** as `add sorting`.

---

### Task 5: Filtering and search

**Files:**
- Create: `table/src/filterFns.ts`, `table/src/features/filtering.ts`
- Modify: `table/src/{pipeline,rows,types,index}.ts`, `table/test/random.ts`, `table/test/random.test.ts`
- Test: `table/test/filtering.test.ts`, `table/test/tanstack/{filterFns,columnFiltering,globalFiltering,filteredRowModel,filteringDifferential,filteringEdgeCases,filteringRowState}.test.ts`

**Interfaces:**
- Consumes: `setMark`, `findText`, `filter` (Task 2). `ColumnValues` (Task 3). `randomCase`, `difference` (Task 4).
- Produces: `filterFns` (18 names), `constructFilterFn`, the 22 `filterFn_*` functions, the column and global filtering methods, `row.columnFilters`, `row.columnFiltersMeta`, and the options `filterFns`, `globalFilterFn`, `enableFilters`, `enableColumnFilters`, `enableColumnFilter`, `enableGlobalFilter`, `getColumnCanGlobalFilter`, `manualFiltering`, `onColumnFiltersChange`, `onGlobalFilterChange`. `filterFromLeafRows` and `maxLeafRowFilterDepth` concern nested rows and are refused until step 2.

- [ ] **Step 1: Copy `filtering.test.ts`.** With `AGAINST=tanstack`: 7 passed. Without: FAIL.

- [ ] **Step 2: Extend the random comparison.** With `filtering: true` a case also gets 0 to 3 column filters from all 22 functions and a custom one, and in half the cases a global filter. Filter values are taken from the data, so most searches hit something. Add a test like the one in Task 4 with both features on.

- [ ] **Step 3: Translate the tests.** Expected afterwards: FAIL.

| From `packages/table-core/tests/` | Tests | To |
|---|---|---|
| `unit/fns/filterFns.test.ts` | 141 | `filterFns` |
| `unit/features/column-filtering/columnFilteringFeature.utils.test.ts` | 28 | `columnFiltering` |
| `unit/features/global-filtering/globalFilteringFeature.utils.test.ts` | 20 | `globalFiltering` |
| `implementation/features/column-filtering/createFilteredRowModel.test.ts` | 38 | `filteredRowModel` |
| `implementation/features/column-filtering/filteringDifferential.test.ts` | 13 | `filteringDifferential` |
| `implementation/features/column-filtering/filteringOptimizationEdgeCases.test.ts` | 19 | `filteringEdgeCases` |
| `implementation/features/column-filtering/filteringRowState.test.ts` | 35 | `filteringRowState` |

- [ ] **Step 4: Translate `filterFns.ts`** from `features/column-filtering/filterFns.ts`. Keep each function's `filter`, `resolveDataValue`, `resolveFilterValue` and `autoRemove`.

- [ ] **Step 5: Implement filtering in the pipeline.** How a filter gets its mark:

| Filter | Path |
|---|---|
| `includesString`, `includesStringSensitive`, and a global filter using one of them | `setText`, then `findText`. A global filter joins the hits of each searchable column |
| The seven number and range functions, on a column that holds only numbers | One loop over `numbers()` with the bounds already resolved |
| Other built-in functions, or `setText` returned false | One loop over the values, calling the function's `filter`. No row objects |
| Custom functions | One loop calling the function with the row, so rows are created |

  - `null` and `undefined` never contain anything, not even an empty needle. An empty needle never reaches Blood: every other row passes.
  - Text copied for search is shared with sorting when both need the same slot, which holds when the column has only text, numbers, `null` and `undefined`.
  - A mark is kept until the data, the function or the resolved value changes. So changing one filter redoes one filter.
  - `row.columnFilters` is computed when read. Answers and `addMeta` results of custom filters are stored as they are given.

- [ ] **Step 6: Run `npx vitest run && CASES=5000 npx vitest run test/random.test.ts`.** Expected: all pass.

- [ ] **Step 7: Commit** as `add filtering and search`.

---

### Task 6: Automatic resets and lifetime

**Files:**
- Modify: `table/src/{table,pipeline}.ts`, `table/src/features/{sorting,pagination}.ts`, `table/src/engine/instance.ts`
- Test: `table/test/{resets,lifetime}.test.ts`, `table/test/tanstack/autoReset.test.ts`

**Interfaces:**
- Consumes: `Pipeline.release()`, `openTables()`, `memoryBytes()`, `host`.
- Produces: `table.dispose(): void`, `autoResetPageIndex()`, `autoResetSorting()`, and the options `autoResetAll`, `autoResetPageIndex`, `autoResetSorting`.

- [ ] **Step 1: Copy `resets.test.ts`** (2 pass with `AGAINST=tanstack`) **and write `lifetime.test.ts`**

```ts
const sorted = () => constructTable({ data: people, columns, initialState: { sorting: [{ id: 'name', desc: false }] } })
beforeEach(() => { stop(); host.server = false })
test('a disposed table gives up its memory and can be read again', () => {
  const table = sorted()
  expect(ids(table)).toBe('2 0 1')
  table.dispose(); table.dispose()
  expect([openTables(), memoryBytes()]).toEqual([0, 0])
  table.setSorting([{ id: 'name', desc: true }])
  expect(ids(table)).toBe('1 0 2')
  table.dispose()
})
test('a table nobody holds is collected', async () => {
  v8.setFlagsFromString('--expose_gc')
  const gc = vm.runInNewContext('gc');
  (() => { ids(sorted()) })()
  for (let i = 0; i < 20 && openTables(); i++) { gc(); await settle() }
  expect(openTables()).toBe(0)
})
test('on a server the memory is given up when the task ends', async () => {
  host.server = true
  const table = sorted()
  expect([ids(table), openTables()]).toEqual(['2 0 1', 1])
  await settle()
  expect(openTables()).toBe(0)
  expect(ids(table)).toBe('2 0 1')
})
```

- [ ] **Step 2: Translate** `implementation/core/autoReset.test.ts` (34 tests, less those about expanding, grouping and selection). Run. Expected: FAIL.

- [ ] **Step 3: Implement the resets.** They fire only after a stage is computed again because someone read rows, in a `queueMicrotask`, and never for a table's first computation or for new column definitions alone. The page goes to 0, not to `initialState`, when `autoResetAll ?? autoResetPageIndex ?? !manualPagination`. Sorting resets only when `autoResetAll ?? autoResetSorting ?? false`.

- [ ] **Step 4: Implement the lifetime.** The `FinalizationRegistry` must hold the `EngineTable` and never the table, or nothing is ever collected. On a server, schedule `release()` once per task with `setTimeout`.

- [ ] **Step 5: Run `npx vitest run && npm run types`.** Expected: all pass.

- [ ] **Step 6: Commit** as `add automatic resets and cleanup`.

---

### Task 7: Benchmarks and the check

**Files:**
- Create: `bench/` (copy of `spike/bench/` without `src/blood/`, `src/drivers/blood-*.ts`, `test/behaviour/` and our spike runners), `bench/src/drivers/ours.ts`, `bench/src/step1.ts` (the 42 ids), `bench/src/run-ours.ts`, `bench/src/gate.ts`, `bench/out/step-1/`
- Modify: `bench/src/scenarios/pages.ts`
- Test: `bench/test/ours.test.ts`

**Interfaces:**
- Consumes: everything exported from `table/src/index.ts`.
- Produces: `node src/run-ours.ts <ids|step1> <sizes|own> <out.json>` and `node src/gate.ts`.

- [ ] **Step 1: Write the driver.** Nothing else goes in it, so that no work moves off the clock.

```ts
export const createTable: Driver = (_lib, { data, columns, state, options }) =>
  constructTable({ data, columns, initialState: state, autoResetAll: false, ...options } as any)
```
The page passes our own exports as `lib`, since four scenarios read `lib.filterFn_*`.

- [ ] **Step 2: Write the output test.** For each id in `step1.ts`, `runScenario` at 500 rows gives the same `fingerprint` as TanStack 9.3.8. The 42 ids: `search-as-you-type`, `server-side-list`, `refresh-data`, `growing-log`, `many-tables`, `open-and-close`, `core-flat`, `read-values`, `filter-columns`, `filter-global`, `sort-multi`, `paginate`, the 7 `sort-*` functions and the 23 `filter-*` functions.

Run: `node --test test/ours.test.ts`. Expected: 42 passed. Fix any difference in `table/`, never in the driver or the scenarios.

- [ ] **Step 3: Add a non-English pair of page tasks** to `pages.ts`: `page-sort-intl` and `page-filter-intl`, the same as `page-sort-text` and `page-filter` but with names passed through `(s) => s.replace('i', 'í').replace('a', 'å').replace('o', 'ö')` and typing `s`, `sm`, `smí`, `smít`.

- [ ] **Step 4: Write `run-ours.ts`** from `spike/bench/src/run-blood.ts`. Contenders: TanStack and ours. It writes the machine, browser version, load and every sample range, as the spike did.

- [ ] **Step 5: Write `gate.ts`.** For each of the five original page tasks at 100,000 rows it measures the spike (`spike/bench/src/drivers/blood-table.ts`) and ours in turn, five times each, and compares the medians. It prints one line per task and exits 1 if any ratio is above 1.20 or any output differs.

- [ ] **Step 6: Run the gate** on an idle machine: `node src/gate.ts`. Expected: five ratios at or below 1.20.

  The number sort is the one to watch. In Node the skeleton measured 13% to 45% slower than the spike on it, with much noise. If a task fails, profile it, then try in this order: fewer copies between `ColumnValues` and the engine, `--opt 3` (the engine grows from about 16 to 20 KB), a smaller row class. **If it still fails, stop and report. The spec says to revisit the design, not to move the limit.**

- [ ] **Step 7: Run all step 1 scenarios and page tasks**, and keep the raw results

```bash
node src/run-ours.ts step1 own out/step-1/scenarios.json
node src/run-ours.ts page-open,page-sort-number,page-sort-text,page-flip,page-filter,page-sort-intl,page-filter-intl 10000,100000,1000000 out/step-1/pages.json
```
Expected: 0 mismatches. A scenario where TanStack is faster is a finding, not a failure. Write each one down in `out/step-1/README.md` next to the wins, with both times.

- [ ] **Step 8: Commit** as `add benchmarks and step 1 results`.

---

### Task 8: One command to check everything

**Files:**
- Create: `check.sh`, `table/tsconfig.build.json`, `table/README.md`, `bench/src/size.ts`
- Modify: `README.md`, `table/package.json`

- [ ] **Step 1: Build the package.** `npm run build` in `table/` runs `tsc` into `dist/`, with declarations and `.ts` imports rewritten to `.js`. `exports` points `"."` to `dist/index.js` and its types. `files` is `dist` and the two licenses.

Test it as a user would: `npm pack`, install the file in an empty temporary folder, sort three rows in Node, and typecheck the same file.

- [ ] **Step 2: Write `bench/src/size.ts`.** It bundles and minifies `import * as all from 'hemotable'`, prints the Brotli size, and exits 1 above 40 KB.

- [ ] **Step 3: Write `check.sh`.** It runs these at the same time, prints the output of any that fails, and exits 1 if one did: `blood test` in `engine/`, `toolchain/build-engine.sh --check`, types and tests in `table/`, output tests in `bench/`, `size.ts`. The speed gate stays separate, because it needs an idle machine. CI will run this script once the repository has a home.

Run: `sh check.sh; echo $?`. Expected: `0`. Break one expected value in `sorting.test.ts`: `1`, naming that test. Restore it.

- [ ] **Step 4: Write `table/README.md`.** One example, then the Content Security Policy requirement (`'wasm-unsafe-eval'` in `script-src`), what works so far, and how it differs from TanStack: pages are on only when `pagination` is set, there is no `features` option, and the contradictory pairs from section 7 of the spec. State no speed that is not in `bench/out/step-1/`.

- [ ] **Step 5: Run `sh check.sh` and commit** as `add package build and checks`.

---

## Roadmap for the next plans

| Step | Contents | Ends when | Decided by step 1 |
|---|---|---|---|
| 2 | Groups, totals, facets, nested rows, expanding, row selection | 70 of 71 scenarios give the same output | Whether `filter-global` and the small scenarios need work first |
| 3 | Headers, visibility, order, pinning, sizing, cell selection and spanning | All 71 match, all 17 features compared | Nothing |
| 4 | `useTable` for React, full types, docs, demo | A TanStack example app runs after only the changes in section 6 of the spec | The product name is needed here |
| 5 | Chromium, Firefox and Safari, click-to-paint in React, published results | The launch bar | Which browser runs need a closer look |

## Left from step 1

### Faults left open

Paths are under `table/src/`, except in the last line. TanStack has none of these faults.

- **`values.ts`, a getter runs twice.** A getter behind an `accessorKey` that has its own column of numbers read halfway through runs twice for most rows. The order is right.
- **`pipeline.ts`, one read fails.** If the engine crashes and user code sets new data while the work is repeated, that read ends in "failed twice". The next one works.
- **`rows.ts`, `addMeta` is lost** if a filter function first has its own table read with other filters and then calls `addMeta`.
- **`rows.ts`, wrong rows** if a global filter function assigns `row.columnFilters`. Its answer then goes into the old dictionary, and a row that it refuses can pass.
- **`pipeline.ts`, the page is reset for no reason** after an unrelated error if the columns are new and their sort functions are too. The cause is the `catch` in `read`, which forgets what the order was made for.
- **`features/filtering.ts`, a filter does not run again** if it is a custom global one that writes on the row itself instead of calling `addMeta`, and its columns change places.
- **`pipeline.ts`, an order keeps its sorted model after `dispose()`** if one of its columns went away during its first sort.
- **`rows.ts`, rows inside Vue's deep `reactive()`.** `row.getDisplayIndex()`, `row.table.store.state` and a column's setters such as `toggleSorting()` throw there, because `Pipeline` and `Store` have private fields. Reading values and cells works. A shallow proxy is no problem.
- **`rows.ts`, a custom sort or filter function keeps the old rows** if it reads `row.getUniqueValues(id)` of a column that has its own `getUniqueValues`, was read that way, and then loses its accessor but keeps its id. The cause is `reach()`, which takes such a column for a current one. The re-review tried this in its first line, with all tests and 588,000 comparisons clean: `(columns ?? this.table.getAllFlatColumns().filter(({ accessorFn }) => accessorFn)).map(({ id }) => id)`.
- **`state.ts`, `const { subscribe } = table.store` throws when it is called,** because it loses `this`.
- **`filterFns.ts`, `between` and `betweenInclusive` throw "not iterable"** if the caller's own `resolveFilterValue` returns a number or an object that is not a list. TanStack keeps every row (`isWithin`).
- **`pipeline.ts`, other rows for negative pages.** With a `pageIndex` of -2 or less, or a negative `pageSize`, TanStack counts from the end of the rows, as `slice` does. We show none.
- **`engine/client.ts`, 2 GB or more of text in the engine fails** with "out of memory". Rows that share one long string each count.
- **`bench/src/`, a version that is `unknown`.** Without Git, a single step that is run by hand writes that into its file. Only `measure.ts` refuses. This one is about our benchmarks, not the table.

### For step 2

- **The size budget.** Step 1 takes 31.3 KB, after a denser way to store the engine saved 5.9 KB. What steps 2 and 3 add costs TanStack up to 15.5 KB, so the finished table may take 50 KB (decided on 2026-12-30). `bench/src/size.ts` holds step 1 to 33 KB, and each step raises that on purpose.
- **`row.index` is also the engine's row number,** which it cannot be with `getSubRows`, where it counts among the rows of one parent. It is used so in `place` (`pipeline.ts`), in `TableRow` and `resultsOf` (`rows.ts`), and in `compared` and `comparison` (`engineCopy.ts`).
- **A visible row is taken to be a data row** in `Stage` (`pipeline.ts`) and `source.rows(numbers)` (`rows.ts`). Group rows are not.
- **Not every `on…Change` gets a function.** For row selection and expanding, and in step 3 for column sizing, column resizing and cell selection, TanStack's setters hand on what the caller gave, as they do for the global filter. `setState` (`state.ts`) always hands on a function.
- **496 of the engine's roughly 1,100 SIMD instructions only put single bytes into vectors or take them out.** It is worth a look whether they can go.

### For step 4

- **The React adapter must not dispose a table that it reads again in the same task,** because `dispose()` drops the automatic resets that are queued.
- **A public switch for programs outside a browser** that keeps the engine's memory between tasks. Without it, each later task copies and sorts again (`host` in `engine/instance.ts`).

### For step 5 and publishing

- **Nothing ran in Firefox or Safari** so far.
- **`toolchain/setup.sh` fetches builds for macOS on arm64 only,** so CI on Linux needs more.
- **The speed gate is run by hand.**
- **The engine keeps its memory as long as a `data` array lives,** also after the sorting and filters that needed it are gone.
