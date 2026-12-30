# Changelog

What is new in each version of hemotable. [README.md](README.md#versions) says how versions are counted.

## Unreleased

## 0.1.0 - 2026-12-30

The first version. It covers step 1 of 5: a table opens, sorts, filters, searches and pages with the answers of TanStack Table 9.3.8.

- **Tables** with columns, column groups, rows, cells and controlled state, through `constructTable` and `createColumnHelper`.
- **Sorting** by one or more columns, **filters** for columns and for the whole table, and **pages**, with all of TanStack's sort and filter functions or your own.
- **An engine in Blood**, compiled to WebAssembly and part of the package. It needs no download of its own and has no dependencies.
- **`table.getVisibleRows(from, to)`** for long lists that scroll, and **`table.dispose()`** to give back memory at once. TanStack has neither.
- **`version`**, to show which version an app runs.

**Speed:** @@SPEED@@ The [results page](https://github.com/desiboli/hemotable/blob/main/bench/out/step-1/README.md) has every case, with those that we lose.

**Not there yet:** headers, grouping, nested rows, row selection, column features and React. [How it differs from TanStack](https://github.com/desiboli/hemotable/blob/main/table/README.md#differences-from-tanstack-table-938) lists the rest. Only Chromium was tested.
