# TanStack's tests that we skip

TanStack Table 9.3.8 has 590 tests in the files below. 503 are translated and 87 are skipped. The reasons are:

- **nested rows:** needs `getSubRows`, `subRows` or expanding, which come in a later step.
- **grouping:** comes in a later step.
- **later feature:** the feature is not here yet. The reason names it.
- **no registration:** the test leaves something out of the table on purpose. With us, every feature and built-in function is always there.
- **internals:** the test reaches into fields or functions of TanStack that are not part of its documented API, such as `_valuesCache`, or puts a function of its own in the place of one of a row or table. Built-in functions read whole columns here, so they do not see a replaced `row.getValue`.

| Source, in `packages/table-core/tests/` | Tests | Translated | Skipped |
|---|---|---|---|
| `implementation/core/row-models/createCoreRowModel.test.ts` | 18 | 7 | 11 |
| `unit/core/columns/coreColumnsFeature.utils.test.ts` | 16 | 14 | 2 |
| `unit/core/rows/coreRowsFeature.utils.test.ts` | 21 | 17 | 4 |
| `unit/core/cells/coreCellsFeature.utils.test.ts` | 4 | 4 | 0 |
| `unit/features/row-pagination/rowPaginationFeature.utils.test.ts` | 52 | 52 | 0 |
| `implementation/features/row-pagination/createPaginatedRowModel.test.ts` | 16 | 9 | 7 |
| `unit/fns/sortFns.test.ts` | 57 | 57 | 0 |
| `unit/features/row-sorting/rowSortingFeature.utils.test.ts` | 52 | 51 | 1 |
| `implementation/features/row-sorting/createSortedRowModel.test.ts` | 26 | 20 | 6 |
| `unit/fns/filterFns.test.ts` | 141 | 141 | 0 |
| `unit/features/column-filtering/columnFilteringFeature.utils.test.ts` | 28 | 28 | 0 |
| `unit/features/global-filtering/globalFilteringFeature.utils.test.ts` | 20 | 20 | 0 |
| `implementation/features/column-filtering/createFilteredRowModel.test.ts` | 38 | 16 | 22 |
| `implementation/features/column-filtering/filteringDifferential.test.ts` | 13 | 10 | 3 |
| `implementation/features/column-filtering/filteringOptimizationEdgeCases.test.ts` | 19 | 13 | 6 |
| `implementation/features/column-filtering/filteringRowState.test.ts` | 35 | 22 | 13 |
| `implementation/core/autoReset.test.ts` | 34 | 22 | 12 |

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

## createFilteredRowModel

| Test | Reason |
|---|---|
| allows a filter function to inspect structural parent rows | nested rows |
| should keep a matching parent with recursively filtered subRows | nested rows |
| should clone matching parents that have subRows | nested rows |
| should drop the entire subtree of a non-matching parent even if children match | nested rows |
| should include cloned rows and exclude dropped rows in flatRows and rowsById in pre-order | nested rows |
| should retain a non-matching parent when any descendant matches | nested rows |
| should flatten rows in pre-order with each parent ahead of its sub-rows | nested rows |
| should keep a matching parent that has no matching children | nested rows |
| should drop a non-matching parent whose descendants all fail | nested rows |
| should retain a 3-level chain of non-matching ancestors above a matching leaf | nested rows |
| should prune matching subRows from a matching parent while filtering | nested rows |
| should skip the parent predicate when matching descendants retain it | nested rows |
| should keep subRows unfiltered when maxLeafRowFilterDepth is 0 (from root) | nested rows |
| should treat rows as leaves when maxLeafRowFilterDepth is 0 (from leaf) | nested rows |
| should include unfiltered descendants of kept rows in flatRows and rowsById (from root, depth 0) | nested rows |
| should include kept-as-is grandchildren in flatRows when maxLeafRowFilterDepth is 1 (from root) | nested rows |
| should stop filtering below depth 1 when maxLeafRowFilterDepth is 1 (from root) | nested rows |
| should stop consulting descendants below depth 1 when maxLeafRowFilterDepth is 1 (from leaf) | nested rows |
| should filter deep trees fully with the default depth of 100 | nested rows |
| should preserve filter flags and metadata on nested … clones | nested rows |
| flattens rows depth-first with each parent preceding its sub-rows (root filtering) | nested rows |
| flattens rows depth-first with each parent preceding its sub-rows (leaf filtering) | nested rows |

## filteringDifferential

| Test | Reason |
|---|---|
| filters by values written to the row cache | internals: `_valuesCache` |
| honors a getValue override on a single row | internals |
| honors getValue customized by a table feature | internals: a table feature of its own, of which we have none |

## filteringOptimizationEdgeCases

| Test | Reason |
|---|---|
| shares flags and meta between tree clones and source rows regardless of access order, and isolates clones across refilters | nested rows |
| honors row.getUniqueValues override and _uniqueValuesCache in createFacetedUniqueValues | later feature: facets |
| does not leak internal filter compiler symbols on the public package barrel | internals |
| supports direct filterRows without columnFilteringFeature registered | internals: `filterRows` |
| ignores inherited properties on a null-prototype-backed _valuesCache | internals: `_valuesCache` |
| invokes a getter-backed row.getValue once per row in multi-column passes | internals |

## filteringRowState

| Test | Reason |
|---|---|
| honors getValue replaced by an earlier filter | internals |
| honors a value cache replaced by an earlier filter | internals: `_valuesCache` |
| releases the filtered rows when filters are cleared | internals: `_filteredClean` |
| facets a row that a filter threw on by the flags it already has | later feature: facets |
| uses flags changed after filtering | later feature: facets |
| uses flags assigned with manual filtering (filterFromLeafRows: %s) | later feature: facets |
| counts unique values through row.getUniqueValues | later feature: facets |
| keeps flags on rows copied by sorting and selection | nested rows |
| follows rows order when flatRows is ordered differently | internals: a replaced `getPreFilteredRowModel` |
| flags old and new rows in one model (%s) | internals: a replaced `getPreFilteredRowModel` |
| returns clones that keep their flags after a refilter | nested rows |
| gives clones their own value cache (filterFromLeafRows: %s) | nested rows |
| runs the row init hook of other features on every clone | nested rows |

## autoReset

| Test | Reason |
|---|---|
| should reset pageIndex when grouping changes | grouping |
| should not reset pageIndex for state changes that do not recompute row model stages | later feature: row selection |
| all 10 in "autoResetExpanded end-to-end wiring" | nested rows |

## Translated in part

These count as translated. What is missing because of nested rows or facets has to be added with them.

- coreRowsFeature.utils, "should find rows by id, including nested rows": the half without nested rows, as "should find rows by id".
- coreRowsFeature.utils, "row_getParentRow should return the direct parent or undefined" and "row_getParentRows should collect ancestors from root to parent": the half about a root row, which has none, without nested rows.
- createCoreRowModel, "should reference the same row objects as flatRows", and createPaginatedRowModel, "should pass through the whole pre-model rowsById map, not just the page": on flat data, without nested rows.
- coreRowsFeature.utils, "should reuse cell instances across calls": without the line that expects two arrays, which only holds for the static function that TanStack's test calls.
- filterFns, "%s leaves the range open and warns", and createFilteredRowModel, "should apply no global filtering and warn in dev when the globalFilterFn name is not registered": without the warnings in the console, which we do not have.
- filteringDifferential, the tests with a seed: flat rows, without nested rows and facets. "runs an accessor once per row across filtering, refiltering, faceting and rendering": without facets.
- filteringOptimizationEdgeCases, "supports filter counts at and past the bitmask limit of 29, with faceted exclusions": without facets.
- filteringRowState, "hides the previous flags from an accessor that reads its own row": without the half that empties `_valuesCache`.
- filteringRowState, "keeps flags and meta on a copy of a row (sub rows: %s)" and "serializes a kept row without rows the filter dropped": without nested rows.
- autoReset, "should preserve sorting by default when data changes": without the line that expects `autoResetSorting: false` among the options, because we do not add defaults there.
- autoReset, "should not reset sorting when filters or grouping change" and "should not push controlled-state resets to the consumer on mount": without grouping and expanding. All tests are on flat data.
