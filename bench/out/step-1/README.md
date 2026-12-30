# Results of step 1

<!-- Written by src/readme.ts from the files in this folder. Do not edit it by hand. -->

Our table against TanStack Table 9.3.8, measured on 2026-12-29 and 2026-12-30. Step 1 covers opening a table, sorting, filtering, searching and pages.

|  | Faster | Within noise | Slower |
| --- | --- | --- | --- |
| 42 of TanStack's 71 scenarios, those that step 1 covers, each at its largest size | 35 | 5 | **2** |
| **The same, with the lists `rowsById` and `flatRows` read as well** | 28 | 12 | **2** |
| The 42 as they are, at all their sizes, 186 cases | 170 | 14 | **2** |
| 7 page tasks of our own, 21 cases | 21 | 0 | 0 |
| **The same, with `getFilteredRowModel().rows.length` read after each change**, 21 cases | 21 | 0 | 0 |
| The 4 of all these that start from saved work, without that work, 14 cases | 14 | 0 | 0 |
| The first table of a new page, at 4 sizes | 2 | 1 | **1** |

**Which of the first two rows counts for you?** TanStack makes the lists `rowsById` and `flatRows` together with the rows of each row model. We make each list when somebody first reads it, and none of these scenarios does. An app that never reads them does not wait for them, so the first row is fair for it. It is not fair for an app that reads them. In the second row, both lists of every row model that a scenario asks for are read. An app that reads only some of them lies in between.

**`table.getRow(id)` reads `rowsById`.** The first call makes that list for all rows that pass the filters. So does the first call after the data or the filters change. When all filters are cleared, that is the list of all rows, which we make only once until the data changes. If the id is not among them, we make the list of all rows as well.

**We also make a row object only when it is read.** TanStack makes all of them. So where a case reads one page of a longer table, we make only the rows on that page. That is so in all page tasks, and in `search-as-you-type`, `refresh-data`, `growing-log` and `open-and-close`. An app that also reads `getFilteredRowModel().rows.length`, for example, makes us make all rows that match. The second row of the table includes that work. For the page tasks, the row below theirs includes it.

**Where TanStack is faster**, with how many times as long we take:

- **In its scenarios, at any size:** `filter-arrIncludes` at 100,000 rows (1.19 and 1.11), `filter-arrIncludesSome` at 100,000 rows (1.15 and 1.13).
- **With both lists read:** `paginate` at 200,000 rows (14.49 and 14.20), `filter-includesStringSensitive` at 100,000 rows (1.34 and 1.28).
- **In the page tasks:** none.
- **In the page tasks with all rows read:** none.
- **Without saved work:** none.
- **In the first table of a new page:** 100 rows (1.59 and 1.58).

**"Faster" and "slower" mean by more than 10% in both of two passes.** Anything else is "within noise". We were slower by more than that in only one of the passes in these cases:

- **In its scenarios, at any size:** `filter-includesStringSensitive` at 100,000 rows (1.03 and 1.14).
- **With both lists read:** `filter-arrIncludes` at 100,000 rows (1.10 and 1.11), `filter-arrIncludesAll` at 100,000 rows (1.07 and 1.12), `filter-arrIncludesSome` at 100,000 rows (1.06 and 1.19).
- **In the page tasks:** none.
- **In the page tasks with all rows read:** none.
- **Without saved work:** none.
- **In the first table of a new page:** none.

This rule was chosen after a first look at the results. The rule before it compared the gap with how much the two passes differed, and it hid a clear loss (`sort-custom` at that time), because both libraries had drifted in the same direction.

## How it was measured

|  |  |
| --- | --- |
| Machine | Apple M3 Max, 36 GB, 14 cores, Darwin 27.2.0 |
| Browser | Chromium 161.0.8219.4, headless, started by Playwright |
| TanStack | `@tanstack/table-core` 9.3.8 from npm |

| Table on this page | Our table | Started (UTC) | Load | TanStack's second pass differed, middle / most | Ours differed, middle / most | We went first, in the first and second pass |
| --- | --- | --- | --- | --- | --- | --- |
| TanStack's scenarios | `d6a89f2` | 2026-12-29 23:42 | 3.32 to 10.41 | 2% / 68% | 3% / 71% | 93 and 93 of 186. At the largest size 39 and 3 of 42 |
| With both lists read | `d6a89f2` | 2026-12-29 23:50 | 8.10 to 11.90 | 3% / 21% | 4% / 22% | 21 and 21 of 42. At the largest size 21 and 21 of 42 |
| Page tasks | `d6a89f2` | 2026-12-29 23:34 | 3.24 to 6.59 | 1% / 11% | 1% / 4% | 10 and 11 of 21. At the largest size 3 and 4 of 7 |
| Page tasks with all rows read | `d6a89f2` | 2026-12-29 23:38 | 2.94 to 5.72 | 2% / 11% | 2% / 20% | 10 and 11 of 21. At the largest size 3 and 4 of 7 |
| Without saved work | `d6a89f2` | 2026-12-29 23:52 | 4.79 to 8.22 | 4% / 18% | 2% / 12% | 7 and 7 of 14. At the largest size 2 and 2 of 4 |
| The first table of a page | `cb4504f` | 2026-12-30 00:24 | 5.28 to 7.41 |  |  |  |
| The harness and compiled code | `d6a89f2` | 2026-12-29 23:56 | 2.94 to 5.22 |  |  |  |

- **Load.** The load average was 2.94 to 11.90 during these measurements, on 14 cores. Each row in the files has its own.
- **TanStack's harness.** The scenarios, the TanStack driver, warm-up, sampling and output hashing are TanStack's own and unchanged. [Our driver](../../src/drivers/ours.ts) is one call. The page tasks ([`pages.ts`](../../src/scenarios/pages.ts)), the stricter variants ([`variants.ts`](../../src/variants.ts)) and the runner that opens the pages and takes the turns ([`run-ours.ts`](../../src/run-ours.ts)) are ours.
- **Same conditions.** Both run in the same browser, on the same data, each case in a new page.
- **Turns.** They take turns going first, and in the second pass the other one goes first.
- **Times** are the median of 5 to 40 samples in milliseconds, with the smallest and largest sample behind it. Every run uses a new table, and a sample of a short case is the average of several runs.
- **Two passes.** The tables show the times of the first pass and the ratios of both. Ratios are never rounded in our favor.
- **Output.** Both returned the same in all 284 cases of the 5 large tables. This compares the ids of the rows in their order, or the values where a scenario reads them. It does not compare what is in `rowsById` and `flatRows`. For `read-values`, `open-and-close` and `paginate` it proves little: the first two return only a count, and the last only the first id of each page.

Run it again, from `bench/`. The second command takes every measurement in order and writes this page:

```sh
npm ci && npx playwright install chromium
npm run measure
```

## TanStack's scenarios

- **None of them reads `rowsById` or `flatRows`.** Where a scenario makes a row model while the clock runs, TanStack's time includes making these lists, and ours does not. The [next table](#with-both-lists-read) has the times with both.
- **`search-as-you-type` starts from saved work.** The table was sorted by name before the clock starts. We keep the order of all names and the copy of their text. The search looks in other columns too, so the text of four of them is copied while the clock runs. TanStack sorts the rows that match again with each letter. The times [without saved work](#without-saved-work) are further down.
- **`growing-log`:** we make new rows when they are read, and the scenario reads one page after each batch. That is work put off, and an app that reads all rows does it then. At 100,000 rows at start, TanStack takes 175.09 and 195.89 times as long as we do. With both lists read, TanStack takes 1.26 and 1.37 times as long as we do. At 100 rows at start, TanStack takes 4.14 and 4.15 times as long as we do.
- **`server-side-list`** registers row selection in TanStack, as the scenario asks. Our table does not have that yet, so it sets up less. Nothing in the scenario reads the selection.
- **`many-tables` and `open-and-close`** count tables, not rows.

| Scenario | Size | TanStack, ms | Ours, ms | TanStack ÷ ours | Again | Second pass differed, TanStack / ours | Faster |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `search-as-you-type` (saved work) | 100 rows | 0.207 (0.195 to 0.269) | 0.147 (0.139 to 0.162) | 1.40 | 1.42 | 1% / 2% | ours |
| `search-as-you-type` (saved work) | 1,000 rows | 1.627 (1.553 to 2.032) | 0.299 (0.281 to 0.436) | 5.43 | 5.28 | 6% / 9% | ours |
| `search-as-you-type` (saved work) | 10,000 rows | 13.988 (13.685 to 15.565) | 1.698 (1.523 to 2.207) | 8.24 | 7.57 | 25% / 36% | ours |
| `search-as-you-type` (saved work) | 50,000 rows | 85.495 (78.350 to 90.720) | 9.735 (8.535 to 11.115) | 8.78 | 10.43 | 7% / 22% | ours |
| `search-as-you-type` (saved work) | 100,000 rows | 173.635 (165.180 to 179.470) | 16.865 (15.555 to 19.830) | 10.29 | 8.39 | 2% / 20% | ours |
| `server-side-list` | 10 rows per page | 0.508 (0.450 to 0.565) | 0.307 (0.267 to 0.344) | 1.65 | 1.86 | 7% / 18% | ours |
| `server-side-list` | 50 rows per page | 1.522 (1.430 to 1.847) | 0.865 (0.757 to 0.952) | 1.76 | 2.03 | 16% / 1% | ours |
| `server-side-list` | 100 rows per page | 2.782 (2.670 to 3.195) | 1.399 (1.325 to 1.563) | 1.98 | 2.23 | 8% / 4% | ours |
| `server-side-list` | 250 rows per page | 5.965 (5.595 to 7.365) | 2.968 (2.835 to 3.705) | 2.01 | 2.47 | 26% / 2% | ours |
| `server-side-list` | 500 rows per page | 10.593 (9.960 to 11.485) | 4.995 (4.855 to 5.290) | 2.12 | 2.13 | 1% / 0% | ours |
| `refresh-data` | 100 rows | 0.407 (0.391 to 0.539) | 0.185 (0.178 to 0.196) | 2.19 | 2.46 | 1% / 10% | ours |
| `refresh-data` | 1,000 rows | 1.651 (1.555 to 1.788) | 0.452 (0.429 to 0.499) | 3.65 | 3.05 | 1% / 21% | ours |
| `refresh-data` | 10,000 rows | 11.787 (11.600 to 12.925) | 2.320 (2.120 to 2.675) | 5.08 | 5.41 | 6% / 1% | ours |
| `refresh-data` | 50,000 rows | 62.535 (47.975 to 63.545) | 10.700 (10.290 to 11.200) | 5.84 | 6.08 | 7% / 3% | ours |
| `refresh-data` | 100,000 rows | 133.755 (115.335 to 135.260) | 21.725 (21.020 to 23.120) | 6.15 | 5.23 | 15% / 0% | ours |
| `growing-log` | 100 rows at start | 1.219 (1.188 to 1.252) | 0.294 (0.285 to 0.326) | 4.14 | 4.15 | 5% / 5% | ours |
| `growing-log` | 1,000 rows at start | 2.162 (2.090 to 2.260) | 0.332 (0.314 to 0.359) | 6.51 | 5.88 | 7% / 3% | ours |
| `growing-log` | 10,000 rows at start | 10.122 (9.280 to 11.455) | 0.343 (0.329 to 0.364) | 29.48 | 27.69 | 3% / 4% | ours |
| `growing-log` | 50,000 rows at start | 32.500 (30.370 to 33.895) | 0.387 (0.360 to 0.416) | 83.97 | 137.40 | 64% / 0% | ours |
| `growing-log` | 100,000 rows at start | 76.055 (71.890 to 77.520) | 0.434 (0.414 to 0.464) | 175.09 | 195.89 | 10% / 1% | ours |
| `many-tables` | 1 tables | 0.106 (0.095 to 0.159) | 0.059 (0.057 to 0.077) | 1.80 | 1.63 | 1% / 9% | ours |
| `many-tables` | 10 tables | 0.984 (0.898 to 1.153) | 0.584 (0.543 to 0.711) | 1.68 | 2.00 | 15% / 3% | ours |
| `many-tables` | 50 tables | 4.105 (3.920 to 4.560) | 2.545 (2.320 to 3.305) | 1.61 | 1.68 | 0% / 4% | ours |
| `many-tables` | 100 tables | 7.010 (6.805 to 7.420) | 3.920 (3.805 to 4.110) | 1.78 | 1.86 | 4% / 0% | ours |
| `many-tables` | 250 tables | 16.040 (15.750 to 16.615) | 8.415 (8.150 to 9.255) | 1.90 | 1.75 | 1% / 9% | ours |
| `open-and-close` | 1 times opened | 1.142 (1.080 to 1.255) | 0.209 (0.197 to 0.234) | 5.47 | 5.18 | 0% / 6% | ours |
| `open-and-close` | 10 times opened | 7.087 (6.760 to 7.390) | 1.802 (1.725 to 2.053) | 3.93 | 3.97 | 1% / 2% | ours |
| `open-and-close` | 50 times opened | 28.335 (27.530 to 30.910) | 7.715 (7.545 to 8.175) | 3.67 | 3.75 | 1% / 1% | ours |
| `open-and-close` | 100 times opened | 56.175 (55.380 to 60.665) | 14.715 (14.385 to 15.325) | 3.81 | 3.78 | 2% / 2% | ours |
| `open-and-close` | 250 times opened | 141.255 (140.690 to 143.235) | 34.645 (34.385 to 36.175) | 4.07 | 4.14 | 2% / 0% | ours |
| `core-flat` | 100 rows | 0.014 (0.013 to 0.015) | 0.004 (0.003 to 0.004) | 3.84 | 3.93 | 0% / 3% | ours |
| `core-flat` | 1,000 rows | 0.099 (0.097 to 0.104) | 0.018 (0.018 to 0.020) | 5.38 | 5.17 | 2% / 2% | ours |
| `core-flat` | 10,000 rows | 0.988 (0.902 to 1.060) | 0.208 (0.203 to 0.221) | 4.75 | 4.50 | 5% / 0% | ours |
| `core-flat` | 50,000 rows | 4.870 (4.160 to 5.415) | 1.190 (1.138 to 1.297) | 4.09 | 4.02 | 2% / 0% | ours |
| `core-flat` | 100,000 rows | 5.905 (5.255 to 7.725) | 2.777 (2.345 to 3.485) | 2.12 | 2.11 | 1% / 0% | ours |
| `core-flat` | 200,000 rows | 10.338 (9.255 to 12.055) | 4.925 (3.950 to 5.355) | 2.09 | 1.72 | 24% / 7% | ours |
| `read-values` | 100 rows | 0.026 (0.022 to 0.030) | 0.014 (0.013 to 0.016) | 1.80 | 1.61 | 2% / 10% | ours |
| `read-values` | 1,000 rows | 0.188 (0.161 to 0.215) | 0.092 (0.088 to 0.101) | 2.04 | 2.14 | 0% / 5% | ours |
| `read-values` | 10,000 rows | 1.778 (1.615 to 2.185) | 0.752 (0.697 to 0.858) | 2.36 | 2.48 | 2% / 3% | ours |
| `read-values` | 50,000 rows | 8.350 (6.915 to 9.230) | 4.060 (3.650 to 4.495) | 2.05 | 2.04 | 3% / 3% | ours |
| `read-values` | 100,000 rows | 13.115 (11.975 to 14.525) | 7.600 (7.315 to 8.320) | 1.72 | 1.64 | 2% / 3% | ours |
| `read-values` | 200,000 rows | 24.380 (22.730 to 25.515) | 14.745 (14.255 to 15.785) | 1.65 | 1.65 | 2% / 3% | ours |
| `filter-columns` | 100 rows | 0.033 (0.029 to 0.037) | 0.025 (0.024 to 0.028) | 1.30 | 1.23 | 3% / 3% | ours |
| `filter-columns` | 1,000 rows | 0.193 (0.185 to 0.225) | 0.096 (0.091 to 0.111) | 2.00 | 2.00 | 1% / 0% | ours |
| `filter-columns` | 10,000 rows | 1.928 (1.883 to 2.043) | 0.882 (0.808 to 1.020) | 2.18 | 2.25 | 5% / 1% | ours |
| `filter-columns` | 50,000 rows | 7.197 (6.270 to 8.220) | 5.410 (4.610 to 6.215) | 1.33 | 1.28 | 2% / 1% | ours |
| `filter-columns` | 100,000 rows | 14.665 (13.120 to 16.790) | 11.715 (10.415 to 13.920) | 1.25 | 1.18 | 1% / 5% | ours |
| `filter-columns` | 200,000 rows | 24.180 (21.630 to 25.700) | 22.245 (20.180 to 23.845) | 1.08 | 1.09 | 1% / 1% | **within noise** |
| `filter-global` | 100 rows | 0.059 (0.054 to 0.071) | 0.051 (0.049 to 0.059) | 1.15 | 1.08 | 3% / 2% | **within noise** |
| `filter-global` | 1,000 rows | 0.341 (0.270 to 0.389) | 0.194 (0.181 to 0.211) | 1.75 | 1.78 | 0% / 1% | ours |
| `filter-global` | 10,000 rows | 3.200 (3.030 to 3.865) | 1.654 (1.500 to 1.988) | 1.93 | 1.98 | 1% / 2% | ours |
| `filter-global` | 50,000 rows | 13.698 (12.085 to 15.160) | 8.875 (7.870 to 10.255) | 1.54 | 1.52 | 0% / 1% | ours |
| `filter-global` | 100,000 rows | 24.905 (23.985 to 26.190) | 25.232 (21.680 to 28.020) | 0.98 | 0.97 | 4% / 2% | **within noise** |
| `filter-global` | 200,000 rows | 44.052 (42.895 to 46.875) | 42.248 (40.980 to 46.015) | 1.04 | 0.92 | 6% / 19% | **within noise** |
| `sort-multi` | 100 rows | 0.096 (0.090 to 0.109) | 0.054 (0.049 to 0.059) | 1.78 | 1.63 | 17% / 9% | ours |
| `sort-multi` | 1,000 rows | 1.216 (1.103 to 1.582) | 0.193 (0.180 to 0.212) | 6.29 | 5.24 | 12% / 5% | ours |
| `sort-multi` | 10,000 rows | 10.455 (9.815 to 10.860) | 1.488 (1.343 to 1.755) | 7.02 | 7.18 | 0% / 2% | ours |
| `sort-multi` | 50,000 rows | 58.213 (53.945 to 61.110) | 7.855 (6.990 to 9.190) | 7.41 | 7.87 | 6% / 0% | ours |
| `sort-multi` | 100,000 rows | 124.810 (120.530 to 149.135) | 16.778 (16.040 to 18.495) | 7.43 | 7.29 | 1% / 3% | ours |
| `sort-multi` | 200,000 rows | 311.545 (301.595 to 319.575) | 34.160 (33.135 to 38.690) | 9.12 | 8.91 | 2% / 4% | ours |
| `paginate` | 100 rows | 0.191 (0.149 to 0.209) | 0.130 (0.119 to 0.138) | 1.47 | 1.49 | 0% / 2% | ours |
| `paginate` | 1,000 rows | 0.197 (0.185 to 0.215) | 0.126 (0.118 to 0.137) | 1.55 | 1.57 | 3% / 2% | ours |
| `paginate` | 10,000 rows | 0.206 (0.198 to 0.237) | 0.133 (0.128 to 0.146) | 1.54 | 1.52 | 2% / 3% | ours |
| `paginate` | 50,000 rows | 0.226 (0.222 to 0.228) | 0.164 (0.153 to 0.176) | 1.37 | 1.36 | 1% / 0% | ours |
| `paginate` | 100,000 rows | 0.242 (0.224 to 0.278) | 0.169 (0.162 to 0.177) | 1.43 | 1.36 | 1% / 4% | ours |
| `paginate` | 200,000 rows | 0.249 (0.246 to 0.282) | 0.178 (0.175 to 0.199) | 1.40 | 1.47 | 1% / 5% | ours |
| `sort-alphanumeric` | 1,000 rows | 0.621 (0.591 to 0.675) | 0.090 (0.083 to 0.106) | 6.86 | 7.13 | 3% / 1% | ours |
| `sort-alphanumeric` | 10,000 rows | 6.865 (6.510 to 7.240) | 0.732 (0.650 to 0.862) | 9.37 | 9.01 | 1% / 3% | ours |
| `sort-alphanumeric` | 50,000 rows | 40.873 (40.525 to 41.945) | 4.175 (3.745 to 4.535) | 9.78 | 9.08 | 9% / 2% | ours |
| `sort-alphanumeric` | 100,000 rows | 83.580 (82.625 to 84.065) | 8.748 (7.885 to 9.325) | 9.55 | 9.26 | 5% / 2% | ours |
| `sort-alphanumericCaseSensitive` | 1,000 rows | 0.602 (0.573 to 0.653) | 0.085 (0.081 to 0.107) | 7.07 | 11.60 | 68% / 2% | ours |
| `sort-alphanumericCaseSensitive` | 10,000 rows | 6.740 (6.595 to 7.410) | 0.673 (0.647 to 0.782) | 10.00 | 9.39 | 1% / 8% | ours |
| `sort-alphanumericCaseSensitive` | 50,000 rows | 40.037 (38.990 to 43.580) | 4.175 (3.820 to 4.580) | 9.58 | 9.46 | 5% / 4% | ours |
| `sort-alphanumericCaseSensitive` | 100,000 rows | 92.290 (90.835 to 95.135) | 8.685 (7.780 to 10.120) | 10.62 | 9.67 | 7% / 2% | ours |
| `sort-text` | 1,000 rows | 0.489 (0.476 to 0.523) | 0.140 (0.120 to 0.152) | 3.50 | 3.64 | 1% / 5% | ours |
| `sort-text` | 10,000 rows | 6.060 (5.715 to 6.260) | 1.176 (1.025 to 1.357) | 5.15 | 5.14 | 2% / 1% | ours |
| `sort-text` | 50,000 rows | 31.830 (31.055 to 34.185) | 6.140 (5.545 to 6.760) | 5.18 | 5.21 | 0% / 1% | ours |
| `sort-text` | 100,000 rows | 72.825 (67.920 to 75.635) | 12.835 (12.115 to 13.490) | 5.67 | 5.33 | 8% / 2% | ours |
| `sort-textCaseSensitive` | 1,000 rows | 0.521 (0.495 to 0.569) | 0.128 (0.111 to 0.152) | 4.07 | 4.16 | 0% / 2% | ours |
| `sort-textCaseSensitive` | 10,000 rows | 6.043 (5.735 to 6.365) | 1.181 (1.100 to 1.313) | 5.11 | 5.24 | 7% / 4% | ours |
| `sort-textCaseSensitive` | 50,000 rows | 39.088 (34.935 to 40.695) | 6.290 (5.715 to 6.590) | 6.21 | 5.46 | 13% / 1% | ours |
| `sort-textCaseSensitive` | 100,000 rows | 78.625 (77.740 to 82.670) | 12.575 (11.680 to 14.100) | 6.25 | 6.10 | 0% / 2% | ours |
| `sort-datetime` | 1,000 rows | 0.385 (0.363 to 0.399) | 0.059 (0.051 to 0.067) | 6.50 | 6.36 | 4% / 6% | ours |
| `sort-datetime` | 10,000 rows | 4.313 (4.125 to 4.540) | 0.443 (0.406 to 0.517) | 9.73 | 11.04 | 1% / 12% | ours |
| `sort-datetime` | 50,000 rows | 21.740 (21.105 to 22.115) | 2.815 (2.385 to 3.340) | 7.72 | 7.71 | 1% / 1% | ours |
| `sort-datetime` | 100,000 rows | 44.515 (44.255 to 46.410) | 5.160 (4.560 to 5.730) | 8.62 | 8.69 | 2% / 1% | ours |
| `sort-basic` | 1,000 rows | 0.352 (0.328 to 0.395) | 0.066 (0.054 to 0.075) | 5.32 | 5.32 | 2% / 2% | ours |
| `sort-basic` | 10,000 rows | 4.110 (3.665 to 4.425) | 0.401 (0.367 to 0.450) | 10.25 | 9.59 | 5% / 1% | ours |
| `sort-basic` | 50,000 rows | 18.890 (18.165 to 19.660) | 2.310 (2.025 to 2.415) | 8.17 | 8.26 | 2% / 1% | ours |
| `sort-basic` | 100,000 rows | 38.685 (37.435 to 40.535) | 5.010 (4.690 to 5.395) | 7.72 | 7.67 | 1% / 2% | ours |
| `sort-custom` | 1,000 rows | 0.527 (0.436 to 0.584) | 0.467 (0.447 to 0.537) | 1.12 | 0.95 | 3% / 15% | **within noise** |
| `sort-custom` | 10,000 rows | 6.738 (6.220 to 7.025) | 4.535 (4.385 to 4.860) | 1.48 | 1.48 | 0% / 0% | ours |
| `sort-custom` | 50,000 rows | 35.005 (33.200 to 36.835) | 22.087 (21.255 to 23.555) | 1.58 | 1.54 | 2% / 0% | ours |
| `sort-custom` | 100,000 rows | 76.990 (73.260 to 78.710) | 47.300 (45.780 to 51.175) | 1.62 | 1.59 | 2% / 0% | ours |
| `filter-includesString` | 1,000 rows | 0.115 (0.100 to 0.129) | 0.063 (0.057 to 0.075) | 1.82 | 1.63 | 10% / 0% | ours |
| `filter-includesString` | 10,000 rows | 1.157 (1.005 to 1.215) | 0.502 (0.424 to 0.550) | 2.30 | 2.33 | 1% / 0% | ours |
| `filter-includesString` | 50,000 rows | 3.705 (3.140 to 4.800) | 3.005 (2.585 to 3.370) | 1.23 | 1.33 | 7% / 1% | ours |
| `filter-includesString` | 100,000 rows | 7.467 (6.235 to 8.490) | 6.570 (5.805 to 7.405) | 1.13 | 1.18 | 3% / 1% | ours |
| `filter-includesStringSensitive` | 1,000 rows | 0.089 (0.086 to 0.100) | 0.057 (0.054 to 0.068) | 1.56 | 1.59 | 0% / 1% | ours |
| `filter-includesStringSensitive` | 10,000 rows | 0.898 (0.870 to 0.985) | 0.501 (0.450 to 0.593) | 1.79 | 1.84 | 0% / 3% | ours |
| `filter-includesStringSensitive` | 50,000 rows | 3.695 (2.755 to 4.285) | 2.795 (2.640 to 4.005) | 1.32 | 1.23 | 5% / 1% | ours |
| `filter-includesStringSensitive` | 100,000 rows | 6.225 (5.070 to 6.725) | 6.365 (5.710 to 7.520) | 0.97 | 0.88 | 8% / 2% | **within noise** |
| `filter-equalsString` | 1,000 rows | 0.091 (0.082 to 0.096) | 0.040 (0.036 to 0.046) | 2.25 | 2.15 | 3% / 1% | ours |
| `filter-equalsString` | 10,000 rows | 0.869 (0.760 to 0.910) | 0.307 (0.266 to 0.358) | 2.82 | 2.67 | 0% / 6% | ours |
| `filter-equalsString` | 50,000 rows | 2.505 (2.345 to 3.610) | 1.465 (1.412 to 1.568) | 1.70 | 1.75 | 2% / 1% | ours |
| `filter-equalsString` | 100,000 rows | 6.490 (4.930 to 8.065) | 3.820 (3.110 to 5.390) | 1.69 | 1.87 | 6% / 15% | ours |
| `filter-equals` | 1,000 rows | 0.081 (0.069 to 0.088) | 0.032 (0.028 to 0.036) | 2.54 | 2.40 | 9% / 3% | ours |
| `filter-equals` | 10,000 rows | 0.790 (0.728 to 0.828) | 0.180 (0.166 to 0.196) | 4.38 | 4.37 | 1% / 1% | ours |
| `filter-equals` | 50,000 rows | 2.605 (2.000 to 3.380) | 0.850 (0.818 to 1.142) | 3.06 | 3.19 | 4% / 0% | ours |
| `filter-equals` | 100,000 rows | 5.630 (4.680 to 6.640) | 2.235 (1.985 to 4.065) | 2.51 | 1.54 | 5% / 71% | ours |
| `filter-weakEquals` | 1,000 rows | 0.079 (0.075 to 0.085) | 0.031 (0.030 to 0.035) | 2.51 | 2.55 | 3% / 4% | ours |
| `filter-weakEquals` | 10,000 rows | 0.802 (0.713 to 0.843) | 0.173 (0.161 to 0.200) | 4.63 | 4.39 | 0% / 5% | ours |
| `filter-weakEquals` | 50,000 rows | 2.528 (1.960 to 3.240) | 0.838 (0.792 to 0.915) | 3.01 | 3.48 | 23% / 7% | ours |
| `filter-weakEquals` | 100,000 rows | 6.400 (5.055 to 7.110) | 3.238 (2.175 to 4.320) | 1.97 | 1.95 | 5% / 4% | ours |
| `filter-inNumberRange` | 1,000 rows | 0.093 (0.086 to 0.107) | 0.031 (0.025 to 0.036) | 2.95 | 3.11 | 5% / 0% | ours |
| `filter-inNumberRange` | 10,000 rows | 1.131 (1.070 to 1.345) | 0.173 (0.150 to 0.195) | 6.55 | 6.66 | 2% / 1% | ours |
| `filter-inNumberRange` | 50,000 rows | 3.550 (2.585 to 4.560) | 1.353 (1.240 to 1.545) | 2.62 | 2.40 | 2% / 6% | ours |
| `filter-inNumberRange` | 100,000 rows | 7.105 (5.890 to 8.065) | 2.922 (2.470 to 4.255) | 2.43 | 2.24 | 5% / 2% | ours |
| `filter-arrIncludes` | 1,000 rows | 0.090 (0.080 to 0.101) | 0.061 (0.054 to 0.068) | 1.47 | 1.64 | 1% / 9% | ours |
| `filter-arrIncludes` | 10,000 rows | 0.912 (0.807 to 0.950) | 0.449 (0.399 to 0.515) | 2.03 | 1.98 | 3% / 0% | ours |
| `filter-arrIncludes` | 50,000 rows | 3.223 (2.430 to 3.945) | 3.337 (2.490 to 4.150) | 0.96 | 1.05 | 0% / 9% | **within noise** |
| `filter-arrIncludes` | 100,000 rows | 5.075 (4.615 to 6.880) | 6.027 (5.180 to 6.940) | 0.84 | 0.90 | 14% / 6% | **TanStack** |
| `filter-arrIncludesAll` | 1,000 rows | 0.092 (0.085 to 0.100) | 0.057 (0.052 to 0.067) | 1.61 | 1.59 | 2% / 3% | ours |
| `filter-arrIncludesAll` | 10,000 rows | 1.129 (1.032 to 1.225) | 0.427 (0.400 to 0.482) | 2.64 | 2.46 | 0% / 7% | ours |
| `filter-arrIncludesAll` | 50,000 rows | 4.290 (3.245 to 4.900) | 3.252 (2.345 to 4.010) | 1.31 | 1.12 | 14% / 1% | ours |
| `filter-arrIncludesAll` | 100,000 rows | 6.590 (5.840 to 8.685) | 5.795 (4.695 to 7.005) | 1.13 | 1.15 | 7% / 6% | ours |
| `filter-arrIncludesSome` | 1,000 rows | 0.104 (0.095 to 0.115) | 0.072 (0.065 to 0.080) | 1.45 | 1.51 | 3% / 7% | ours |
| `filter-arrIncludesSome` | 10,000 rows | 1.110 (0.980 to 1.200) | 0.564 (0.470 to 0.629) | 1.96 | 2.07 | 2% / 3% | ours |
| `filter-arrIncludesSome` | 50,000 rows | 3.830 (2.920 to 5.220) | 3.475 (2.850 to 4.455) | 1.10 | 1.15 | 1% / 3% | ours |
| `filter-arrIncludesSome` | 100,000 rows | 6.440 (5.225 to 7.695) | 7.345 (5.670 to 8.185) | 0.87 | 0.88 | 1% / 2% | **TanStack** |
| `filter-custom` | 1,000 rows | 0.136 (0.123 to 0.147) | 0.146 (0.127 to 0.160) | 0.93 | 0.96 | 0% / 3% | **within noise** |
| `filter-custom` | 10,000 rows | 1.454 (1.310 to 1.720) | 1.451 (1.275 to 1.572) | 1.00 | 0.99 | 2% / 1% | **within noise** |
| `filter-custom` | 50,000 rows | 6.755 (5.045 to 8.325) | 5.197 (4.260 to 6.770) | 1.29 | 0.95 | 21% / 7% | **within noise** |
| `filter-custom` | 100,000 rows | 10.345 (8.640 to 11.820) | 8.860 (7.965 to 10.210) | 1.16 | 1.03 | 10% / 1% | **within noise** |
| `filter-equalsStringSensitive` | 1,000 rows | 0.083 (0.075 to 0.095) | 0.032 (0.028 to 0.037) | 2.57 | 2.58 | 0% / 0% | ours |
| `filter-equalsStringSensitive` | 10,000 rows | 0.805 (0.717 to 0.863) | 0.187 (0.168 to 0.199) | 4.30 | 4.03 | 0% / 7% | ours |
| `filter-equalsStringSensitive` | 50,000 rows | 3.100 (2.160 to 3.435) | 1.088 (0.977 to 1.165) | 2.85 | 2.51 | 14% / 2% | ours |
| `filter-equalsStringSensitive` | 100,000 rows | 6.008 (4.450 to 6.655) | 3.285 (2.110 to 4.525) | 1.82 | 1.25 | 12% / 28% | ours |
| `filter-startsWith` | 1,000 rows | 0.094 (0.084 to 0.101) | 0.061 (0.050 to 0.070) | 1.53 | 1.56 | 2% / 4% | ours |
| `filter-startsWith` | 10,000 rows | 0.895 (0.845 to 0.930) | 0.463 (0.382 to 0.511) | 1.93 | 1.91 | 1% / 0% | ours |
| `filter-startsWith` | 50,000 rows | 3.255 (2.480 to 4.245) | 2.830 (2.405 to 4.085) | 1.15 | 1.05 | 8% / 18% | **within noise** |
| `filter-startsWith` | 100,000 rows | 7.585 (5.320 to 8.510) | 5.795 (4.890 to 7.745) | 1.30 | 1.12 | 4% / 20% | ours |
| `filter-endsWith` | 1,000 rows | 0.092 (0.078 to 0.098) | 0.047 (0.040 to 0.055) | 1.95 | 2.08 | 1% / 7% | ours |
| `filter-endsWith` | 10,000 rows | 0.870 (0.767 to 0.913) | 0.318 (0.277 to 0.350) | 2.73 | 2.70 | 0% / 1% | ours |
| `filter-endsWith` | 50,000 rows | 3.140 (2.480 to 4.565) | 2.085 (1.820 to 3.085) | 1.50 | 1.67 | 4% / 13% | ours |
| `filter-endsWith` | 100,000 rows | 5.560 (4.685 to 7.285) | 4.050 (3.840 to 6.700) | 1.37 | 1.40 | 2% / 0% | ours |
| `filter-empty` | 1,000 rows | 0.084 (0.076 to 0.091) | 0.056 (0.052 to 0.064) | 1.48 | 1.45 | 5% / 3% | ours |
| `filter-empty` | 10,000 rows | 0.882 (0.810 to 1.000) | 0.367 (0.315 to 0.397) | 2.40 | 2.47 | 1% / 4% | ours |
| `filter-empty` | 50,000 rows | 3.920 (2.620 to 5.130) | 2.960 (2.015 to 4.370) | 1.32 | 1.36 | 2% / 2% | ours |
| `filter-empty` | 100,000 rows | 6.602 (5.145 to 7.690) | 5.888 (4.150 to 7.220) | 1.12 | 1.13 | 2% / 3% | ours |
| `filter-notEmpty` | 1,000 rows | 0.096 (0.084 to 0.107) | 0.060 (0.050 to 0.068) | 1.61 | 1.77 | 1% / 10% | ours |
| `filter-notEmpty` | 10,000 rows | 0.966 (0.898 to 1.067) | 0.379 (0.356 to 0.412) | 2.54 | 2.54 | 26% / 26% | ours |
| `filter-notEmpty` | 50,000 rows | 4.860 (3.875 to 5.950) | 3.590 (2.655 to 4.540) | 1.35 | 1.27 | 4% / 2% | ours |
| `filter-notEmpty` | 100,000 rows | 6.695 (5.665 to 8.030) | 6.395 (4.690 to 7.930) | 1.04 | 1.17 | 2% / 9% | **within noise** |
| `filter-arrHas` | 1,000 rows | 0.084 (0.080 to 0.089) | 0.036 (0.034 to 0.043) | 2.31 | 2.60 | 13% / 1% | ours |
| `filter-arrHas` | 10,000 rows | 1.102 (1.018 to 1.310) | 0.253 (0.231 to 0.272) | 4.35 | 3.70 | 17% / 2% | ours |
| `filter-arrHas` | 50,000 rows | 3.725 (2.480 to 4.275) | 1.370 (1.305 to 1.610) | 2.71 | 2.28 | 12% / 5% | ours |
| `filter-arrHas` | 100,000 rows | 6.145 (5.015 to 7.435) | 3.653 (2.560 to 4.660) | 1.68 | 1.77 | 0% / 5% | ours |
| `filter-between` | 1,000 rows | 0.102 (0.093 to 0.111) | 0.030 (0.027 to 0.036) | 3.35 | 3.22 | 3% / 1% | ours |
| `filter-between` | 10,000 rows | 1.151 (1.093 to 1.303) | 0.161 (0.143 to 0.174) | 7.14 | 6.87 | 1% / 5% | ours |
| `filter-between` | 50,000 rows | 3.743 (2.770 to 4.965) | 1.660 (1.505 to 1.935) | 2.25 | 2.54 | 13% / 0% | ours |
| `filter-between` | 100,000 rows | 8.857 (7.825 to 9.460) | 3.445 (2.830 to 4.565) | 2.57 | 2.48 | 1% / 5% | ours |
| `filter-betweenInclusive` | 1,000 rows | 0.109 (0.101 to 0.131) | 0.034 (0.029 to 0.040) | 3.20 | 3.09 | 8% / 5% | ours |
| `filter-betweenInclusive` | 10,000 rows | 1.475 (1.135 to 1.850) | 0.177 (0.159 to 0.193) | 8.34 | 7.81 | 4% / 2% | ours |
| `filter-betweenInclusive` | 50,000 rows | 4.525 (3.940 to 5.190) | 1.795 (1.550 to 2.020) | 2.52 | 2.55 | 0% / 2% | ours |
| `filter-betweenInclusive` | 100,000 rows | 8.963 (8.050 to 9.805) | 3.517 (2.960 to 4.840) | 2.54 | 2.50 | 2% / 0% | ours |
| `filter-greaterThan` | 1,000 rows | 0.103 (0.096 to 0.113) | 0.030 (0.026 to 0.034) | 3.42 | 3.56 | 4% / 0% | ours |
| `filter-greaterThan` | 10,000 rows | 1.402 (1.093 to 1.702) | 0.189 (0.169 to 0.206) | 7.41 | 7.36 | 4% / 4% | ours |
| `filter-greaterThan` | 50,000 rows | 3.910 (3.345 to 4.960) | 1.788 (1.530 to 2.165) | 2.18 | 2.38 | 6% / 3% | ours |
| `filter-greaterThan` | 100,000 rows | 8.032 (7.265 to 8.975) | 3.420 (2.800 to 4.700) | 2.34 | 2.36 | 1% / 1% | ours |
| `filter-greaterThanOrEqualTo` | 1,000 rows | 0.099 (0.090 to 0.105) | 0.028 (0.024 to 0.033) | 3.56 | 3.41 | 4% / 8% | ours |
| `filter-greaterThanOrEqualTo` | 10,000 rows | 1.197 (1.075 to 1.460) | 0.183 (0.169 to 0.202) | 6.53 | 6.77 | 0% / 3% | ours |
| `filter-greaterThanOrEqualTo` | 50,000 rows | 4.110 (2.960 to 5.010) | 1.512 (1.385 to 1.730) | 2.71 | 2.48 | 8% / 0% | ours |
| `filter-greaterThanOrEqualTo` | 100,000 rows | 7.455 (6.090 to 8.035) | 3.025 (2.580 to 4.155) | 2.46 | 2.39 | 3% / 1% | ours |
| `filter-lessThan` | 1,000 rows | 0.097 (0.091 to 0.105) | 0.027 (0.025 to 0.034) | 3.60 | 3.37 | 6% / 13% | ours |
| `filter-lessThan` | 10,000 rows | 1.195 (1.095 to 1.433) | 0.182 (0.154 to 0.203) | 6.56 | 6.92 | 1% / 6% | ours |
| `filter-lessThan` | 50,000 rows | 3.670 (2.665 to 4.810) | 1.240 (1.082 to 1.563) | 2.95 | 3.09 | 1% / 3% | ours |
| `filter-lessThan` | 100,000 rows | 7.860 (6.560 to 8.705) | 3.223 (2.715 to 4.760) | 2.43 | 2.43 | 0% / 0% | ours |
| `filter-lessThanOrEqualTo` | 1,000 rows | 0.100 (0.093 to 0.117) | 0.027 (0.024 to 0.031) | 3.67 | 3.57 | 3% / 0% | ours |
| `filter-lessThanOrEqualTo` | 10,000 rows | 1.231 (1.097 to 1.540) | 0.167 (0.137 to 0.196) | 7.39 | 6.97 | 6% / 0% | ours |
| `filter-lessThanOrEqualTo` | 50,000 rows | 3.683 (2.785 to 4.490) | 1.154 (1.025 to 1.267) | 3.19 | 3.54 | 10% / 1% | ours |
| `filter-lessThanOrEqualTo` | 100,000 rows | 6.790 (5.630 to 9.595) | 3.023 (2.535 to 3.960) | 2.24 | 2.23 | 4% / 4% | ours |
| `filter-inDateRange` | 1,000 rows | 0.092 (0.068 to 0.117) | 0.058 (0.048 to 0.075) | 1.58 | 1.72 | 4% / 5% | ours |
| `filter-inDateRange` | 10,000 rows | 0.930 (0.842 to 1.083) | 0.339 (0.287 to 0.512) | 2.74 | 3.00 | 1% / 9% | ours |
| `filter-inDateRange` | 50,000 rows | 4.100 (3.115 to 4.890) | 2.510 (2.160 to 3.000) | 1.63 | 1.08 | 27% / 10% | **within noise** |
| `filter-inDateRange` | 100,000 rows | 6.405 (4.825 to 8.685) | 4.497 (3.790 to 8.760) | 1.42 | 1.35 | 0% / 6% | ours |

## With both lists read

The same scenarios at their largest size. Both libraries also read `rowsById` and `flatRows` of every row model that the scenario asks for, while the clock runs. The last column has the ratios of the table above.

**TanStack does some of this before the clock starts.** Many scenarios make all rows there, and TanStack makes their two lists with them. We make those lists when the scenario reads them, so for us they are on the clock.

**`paginate`** is one of them. We make `rowsById` of all rows once for all its page changes, and `flatRows` only for the 50 rows of each page. At 200,000 rows, we take 14.49 and 14.20 times as long as TanStack. Without the lists, TanStack takes 1.40 and 1.47 times as long as we do.

| Scenario | Size | TanStack, ms | Ours, ms | TanStack ÷ ours | Again | Second pass differed, TanStack / ours | Faster | Without the lists |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `search-as-you-type` (saved work) | 100,000 rows | 144.865 (141.730 to 146.255) | 23.565 (20.845 to 24.840) | 6.14 | 6.23 | 5% / 7% | ours | 10.29 and 8.39 |
| `server-side-list` | 500 rows per page | 10.635 (9.960 to 10.995) | 5.690 (5.475 to 5.835) | 1.86 | 1.83 | 1% / 1% | ours | 2.12 and 2.13 |
| `refresh-data` | 100,000 rows | 127.265 (104.945 to 130.300) | 31.310 (30.845 to 31.885) | 4.06 | 4.06 | 2% / 2% | ours | 6.15 and 5.23 |
| `growing-log` | 100,000 rows at start | 69.625 (67.265 to 76.985) | 54.870 (54.290 to 56.955) | 1.26 | 1.37 | 21% / 12% | ours | 175.09 and 195.89 |
| `many-tables` | 250 tables | 18.907 (15.950 to 22.100) | 10.155 (9.690 to 10.655) | 1.86 | 1.84 | 2% / 1% | ours | 1.90 and 1.75 |
| `open-and-close` | 250 times opened | 156.000 (152.335 to 159.890) | 49.900 (48.480 to 53.325) | 3.12 | 3.09 | 1% / 0% | ours | 4.07 and 4.14 |
| `core-flat` | 200,000 rows | 9.357 (7.960 to 11.250) | 8.122 (6.685 to 10.945) | 1.15 | 1.06 | 8% / 0% | **within noise** | 2.09 and 1.72 |
| `read-values` | 200,000 rows | 23.980 (22.655 to 24.355) | 15.905 (15.020 to 17.080) | 1.50 | 1.52 | 2% / 3% | ours | 1.65 and 1.65 |
| `filter-columns` | 200,000 rows | 24.830 (23.120 to 25.745) | 23.188 (20.655 to 25.215) | 1.07 | 1.06 | 3% / 3% | **within noise** | 1.08 and 1.09 |
| `filter-global` | 200,000 rows | 44.210 (43.215 to 46.115) | 45.785 (43.150 to 47.470) | 0.96 | 1.03 | 0% / 7% | **within noise** | 1.04 and 0.92 |
| `sort-multi` | 200,000 rows | 283.940 (268.195 to 312.745) | 34.975 (34.385 to 41.370) | 8.11 | 8.28 | 2% / 0% | ours | 9.12 and 8.91 |
| `paginate` | 200,000 rows | 0.252 (0.245 to 0.283) | 3.645 (3.595 to 3.710) | 0.06 | 0.07 | 1% / 1% | **TanStack** | 1.40 and 1.47 |
| `sort-alphanumeric` | 100,000 rows | 82.665 (79.275 to 83.420) | 9.338 (8.875 to 10.630) | 8.85 | 7.98 | 6% / 4% | ours | 9.55 and 9.26 |
| `sort-alphanumericCaseSensitive` | 100,000 rows | 92.410 (85.300 to 102.390) | 9.825 (8.615 to 10.650) | 9.40 | 9.64 | 3% / 5% | ours | 10.62 and 9.67 |
| `sort-text` | 100,000 rows | 72.250 (67.065 to 74.930) | 13.438 (12.070 to 15.150) | 5.37 | 5.28 | 1% / 1% | ours | 5.67 and 5.33 |
| `sort-textCaseSensitive` | 100,000 rows | 79.585 (78.310 to 84.735) | 12.715 (12.375 to 13.040) | 6.25 | 6.65 | 14% / 8% | ours | 6.25 and 6.10 |
| `sort-datetime` | 100,000 rows | 47.625 (45.645 to 48.940) | 5.727 (5.230 to 6.545) | 8.31 | 7.69 | 1% / 7% | ours | 8.62 and 8.69 |
| `sort-basic` | 100,000 rows | 45.418 (42.480 to 46.510) | 6.285 (5.610 to 6.715) | 7.22 | 6.90 | 4% / 9% | ours | 7.72 and 7.67 |
| `sort-custom` | 100,000 rows | 117.080 (113.110 to 139.620) | 69.470 (66.020 to 72.090) | 1.68 | 1.64 | 12% / 10% | ours | 1.62 and 1.59 |
| `filter-includesString` | 100,000 rows | 8.805 (7.870 to 9.895) | 8.390 (7.575 to 8.840) | 1.04 | 0.96 | 8% / 0% | **within noise** | 1.13 and 1.18 |
| `filter-includesStringSensitive` | 100,000 rows | 6.205 (5.675 to 7.240) | 8.310 (7.710 to 8.720) | 0.74 | 0.78 | 4% / 1% | **TanStack** | 0.97 and 0.88 |
| `filter-equalsString` | 100,000 rows | 6.360 (5.905 to 7.640) | 3.745 (3.455 to 6.175) | 1.69 | 1.54 | 11% / 22% | ours | 1.69 and 1.87 |
| `filter-equals` | 100,000 rows | 5.828 (5.105 to 6.835) | 3.320 (2.325 to 4.420) | 1.75 | 1.32 | 9% / 21% | ours | 2.51 and 1.54 |
| `filter-weakEquals` | 100,000 rows | 5.445 (4.075 to 6.425) | 3.148 (2.210 to 4.285) | 1.72 | 1.81 | 3% / 2% | ours | 1.97 and 1.95 |
| `filter-inNumberRange` | 100,000 rows | 7.410 (5.860 to 8.935) | 3.270 (2.730 to 4.205) | 2.26 | 2.15 | 5% / 1% | ours | 2.43 and 2.24 |
| `filter-arrIncludes` | 100,000 rows | 5.833 (4.830 to 6.635) | 6.395 (5.230 to 7.780) | 0.91 | 0.90 | 1% / 0% | **within noise** | 0.84 and 0.90 |
| `filter-arrIncludesAll` | 100,000 rows | 7.310 (6.285 to 10.260) | 7.815 (6.255 to 9.220) | 0.93 | 0.89 | 2% / 2% | **within noise** | 1.13 and 1.15 |
| `filter-arrIncludesSome` | 100,000 rows | 6.608 (5.545 to 8.060) | 6.988 (6.085 to 8.930) | 0.94 | 0.84 | 2% / 11% | **within noise** | 0.87 and 0.88 |
| `filter-custom` | 100,000 rows | 9.833 (7.180 to 10.435) | 9.425 (8.530 to 10.855) | 1.04 | 1.11 | 6% / 1% | **within noise** | 1.16 and 1.03 |
| `filter-equalsStringSensitive` | 100,000 rows | 6.375 (5.360 to 7.765) | 3.065 (2.515 to 5.215) | 2.07 | 1.85 | 14% / 4% | ours | 1.82 and 1.25 |
| `filter-startsWith` | 100,000 rows | 9.240 (8.005 to 11.460) | 8.500 (5.960 to 9.380) | 1.08 | 1.20 | 3% / 12% | **within noise** | 1.30 and 1.12 |
| `filter-endsWith` | 100,000 rows | 5.950 (4.695 to 7.135) | 4.875 (4.475 to 7.545) | 1.22 | 0.97 | 6% / 18% | **within noise** | 1.37 and 1.40 |
| `filter-empty` | 100,000 rows | 7.135 (5.595 to 8.355) | 6.905 (4.715 to 8.675) | 1.03 | 1.13 | 0% / 10% | **within noise** | 1.12 and 1.13 |
| `filter-notEmpty` | 100,000 rows | 7.047 (5.645 to 7.895) | 6.845 (4.620 to 9.115) | 1.02 | 1.08 | 3% / 7% | **within noise** | 1.04 and 1.17 |
| `filter-arrHas` | 100,000 rows | 6.400 (5.025 to 7.450) | 3.855 (2.725 to 4.930) | 1.66 | 1.93 | 3% / 17% | ours | 1.68 and 1.77 |
| `filter-between` | 100,000 rows | 8.002 (6.880 to 9.310) | 3.655 (3.230 to 5.175) | 2.18 | 2.25 | 4% / 7% | ours | 2.57 and 2.48 |
| `filter-betweenInclusive` | 100,000 rows | 8.580 (7.320 to 9.690) | 3.370 (2.795 to 4.485) | 2.54 | 2.42 | 6% / 1% | ours | 2.54 and 2.50 |
| `filter-greaterThan` | 100,000 rows | 8.028 (6.265 to 9.080) | 3.375 (2.940 to 4.510) | 2.37 | 2.22 | 5% / 1% | ours | 2.34 and 2.36 |
| `filter-greaterThanOrEqualTo` | 100,000 rows | 7.605 (6.620 to 8.750) | 3.478 (2.935 to 4.715) | 2.18 | 2.14 | 2% / 0% | ours | 2.46 and 2.39 |
| `filter-lessThan` | 100,000 rows | 8.352 (6.735 to 9.745) | 3.500 (2.880 to 4.730) | 2.38 | 2.22 | 12% / 5% | ours | 2.43 and 2.43 |
| `filter-lessThanOrEqualTo` | 100,000 rows | 7.525 (6.675 to 8.825) | 3.795 (3.030 to 5.215) | 1.98 | 2.27 | 1% / 12% | ours | 2.24 and 2.23 |
| `filter-inDateRange` | 100,000 rows | 6.435 (5.045 to 7.165) | 4.315 (3.730 to 5.665) | 1.49 | 1.52 | 4% / 1% | ours | 1.42 and 1.35 |

## Page tasks

What the table has to do when a person opens, sorts or filters one that shows 50 rows at a time. Drawing them is not included. Only the rows on the page are read, and neither of the two lists. So we make row objects only for that page. TanStack makes all of them, but in every task except `page-open` it did so before the clock started.

- **`page-flip` starts from saved work.** The column was sorted before the clock starts. We keep the order and read it backwards. TanStack sorts again. It says nothing about a first sort.
- **`page-filter` and `page-filter-intl` start from saved work.** They type four letters into a table that was sorted before the clock starts. We keep that order, and copy the text of the names while the clock runs. TanStack sorts the rows that match again with each letter.
- **The `-intl` tasks** have accents in the names. There, JavaScript has to lower-case the text before the engine gets it.

| Scenario | Size | TanStack, ms | Ours, ms | TanStack ÷ ours | Again | Second pass differed, TanStack / ours | Faster |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `page-open` | 10,000 rows | 7.795 (7.510 to 8.200) | 1.279 (1.165 to 1.438) | 6.09 | 6.29 | 1% / 2% | ours |
| `page-open` | 100,000 rows | 79.705 (75.975 to 83.380) | 11.775 (11.000 to 13.325) | 6.76 | 6.74 | 2% / 1% | ours |
| `page-open` | 1,000,000 rows | 1223.225 (1205.400 to 1343.130) | 107.680 (107.020 to 111.380) | 11.35 | 11.95 | 6% / 1% | ours |
| `page-sort-number` | 10,000 rows | 3.985 (3.755 to 4.300) | 0.305 (0.281 to 0.494) | 13.05 | 13.52 | 0% / 4% | ours |
| `page-sort-number` | 100,000 rows | 46.058 (42.380 to 47.005) | 2.820 (2.700 to 2.960) | 16.33 | 16.00 | 2% / 0% | ours |
| `page-sort-number` | 1,000,000 rows | 566.795 (559.465 to 581.530) | 33.475 (27.495 to 38.410) | 16.93 | 19.42 | 11% / 3% | ours |
| `page-sort-text` | 10,000 rows | 6.370 (6.285 to 6.610) | 0.945 (0.888 to 1.095) | 6.74 | 6.60 | 2% / 4% | ours |
| `page-sort-text` | 100,000 rows | 71.670 (69.480 to 76.080) | 10.685 (9.365 to 11.950) | 6.70 | 6.79 | 1% / 0% | ours |
| `page-sort-text` | 1,000,000 rows | 1116.100 (1079.675 to 1225.145) | 108.295 (105.935 to 113.945) | 10.30 | 10.19 | 1% / 0% | ours |
| `page-flip` (saved work) | 10,000 rows | 5.465 (5.240 to 5.665) | 0.076 (0.073 to 0.078) | 71.90 | 72.75 | 1% / 0% | ours |
| `page-flip` (saved work) | 100,000 rows | 63.565 (62.645 to 67.920) | 0.275 (0.267 to 0.294) | 231.14 | 235.26 | 1% / 1% | ours |
| `page-flip` (saved work) | 1,000,000 rows | 917.580 (916.470 to 927.985) | 2.695 (2.430 to 2.755) | 340.47 | 341.68 | 1% / 0% | ours |
| `page-filter` (saved work) | 10,000 rows | 6.100 (5.935 to 6.800) | 0.912 (0.847 to 1.078) | 6.68 | 6.55 | 2% / 4% | ours |
| `page-filter` (saved work) | 100,000 rows | 70.205 (64.050 to 72.120) | 9.735 (9.170 to 10.215) | 7.21 | 7.05 | 1% / 1% | ours |
| `page-filter` (saved work) | 1,000,000 rows | 771.670 (747.005 to 850.425) | 86.560 (85.390 to 89.980) | 8.91 | 8.87 | 0% / 1% | ours |
| `page-sort-intl` | 10,000 rows | 6.345 (6.075 to 7.205) | 3.077 (2.870 to 3.460) | 2.06 | 2.06 | 0% / 0% | ours |
| `page-sort-intl` | 100,000 rows | 67.365 (65.965 to 72.765) | 26.043 (24.345 to 26.955) | 2.58 | 2.48 | 1% / 3% | ours |
| `page-sort-intl` | 1,000,000 rows | 1065.145 (1042.245 to 1075.800) | 288.515 (280.915 to 299.205) | 3.69 | 3.69 | 0% / 0% | ours |
| `page-filter-intl` (saved work) | 10,000 rows | 6.480 (5.985 to 7.065) | 2.910 (2.735 to 3.355) | 2.22 | 2.18 | 0% / 2% | ours |
| `page-filter-intl` (saved work) | 100,000 rows | 58.600 (57.540 to 63.120) | 24.803 (22.490 to 25.440) | 2.36 | 2.35 | 1% / 1% | ours |
| `page-filter-intl` (saved work) | 1,000,000 rows | 804.520 (762.535 to 823.525) | 262.785 (260.605 to 279.940) | 3.06 | 3.14 | 0% / 3% | ours |

## Page tasks with all rows read

The page tasks once more, as in an app that also shows how many rows match. After each change, both libraries also read `getFilteredRowModel().rows.length` while the clock runs. That makes us make the objects of all rows that match, and not only the 50 on the page. The last column has the ratios of the table above.

**Nothing reads that number before the clock starts.** So we make all these row objects on the clock, and TanStack made them before it in every task but `page-open`. An app that also showed the number before the change has them already, so this table is harder on us than such an app.

| Scenario | Size | TanStack, ms | Ours, ms | TanStack ÷ ours | Again | Second pass differed, TanStack / ours | Faster | Only the page read |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `page-open` | 10,000 rows | 7.800 (7.490 to 8.435) | 2.192 (1.910 to 2.475) | 3.55 | 4.40 | 1% / 20% | ours | 6.09 and 6.29 |
| `page-open` | 100,000 rows | 81.625 (77.900 to 83.345) | 16.100 (14.415 to 16.475) | 5.06 | 5.27 | 2% / 6% | ours | 6.76 and 6.74 |
| `page-open` | 1,000,000 rows | 1150.130 (1136.630 to 1172.795) | 188.715 (183.755 to 191.445) | 6.09 | 6.04 | 1% / 2% | ours | 11.35 and 11.95 |
| `page-sort-number` | 10,000 rows | 4.100 (3.780 to 4.530) | 0.556 (0.514 to 0.650) | 7.37 | 7.37 | 0% / 0% | ours | 13.05 and 13.52 |
| `page-sort-number` | 100,000 rows | 44.112 (42.990 to 46.045) | 5.850 (5.575 to 6.380) | 7.54 | 8.05 | 5% / 2% | ours | 16.33 and 16.00 |
| `page-sort-number` | 1,000,000 rows | 574.715 (565.685 to 613.940) | 96.945 (94.120 to 117.195) | 5.92 | 5.63 | 1% / 6% | ours | 16.93 and 19.42 |
| `page-sort-text` | 10,000 rows | 6.310 (6.005 to 6.520) | 1.210 (1.143 to 1.352) | 5.21 | 5.18 | 4% / 4% | ours | 6.74 and 6.60 |
| `page-sort-text` | 100,000 rows | 70.390 (69.270 to 72.680) | 14.080 (12.905 to 15.115) | 4.99 | 5.04 | 0% / 1% | ours | 6.70 and 6.79 |
| `page-sort-text` | 1,000,000 rows | 1149.175 (1081.575 to 1178.460) | 177.980 (167.085 to 182.555) | 6.45 | 6.27 | 5% / 2% | ours | 10.30 and 10.19 |
| `page-flip` (saved work) | 10,000 rows | 5.445 (5.265 to 6.255) | 0.307 (0.274 to 0.341) | 17.72 | 18.39 | 1% / 3% | ours | 71.90 and 72.75 |
| `page-flip` (saved work) | 100,000 rows | 67.340 (66.460 to 72.030) | 3.695 (3.625 to 3.770) | 18.22 | 18.31 | 1% / 1% | ours | 231.14 and 235.26 |
| `page-flip` (saved work) | 1,000,000 rows | 1017.790 (999.495 to 1031.720) | 72.185 (71.820 to 74.865) | 14.09 | 14.10 | 3% / 3% | ours | 340.47 and 341.68 |
| `page-filter` (saved work) | 10,000 rows | 6.225 (6.045 to 6.455) | 1.133 (1.042 to 1.320) | 5.49 | 5.39 | 2% / 0% | ours | 6.68 and 6.55 |
| `page-filter` (saved work) | 100,000 rows | 68.520 (64.895 to 72.010) | 12.043 (11.700 to 13.725) | 5.68 | 5.61 | 1% / 1% | ours | 7.21 and 7.05 |
| `page-filter` (saved work) | 1,000,000 rows | 769.195 (765.275 to 843.715) | 137.675 (130.240 to 140.760) | 5.58 | 5.88 | 2% / 3% | ours | 8.91 and 8.87 |
| `page-sort-intl` | 10,000 rows | 6.482 (6.145 to 6.680) | 3.407 (3.215 to 3.670) | 1.90 | 1.90 | 4% / 4% | ours | 2.06 and 2.06 |
| `page-sort-intl` | 100,000 rows | 69.025 (67.685 to 70.405) | 33.670 (31.215 to 34.130) | 2.05 | 2.27 | 11% / 0% | ours | 2.58 and 2.48 |
| `page-sort-intl` | 1,000,000 rows | 1185.455 (1115.985 to 1279.590) | 381.320 (365.845 to 400.190) | 3.10 | 3.15 | 7% / 5% | ours | 3.69 and 3.69 |
| `page-filter-intl` (saved work) | 10,000 rows | 6.950 (6.560 to 7.330) | 3.455 (3.060 to 4.055) | 2.01 | 1.94 | 1% / 3% | ours | 2.22 and 2.18 |
| `page-filter-intl` (saved work) | 100,000 rows | 65.025 (61.325 to 70.725) | 29.285 (27.570 to 30.695) | 2.22 | 2.29 | 3% / 0% | ours | 2.36 and 2.35 |
| `page-filter-intl` (saved work) | 1,000,000 rows | 841.955 (829.895 to 862.245) | 340.725 (324.900 to 373.850) | 2.47 | 2.57 | 5% / 1% | ours | 3.06 and 3.14 |

## Without saved work

The scenarios that are labelled above, with our table told to give up all that its engine holds (`dispose()`) just before the clock starts. It then copies and sorts everything again, and it also has to start its engine again from the compiled code. TanStack has nothing to give up and does the same as before. Both keep the values that they have read from the records. The last column has the ratios with saved work.

No other scenario starts from saved work of ours. [A test](../../test/variants.test.ts) looks for anything left in the engine before the clock starts. It also finds `refresh-data`, but there each step sets new data, which takes all of it away.

| Scenario | Size | TanStack, ms | Ours, ms | TanStack ÷ ours | Again | Second pass differed, TanStack / ours | Faster | With saved work |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `search-as-you-type` | 100 rows | 0.216 (0.203 to 0.240) | 0.177 (0.162 to 0.209) | 1.21 | 1.16 | 3% / 2% | ours | 1.40 and 1.42 |
| `search-as-you-type` | 1,000 rows | 1.660 (1.553 to 1.863) | 0.453 (0.410 to 0.507) | 3.66 | 3.65 | 0% / 0% | ours | 5.43 and 5.28 |
| `search-as-you-type` | 10,000 rows | 12.680 (12.300 to 13.315) | 2.662 (2.510 to 2.915) | 4.76 | 4.69 | 1% / 0% | ours | 8.24 and 7.57 |
| `search-as-you-type` | 50,000 rows | 64.135 (62.525 to 65.080) | 11.515 (11.145 to 12.940) | 5.56 | 5.30 | 7% / 12% | ours | 8.78 and 10.43 |
| `search-as-you-type` | 100,000 rows | 145.795 (142.480 to 149.670) | 28.847 (28.305 to 29.840) | 5.05 | 4.96 | 3% / 1% | ours | 10.29 and 8.39 |
| `page-flip` | 10,000 rows | 5.700 (5.420 to 6.140) | 1.027 (0.940 to 1.162) | 5.54 | 5.78 | 1% / 4% | ours | 71.90 and 72.75 |
| `page-flip` | 100,000 rows | 75.260 (71.540 to 77.205) | 11.170 (10.165 to 11.820) | 6.73 | 6.77 | 5% / 6% | ours | 231.14 and 235.26 |
| `page-flip` | 1,000,000 rows | 1041.080 (936.500 to 1060.530) | 109.845 (104.300 to 112.715) | 9.47 | 9.29 | 13% / 12% | ours | 340.47 and 341.68 |
| `page-filter` | 10,000 rows | 6.363 (5.915 to 6.695) | 1.169 (1.067 to 1.295) | 5.44 | 5.46 | 0% / 1% | ours | 6.68 and 6.55 |
| `page-filter` | 100,000 rows | 80.475 (64.780 to 89.010) | 11.915 (11.465 to 13.210) | 6.75 | 5.72 | 18% / 4% | ours | 7.21 and 7.05 |
| `page-filter` | 1,000,000 rows | 760.305 (726.985 to 824.935) | 105.390 (104.385 to 108.795) | 7.21 | 7.48 | 6% / 2% | ours | 8.91 and 8.87 |
| `page-filter-intl` | 10,000 rows | 6.455 (6.115 to 6.720) | 3.480 (3.115 to 3.895) | 1.85 | 1.91 | 4% / 7% | ours | 2.22 and 2.18 |
| `page-filter-intl` | 100,000 rows | 65.765 (59.750 to 72.990) | 27.435 (24.875 to 29.950) | 2.39 | 2.33 | 4% / 2% | ours | 2.36 and 2.35 |
| `page-filter-intl` | 1,000,000 rows | 801.560 (779.095 to 802.590) | 278.195 (277.760 to 307.925) | 2.88 | 2.88 | 2% / 2% | ours | 3.06 and 3.14 |

## The first table of a page

Our table compiles and starts its engine the first time a page sorts or searches. That is part of the first `page-open` a visitor sees, but **the tables above do not show it**, because the harness warms up first. So it was measured on its own, in 25 new pages per contender, size and pass, one run each, without a warm-up. The table is opened, sorted by name, and its first page is read.

| Rows | TanStack, ms | Ours, ms | The engine's start alone, ms | TanStack ÷ ours | Again | Second pass differed, TanStack / ours | Faster |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 100 | 2.055 (2.000 to 2.210) | 3.255 (3.070 to 3.445) | 1.250 (1.175 to 1.505) | 0.63 | 0.63 | 2% / 2% | **TanStack** |
| 1,000 | 3.525 (3.350 to 4.150) | 3.490 (3.320 to 4.045) | 1.270 (1.165 to 1.420) | 1.01 | 0.98 | 3% / 0% | **within noise** |
| 10,000 | 8.610 (8.400 to 9.255) | 4.970 (4.840 to 5.225) | 1.240 (1.155 to 1.300) | 1.73 | 1.74 | 0% / 1% | ours |
| 100,000 | 95.570 (93.135 to 99.080) | 20.005 (19.590 to 21.350) | 1.245 (1.210 to 1.345) | 4.77 | 4.77 | 0% / 0% | ours |

- **The engine's start** is part of our time at every size, so it weighs most in small tables. By the 10% rule, we were slower at 1 of these 4 sizes: we took 1.59 and 1.58 times as long as TanStack at 100 rows.
- The start was timed in pages of its own, so it is not an exact part of the time next to it. Downloading and parsing the script is in none of these numbers.

## The harness and compiled code

The harness forces a garbage collection before each sample. If no table is alive at that moment, V8 may throw away compiled code that was made for tables, and then the sample runs partly in slower code. V8's own trace (`--trace-deopt`) showed this for both libraries in `core-flat`, and showed none of it with one table kept alive.

An app has a table on screen, so it should not see this. TanStack's harness was not changed for it, and **all results above include it**. In each cell: as measured → with one used table kept alive (how many times as long the first took). Medians of 3 pages each, in ms.

| Scenario | Size | TanStack | Ours | Spike | TanStack ÷ ours |
| --- | --- | --- | --- | --- | --- |
| `page-open` | 100,000 | 76.725 → 74.035 (1.04) | 11.165 → 11.127 (1.00) | 9.822 → 9.858 (1.00) | 6.87 → 6.65 |
| `page-sort-number` | 100,000 | 43.707 → 44.395 (0.98) | 2.730 → 2.713 (1.01) | 3.775 → 3.875 (0.97) | 16.01 → 16.36 |
| `page-sort-text` | 100,000 | 70.255 → 67.625 (1.04) | 10.580 → 10.550 (1.00) | 9.760 → 9.720 (1.00) | 6.64 → 6.40 |
| `page-flip` | 100,000 | 62.745 → 59.970 (1.05) | 0.268 → 0.268 (1.00) | 0.423 → 0.424 (1.00) | 234.01 → 224.18 |
| `page-filter` | 100,000 | 71.405 → 73.730 (0.97) | 9.865 → 10.015 (0.99) | 8.970 → 9.050 (0.99) | 7.23 → 7.36 |
| `page-open` | 1,000 | 1.469 → 1.485 (0.99) | 0.258 → 0.270 (0.95) |  | 5.70 → 5.49 |
| `core-flat` | 1,000 | 0.095 → 0.080 (1.18) | 0.020 → 0.013 (1.59) |  | 4.64 → 6.26 |
| `filter-equals` | 1,000 | 0.077 → 0.074 (1.04) | 0.031 → 0.021 (1.48) |  | 2.51 → 3.55 |
| `filter-custom` | 1,000 | 0.141 → 0.112 (1.26) | 0.145 → 0.084 (1.72) |  | 0.97 → 1.32 |
| `sort-custom` | 1,000 | 0.511 → 0.489 (1.04) | 0.465 → 0.332 (1.40) |  | 1.10 → 1.47 |
| `many-tables` | 100 | 7.030 → 6.133 (1.15) | 4.278 → 3.057 (1.40) |  | 1.64 → 2.00 |
| `read-values` | 200,000 | 23.370 → 29.525 (0.79) | 14.198 → 15.875 (0.89) |  | 1.64 → 1.85 |
| `filter-global` | 200,000 | 43.810 → 43.970 (1.00) | 42.600 → 38.575 (1.10) |  | 1.02 → 1.13 |
| `sort-custom` | 100,000 | 77.730 → 79.935 (0.97) | 48.280 → 50.195 (0.96) |  | 1.60 → 1.59 |
| `filter-custom` | 100,000 | 10.292 → 11.600 (0.89) | 9.235 → 8.135 (1.14) |  | 1.11 → 1.42 |
| `filter-includesString` | 100,000 | 8.708 → 7.130 (1.22) | 6.942 → 6.482 (1.07) |  | 1.25 → 1.09 |
| `filter-includesStringSensitive` | 100,000 | 6.483 → 6.328 (1.02) | 7.485 → 6.780 (1.10) |  | 0.86 → 0.93 |
| `filter-arrIncludes` | 100,000 | 5.990 → 5.575 (1.07) | 6.425 → 3.745 (1.72) |  | 0.93 → 1.48 |
| `filter-arrIncludesSome` | 100,000 | 6.690 → 6.713 (1.00) | 6.752 → 4.287 (1.57) |  | 0.99 → 1.56 |

## The speed gate

Step 1 may take at most 1.20 times as long as the spike, our earlier prototype in `spike/`, on its 5 page tasks at 100,000 rows. The numbers are our time divided by the spike's, each the median of 5 pages. There is one row for each `gate-*.json` in this folder.

| Run | Started (UTC) | Machine | Our table | Load | `page-open` | `page-sort-number` | `page-sort-text` | `page-flip` | `page-filter` |  |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2026-12-29 18:10 | Apple M3 Max, 36 GB, Darwin 27.2.0, Chromium 161.0.8219.4 | `c02ba23` | 3.74 to 5.25 | 1.145 | 0.674 | 1.083 | 0.674 | 1.079 | passed |
| 2 | 2026-12-29 18:23 | Apple M3 Max, 36 GB, Darwin 27.2.0, Chromium 161.0.8219.4 | `c02ba23` | 2.76 to 4.35 | **1.242** | 0.705 | 1.192 | 0.645 | 1.138 | **failed**, too slow in `page-open` |
| 3 | 2026-12-29 18:31 | Apple M3 Max, 36 GB, Darwin 27.2.0, Chromium 161.0.8219.4 | `ba0157c` | 2.17 to 3.25 | 1.092 | 0.701 | 1.055 | 0.628 | 1.010 | passed |
| 4 | 2026-12-29 18:36 | Apple M3 Max, 36 GB, Darwin 27.2.0, Chromium 161.0.8219.4 | `ba0157c` | 2.10 to 2.94 | 1.064 | 0.741 | 1.054 | 0.638 | 0.997 | passed |
| 5 | 2026-12-29 18:48 | Apple M3 Max, 36 GB, Darwin 27.2.0, Chromium 161.0.8219.4 | `ba0157c` | 2.64 to 3.07 | 1.104 | 0.714 | 1.033 | 0.639 | 0.961 | passed |
| 6 | 2026-12-29 19:41 | Apple M3 Max, 36 GB, Darwin 27.2.0, Chromium 161.0.8219.4 | `ba0157c with changes` | 1.29 to 2.86 | 1.066 | 0.704 | 0.994 | 0.637 | 0.974 | passed |
| 7 | 2026-12-29 19:43 | Apple M3 Max, 36 GB, Darwin 27.2.0, Chromium 161.0.8219.4 | `ba0157c with changes` | 2.51 to 3.32 | 1.061 | 0.671 | 1.017 | 0.653 | 0.976 | passed |
| 8 | 2026-12-29 19:47 | Apple M3 Max, 36 GB, Darwin 27.2.0, Chromium 161.0.8219.4 | `3c93a9e` | 3.08 to 4.47 | 1.050 | 0.670 | 0.996 | 0.643 | 0.974 | passed |
| 9 | 2026-12-29 19:59 | Apple M3 Max, 36 GB, Darwin 27.2.0, Chromium 161.0.8219.4 | `3c93a9e` | 4.09 to 5.69 | 1.043 | 0.678 | 0.957 | 0.657 | 0.985 | passed |
| 10 | 2026-12-29 20:36 | Apple M3 Max, 36 GB, Darwin 27.2.0, Chromium 161.0.8219.4 | `bab2f68` | 1.55 to 2.22 | 1.028 | 0.652 | 1.033 | 0.653 | 0.952 | passed |
| 11 | 2026-12-29 23:34 | Apple M3 Max, 36 GB, Darwin 27.2.0, Chromium 161.0.8219.4 | `d6a89f2` | 4.99 to 6.19 | 1.092 | 0.664 | 1.014 | 0.645 | 0.967 | passed |
| 12 | 2026-12-29 23:59 | Apple M3 Max, 36 GB, Darwin 27.2.0, Chromium 161.0.8219.4 | `d6a89f2` | 4.22 to 5.01 | 1.090 | 0.673 | 1.010 | 0.649 | 0.981 | passed |
| 13 | 2026-12-30 00:24 | Apple M3 Max, 36 GB, Darwin 27.2.0, Chromium 161.0.8219.4 | `cb4504f` | 7.19 to 10.08 | 1.110 | 0.696 | 1.051 | 0.646 | 1.014 | passed |

- **Runs that failed:** run 2 with `c02ba23`.
- **After `c02ba23`**, copying text into the engine was made faster (`ba0157c`). The limit and the spike stayed as they were.
- **`ba0157c with changes`** is the code of `3c93a9e` just before it was committed. That commit reads single values faster. Before it, `sort-custom`, `filter-custom` and `read-values` were slower than TanStack at their largest size.

## Download size

Minified and compressed with Brotli, dependencies included, both measured the same way ([`size.ts`](../../src/size.ts)). An app downloads nearly all of ours, whatever it uses, but of TanStack only what it imports.

|  | Bytes |
| --- | --- |
| Ours, `cb4504f` | 31,314 |
| TanStack: core table only | 6,627 |
| TanStack: sort, filter and paginate | 13,301 |
| TanStack: everything | 28,767 |

- **Compare ours with "sort, filter and paginate".** That part comes closest to what step 1 covers. Ours is **2.36 times as large**.
- **That part of TanStack does more** than sort, filter and paginate. Its core has headers, header groups and footer groups, nested rows (`getSubRows`), `getRowsInDisplayOrder`, the option `mergeOptions`, and state in atoms that can be watched one by one. Ours has none of these. Ours has the search over all columns, which that part leaves out.
- **"Everything" has far more in it:** besides headers and the rest of the core, it has grouping, aggregation, facets, expanding, row selection, cell selection and spanning, row pinning, and column visibility, order, pinning, sizing and resizing. Ours has none of these yet, and it will grow as they are added.

## Not measured

- Firefox, Safari, and any other machine.
- Memory.
- Programs outside a browser, such as a server in Node. There our table gives up the engine's memory at the end of each task. If a program keeps a table and reads it in many tasks, each one that needs the engine copies the columns and sorts again. TanStack sorts once and keeps the result, so there it can be faster than ours.
- Drawing the page. These times end when the table has returned its rows or values.
- The page tasks with both lists read.
- TanStack's other 29 scenarios, which need headers, grouping, totals, facets, nested rows, selection or column features. Those are planned for steps 2 and 3.
