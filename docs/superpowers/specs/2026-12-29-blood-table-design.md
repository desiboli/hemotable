# hemotable: design

Status: approved by Anarki on 2026-12-29. The name was decided on 2026-12-30.

## 1. What we are making, and why

A table library for the web with TanStack Table's features and its style of API, and a data engine written in Blood. It is the next of the Blood rebuilds, after Hemogrid and Hemograph.

The point is to outperform TanStack Table and prove it. A feature that works but is not faster, or a speed claim nobody can check, misses the goal.

## 2. Goals, non-goals and anti-goals

**Goals**

- Faster than TanStack Table on what people wait for in big tables: opening, sorting, filtering, searching, grouping.
- The same answers as TanStack: same rows, same order, same totals.
- Familiar to TanStack v9 users. Column definitions carry over unchanged.
- Proof that anyone can rerun.

**Non-goals for 1.0**

- A drop-in replacement for the `@tanstack/react-table` package.
- Adapters other than React and plain JavaScript. Vue, Svelte and Solid come next.
- React Native, whose JavaScript engine has no WebAssembly.
- Work on a background thread. The slowest single step measured, a first text sort of 1 million rows, took 114 ms.
- Rendering or styling. Like TanStack Table, this is headless.
- Custom features (TanStack's plugin system). Custom sort, filter and total functions are supported.
- Servers that refuse to compile embedded WebAssembly, such as Cloudflare Workers. Server rendering on Node is in scope.

**Anti-goals: signs that we went wrong**

- Two ways to compute the same thing, a fast one and a slow fallback, that can disagree.
- Calls from Blood back into JavaScript, or a call into Blood for every cell or row.
- A benchmark that is only won by moving work off the clock.
- A result we lose and do not publish.

## 3. Constraints

- **Blood is pre-alpha** and promises no compatibility before 1.0. We pin 0.0.26 and upgrade on purpose. The built engine is committed, so users never need Blood. CI does: it runs the native tests and checks that the committed engine matches its source.
- **Clang 23.1.8 or later for release builds.** Blood warns that 23.1.6 can produce wrong code at our optimization level. The spike's engine came out byte-identical with both, so its results stand.
- **WebAssembly on a page with a strict Content Security Policy** needs `'wasm-unsafe-eval'` in `script-src`. This is new for TanStack users and goes near the top of the docs.
- **The first render must have rows,** so the engine starts synchronously. That means embedding it in the JavaScript as text. The spike's engine is 11.8 KB compressed (Brotli) and 12.0 KB once embedded.
- **TanStack Table is MIT licensed.** Its notice stays with everything copied or translated from it, including its benchmark scenarios.

## 4. Approaches considered

| | A. Blood inside TanStack | B. Our own table (chosen) | C. Everything in Blood |
|---|---|---|---|
| What it is | An engine plugged into TanStack v9's feature slots | Our API, with the heavy work in Blood | Also columns, cells and headers in Blood |
| Open 1M rows, sorted | 6.4× faster | 12.9× faster | Not measured |
| First number sort, 1M rows | 12.2× | 18.4× | Not measured |
| First text sort, 1M rows | 14.8× | 13.8× | Not measured |
| Type 4 letters, 1M rows | 2.7× | 9.5× | Not measured |
| Cost to users | Swap a few imports | Change the import, drop the feature list | As B |

- **A** is the easiest to adopt, but TanStack still builds and walks its own row objects, which caps the gain. On TanStack's search-as-you-type test it reached 1.6×.
- **B** wins by building only the rows that are read and by keeping sort orders and lower-cased text between interactions. On a first text sort the two are level. The cost is that we own the whole feature set.
- **C** fails on the boundary: a call into Blood costs about 0.14 µs, and a page reads hundreds of cells per render. Reading a value from a JavaScript object costs a few nanoseconds.

The engine built for B could still power A later.

## 5. How it works

### Who owns what

| What | Owner | Why |
|---|---|---|
| The data, and all settings (sorting, filters, selection and so on) | JavaScript | One source of truth. Everything in Blood can be rebuilt from it |
| Sorting, text search, grouping, built-in totals, facet counts, the order of nested rows | Blood | Heavy work over whole columns |
| All other filters | JavaScript, in one pass | Already fast there, and custom filters have to run there anyway |
| Row, cell and header objects | JavaScript, created when read | Cheap there, and custom code needs them |
| Column visibility, order, pinning, sizing, resizing; row pinning; row and cell selection; cell spanning; pages | JavaScript | Few items, or simple lookups |

### What crosses into Blood

Measured on 100,000 rows:

| Work | Time |
|---|---|
| `status === 'active'`, one pass over the data in JavaScript | 0.2 ms |
| Number range, one pass over the data in JavaScript | 1.9 ms |
| Copy a number column | 1.2 ms |
| Number range over a copied column, in JavaScript | 0.2 ms |
| Name contains "smi", any case, in JavaScript | 4.7 ms |
| The same in Blood, copying the column first | 3.2 ms |
| The same in Blood, column already there | 0.9 ms |
| Sort a number column in Blood, copy included | 2.6 ms |
| TanStack's 23 filter functions, for comparison | 5.4 to 9.0 ms |

So the rule is: **text search ("contains") and anything that orders, groups or totals goes to Blood. Every other filter is one JavaScript pass that hands Blood a pass/fail mark per row.** Built-in number filters read the column's saved copy, so dragging a range slider costs 0.2 ms a step. Custom filters read the data.

Values cross as flat columns, copied the first time something needs them:

- **Numbers, dates, booleans** as 64-bit floats.
- **Text** as UTF-8. When case is ignored, Blood lower-cases plain ASCII text, as the spike did. Any other text is lower-cased in JavaScript first, value by value, because only JavaScript's own rules match TanStack's.
- **Repeated values,** for grouping and facets, as a number per distinct value.
- **The result of a custom sort function** as ranks (0 for the first distinct value, 1 for the next). From there on it is an ordinary column.

Non-English text gains less. Lower-casing and encoding 100,000 such values one at a time took 19.8 ms, against 2.2 ms for ASCII. Encoding them in batches and letting Blood find where each value ends should recover much of that. It has not been tried.

Anything Blood cannot order exactly, such as a column mixing numbers and text, uses the ranks path. That is not a second pipeline: it only changes how a column's ranks were made.

### From data to rows

1. **Filter.** Pass/fail marks from JavaScript and hits from text search combine into one mark per row. Changing one filter recomputes only that filter. For facets, a column is counted over the rows that pass every filter except its own.
2. **Group.** Rows with equal values are gathered, in the order each value first appears. Built-in totals are computed in Blood when a sort or a reader needs them.
3. **Sort.** Several columns combine by packing their ranks into one key. Groups sort by their own values and totals, and rows sort inside their group or parent.
4. **Expand.** Nested rows and groups are flattened into the visible order.
5. **Hand over.** Blood returns the number of visible rows, then the row numbers for the range JavaScript asks for.

The speed comes from step 3. The ranks of a column sorted by a built-in function cover all rows and are saved, so typing in a filter or changing direction does not sort that column again. Two things do cause new ranks, because TanStack's answer depends on the filtered rows:

- **Custom sort functions** see only the rows that pass the filters, and run again when those rows change. This is what makes fuzzy search work, where the filter leaves a score on each row for the sort to read. It also means typing in a filter while sorted by a custom function stays slow.
- **Automatic sort functions** are chosen from the first 10 filtered rows. If a filter changes the choice, the column is ranked again.

### The boundary

One engine per page holds every table. The probe kept 5,000 tables alive in one engine, and memory stayed at 3 MB over 20,000 table openings. The calls are:

- open and close the engine; add, reset and drop a table
- set a column (numbers, text, codes or ranks), the parent of each nested row, or the marks for one filter
- run one stage: filter, group, sort or expand
- read results: visible rows in a range, a group's member rows and totals, or a column's counts
- set one value per group, for custom totals

JavaScript runs the stages one by one, so it can step in between them to call custom functions.

Rules for every call:

- Only integers, handles and flat arrays cross. The engine has no imports, so Blood cannot call JavaScript.
- An expected failure, such as a column with the wrong number of rows, returns a negative number. Running out of memory inside a call is not one: the allocation traps, and the table starts again with a new engine, as after any other crash.
- A visible row is one 32-bit number. The top bit marks a group row, which caps a table at 2^31 rows.

### When something changes

- **New `data` array:** every column and order for that table is dropped and copied again when needed. As in TanStack, data must be replaced and not edited in place.
- **New column definitions, same data:** as in TanStack, sorting and filtering are not computed again and values are not read again. TanStack does regroup when `columns` changes. We save groups, totals and custom ranks with the functions that made them, and remake them only if a function changed.
- **Automatic resets** (back to the first page after filtering, and so on) follow TanStack's options and defaults.
- **A table goes away:** adapters dispose of it on unmount. A `FinalizationRegistry` catches tables that were never disposed. When the last table goes, the engine instance is dropped too, because WebAssembly memory can grow but not shrink.
- **On a server** nothing unmounts, so a table gives up its engine memory as soon as the current task ends. If it is read again, it copies its columns again.

### If the engine crashes

A crash (a WebAssembly trap) loses the engine's contents, which the probe confirmed. JavaScript still has all the data, so the table starts a fresh engine (0.09 ms in the probe), copies what it needs and repeats the query once. A second crash is thrown to the caller with the query attached. A browser without WebAssembly gets a clear error and no fallback.

## 6. The API

**Rule: if TanStack v9 has a name for something, we use that name with that meaning, or we do not have it.** A near-miss is worse than a gap.

```tsx
const table = useTable({ data, columns, state: { sorting }, onSortingChange: setSorting })

table.getHeaderGroups()
table.getRowModel().rows      // the current page, or every row when pages are off
row.getValue('score')
```

- Column definitions (`accessorKey`, `accessorFn`, `header`, `cell`, `sortFn`, `filterFn`, `aggregationFn`, `meta` and the rest), state shapes and `on…Change` callbacks are TanStack's. Selection is `{ [rowId]: true }`.
- `rows` returns what TanStack's `rows` returns. An earlier sketch cut it down to the visible window. That turned out to be unnecessary: creating 100,000 row objects in shuffled order and reading a value from each took 2.4 and 4.9 ms in two runs.
- All 17 v9 features are always available, with nothing to register.
- **Pages** are on when `pagination` is in `state` or `initialState`. In v9, registering the feature turns them on with 10 rows a page. A table that relied on that must now say so.
- **Reading state:** `useTable` takes v9's selector as its second argument and puts the result in `table.state`. Plain JavaScript uses `constructTable`, `table.store.state` and `table.store.subscribe(fn)`, as in v9.
- **Built-in functions** can be named (`sortFn: 'text'`) or imported (`sortFn_text`), and the engine recognizes both.
- **Named custom functions** (`sortFns`, `filterFns`, `aggregationFns`) and the `tableMeta` and `columnMeta` types move from `tableFeatures({...})` to the table's own options, under the same names. `createColumnHelper` loses its features type parameter.

**Added,** for long lists that scroll. `table.getRowCount()`, which TanStack already has, gives the length:

```ts
table.getVisibleRows(from, to)  // only these row objects are created
table.dispose()                 // plain JavaScript only; useTable does it on unmount
```

**Left out:** the `features` option and row model factories (`createSortedRowModel()` and so on), `table.atoms`, and `table.Subscribe`. Everything must work with React Compiler switched on.

## 7. Matching TanStack's answers

The reference is TanStack Table 9.3.8. The rules that are easy to get wrong:

- **Ties** keep data order in both directions. `desc` reverses the comparison and not the tie-break.
- **`undefined`** follows `sortUndefined`. The default puts it last, and first when descending. `'first'` and `'last'` ignore direction.
- **`NaN`** sorts last ascending. `-0` equals `0`.
- **Pairs TanStack contradicts itself on.** Its basic comparison answers "smaller" both ways round for `null` against 0, text against a number, `true` against 1, and two equal dates sorted with `basic`. The outcome then depends on the browser's sort, so no exact match exists. In a column without text, `null`, `false` and 0 tie, `true` and 1 tie, and two dates of the same time tie. Text next to anything else has no fixed order, as in TanStack, and the other pairs in such a column have none either. The docs list them and the comparison tests avoid them.
- **Text** compares by UTF-16 unit, as JavaScript does. UTF-8 differs only for characters such as emoji against U+E000 to U+FFFF. Raising the two lead bytes of that range fixes it, with the marker that natural sorting puts before numbers moved above them. 400 mixed-script sorts all matched. Without the raised bytes, 282 of them did not. Text containing half of a surrogate pair uses the ranks path.
- **Automatic sort functions** are chosen from the first 10 filtered rows, as in TanStack.
- **Totals** add in data order, and an outer group adds its inner groups' totals. Any other order changes the last digits of a sum, so this loop must not be vectorized.
- **Filters** keep TanStack's rules for preparing the filter value and for removing empty filters.

## 8. The proof

### The launch bar

1. All 71 of TanStack's benchmark scenarios run on our table, at TanStack's sizes, against its newest release at that time.
2. The output matches in every one.
3. Every result is published, including the ones we lose, with the machine, browser versions, raw data and the command to rerun it.

The goal beyond the bar is to lose none of them. Any we still lose at launch is shown as a loss.

### Rules for a fair comparison

- TanStack's scenarios and driver are used unmodified. Our driver is published next to them.
- The clock starts and stops where TanStack's does. Our driver does in the untimed step only what the scenario asks for there. Creating row objects is asked for. Copying columns into Blood is not, so it stays on the clock.
- Where a scenario returns every row, we create and return every row on the clock.
- Every sample starts from a new table. Results served from saved work, such as flipping a sort, are labelled that way.
- Memory includes the engine's, and download size includes the embedded engine.
- A headline names the task and row count: "13 times faster to open 1 million sorted rows". The largest multiple, 223× for flipping a sort, comes from a saved order and is never the headline on its own.

### Also measured

- The five page tasks from the spike at 10,000, 100,000 and 1 million rows, in Chromium, Firefox and Safari.
- Click to painted screen in a React page with identical markup for both libraries, since users wait for that and the 71 scenarios leave drawing out.

### What to expect

TanStack's times are at each scenario's largest size on the spike's machine.

| Scenarios | TanStack today | Expected | Based on |
|---|---|---|---|
| 6 built-in sorts | 41 to 86 ms | 6 to 12× faster | Measured with design A |
| Sort by three columns, 200,000 rows | 259 ms | About 8× | Measured with design A at 100,000 |
| Custom sort | 78 ms | 2 to 3× | Estimate. The function still runs in JavaScript |
| 23 filters | 5 to 9 ms | 2 to 10× | Building blocks measured, not the whole |
| 9 totals | 11 to 20 ms | Faster, amount unknown | Not measured in Blood |
| Totals `count`, `first`, `last` | 0.03 to 0.04 ms | A tie | They only read a stored value |
| Growing log | 64 ms | Over 50× | Estimate. New data costs nothing until it is read |
| Search across all columns | 43 ms | 1 to 2×, the weakest big one | Estimate. Six columns are copied first |
| Search as you type, refresh, filters with counts, grouping, reports, nested rows, selecting many rows | 32 to 134 ms | Faster, amount unknown | Not measured with this design |
| Creating rows, reading values, filtering two columns, facet counts | 10 to 62 ms | Faster | Building blocks measured, not the whole |
| Paging, expanding, selecting all, reading a selection, opening folders | 0.2 to 7 ms | Close, could go either way | Not measured |
| Open and close a 1,000-row table 250 times | 137 ms | Faster | Opening one such table took 0.11 ms against 1.18 ms (`small.json`) |
| Server-side list, wide table, many small tables | 8 to 16 ms | Depends on our JavaScript | Not measured. Blood has little or nothing to do here |

We expect to lose on **download size** for simple tables. TanStack's sorting, filtering and paging come to 13.4 KB. Our budget for everything is 50 KB, against 28.1 KB for all of TanStack (all Brotli). It was 40 KB until step 1 was built. Step 1 takes 31.3 KB, and what steps 2 and 3 add costs TanStack up to 15.5 KB. Until then a check holds each step to its own limit, which is 33 KB for step 1.

## 9. Testing

- **Blood:** native tests (`blood test`) for every engine operation, without a browser.
- **Against TanStack:** random tables and random settings, compared row for row with TanStack 9.3.8. The spike did 520 comparisons for sorting and search and 400 for non-English text, with no differences. This grows to cover every feature, including missing values, mixed columns, nested rows and custom functions, and runs on every change.
- **TanStack's own tests:** about 1,600 in 85 files. We translate those that describe behavior and skip those about its internals.
- **Crashes and memory:** forced traps, thousands of openings, and running out of memory.
- **Browsers:** Chromium, Firefox and Safari. Only Chromium has been tried so far.
- **Speed on every change:** a short run of the five page tasks, to catch a slowdown early.

## 10. Project layout

```
engine/       the Blood package: a table engine that also works in native Blood apps, plus thin wasm exports
table/        the npm package: core, embedded engine, types, and a /react entry point
bench/        TanStack's benchmark project, our driver, and published results
toolchain/    pinned compiler setup
spike/        the evidence behind this document, removed at launch
```

## 11. Build order

Each step ends with a check. If one fails, we stop and revisit the design.

1. **Open, sort, filter, search, page,** with missing values, custom functions and all languages. *Check:* each of the five page tasks, as the median of five runs at 100,000 rows, is no more than 20% slower than the spike run on the same day. The comparison with TanStack is clean.
2. **Groups, totals, facets, nested rows, expanding, selection.** *Check:* 70 of the 71 scenarios run with matching output. `wide-table` needs step 3.
3. **Column features, pinning, cell selection and spanning.** *Check:* all 71 scenarios match, and all 17 features have been compared with TanStack.
4. **React, types, docs and a demo.** *Check:* a TanStack example app runs after changing only what section 6 lists.
5. **The proof.** *Check:* the launch bar.

## 12. Risks

| Risk | What we do |
|---|---|
| Blood changes under us | Pinned version, committed engine, and the comparison tests decide every upgrade |
| A Blood or Clang bug gives wrong rows | Random comparison with TanStack on every change |
| Keeping tables inside the engine is slower than the spike, whose functions kept nothing between calls | Checked at step 1. A call that keeps state costs 0.14 µs, so we do not expect it |
| Non-English text is much slower to copy than ASCII | Batch encoding is tried in step 1, and the benchmarks get a non-English column |
| Search across columns or the small scenarios lose | Found at step 2, while there is time to improve them |
| TanStack gets faster before launch | We compare with its newest release at launch |

## 13. Left to the builder

Exact names and signatures of engine calls, how a query is encoded, file layout inside packages, cache details, how much work grouping does up front, and the build tool.

## 14. For Anarki to decide

1. **The license** of the project.

Decided on 2026-12-29: launch with React and plain JavaScript only.

Decided on 2026-12-30: the name is `hemotable`, which was unregistered on npm that day. The download may take up to 50 KB. The first version is 0.1.0.

## Evidence

Every number comes from `spike/`, measured on an Apple M3 Max with 36 GB in Chromium 161. Raw output is in `spike/bench/out/`: page tasks in `1m.json`, `100k.json` and `small.json`, TanStack's 71 scenarios in `baseline.json`, building blocks in `costs.json`, row objects in `rows.txt`, and comparisons with TanStack in `comparisons.txt`. The engine-state probe ran in Node, and its output is in `spike/probes/state.txt`. TanStack's download sizes are from its published 9.3.7 report.
