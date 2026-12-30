# hemotable

A headless table library for the web, with the names and answers of [TanStack Table](https://tanstack.com/table/latest) v9 and an engine of its own. The engine sorts, searches and filters. It is written in [Blood](https://blood-lang.org/), compiled to WebAssembly and embedded in the package, which has no dependencies.

It is not a drop-in replacement: see [what comes later](#what-works-so-far) and [the differences](#differences-from-tanstack-table-938). The package is not on npm yet.

```js
import { constructTable } from 'hemotable'

const table = constructTable({
  data: [
    { name: 'Mia', score: 7 },
    { name: 'Adam', score: 9 },
    { name: 'Zoe', score: 8 },
  ],
  columns: [
    { accessorKey: 'name', header: 'Name' },
    { accessorKey: 'score', header: 'Score' },
  ],
  initialState: { pagination: { pageIndex: 0, pageSize: 50 } },
})

const draw = () => {
  for (const row of table.getRowModel().rows) console.log(row.getValue('name'), row.getValue('score'))
}
table.store.subscribe(draw)

table.getColumn('score').toggleSorting(true) // the highest score first
table.getColumn('name').setFilterValue('a') // Adam, then Mia
```

## Content Security Policy

If your page has a Content Security Policy, its `script-src` needs `'wasm-unsafe-eval'`:

```
Content-Security-Policy: script-src 'self' 'wasm-unsafe-eval'
```

This is new if you come from TanStack. Without it, a table shows its rows, but sorting or filtering throws an error that says so. There is no slower fallback.

## Browsers and servers

| Browser | From version | Decided by |
|---|---|---|
| Chrome, Edge | 115 | Before, the main thread could compile at most 4 KB of WebAssembly without waiting, and the engine has 46.6 KB. Since 115 the limit is 8 MB |
| Firefox | 119 | `String.prototype.isWellFormed` |
| Safari, also on iOS | 16.4 | `isWellFormed`, and SIMD in WebAssembly |

**Only Chromium 161 and Node 26 were tested.** The versions come from MDN's compatibility data and Chromium's source.

On a server, where there is no `window` and no web worker, all tables give up the engine's memory when the current task ends. You do not have to clean up, and a table that is read later copies its data again.

**A program that keeps one large table and reads it in many tasks pays for that each time.** Outside a browser, every task that shows another page of a sorted table, for example, copies the columns and sorts them again. TanStack sorts once and keeps the result. There is no option for this yet.

Servers that do not compile WebAssembly at run time, such as Cloudflare Workers, cannot sort or filter.

## What works so far

Columns and column groups, rows and cells, sorting by one or more columns, column filters, the global filter, pages, automatic resets, controlled state, and all of TanStack's sort and filter functions, or your own.

**An option that belongs to a later step throws an error**, such as "grouping is not supported yet":

- **Next:** nested rows (`getSubRows`), expanding, grouping, totals, facets and row selection.
- **After that:** order, visibility, pinning and sizes of columns, row pinning, cell selection and cell spanning.
- **Then:** React. For now there is only `constructTable`.

Some things are not there yet and cannot throw an error for you:

- **Headers.** There is no `getHeaderGroups()` or any other method for headers and footers. Use `getAllColumns()` and `column.columnDef.header`.
- **Methods** of later steps, on the table, its rows, columns and cells. No column is hidden yet, so use `row.getAllCells()` for `row.getVisibleCells()`, and `table.getAllLeafColumns()` for `table.getVisibleLeafColumns()`.
- **Column options** of later steps, such as `size`, `enableHiding` and `aggregationFn`, are accepted and do nothing.
- **Table options** that only go with a later step are accepted too: its `on…Change`, `manual…` and `autoReset…`, and an empty or `false` setting. `key` and `debug…` do nothing.

## Differences from TanStack Table 9.3.8

### Setting up

- **There is no `features` option.** Every feature is always on. Leave out the row model factories, such as `createSortedRowModel()`, and put `sortFns` and `filterFns` straight into the table's options. Types have no features parameter either: declare `TableMeta`, `ColumnMeta`, `SortFns`, `FilterFns` and `FilterMeta` with `declare module`.
- **Pages are on only when `pagination` is in `state` or `initialState`**, or once you call a page method such as `setPageSize`. Otherwise `getRowModel()` returns every row. TanStack shows 10 rows a page as soon as its feature is registered.
- **`features`, `atoms` and `mergeOptions` throw an error** that says what to use instead. Read the settings from `table.store.state`, and follow them with `table.store.subscribe(fn)`. There is no `table.atoms`, `table.baseAtoms`, `table.optionsStore` or `table.store.get()`.
- **The package exports only `constructTable`, `createColumnHelper`, the sort and filter functions with `constructSortFn` and `constructFilterFn`, its own `version`, and types.** An import of anything else fails, also of `tableOptions` (write a plain object) and `functionalUpdate` (write `typeof updater === 'function' ? updater(old) : updater`). There are no subpaths, such as `/flex-render` and `/static-functions`.
- **`globalFilterFn: undefined` and `getColumnCanGlobalFilter: undefined` mean "not given".** In TanStack the first turns the search off and the second lets it look in every column.
- **An unknown name of a sort or filter function gives no warning in the console.** As in TanStack, it sorts like `basic`, or filters nothing.

### Changing settings

- **Controlled state with equal content is no change.** If you give an equal `state` anew with each render, no subscriber is called, nothing is computed again and the page stays. TanStack notifies, and goes back to the first page. One exception: a filter whose value is a list, a date or another object can be run again, as in TanStack, and then the page goes back to the first. The same holds if its `resolveFilterValue` returns one, such as `(value) => value.split(',')` for the text `'a,b'`. That is always so if the function is your own. To avoid it, keep the same object between renders, or with `resolveFilterValue` the same `columnFilters` list.
- **Your own sort or filter function is not called again while nothing that belongs to it changed.** For a sort function that is the function itself, the filters and the data, and for a filter the function, its value and the data. TanStack calls a sort function again after any change of the sorting or the filters, and a filter function after any change of the filters. So if yours reads a variable that is not in the data, another direction does not make the sort function look again, nor another filter the filter function. Give the column a new function when that variable changes. As in TanStack, a new function counts from the next time that sorting or filters are set to something else, or given anew in `state`.
- **Automatic resets** have TanStack's options and defaults: `autoResetPageIndex` is on unless `manualPagination` is set, `autoResetSorting` is off, and `autoResetAll` overrides both.

### Rows

- **Row objects are made when they are first read**, and so are the lists `rowsById` and `flatRows`. Showing a page makes only the rows on it. `getFilteredRowModel().rows.length` makes all rows that match, and `getRowCount()` gives the same number without that. Your `getRowId` also runs only then.
- **The first `getRow(id)` takes longer in a long table**, and so does the first one after new data or filters, because it makes `rowsById` for all rows that match.
- **The data array is copied when it is first read.** As in TanStack, adding to it or replacing its items shows nothing until you give a new array, and a value is read from its record once, so a record that you change in place may show old and new values.
- **Accessors run for whole columns** when a table sorts or searches, also for rows that an earlier column has decided already.
- **Do not write to `row.index` or replace `row.getValue`.** The built-in functions read the data themselves.
- **`table.getVisibleRows(from, to)` is new**, for long lists that scroll. It makes only these rows.

### Orders that TanStack leaves to the browser

For some values, two of TanStack's sort functions say "smaller" both ways round, or call values equal that are not. Its order then depends on the browser's sort, and ours may be another one:

| Function | Values | Our order |
|---|---|---|
| `basic` | `null`, `false` and 0 next to each other, `true` next to 1, two dates of the same time | They tie, so they keep the order of the data |
| `basic` | Invalid dates | After all others, or first when descending |
| `basic`, `datetime` | `undefined`, with `sortUndefined: false` | Counts as 0, which is 1970 for a date |
| `basic`, `datetime` | Text next to anything else: `null`, numbers, `true`, `false` or dates | No fixed order, as in TanStack. Then the lines above do not hold either |

For text with some `null`, such as ISO dates, use `sortFn: 'text'`, which gives TanStack's order. The automatic choice does too, unless the first ten rows have no text: then it takes `basic`.

If your own sort function returns `NaN`, the two rows tie and the next sorted column decides. TanStack leaves them in the order of the data.

## `table.dispose()`

It gives back the engine's memory at once and drops automatic resets that did not run yet. A disposed table can still be read: it copies its data again when it sorts or filters.

You rarely need it. On a server the memory goes at the end of the task, and in a page it goes when a forgotten table is garbage collected. Call it when a view goes away and a late reset must not reach your callbacks any more, or when you cannot wait for the garbage collection.

## Speed and size

The [results page](https://github.com/desiboli/hemotable/blob/main/bench/out/step-1/README.md) compares both libraries on TanStack's own benchmark, with the cases that we lose and what each count leaves out. The download is at most 33 KB with Brotli, whatever you import, and will grow to at most 50 KB as features are added. TanStack is smaller if you sort, filter and paginate only.

## License

The package has no license of its own yet. Files that were translated from TanStack Table say so in their first line, and [its MIT license](LICENSE-TANSTACK) comes with the package. So does [Blood's](LICENSE-BLOOD), also MIT, because the engine contains parts of Blood's runtime and standard library.
