# TanStack's tests that we skip

TanStack Table 9.3.8 has 262 tests in the files below. 225 are translated and 37 are skipped. The reasons are:

- **nested rows:** needs `getSubRows`, `subRows` or expanding, which come in a later step.
- **grouping:** comes in a later step.
- **later feature:** the feature is not here yet. The reason names it.
- **no registration:** the test leaves something out of the table on purpose. With us, every feature and built-in function is always there.

| Source, in `packages/table-core/tests/` | Tests | Translated | Skipped |
|---|---|---|---|
| `implementation/core/row-models/createCoreRowModel.test.ts` | 18 | 7 | 11 |
| `unit/core/columns/coreColumnsFeature.utils.test.ts` | 16 | 14 | 2 |
| `unit/core/rows/coreRowsFeature.utils.test.ts` | 21 | 17 | 4 |
| `unit/core/cells/coreCellsFeature.utils.test.ts` | 4 | 4 | 0 |
| `unit/features/row-pagination/rowPaginationFeature.utils.test.ts` | 52 | 46 | 6 |
| `implementation/features/row-pagination/createPaginatedRowModel.test.ts` | 16 | 9 | 7 |
| `unit/fns/sortFns.test.ts` | 57 | 57 | 0 |
| `unit/features/row-sorting/rowSortingFeature.utils.test.ts` | 52 | 51 | 1 |
| `implementation/features/row-sorting/createSortedRowModel.test.ts` | 26 | 20 | 6 |

## createCoreRowModel

| Test | Reason |
|---|---|
| should list rows depth-first with each parent before its children | nested rows |
| should have flatRows.length equal to the total node count | nested rows |
| should contain every dotted default id for nested rows | nested rows |
| should use the row index for root rows and parentId.index for children | nested rows |
| should receive (originalRow, index, parentRow) including the parent for nested rows | nested rows |
| should key rowsById with the custom ids for nested rows | nested rows |
| should yield empty subRows when getSubRows returns undefined | nested rows |
| should yield empty subRows when getSubRows returns an empty array | nested rows |
| should call getSubRows with (originalRow, index) | nested rows |
| should assign depth 0, 1, 2 and the correct parentId for nested rows | nested rows |
| should equal the raw subRows array by reference | nested rows |

## coreColumnsFeature.utils

| Test | Reason |
|---|---|
| should move grouped columns with only the grouping feature | grouping |
| should apply column order before moving grouped columns | grouping, and later feature: column order |

## coreRowsFeature.utils

| Test | Reason |
|---|---|
| should preserve cell identity across column order changes | later feature: column order |
| memoizes the deepest structural sub-row depth on the table | nested rows |
| returns zero for flat and empty row models | nested rows: `getMaxSubRowDepth` |
| row_getLeafRows should flatten all descendants | nested rows |

## rowPaginationFeature.utils

All six are in `table_autoResetPageIndex`.

| Test | Reason |
|---|---|
| should reset the page index for client-side pagination | later feature: automatic resets |
| should reset to the first page instead of the initial page index | later feature: automatic resets |
| should not invoke onPaginationChange when already on the default page | later feature: automatic resets |
| should invoke onPaginationChange when off the default page | later feature: automatic resets |
| should not reset when manualPagination is set | later feature: automatic resets |
| should reset even for manual pagination when autoResetPageIndex opts back in | later feature: automatic resets |

## createPaginatedRowModel

| Test | Reason |
|---|---|
| should let expanded children consume page slots and spill across page boundaries | nested rows |
| should slice unexpanded rows then append expanded children without consuming page slots | nested rows |
| should append expanded children when pageSize is Infinity | nested rows |
| should rebuild flatRows from the page rows including all subRows regardless of expanded state | nested rows |
| should not duplicate expanded sub-rows in flatRows (default paginateExpandedRows) | nested rows |
| should not duplicate expanded sub-rows in flatRows with paginateExpandedRows: false | nested rows |
| should include expanded children when expanded rows bypass manual pagination | nested rows |

## rowSortingFeature.utils

| Test | Reason |
|---|---|
| falls back to text when alphanumeric is not registered | no registration |

## createSortedRowModel

| Test | Reason |
|---|---|
| keeps branch row identity when sorted subRows are unchanged | nested rows |
| clones branch rows when sorted subRows change | nested rows |
| does not copy memoized row APIs from the original row to sorted branch clones | nested rows |
| builds leaf-row memos for sorted branch clones from the clone subRows | nested rows |
| flattens each parent ahead of its own sub-rows | nested rows |
| flattens nested branch clones rather than the rows they replaced | nested rows |

## Translated in part

These count as translated. What is missing has to be added with nested rows, except for the last one.

- coreRowsFeature.utils, "should find rows by id, including nested rows": the flat half, as "should find rows by id".
- coreRowsFeature.utils, "row_getParentRow should return the direct parent or undefined" and "row_getParentRows should collect ancestors from root to parent": the half about a root row, which has none.
- createCoreRowModel, "should reference the same row objects as flatRows", and createPaginatedRowModel, "should pass through the whole pre-model rowsById map, not just the page": on flat data.
- coreRowsFeature.utils, "should reuse cell instances across calls": without the line that expects two arrays, which only holds for the static function that TanStack's test calls.
