# Results of step 1

<!-- Written by src/readme.ts from the files in this folder. Do not edit it by hand. -->

Our table against TanStack Table 9.3.8, measured on 2026-12-29. Step 1 covers opening a table, sorting, filtering, searching and pages.

|  | Faster | Within noise | Slower |
| --- | --- | --- | --- |
| 42 of TanStack's 71 scenarios, those that step 1 covers, each at its largest size | 35 | 6 | **1** |
| **The same, with the lists `rowsById` and `flatRows` read as well** | 29 | 8 | **5** |
| The 42 as they are, at all their sizes, 186 cases | 171 | 14 | **1** |
| 7 page tasks of our own, 21 cases | 21 | 0 | 0 |
| **The same, with `getFilteredRowModel().rows.length` read after each change**, 21 cases | 21 | 0 | 0 |
| The 4 of all these that start from saved work, without that work, 14 cases | 14 | 0 | 0 |
| The first table of a new page, at 4 sizes | 2 | 0 | **2** |

**Which of the first two rows counts for you?** TanStack makes the lists `rowsById` and `flatRows` together with the rows of each row model. We make each list when somebody first reads it, and none of these scenarios does. An app that never reads them does not wait for them, so the first row is fair for it. It is not fair for an app that reads them. In the second row, both lists of every row model that a scenario asks for are read. An app that reads only some of them lies in between.

**`table.getRow(id)` reads `rowsById`.** The first call makes that list for all rows that pass the filters. So does the first call after the data or the filters change. When all filters are cleared, that is the list of all rows, which we make only once until the data changes. If the id is not among them, we make the list of all rows as well.

**We also make a row object only when it is read.** TanStack makes all of them. So where a case reads one page of a longer table, we make only the rows on that page. That is so in all page tasks, and in `search-as-you-type`, `refresh-data`, `growing-log` and `open-and-close`. An app that also reads `getFilteredRowModel().rows.length`, for example, makes us make all rows that match. The second row of the table includes that work. For the page tasks, the row below theirs includes it.

**Where TanStack is faster**, with how many times as long we take:

- **In its scenarios, at any size:** `filter-arrIncludesSome` at 100,000 rows (1.11 and 1.14).
- **With both lists read:** `paginate` at 200,000 rows (13.89 and 13.92), `filter-includesStringSensitive` at 100,000 rows (1.24 and 1.22), `filter-arrIncludes` at 100,000 rows (1.22 and 1.17), `filter-arrIncludesAll` at 100,000 rows (1.12 and 1.18), `filter-arrIncludesSome` at 100,000 rows (1.21 and 1.30).
- **In the page tasks:** none.
- **In the page tasks with all rows read:** none.
- **Without saved work:** none.
- **In the first table of a new page:** 100 rows (1.61), 1,000 rows (1.12).

**"Faster" and "slower" mean by more than 10% in both of two passes.** Anything else is "within noise". We were slower by more than that in only one of the passes in these cases:

- **In its scenarios, at any size:** `filter-includesStringSensitive` at 100,000 rows (1.07 and 1.12), `filter-arrIncludes` at 100,000 rows (1.12 and 1.01), `filter-startsWith` at 50,000 rows (1.13 and 0.80).
- **With both lists read:** none.
- **In the page tasks:** none.
- **In the page tasks with all rows read:** none.
- **Without saved work:** none.
- **In the first table of a new page:** none.

This rule was chosen after a first look at the results. The rule before it compared the gap with how much the two passes differed, and it hid a clear loss (`sort-custom` at that time), because both libraries had drifted in the same direction. The first table of a new page was measured in one pass so far, and is judged by that one.

## How it was measured

|  |  |
| --- | --- |
| Machine | Apple M3 Max, 36 GB, 14 cores, Darwin 27.2.0 |
| Browser | Chromium 161.0.8219.4, headless, started by Playwright |
| TanStack | `@tanstack/table-core` 9.3.8 from npm |

| Table on this page | Our table | Started (UTC) | Load | TanStack's second pass differed, middle / most | Ours differed, middle / most | We went first, in the first and second pass |
| --- | --- | --- | --- | --- | --- | --- |
| TanStack's scenarios | `e0719e2` | 2026-12-29 19:51 | 2.42 to 5.84 | 2% / 49% | 2% / 25% | 93 and 93 of 186. At the largest size 39 and 39 of 42 |
| With both lists read | `1285b96` | 2026-12-29 20:36 | 2.16 to 5.73 | 3% / 22% | 2% / 25% | 21 and 21 of 42. At the largest size 21 and 21 of 42 |
| Page tasks | `e0719e2` | 2026-12-29 19:47 | 4.01 to 5.13 | 1% / 2% | 1% / 11% | 10 and 10 of 21. At the largest size 3 and 3 of 7 |
| Page tasks with all rows read | `c766328` | 2026-12-29 21:19 | 1.32 to 6.56 | 2% / 13% | 1% / 8% | 10 and 11 of 21. At the largest size 3 and 4 of 7 |
| Without saved work | `1285b96` | 2026-12-29 20:39 | 3.23 to 5.52 | 2% / 13% | 1% / 7% | 7 and 7 of 14. At the largest size 2 and 2 of 4 |
| The first table of a page | `e0719e2` | 2026-12-29 20:00 | 5.12 to 5.69 |  |  |  |
| The harness and compiled code | `e0719e2` | 2026-12-29 20:00 | 2.92 to 6.14 |  |  |  |

- **Load.** The load average was 1.32 to 6.56 during these measurements, on 14 cores. Each row in the files has its own.
- **TanStack's harness.** The scenarios, the TanStack driver, warm-up, sampling and output hashing are TanStack's own and unchanged. [Our driver](../../src/drivers/ours.ts) is one call. The page tasks ([`pages.ts`](../../src/scenarios/pages.ts)), the stricter variants ([`variants.ts`](../../src/variants.ts)) and the runner that opens the pages and takes the turns ([`run-ours.ts`](../../src/run-ours.ts)) are ours.
- **Same conditions.** Both run in the same browser, on the same data, each case in a new page.
- **Turns.** They take turns going first, and in the second pass the other one goes first. **Not yet in these tables: TanStack's scenarios, Page tasks.** There the same one went first in both passes, and the last column shows how often it was ours.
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
- **`growing-log`:** we make new rows when they are read, and the scenario reads one page after each batch. That is work put off, and an app that reads all rows does it then. At 100,000 rows at start, TanStack takes 151.41 and 156.19 times as long as we do. With both lists read, TanStack takes 1.13 and 1.10 times as long as we do. At 100 rows at start, TanStack takes 3.99 and 4.10 times as long as we do.
- **`server-side-list`** registers row selection in TanStack, as the scenario asks. Our table does not have that yet, so it sets up less. Nothing in the scenario reads the selection.
- **`many-tables` and `open-and-close`** count tables, not rows.

| Scenario | Size | TanStack, ms | Ours, ms | TanStack ÷ ours | Again | Second pass differed, TanStack / ours | Faster |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `search-as-you-type` (saved work) | 100 rows | 0.233 (0.211 to 0.253) | 0.176 (0.160 to 0.188) | 1.32 | 1.26 | 2% / 3% | ours |
| `search-as-you-type` (saved work) | 1,000 rows | 1.670 (1.598 to 1.735) | 0.374 (0.340 to 0.411) | 4.46 | 4.52 | 1% / 2% | ours |
| `search-as-you-type` (saved work) | 10,000 rows | 12.455 (12.235 to 12.690) | 1.555 (1.442 to 1.853) | 8.00 | 8.18 | 0% / 2% | ours |
| `search-as-you-type` (saved work) | 50,000 rows | 62.785 (59.230 to 65.515) | 7.080 (6.850 to 7.800) | 8.86 | 8.73 | 2% / 1% | ours |
| `search-as-you-type` (saved work) | 100,000 rows | 129.830 (127.190 to 131.685) | 16.763 (16.360 to 17.005) | 7.74 | 7.90 | 0% / 2% | ours |
| `server-side-list` | 10 rows per page | 0.597 (0.483 to 0.730) | 0.331 (0.296 to 0.354) | 1.80 | 1.80 | 2% / 2% | ours |
| `server-side-list` | 50 rows per page | 1.809 (1.597 to 1.950) | 0.898 (0.842 to 0.987) | 2.01 | 2.00 | 0% / 0% | ours |
| `server-side-list` | 100 rows per page | 3.107 (2.945 to 3.315) | 1.505 (1.252 to 1.740) | 2.06 | 1.98 | 2% / 6% | ours |
| `server-side-list` | 250 rows per page | 7.302 (6.975 to 7.745) | 3.385 (3.130 to 3.610) | 2.15 | 2.06 | 0% / 4% | ours |
| `server-side-list` | 500 rows per page | 10.355 (9.960 to 10.890) | 5.155 (4.930 to 5.480) | 2.00 | 2.08 | 0% / 4% | ours |
| `refresh-data` | 100 rows | 0.501 (0.397 to 0.542) | 0.222 (0.175 to 0.242) | 2.25 | 2.20 | 6% / 3% | ours |
| `refresh-data` | 1,000 rows | 1.604 (1.575 to 1.640) | 0.550 (0.431 to 0.621) | 2.91 | 2.90 | 0% / 0% | ours |
| `refresh-data` | 10,000 rows | 11.350 (11.180 to 11.645) | 2.515 (2.200 to 2.930) | 4.51 | 4.93 | 1% / 9% | ours |
| `refresh-data` | 50,000 rows | 56.160 (44.765 to 57.185) | 10.267 (9.920 to 10.520) | 5.46 | 5.35 | 1% / 1% | ours |
| `refresh-data` | 100,000 rows | 103.630 (99.965 to 124.830) | 21.040 (20.520 to 21.705) | 4.92 | 5.97 | 21% / 0% | ours |
| `growing-log` | 100 rows at start | 1.457 (1.357 to 1.495) | 0.365 (0.290 to 0.382) | 3.99 | 4.10 | 2% / 0% | ours |
| `growing-log` | 1,000 rows at start | 1.873 (1.757 to 1.955) | 0.397 (0.377 to 0.414) | 4.72 | 6.86 | 41% / 3% | ours |
| `growing-log` | 10,000 rows at start | 9.240 (9.100 to 9.440) | 0.382 (0.365 to 0.434) | 24.20 | 25.95 | 1% / 8% | ours |
| `growing-log` | 50,000 rows at start | 45.580 (27.915 to 46.910) | 0.368 (0.359 to 0.399) | 123.88 | 121.82 | 2% / 0% | ours |
| `growing-log` | 100,000 rows at start | 63.820 (61.120 to 69.510) | 0.422 (0.410 to 0.452) | 151.41 | 156.19 | 2% / 1% | ours |
| `many-tables` | 1 tables | 0.148 (0.127 to 0.168) | 0.083 (0.074 to 0.104) | 1.79 | 1.59 | 10% / 1% | ours |
| `many-tables` | 10 tables | 1.301 (1.207 to 1.377) | 0.675 (0.620 to 0.810) | 1.92 | 1.90 | 2% / 1% | ours |
| `many-tables` | 50 tables | 4.510 (4.125 to 5.035) | 2.907 (2.500 to 3.230) | 1.55 | 1.56 | 1% / 0% | ours |
| `many-tables` | 100 tables | 6.918 (6.810 to 7.070) | 4.310 (4.015 to 4.950) | 1.60 | 1.60 | 0% / 0% | ours |
| `many-tables` | 250 tables | 15.595 (15.445 to 16.890) | 8.755 (8.575 to 9.590) | 1.78 | 1.77 | 0% / 1% | ours |
| `open-and-close` | 1 times opened | 1.485 (1.315 to 1.725) | 0.292 (0.266 to 0.346) | 5.09 | 5.26 | 1% / 5% | ours |
| `open-and-close` | 10 times opened | 7.235 (6.850 to 7.470) | 2.512 (2.050 to 3.035) | 2.87 | 3.48 | 1% / 18% | ours |
| `open-and-close` | 50 times opened | 27.360 (27.060 to 28.065) | 7.740 (7.545 to 8.320) | 3.53 | 3.52 | 1% / 0% | ours |
| `open-and-close` | 100 times opened | 54.980 (53.700 to 55.660) | 14.215 (13.910 to 14.645) | 3.86 | 3.90 | 0% / 1% | ours |
| `open-and-close` | 250 times opened | 137.160 (134.875 to 138.925) | 34.300 (33.415 to 34.655) | 3.99 | 4.10 | 1% / 4% | ours |
| `core-flat` | 100 rows | 0.016 (0.015 to 0.017) | 0.005 (0.004 to 0.005) | 3.59 | 3.25 | 2% / 8% | ours |
| `core-flat` | 1,000 rows | 0.121 (0.105 to 0.125) | 0.022 (0.021 to 0.023) | 5.61 | 5.34 | 4% / 1% | ours |
| `core-flat` | 10,000 rows | 0.922 (0.902 to 0.953) | 0.204 (0.194 to 0.245) | 4.51 | 4.53 | 0% / 1% | ours |
| `core-flat` | 50,000 rows | 3.425 (2.845 to 3.600) | 1.102 (1.073 to 1.155) | 3.10 | 4.41 | 42% / 0% | ours |
| `core-flat` | 100,000 rows | 6.360 (5.670 to 7.150) | 2.360 (2.310 to 3.250) | 2.69 | 2.60 | 3% / 6% | ours |
| `core-flat` | 200,000 rows | 9.830 (9.050 to 10.950) | 4.060 (3.840 to 5.035) | 2.42 | 2.29 | 4% / 9% | ours |
| `read-values` | 100 rows | 0.025 (0.022 to 0.030) | 0.017 (0.015 to 0.018) | 1.50 | 1.47 | 2% / 0% | ours |
| `read-values` | 1,000 rows | 0.187 (0.162 to 0.212) | 0.097 (0.091 to 0.104) | 1.92 | 1.97 | 4% / 1% | ours |
| `read-values` | 10,000 rows | 2.290 (1.760 to 2.710) | 0.758 (0.693 to 0.885) | 3.01 | 2.44 | 21% / 3% | ours |
| `read-values` | 50,000 rows | 8.380 (6.680 to 8.795) | 4.285 (3.495 to 4.590) | 1.95 | 2.03 | 0% / 4% | ours |
| `read-values` | 100,000 rows | 12.355 (12.050 to 13.675) | 7.910 (7.200 to 8.480) | 1.56 | 1.68 | 6% / 1% | ours |
| `read-values` | 200,000 rows | 23.655 (22.080 to 23.830) | 14.140 (13.320 to 14.770) | 1.67 | 1.62 | 4% / 1% | ours |
| `filter-columns` | 100 rows | 0.036 (0.030 to 0.039) | 0.029 (0.026 to 0.032) | 1.21 | 1.13 | 9% / 2% | ours |
| `filter-columns` | 1,000 rows | 0.223 (0.206 to 0.253) | 0.109 (0.097 to 0.133) | 2.04 | 1.95 | 3% / 1% | ours |
| `filter-columns` | 10,000 rows | 1.950 (1.878 to 2.040) | 0.953 (0.860 to 1.065) | 2.04 | 2.22 | 9% / 1% | ours |
| `filter-columns` | 50,000 rows | 7.475 (6.170 to 8.125) | 5.110 (4.410 to 5.820) | 1.46 | 1.38 | 3% / 2% | ours |
| `filter-columns` | 100,000 rows | 14.978 (12.915 to 15.705) | 10.955 (9.590 to 12.625) | 1.36 | 1.31 | 2% / 2% | ours |
| `filter-columns` | 200,000 rows | 23.085 (22.645 to 24.775) | 20.995 (19.455 to 23.225) | 1.09 | 1.13 | 3% / 0% | **within noise** |
| `filter-global` | 100 rows | 0.063 (0.059 to 0.065) | 0.061 (0.050 to 0.065) | 1.02 | 1.03 | 2% / 3% | **within noise** |
| `filter-global` | 1,000 rows | 0.372 (0.354 to 0.403) | 0.223 (0.184 to 0.243) | 1.67 | 1.69 | 2% / 4% | ours |
| `filter-global` | 10,000 rows | 3.280 (2.905 to 3.975) | 1.560 (1.407 to 1.807) | 2.10 | 2.02 | 2% / 2% | ours |
| `filter-global` | 50,000 rows | 13.680 (12.185 to 14.615) | 8.445 (7.935 to 8.810) | 1.61 | 1.49 | 7% / 1% | ours |
| `filter-global` | 100,000 rows | 24.695 (22.090 to 25.270) | 20.125 (19.040 to 21.305) | 1.22 | 1.15 | 7% / 1% | ours |
| `filter-global` | 200,000 rows | 43.290 (42.060 to 44.905) | 41.088 (39.155 to 41.895) | 1.05 | 1.05 | 1% / 1% | **within noise** |
| `sort-multi` | 100 rows | 0.070 (0.058 to 0.083) | 0.055 (0.045 to 0.059) | 1.27 | 1.26 | 1% / 0% | ours |
| `sort-multi` | 1,000 rows | 0.856 (0.835 to 0.955) | 0.229 (0.183 to 0.275) | 3.73 | 5.59 | 49% / 0% | ours |
| `sort-multi` | 10,000 rows | 9.520 (9.395 to 9.725) | 1.593 (1.457 to 1.820) | 5.97 | 6.49 | 0% / 8% | ours |
| `sort-multi` | 50,000 rows | 51.638 (50.565 to 53.765) | 7.460 (6.890 to 7.710) | 6.92 | 7.10 | 3% / 0% | ours |
| `sort-multi` | 100,000 rows | 115.410 (113.805 to 119.750) | 16.320 (15.635 to 17.055) | 7.07 | 7.02 | 1% / 0% | ours |
| `sort-multi` | 200,000 rows | 249.610 (247.765 to 253.875) | 32.765 (32.175 to 36.385) | 7.61 | 7.73 | 2% / 0% | ours |
| `paginate` | 100 rows | 0.222 (0.159 to 0.245) | 0.165 (0.139 to 0.177) | 1.34 | 1.25 | 3% / 4% | ours |
| `paginate` | 1,000 rows | 0.197 (0.143 to 0.225) | 0.161 (0.144 to 0.171) | 1.22 | 1.22 | 1% / 1% | ours |
| `paginate` | 10,000 rows | 0.216 (0.204 to 0.233) | 0.136 (0.130 to 0.152) | 1.58 | 1.54 | 1% / 4% | ours |
| `paginate` | 50,000 rows | 0.223 (0.217 to 0.233) | 0.161 (0.149 to 0.177) | 1.38 | 1.37 | 0% / 0% | ours |
| `paginate` | 100,000 rows | 0.256 (0.233 to 0.287) | 0.173 (0.167 to 0.177) | 1.47 | 1.49 | 2% / 0% | ours |
| `paginate` | 200,000 rows | 0.248 (0.246 to 0.279) | 0.172 (0.169 to 0.185) | 1.44 | 1.45 | 1% / 1% | ours |
| `sort-alphanumeric` | 1,000 rows | 1.131 (0.890 to 1.443) | 0.105 (0.095 to 0.134) | 10.78 | 13.81 | 9% / 15% | ours |
| `sort-alphanumeric` | 10,000 rows | 6.795 (6.590 to 7.135) | 0.820 (0.693 to 0.962) | 8.28 | 9.01 | 0% / 8% | ours |
| `sort-alphanumeric` | 50,000 rows | 36.392 (35.695 to 37.675) | 4.175 (3.780 to 4.455) | 8.71 | 8.53 | 1% / 2% | ours |
| `sort-alphanumeric` | 100,000 rows | 76.430 (76.220 to 77.150) | 8.993 (8.500 to 9.580) | 8.49 | 8.53 | 0% / 0% | ours |
| `sort-alphanumericCaseSensitive` | 1,000 rows | 1.267 (1.117 to 1.462) | 0.110 (0.085 to 0.150) | 11.55 | 12.03 | 0% / 4% | ours |
| `sort-alphanumericCaseSensitive` | 10,000 rows | 6.795 (6.550 to 7.030) | 0.802 (0.707 to 0.915) | 8.47 | 8.26 | 1% / 1% | ours |
| `sort-alphanumericCaseSensitive` | 50,000 rows | 36.782 (35.960 to 38.000) | 4.245 (3.715 to 4.555) | 8.66 | 8.80 | 0% / 1% | ours |
| `sort-alphanumericCaseSensitive` | 100,000 rows | 83.595 (82.630 to 89.835) | 8.815 (8.185 to 9.455) | 9.48 | 9.49 | 2% / 1% | ours |
| `sort-text` | 1,000 rows | 0.523 (0.490 to 0.556) | 0.127 (0.118 to 0.169) | 4.11 | 3.18 | 6% / 21% | ours |
| `sort-text` | 10,000 rows | 5.950 (5.770 to 6.110) | 1.270 (1.198 to 1.492) | 4.68 | 4.75 | 1% / 0% | ours |
| `sort-text` | 50,000 rows | 30.740 (29.880 to 31.405) | 6.155 (6.010 to 6.560) | 4.99 | 4.93 | 0% / 1% | ours |
| `sort-text` | 100,000 rows | 66.765 (66.355 to 66.910) | 12.905 (12.270 to 13.690) | 5.17 | 5.15 | 1% / 0% | ours |
| `sort-textCaseSensitive` | 1,000 rows | 0.482 (0.460 to 0.504) | 0.152 (0.135 to 0.166) | 3.16 | 3.25 | 1% / 2% | ours |
| `sort-textCaseSensitive` | 10,000 rows | 6.145 (5.910 to 6.295) | 1.257 (1.170 to 1.538) | 4.88 | 5.22 | 1% / 7% | ours |
| `sort-textCaseSensitive` | 50,000 rows | 33.370 (32.595 to 34.240) | 6.210 (5.790 to 6.510) | 5.37 | 5.29 | 0% / 2% | ours |
| `sort-textCaseSensitive` | 100,000 rows | 79.145 (77.915 to 80.695) | 12.790 (12.330 to 13.335) | 6.18 | 6.21 | 2% / 1% | ours |
| `sort-datetime` | 1,000 rows | 0.383 (0.365 to 0.398) | 0.060 (0.053 to 0.072) | 6.34 | 6.30 | 0% / 1% | ours |
| `sort-datetime` | 10,000 rows | 4.443 (4.225 to 4.650) | 0.412 (0.353 to 0.479) | 10.78 | 11.08 | 0% / 3% | ours |
| `sort-datetime` | 50,000 rows | 21.645 (21.180 to 22.360) | 2.952 (2.505 to 3.540) | 7.33 | 7.38 | 1% / 2% | ours |
| `sort-datetime` | 100,000 rows | 45.338 (44.835 to 48.990) | 5.310 (4.675 to 5.740) | 8.53 | 8.83 | 1% / 4% | ours |
| `sort-basic` | 1,000 rows | 0.348 (0.319 to 0.386) | 0.069 (0.063 to 0.103) | 5.06 | 5.02 | 0% / 1% | ours |
| `sort-basic` | 10,000 rows | 3.995 (3.755 to 4.115) | 0.423 (0.380 to 0.467) | 9.44 | 9.44 | 1% / 1% | ours |
| `sort-basic` | 50,000 rows | 19.255 (18.785 to 19.720) | 2.470 (2.310 to 2.610) | 7.79 | 7.84 | 0% / 1% | ours |
| `sort-basic` | 100,000 rows | 39.980 (38.495 to 41.780) | 5.335 (4.870 to 5.660) | 7.49 | 7.65 | 0% / 2% | ours |
| `sort-custom` | 1,000 rows | 0.506 (0.431 to 0.545) | 0.520 (0.439 to 0.586) | 0.97 | 0.99 | 3% / 5% | **within noise** |
| `sort-custom` | 10,000 rows | 6.680 (6.390 to 7.000) | 4.795 (4.475 to 5.245) | 1.39 | 1.45 | 1% / 3% | ours |
| `sort-custom` | 50,000 rows | 34.860 (33.735 to 35.260) | 22.090 (21.040 to 23.150) | 1.57 | 1.57 | 1% / 1% | ours |
| `sort-custom` | 100,000 rows | 77.480 (74.990 to 82.575) | 45.710 (45.145 to 47.320) | 1.69 | 1.68 | 1% / 1% | ours |
| `filter-includesString` | 1,000 rows | 0.114 (0.102 to 0.130) | 0.068 (0.057 to 0.082) | 1.65 | 1.71 | 1% / 4% | ours |
| `filter-includesString` | 10,000 rows | 1.182 (1.075 to 1.355) | 0.518 (0.470 to 0.674) | 2.28 | 2.22 | 1% / 4% | ours |
| `filter-includesString` | 50,000 rows | 3.907 (3.060 to 4.555) | 3.150 (2.830 to 3.550) | 1.24 | 1.30 | 5% / 0% | ours |
| `filter-includesString` | 100,000 rows | 7.615 (6.660 to 8.800) | 6.832 (6.030 to 7.540) | 1.11 | 1.14 | 8% / 5% | ours |
| `filter-includesStringSensitive` | 1,000 rows | 0.103 (0.093 to 0.114) | 0.066 (0.060 to 0.081) | 1.55 | 1.54 | 0% / 1% | ours |
| `filter-includesStringSensitive` | 10,000 rows | 1.111 (0.995 to 1.162) | 0.541 (0.462 to 0.602) | 2.05 | 2.21 | 0% / 7% | ours |
| `filter-includesStringSensitive` | 50,000 rows | 3.675 (2.755 to 4.185) | 3.173 (2.800 to 3.510) | 1.15 | 1.22 | 3% / 3% | ours |
| `filter-includesStringSensitive` | 100,000 rows | 6.505 (5.320 to 7.035) | 6.930 (6.130 to 7.555) | 0.93 | 0.89 | 2% / 3% | **within noise** |
| `filter-equalsString` | 1,000 rows | 0.092 (0.080 to 0.098) | 0.046 (0.041 to 0.058) | 2.01 | 1.91 | 3% / 2% | ours |
| `filter-equalsString` | 10,000 rows | 0.902 (0.823 to 0.945) | 0.319 (0.282 to 0.339) | 2.83 | 2.65 | 3% / 4% | ours |
| `filter-equalsString` | 50,000 rows | 2.830 (2.295 to 3.535) | 1.532 (1.445 to 1.733) | 1.84 | 1.96 | 11% / 4% | ours |
| `filter-equalsString` | 100,000 rows | 6.250 (4.940 to 7.285) | 4.257 (3.065 to 5.510) | 1.46 | 1.55 | 4% / 2% | ours |
| `filter-equals` | 1,000 rows | 0.083 (0.076 to 0.095) | 0.030 (0.027 to 0.034) | 2.74 | 2.51 | 4% / 5% | ours |
| `filter-equals` | 10,000 rows | 0.798 (0.710 to 0.857) | 0.194 (0.166 to 0.216) | 4.11 | 4.26 | 1% / 3% | ours |
| `filter-equals` | 50,000 rows | 2.608 (1.855 to 3.335) | 0.887 (0.850 to 0.990) | 2.94 | 3.48 | 15% / 3% | ours |
| `filter-equals` | 100,000 rows | 5.870 (4.365 to 6.515) | 3.040 (1.995 to 4.185) | 1.93 | 1.95 | 1% / 3% | ours |
| `filter-weakEquals` | 1,000 rows | 0.083 (0.074 to 0.089) | 0.031 (0.029 to 0.036) | 2.69 | 2.66 | 3% / 2% | ours |
| `filter-weakEquals` | 10,000 rows | 0.802 (0.735 to 0.882) | 0.189 (0.164 to 0.213) | 4.25 | 5.04 | 5% / 11% | ours |
| `filter-weakEquals` | 50,000 rows | 3.025 (1.995 to 3.350) | 0.860 (0.817 to 0.960) | 3.51 | 3.37 | 1% / 3% | ours |
| `filter-weakEquals` | 100,000 rows | 5.427 (4.335 to 6.525) | 3.805 (2.015 to 4.020) | 1.42 | 1.67 | 9% / 22% | ours |
| `filter-inNumberRange` | 1,000 rows | 0.105 (0.094 to 0.116) | 0.032 (0.026 to 0.038) | 3.25 | 3.23 | 2% / 2% | ours |
| `filter-inNumberRange` | 10,000 rows | 0.993 (0.955 to 1.102) | 0.174 (0.161 to 0.200) | 5.71 | 6.37 | 15% / 3% | ours |
| `filter-inNumberRange` | 50,000 rows | 3.733 (2.630 to 4.350) | 1.160 (1.078 to 1.325) | 3.21 | 3.22 | 2% / 2% | ours |
| `filter-inNumberRange` | 100,000 rows | 6.700 (5.970 to 8.230) | 3.055 (2.540 to 4.025) | 2.19 | 2.63 | 18% / 2% | ours |
| `filter-arrIncludes` | 1,000 rows | 0.096 (0.088 to 0.110) | 0.060 (0.053 to 0.069) | 1.58 | 1.64 | 3% / 1% | ours |
| `filter-arrIncludes` | 10,000 rows | 0.908 (0.823 to 0.947) | 0.460 (0.401 to 0.488) | 1.97 | 2.12 | 8% / 0% | ours |
| `filter-arrIncludes` | 50,000 rows | 3.498 (2.635 to 4.340) | 3.758 (2.765 to 5.145) | 0.93 | 1.02 | 3% / 12% | **within noise** |
| `filter-arrIncludes` | 100,000 rows | 5.803 (4.710 to 6.570) | 6.455 (5.210 to 7.455) | 0.89 | 0.99 | 7% / 4% | **within noise** |
| `filter-arrIncludesAll` | 1,000 rows | 0.094 (0.084 to 0.102) | 0.061 (0.054 to 0.073) | 1.53 | 1.52 | 0% / 0% | ours |
| `filter-arrIncludesAll` | 10,000 rows | 1.142 (1.053 to 1.220) | 0.451 (0.393 to 0.481) | 2.53 | 2.51 | 1% / 0% | ours |
| `filter-arrIncludesAll` | 50,000 rows | 3.635 (3.020 to 4.505) | 3.183 (2.325 to 3.825) | 1.14 | 1.17 | 2% / 1% | ours |
| `filter-arrIncludesAll` | 100,000 rows | 7.487 (6.115 to 8.510) | 6.215 (5.135 to 7.740) | 1.20 | 1.12 | 17% / 10% | ours |
| `filter-arrIncludesSome` | 1,000 rows | 0.106 (0.101 to 0.118) | 0.072 (0.067 to 0.084) | 1.46 | 1.35 | 6% / 1% | ours |
| `filter-arrIncludesSome` | 10,000 rows | 1.213 (1.078 to 1.390) | 0.580 (0.491 to 0.691) | 2.09 | 1.65 | 1% / 25% | ours |
| `filter-arrIncludesSome` | 50,000 rows | 4.385 (3.155 to 5.160) | 4.165 (3.115 to 5.570) | 1.05 | 0.94 | 9% / 1% | **within noise** |
| `filter-arrIncludesSome` | 100,000 rows | 6.647 (5.290 to 7.455) | 7.375 (5.880 to 9.110) | 0.90 | 0.88 | 2% / 4% | **TanStack** |
| `filter-custom` | 1,000 rows | 0.135 (0.126 to 0.163) | 0.128 (0.123 to 0.146) | 1.05 | 0.96 | 0% / 9% | **within noise** |
| `filter-custom` | 10,000 rows | 1.457 (1.380 to 1.703) | 1.455 (1.313 to 1.528) | 1.00 | 0.95 | 2% / 3% | **within noise** |
| `filter-custom` | 50,000 rows | 4.925 (4.195 to 6.965) | 5.110 (4.260 to 5.945) | 0.96 | 1.09 | 14% / 1% | **within noise** |
| `filter-custom` | 100,000 rows | 10.815 (9.900 to 11.490) | 8.943 (8.105 to 9.760) | 1.20 | 1.09 | 10% / 1% | **within noise** |
| `filter-equalsStringSensitive` | 1,000 rows | 0.085 (0.075 to 0.093) | 0.036 (0.032 to 0.040) | 2.39 | 2.42 | 0% / 1% | ours |
| `filter-equalsStringSensitive` | 10,000 rows | 0.812 (0.727 to 0.838) | 0.214 (0.186 to 0.237) | 3.79 | 3.95 | 1% / 3% | ours |
| `filter-equalsStringSensitive` | 50,000 rows | 2.740 (2.065 to 3.440) | 1.116 (1.045 to 1.382) | 2.45 | 2.36 | 2% / 2% | ours |
| `filter-equalsStringSensitive` | 100,000 rows | 5.738 (4.320 to 6.020) | 4.220 (2.160 to 5.250) | 1.35 | 1.48 | 10% / 1% | ours |
| `filter-startsWith` | 1,000 rows | 0.097 (0.090 to 0.112) | 0.055 (0.050 to 0.067) | 1.77 | 1.52 | 1% / 15% | ours |
| `filter-startsWith` | 10,000 rows | 0.890 (0.830 to 0.953) | 0.481 (0.406 to 0.558) | 1.85 | 1.87 | 2% / 1% | ours |
| `filter-startsWith` | 50,000 rows | 3.280 (2.555 to 4.090) | 3.680 (2.580 to 4.270) | 0.89 | 1.25 | 13% / 20% | **within noise** |
| `filter-startsWith` | 100,000 rows | 7.950 (5.930 to 8.965) | 6.235 (5.010 to 8.390) | 1.27 | 1.15 | 3% / 7% | ours |
| `filter-endsWith` | 1,000 rows | 0.096 (0.088 to 0.103) | 0.048 (0.042 to 0.056) | 2.01 | 2.00 | 2% / 1% | ours |
| `filter-endsWith` | 10,000 rows | 0.870 (0.785 to 0.945) | 0.318 (0.262 to 0.409) | 2.73 | 2.64 | 2% / 5% | ours |
| `filter-endsWith` | 50,000 rows | 3.735 (2.465 to 3.915) | 2.090 (1.795 to 3.325) | 1.78 | 1.48 | 14% / 4% | ours |
| `filter-endsWith` | 100,000 rows | 5.535 (4.625 to 6.390) | 4.565 (3.640 to 7.390) | 1.21 | 1.21 | 3% / 2% | ours |
| `filter-empty` | 1,000 rows | 0.087 (0.079 to 0.094) | 0.053 (0.047 to 0.060) | 1.64 | 1.50 | 3% / 6% | ours |
| `filter-empty` | 10,000 rows | 0.845 (0.790 to 0.953) | 0.364 (0.323 to 0.394) | 2.32 | 2.18 | 3% / 9% | ours |
| `filter-empty` | 50,000 rows | 4.110 (2.570 to 5.445) | 3.290 (2.015 to 4.855) | 1.24 | 1.28 | 6% / 3% | ours |
| `filter-empty` | 100,000 rows | 6.780 (5.100 to 8.100) | 6.460 (4.480 to 8.185) | 1.04 | 1.08 | 7% / 3% | **within noise** |
| `filter-notEmpty` | 1,000 rows | 0.103 (0.091 to 0.115) | 0.063 (0.051 to 0.074) | 1.63 | 1.56 | 8% / 3% | ours |
| `filter-notEmpty` | 10,000 rows | 1.145 (1.047 to 1.245) | 0.376 (0.329 to 0.420) | 3.04 | 3.01 | 0% / 1% | ours |
| `filter-notEmpty` | 50,000 rows | 4.235 (2.765 to 4.765) | 3.365 (2.435 to 4.420) | 1.25 | 1.36 | 1% / 7% | ours |
| `filter-notEmpty` | 100,000 rows | 6.750 (5.235 to 7.650) | 6.110 (4.125 to 7.600) | 1.10 | 1.25 | 1% / 11% | ours |
| `filter-arrHas` | 1,000 rows | 0.090 (0.085 to 0.102) | 0.038 (0.032 to 0.043) | 2.35 | 2.68 | 4% / 9% | ours |
| `filter-arrHas` | 10,000 rows | 0.871 (0.803 to 0.923) | 0.237 (0.201 to 0.290) | 3.67 | 3.57 | 1% / 4% | ours |
| `filter-arrHas` | 50,000 rows | 3.410 (2.495 to 3.790) | 1.183 (1.100 to 1.277) | 2.88 | 2.67 | 9% / 2% | ours |
| `filter-arrHas` | 100,000 rows | 5.605 (4.675 to 6.875) | 3.392 (2.380 to 4.400) | 1.65 | 1.81 | 10% / 0% | ours |
| `filter-between` | 1,000 rows | 0.100 (0.092 to 0.112) | 0.031 (0.025 to 0.040) | 3.26 | 3.34 | 3% / 0% | ours |
| `filter-between` | 10,000 rows | 1.182 (1.085 to 1.427) | 0.174 (0.165 to 0.198) | 6.81 | 6.63 | 2% / 5% | ours |
| `filter-between` | 50,000 rows | 3.665 (2.705 to 4.870) | 1.427 (1.320 to 1.730) | 2.56 | 3.28 | 17% / 9% | ours |
| `filter-between` | 100,000 rows | 7.983 (6.925 to 9.765) | 3.055 (2.500 to 4.140) | 2.61 | 2.51 | 5% / 1% | ours |
| `filter-betweenInclusive` | 1,000 rows | 0.100 (0.090 to 0.114) | 0.031 (0.025 to 0.037) | 3.26 | 3.15 | 1% / 5% | ours |
| `filter-betweenInclusive` | 10,000 rows | 1.203 (1.108 to 1.567) | 0.179 (0.158 to 0.200) | 6.71 | 7.58 | 16% / 3% | ours |
| `filter-betweenInclusive` | 50,000 rows | 4.142 (2.935 to 5.480) | 1.264 (1.090 to 1.580) | 3.27 | 2.56 | 4% / 22% | ours |
| `filter-betweenInclusive` | 100,000 rows | 8.200 (6.945 to 9.390) | 3.160 (2.605 to 4.325) | 2.59 | 2.66 | 1% / 2% | ours |
| `filter-greaterThan` | 1,000 rows | 0.096 (0.088 to 0.107) | 0.031 (0.026 to 0.034) | 3.11 | 3.14 | 2% / 1% | ours |
| `filter-greaterThan` | 10,000 rows | 1.285 (1.072 to 1.640) | 0.167 (0.149 to 0.189) | 7.69 | 7.47 | 4% / 7% | ours |
| `filter-greaterThan` | 50,000 rows | 3.938 (2.945 to 5.025) | 1.547 (1.435 to 1.770) | 2.54 | 2.53 | 3% / 4% | ours |
| `filter-greaterThan` | 100,000 rows | 8.760 (6.745 to 9.945) | 3.185 (2.650 to 4.225) | 2.75 | 2.65 | 2% / 2% | ours |
| `filter-greaterThanOrEqualTo` | 1,000 rows | 0.103 (0.094 to 0.110) | 0.031 (0.026 to 0.037) | 3.37 | 3.20 | 8% / 3% | ours |
| `filter-greaterThanOrEqualTo` | 10,000 rows | 1.165 (1.060 to 1.552) | 0.161 (0.148 to 0.200) | 7.24 | 6.85 | 2% / 7% | ours |
| `filter-greaterThanOrEqualTo` | 50,000 rows | 4.063 (2.850 to 5.080) | 1.465 (1.365 to 1.545) | 2.77 | 2.42 | 11% / 2% | ours |
| `filter-greaterThanOrEqualTo` | 100,000 rows | 8.020 (6.595 to 8.680) | 3.150 (2.530 to 4.185) | 2.54 | 2.55 | 1% / 0% | ours |
| `filter-lessThan` | 1,000 rows | 0.105 (0.091 to 0.117) | 0.031 (0.027 to 0.038) | 3.39 | 2.93 | 10% / 4% | ours |
| `filter-lessThan` | 10,000 rows | 1.192 (1.118 to 1.473) | 0.185 (0.171 to 0.235) | 6.44 | 6.33 | 2% / 0% | ours |
| `filter-lessThan` | 50,000 rows | 3.925 (2.820 to 4.815) | 1.265 (1.170 to 1.375) | 3.10 | 2.82 | 8% / 18% | ours |
| `filter-lessThan` | 100,000 rows | 7.688 (6.415 to 9.385) | 3.115 (2.680 to 4.280) | 2.46 | 2.40 | 4% / 7% | ours |
| `filter-lessThanOrEqualTo` | 1,000 rows | 0.103 (0.091 to 0.114) | 0.030 (0.025 to 0.034) | 3.38 | 3.32 | 3% / 1% | ours |
| `filter-lessThanOrEqualTo` | 10,000 rows | 1.154 (1.075 to 1.255) | 0.171 (0.159 to 0.196) | 6.76 | 7.07 | 4% / 1% | ours |
| `filter-lessThanOrEqualTo` | 50,000 rows | 3.813 (2.880 to 5.140) | 1.208 (1.067 to 1.315) | 3.15 | 3.32 | 6% / 1% | ours |
| `filter-lessThanOrEqualTo` | 100,000 rows | 7.940 (6.805 to 9.660) | 3.215 (2.740 to 4.620) | 2.46 | 2.60 | 8% / 2% | ours |
| `filter-inDateRange` | 1,000 rows | 0.097 (0.086 to 0.106) | 0.061 (0.050 to 0.070) | 1.60 | 1.58 | 2% / 2% | ours |
| `filter-inDateRange` | 10,000 rows | 1.050 (0.942 to 1.090) | 0.350 (0.289 to 0.389) | 3.00 | 2.86 | 14% / 10% | ours |
| `filter-inDateRange` | 50,000 rows | 3.487 (2.645 to 4.500) | 2.530 (1.975 to 3.070) | 1.37 | 1.29 | 8% / 2% | ours |
| `filter-inDateRange` | 100,000 rows | 6.195 (5.105 to 6.945) | 4.125 (3.405 to 5.385) | 1.50 | 1.40 | 4% / 11% | ours |

## With both lists read

The same scenarios at their largest size. Both libraries also read `rowsById` and `flatRows` of every row model that the scenario asks for, while the clock runs. The last column has the ratios of the table above.

**TanStack does some of this before the clock starts.** Many scenarios make all rows there, and TanStack makes their two lists with them. We make those lists when the scenario reads them, so for us they are on the clock.

**`paginate`** is one of them. We make `rowsById` of all rows once for all its page changes, and `flatRows` only for the 50 rows of each page. At 200,000 rows, we take 13.89 and 13.92 times as long as TanStack. Without the lists, TanStack takes 1.44 and 1.45 times as long as we do.

| Scenario | Size | TanStack, ms | Ours, ms | TanStack ÷ ours | Again | Second pass differed, TanStack / ours | Faster | Without the lists |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `search-as-you-type` (saved work) | 100,000 rows | 138.690 (133.875 to 142.910) | 21.185 (20.630 to 21.575) | 6.54 | 6.28 | 3% / 1% | ours | 7.74 and 7.90 |
| `server-side-list` | 500 rows per page | 10.425 (9.925 to 11.020) | 5.638 (5.455 to 5.835) | 1.84 | 1.82 | 2% / 3% | ours | 2.00 and 2.08 |
| `refresh-data` | 100,000 rows | 123.145 (101.540 to 125.705) | 30.095 (29.880 to 30.930) | 4.09 | 3.54 | 13% / 0% | ours | 4.92 and 5.97 |
| `growing-log` | 100,000 rows at start | 63.625 (62.530 to 64.040) | 55.865 (50.985 to 59.680) | 1.13 | 1.10 | 1% / 2% | ours | 151.41 and 156.19 |
| `many-tables` | 250 tables | 16.640 (16.340 to 16.955) | 8.560 (8.265 to 9.535) | 1.94 | 1.91 | 2% / 0% | ours | 1.78 and 1.77 |
| `open-and-close` | 250 times opened | 139.655 (138.820 to 142.050) | 44.960 (43.940 to 45.675) | 3.10 | 3.10 | 1% / 1% | ours | 3.99 and 4.10 |
| `core-flat` | 200,000 rows | 10.260 (9.690 to 11.300) | 6.820 (5.930 to 7.740) | 1.50 | 1.17 | 22% / 0% | ours | 2.42 and 2.29 |
| `read-values` | 200,000 rows | 22.540 (22.325 to 24.510) | 15.010 (14.695 to 15.755) | 1.50 | 1.50 | 1% / 1% | ours | 1.67 and 1.62 |
| `filter-columns` | 200,000 rows | 23.460 (22.540 to 25.490) | 22.585 (20.105 to 25.210) | 1.03 | 1.07 | 3% / 1% | **within noise** | 1.09 and 1.13 |
| `filter-global` | 200,000 rows | 44.620 (43.005 to 46.450) | 42.450 (40.855 to 44.655) | 1.05 | 1.02 | 3% / 0% | **within noise** | 1.05 and 1.05 |
| `sort-multi` | 200,000 rows | 267.545 (264.990 to 272.970) | 34.567 (34.030 to 39.430) | 7.73 | 7.42 | 2% / 2% | ours | 7.61 and 7.73 |
| `paginate` | 200,000 rows | 0.261 (0.259 to 0.299) | 3.623 (3.575 to 3.740) | 0.07 | 0.07 | 0% / 0% | **TanStack** | 1.44 and 1.45 |
| `sort-alphanumeric` | 100,000 rows | 80.640 (78.945 to 84.815) | 9.770 (9.225 to 10.605) | 8.25 | 8.46 | 1% / 3% | ours | 8.49 and 8.53 |
| `sort-alphanumericCaseSensitive` | 100,000 rows | 90.020 (88.320 to 91.650) | 9.718 (8.785 to 10.120) | 9.26 | 9.46 | 1% / 3% | ours | 9.48 and 9.49 |
| `sort-text` | 100,000 rows | 70.860 (68.685 to 74.660) | 13.515 (12.430 to 14.065) | 5.24 | 5.90 | 14% / 1% | ours | 5.17 and 5.15 |
| `sort-textCaseSensitive` | 100,000 rows | 85.385 (82.020 to 88.710) | 13.575 (12.525 to 14.175) | 6.28 | 6.55 | 6% / 2% | ours | 6.18 and 6.21 |
| `sort-datetime` | 100,000 rows | 46.495 (45.640 to 47.190) | 5.895 (5.495 to 6.510) | 7.88 | 8.18 | 0% / 3% | ours | 8.53 and 8.83 |
| `sort-basic` | 100,000 rows | 41.560 (40.680 to 42.725) | 5.900 (5.440 to 6.250) | 7.04 | 6.84 | 1% / 2% | ours | 7.49 and 7.65 |
| `sort-custom` | 100,000 rows | 80.400 (77.865 to 83.485) | 49.725 (48.745 to 53.105) | 1.61 | 1.57 | 2% / 0% | ours | 1.69 and 1.68 |
| `filter-includesString` | 100,000 rows | 7.775 (6.940 to 9.490) | 7.368 (6.695 to 8.020) | 1.05 | 1.10 | 5% / 1% | **within noise** | 1.11 and 1.14 |
| `filter-includesStringSensitive` | 100,000 rows | 6.150 (5.365 to 7.410) | 7.588 (6.320 to 7.985) | 0.81 | 0.82 | 1% / 1% | **TanStack** | 0.93 and 0.89 |
| `filter-equalsString` | 100,000 rows | 6.435 (5.385 to 7.550) | 3.580 (3.325 to 5.760) | 1.79 | 1.50 | 5% / 25% | ours | 1.46 and 1.55 |
| `filter-equals` | 100,000 rows | 5.715 (4.570 to 7.580) | 3.292 (2.280 to 4.530) | 1.73 | 2.31 | 1% / 24% | ours | 1.93 and 1.95 |
| `filter-weakEquals` | 100,000 rows | 5.815 (4.525 to 7.145) | 4.145 (2.335 to 4.765) | 1.40 | 1.84 | 6% / 19% | ours | 1.42 and 1.67 |
| `filter-inNumberRange` | 100,000 rows | 7.065 (6.055 to 8.870) | 3.430 (2.905 to 4.450) | 2.05 | 2.23 | 9% / 0% | ours | 2.19 and 2.63 |
| `filter-arrIncludes` | 100,000 rows | 5.715 (4.990 to 7.225) | 6.918 (5.670 to 7.825) | 0.82 | 0.85 | 7% / 3% | **TanStack** | 0.89 and 0.99 |
| `filter-arrIncludesAll` | 100,000 rows | 7.435 (6.205 to 8.560) | 8.310 (7.235 to 9.250) | 0.89 | 0.84 | 5% / 0% | **TanStack** | 1.20 and 1.12 |
| `filter-arrIncludesSome` | 100,000 rows | 6.282 (5.540 to 7.635) | 7.560 (6.545 to 9.300) | 0.83 | 0.77 | 3% / 10% | **TanStack** | 0.90 and 0.88 |
| `filter-custom` | 100,000 rows | 12.152 (10.335 to 13.150) | 9.540 (8.820 to 10.805) | 1.27 | 0.97 | 21% / 2% | **within noise** | 1.20 and 1.09 |
| `filter-equalsStringSensitive` | 100,000 rows | 6.325 (5.375 to 7.605) | 3.090 (2.520 to 5.230) | 2.04 | 1.68 | 3% / 17% | ours | 1.35 and 1.48 |
| `filter-startsWith` | 100,000 rows | 9.142 (6.840 to 11.430) | 7.392 (5.540 to 9.175) | 1.23 | 1.05 | 1% / 15% | **within noise** | 1.27 and 1.15 |
| `filter-endsWith` | 100,000 rows | 5.290 (4.755 to 6.930) | 5.718 (4.450 to 7.570) | 0.92 | 1.00 | 14% / 5% | **within noise** | 1.21 and 1.21 |
| `filter-empty` | 100,000 rows | 6.840 (5.740 to 8.170) | 7.167 (5.220 to 9.615) | 0.95 | 1.07 | 1% / 11% | **within noise** | 1.04 and 1.08 |
| `filter-notEmpty` | 100,000 rows | 6.965 (5.925 to 8.115) | 7.037 (5.105 to 7.785) | 0.98 | 1.01 | 6% / 3% | **within noise** | 1.10 and 1.25 |
| `filter-arrHas` | 100,000 rows | 6.895 (5.285 to 7.410) | 3.000 (2.720 to 4.860) | 2.29 | 1.74 | 6% / 23% | ours | 1.65 and 1.81 |
| `filter-between` | 100,000 rows | 8.000 (6.790 to 8.810) | 3.465 (2.965 to 4.600) | 2.30 | 2.34 | 0% / 2% | ours | 2.61 and 2.51 |
| `filter-betweenInclusive` | 100,000 rows | 7.870 (6.830 to 9.005) | 3.430 (2.930 to 4.835) | 2.29 | 2.19 | 3% / 1% | ours | 2.59 and 2.66 |
| `filter-greaterThan` | 100,000 rows | 7.930 (6.870 to 10.025) | 3.505 (2.900 to 4.720) | 2.26 | 2.18 | 6% / 2% | ours | 2.75 and 2.65 |
| `filter-greaterThanOrEqualTo` | 100,000 rows | 6.920 (6.380 to 8.825) | 3.450 (2.830 to 4.660) | 2.00 | 2.27 | 13% / 0% | ours | 2.54 and 2.55 |
| `filter-lessThan` | 100,000 rows | 7.813 (6.630 to 9.075) | 3.445 (2.910 to 4.720) | 2.26 | 2.17 | 2% / 2% | ours | 2.46 and 2.40 |
| `filter-lessThanOrEqualTo` | 100,000 rows | 7.923 (6.205 to 8.675) | 3.405 (2.970 to 4.610) | 2.32 | 2.30 | 0% / 1% | ours | 2.46 and 2.60 |
| `filter-inDateRange` | 100,000 rows | 6.115 (5.050 to 6.935) | 4.345 (3.735 to 5.580) | 1.40 | 1.43 | 3% / 1% | ours | 1.50 and 1.40 |

## Page tasks

What the table has to do when a person opens, sorts or filters one that shows 50 rows at a time. Drawing them is not included. Only the rows on the page are read, and neither of the two lists. So we make row objects only for that page. TanStack makes all of them, but in every task except `page-open` it did so before the clock started.

- **`page-flip` starts from saved work.** The column was sorted before the clock starts. We keep the order and read it backwards. TanStack sorts again. It says nothing about a first sort.
- **`page-filter` and `page-filter-intl` start from saved work.** They type four letters into a table that was sorted before the clock starts. We keep that order, and copy the text of the names while the clock runs. TanStack sorts the rows that match again with each letter.
- **The `-intl` tasks** have accents in the names. There, JavaScript has to lower-case the text before the engine gets it.

| Scenario | Size | TanStack, ms | Ours, ms | TanStack ÷ ours | Again | Second pass differed, TanStack / ours | Faster |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `page-open` | 10,000 rows | 7.642 (7.335 to 7.930) | 1.385 (1.182 to 1.680) | 5.51 | 6.20 | 0% / 11% | ours |
| `page-open` | 100,000 rows | 77.855 (75.920 to 78.295) | 11.500 (10.600 to 11.715) | 6.76 | 7.06 | 1% / 3% | ours |
| `page-open` | 1,000,000 rows | 1137.625 (1117.635 to 1165.830) | 106.560 (105.685 to 108.275) | 10.67 | 10.90 | 1% / 1% | ours |
| `page-sort-number` | 10,000 rows | 4.152 (3.980 to 4.435) | 0.347 (0.328 to 0.384) | 11.97 | 12.42 | 2% / 2% | ours |
| `page-sort-number` | 100,000 rows | 44.777 (42.680 to 48.780) | 2.818 (2.630 to 2.980) | 15.89 | 15.65 | 1% / 0% | ours |
| `page-sort-number` | 1,000,000 rows | 565.145 (545.050 to 582.490) | 32.215 (28.015 to 38.665) | 17.54 | 17.97 | 1% / 1% | ours |
| `page-sort-text` | 10,000 rows | 6.457 (6.230 to 6.660) | 1.135 (1.030 to 1.263) | 5.68 | 5.78 | 1% / 3% | ours |
| `page-sort-text` | 100,000 rows | 70.235 (69.745 to 74.205) | 10.465 (9.435 to 10.890) | 6.71 | 6.98 | 2% / 2% | ours |
| `page-sort-text` | 1,000,000 rows | 1095.950 (1084.670 to 1099.845) | 106.850 (104.045 to 107.270) | 10.25 | 10.16 | 1% / 1% | ours |
| `page-flip` (saved work) | 10,000 rows | 5.380 (5.275 to 5.620) | 0.076 (0.070 to 0.080) | 70.60 | 72.37 | 0% / 2% | ours |
| `page-flip` (saved work) | 100,000 rows | 63.220 (62.850 to 63.710) | 0.275 (0.271 to 0.279) | 229.89 | 236.65 | 0% / 3% | ours |
| `page-flip` (saved work) | 1,000,000 rows | 918.445 (910.380 to 929.615) | 2.730 (2.700 to 2.765) | 336.42 | 344.62 | 1% / 2% | ours |
| `page-filter` (saved work) | 10,000 rows | 6.015 (5.915 to 6.655) | 0.907 (0.817 to 1.078) | 6.63 | 6.70 | 0% / 1% | ours |
| `page-filter` (saved work) | 100,000 rows | 67.550 (62.060 to 73.990) | 9.060 (8.775 to 9.865) | 7.45 | 7.20 | 2% / 6% | ours |
| `page-filter` (saved work) | 1,000,000 rows | 779.930 (733.805 to 840.550) | 85.520 (83.420 to 87.000) | 9.11 | 9.07 | 1% / 0% | ours |
| `page-sort-intl` | 10,000 rows | 6.320 (6.135 to 6.485) | 3.365 (3.020 to 3.650) | 1.87 | 1.89 | 1% / 1% | ours |
| `page-sort-intl` | 100,000 rows | 66.735 (66.205 to 68.030) | 26.182 (24.390 to 27.120) | 2.54 | 2.51 | 1% / 0% | ours |
| `page-sort-intl` | 1,000,000 rows | 1052.380 (1024.915 to 1055.760) | 283.960 (280.610 to 287.785) | 3.70 | 3.60 | 2% / 1% | ours |
| `page-filter-intl` (saved work) | 10,000 rows | 6.485 (5.965 to 6.650) | 3.103 (2.790 to 3.415) | 2.09 | 2.06 | 0% / 1% | ours |
| `page-filter-intl` (saved work) | 100,000 rows | 58.125 (57.145 to 61.565) | 23.703 (22.595 to 24.875) | 2.45 | 2.43 | 2% / 3% | ours |
| `page-filter-intl` (saved work) | 1,000,000 rows | 792.065 (754.420 to 805.655) | 254.735 (250.000 to 258.040) | 3.10 | 3.07 | 0% / 1% | ours |

## Page tasks with all rows read

The page tasks once more, as in an app that also shows how many rows match. After each change, both libraries also read `getFilteredRowModel().rows.length` while the clock runs. That makes us make the objects of all rows that match, and not only the 50 on the page. The last column has the ratios of the table above.

**Nothing reads that number before the clock starts.** So we make all these row objects on the clock, and TanStack made them before it in every task but `page-open`. An app that also showed the number before the change has them already, so this table is harder on us than such an app.

| Scenario | Size | TanStack, ms | Ours, ms | TanStack ÷ ours | Again | Second pass differed, TanStack / ours | Faster | Only the page read |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `page-open` | 10,000 rows | 7.835 (7.560 to 8.350) | 1.794 (1.692 to 1.938) | 4.36 | 4.23 | 5% / 8% | ours | 5.51 and 6.20 |
| `page-open` | 100,000 rows | 86.820 (83.900 to 94.805) | 15.795 (14.590 to 18.685) | 5.49 | 5.57 | 1% / 3% | ours | 6.76 and 7.06 |
| `page-open` | 1,000,000 rows | 1228.840 (1199.900 to 1302.490) | 194.480 (187.740 to 203.180) | 6.31 | 6.26 | 1% / 0% | ours | 10.67 and 10.90 |
| `page-sort-number` | 10,000 rows | 4.132 (3.855 to 4.705) | 0.582 (0.545 to 0.629) | 7.10 | 7.03 | 1% / 0% | ours | 11.97 and 12.42 |
| `page-sort-number` | 100,000 rows | 47.590 (46.170 to 49.455) | 5.835 (5.710 to 6.050) | 8.15 | 8.06 | 2% / 1% | ours | 15.89 and 15.65 |
| `page-sort-number` | 1,000,000 rows | 570.580 (553.440 to 595.100) | 99.090 (92.690 to 116.025) | 5.75 | 5.64 | 3% / 5% | ours | 17.54 and 17.97 |
| `page-sort-text` | 10,000 rows | 6.497 (6.165 to 6.845) | 1.246 (1.170 to 1.445) | 5.21 | 4.84 | 0% / 8% | ours | 5.68 and 5.78 |
| `page-sort-text` | 100,000 rows | 73.755 (72.675 to 74.775) | 14.100 (13.190 to 14.875) | 5.23 | 5.28 | 0% / 1% | ours | 6.71 and 6.98 |
| `page-sort-text` | 1,000,000 rows | 1118.665 (1099.335 to 1255.715) | 177.730 (167.560 to 197.765) | 6.29 | 6.82 | 13% / 4% | ours | 10.25 and 10.16 |
| `page-flip` (saved work) | 10,000 rows | 5.685 (5.430 to 5.855) | 0.307 (0.279 to 0.326) | 18.50 | 18.45 | 2% / 2% | ours | 70.60 and 72.37 |
| `page-flip` (saved work) | 100,000 rows | 70.350 (69.200 to 71.655) | 3.865 (3.790 to 3.955) | 18.20 | 17.98 | 1% / 0% | ours | 229.89 and 236.65 |
| `page-flip` (saved work) | 1,000,000 rows | 990.165 (957.850 to 1004.525) | 76.195 (73.570 to 80.980) | 12.99 | 13.98 | 4% / 3% | ours | 336.42 and 344.62 |
| `page-filter` (saved work) | 10,000 rows | 6.262 (6.095 to 6.500) | 1.160 (1.007 to 1.347) | 5.39 | 5.44 | 1% / 0% | ours | 6.63 and 6.70 |
| `page-filter` (saved work) | 100,000 rows | 65.490 (61.245 to 69.280) | 12.005 (11.830 to 13.305) | 5.45 | 5.59 | 4% / 2% | ours | 7.45 and 7.20 |
| `page-filter` (saved work) | 1,000,000 rows | 788.940 (770.850 to 842.750) | 135.930 (130.870 to 141.810) | 5.80 | 5.70 | 2% / 0% | ours | 9.11 and 9.07 |
| `page-sort-intl` | 10,000 rows | 6.412 (6.170 to 6.675) | 3.450 (3.195 to 3.700) | 1.85 | 1.77 | 0% / 5% | ours | 1.87 and 1.89 |
| `page-sort-intl` | 100,000 rows | 80.320 (75.255 to 85.305) | 32.020 (29.870 to 33.795) | 2.50 | 2.47 | 3% / 2% | ours | 2.54 and 2.51 |
| `page-sort-intl` | 1,000,000 rows | 1242.455 (1234.705 to 1270.795) | 387.280 (373.105 to 392.990) | 3.20 | 3.06 | 3% / 1% | ours | 3.70 and 3.60 |
| `page-filter-intl` (saved work) | 10,000 rows | 6.380 (6.210 to 6.630) | 3.328 (3.125 to 3.725) | 1.91 | 1.96 | 2% / 0% | ours | 2.09 and 2.06 |
| `page-filter-intl` (saved work) | 100,000 rows | 64.155 (59.985 to 68.930) | 28.755 (27.820 to 29.410) | 2.23 | 2.29 | 2% / 0% | ours | 2.45 and 2.43 |
| `page-filter-intl` (saved work) | 1,000,000 rows | 829.370 (818.115 to 836.290) | 317.470 (313.605 to 322.055) | 2.61 | 2.52 | 4% / 1% | ours | 3.10 and 3.07 |

## Without saved work

The scenarios that are labelled above, with our table told to give up all that its engine holds (`dispose()`) just before the clock starts. It then copies and sorts everything again, and it also has to start its engine again from the compiled code. TanStack has nothing to give up and does the same as before. Both keep the values that they have read from the records. The last column has the ratios with saved work.

No other scenario starts from saved work of ours. [A test](../../test/variants.test.ts) looks for anything left in the engine before the clock starts. It also finds `refresh-data`, but there each step sets new data, which takes all of it away.

| Scenario | Size | TanStack, ms | Ours, ms | TanStack ÷ ours | Again | Second pass differed, TanStack / ours | Faster | With saved work |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `search-as-you-type` | 100 rows | 0.219 (0.204 to 0.235) | 0.183 (0.169 to 0.198) | 1.19 | 1.17 | 2% / 3% | ours | 1.32 and 1.26 |
| `search-as-you-type` | 1,000 rows | 1.686 (1.597 to 1.800) | 0.466 (0.428 to 0.518) | 3.61 | 3.76 | 2% / 5% | ours | 4.46 and 4.52 |
| `search-as-you-type` | 10,000 rows | 12.618 (12.255 to 12.790) | 2.575 (2.450 to 2.915) | 4.89 | 4.88 | 0% / 0% | ours | 8.00 and 8.18 |
| `search-as-you-type` | 50,000 rows | 61.995 (60.475 to 65.350) | 11.915 (11.630 to 12.595) | 5.20 | 5.12 | 1% / 1% | ours | 8.86 and 8.73 |
| `search-as-you-type` | 100,000 rows | 131.690 (130.750 to 135.415) | 27.083 (26.815 to 27.395) | 4.86 | 5.00 | 4% / 1% | ours | 7.74 and 7.90 |
| `page-flip` | 10,000 rows | 5.630 (5.260 to 5.900) | 0.947 (0.900 to 1.018) | 5.94 | 5.82 | 2% / 0% | ours | 70.60 and 72.37 |
| `page-flip` | 100,000 rows | 65.770 (64.760 to 69.135) | 9.750 (9.475 to 10.060) | 6.74 | 6.50 | 2% / 2% | ours | 229.89 and 236.65 |
| `page-flip` | 1,000,000 rows | 959.545 (945.735 to 990.030) | 100.750 (100.215 to 103.355) | 9.52 | 9.58 | 1% / 1% | ours | 336.42 and 344.62 |
| `page-filter` | 10,000 rows | 6.042 (5.915 to 6.525) | 1.198 (1.050 to 1.360) | 5.04 | 5.16 | 2% / 0% | ours | 6.63 and 6.70 |
| `page-filter` | 100,000 rows | 79.950 (71.255 to 97.235) | 12.870 (11.430 to 13.240) | 6.21 | 5.80 | 13% / 7% | ours | 7.45 and 7.20 |
| `page-filter` | 1,000,000 rows | 803.395 (747.855 to 856.485) | 109.675 (105.760 to 114.205) | 7.32 | 7.51 | 1% / 1% | ours | 9.11 and 9.07 |
| `page-filter-intl` | 10,000 rows | 6.450 (6.135 to 6.995) | 3.213 (3.050 to 3.575) | 2.00 | 1.92 | 2% / 7% | ours | 2.09 and 2.06 |
| `page-filter-intl` | 100,000 rows | 61.620 (59.425 to 73.020) | 27.110 (25.085 to 27.270) | 2.27 | 2.27 | 0% / 0% | ours | 2.45 and 2.43 |
| `page-filter-intl` | 1,000,000 rows | 812.690 (795.260 to 836.750) | 278.705 (276.140 to 289.290) | 2.91 | 2.87 | 1% / 0% | ours | 3.10 and 3.07 |

## The first table of a page

Our table compiles and starts its engine the first time a page sorts or searches. That is part of the first `page-open` a visitor sees, but **the tables above do not show it**, because the harness warms up first. So it was measured on its own, in 25 new pages per contender, size and pass, one run each, without a warm-up. The table is opened, sorted by name, and its first page is read.

| Rows | TanStack, ms | Ours, ms | The engine's start alone, ms | TanStack ÷ ours | Again | Second pass differed, TanStack / ours | Faster |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 100 | 2.155 (2.020 to 2.445) | 3.465 (3.265 to 3.735) | 1.375 (1.315 to 1.540) | 0.62 | not measured |  | **TanStack** |
| 1,000 | 3.325 (3.130 to 3.630) | 3.710 (3.465 to 4.090) | 1.360 (1.230 to 1.450) | 0.89 | not measured |  | **TanStack** |
| 10,000 | 8.925 (8.565 to 9.660) | 5.270 (4.960 to 5.945) | 1.360 (1.305 to 1.565) | 1.69 | not measured |  | ours |
| 100,000 | 97.130 (94.045 to 99.310) | 20.600 (20.005 to 22.040) | 1.375 (1.300 to 1.605) | 4.71 | not measured |  | ours |

- **The engine's start** is part of our time at every size, so it weighs most in small tables. By the 10% rule, we were slower at 2 of these 4 sizes: we took 1.61 times as long as TanStack at 100 rows and 1.12 times at 1,000 rows.
- The start was timed in pages of its own, so it is not an exact part of the time next to it. Downloading and parsing the script is in none of these numbers.

## The harness and compiled code

The harness forces a garbage collection before each sample. If no table is alive at that moment, V8 may throw away compiled code that was made for tables, and then the sample runs partly in slower code. V8's own trace (`--trace-deopt`) showed this for both libraries in `core-flat`, and showed none of it with one table kept alive.

An app has a table on screen, so it should not see this. TanStack's harness was not changed for it, and **all results above include it**. In each cell: as measured → with one used table kept alive (how many times as long the first took). Medians of 3 pages each, in ms.

| Scenario | Size | TanStack | Ours | Spike | TanStack ÷ ours |
| --- | --- | --- | --- | --- | --- |
| `page-open` | 100,000 | 81.025 → 80.350 (1.01) | 11.615 → 11.535 (1.01) | 10.885 → 11.145 (0.98) | 6.97 → 6.96 |
| `page-sort-number` | 100,000 | 45.993 → 46.250 (0.99) | 2.890 → 2.905 (0.99) | 3.840 → 4.420 (0.87) | 15.91 → 15.92 |
| `page-sort-text` | 100,000 | 73.115 → 71.285 (1.03) | 11.007 → 10.815 (1.02) | 11.025 → 10.745 (1.03) | 6.64 → 6.59 |
| `page-flip` | 100,000 | 65.385 → 64.355 (1.02) | 0.280 → 0.276 (1.01) | 0.430 → 0.427 (1.01) | 233.51 → 232.80 |
| `page-filter` | 100,000 | 70.595 → 70.945 (1.00) | 9.705 → 9.570 (1.01) | 10.155 → 9.885 (1.03) | 7.27 → 7.41 |
| `page-open` | 1,000 | 1.429 → 1.435 (1.00) | 0.261 → 0.256 (1.02) |  | 5.47 → 5.60 |
| `core-flat` | 1,000 | 0.099 → 0.080 (1.24) | 0.019 → 0.011 (1.71) |  | 5.10 → 7.07 |
| `filter-equals` | 1,000 | 0.079 → 0.071 (1.11) | 0.031 → 0.022 (1.44) |  | 2.56 → 3.30 |
| `filter-custom` | 1,000 | 0.140 → 0.113 (1.24) | 0.129 → 0.086 (1.50) |  | 1.08 → 1.31 |
| `sort-custom` | 1,000 | 0.536 → 0.517 (1.04) | 0.478 → 0.360 (1.33) |  | 1.11 → 1.43 |
| `many-tables` | 100 | 7.080 → 6.153 (1.15) | 4.315 → 2.995 (1.44) |  | 1.64 → 2.05 |
| `read-values` | 200,000 | 23.225 → 30.317 (0.77) | 14.095 → 15.480 (0.91) |  | 1.64 → 1.95 |
| `filter-global` | 200,000 | 43.337 → 44.340 (0.98) | 41.532 → 37.582 (1.11) |  | 1.04 → 1.17 |
| `sort-custom` | 100,000 | 79.070 → 80.845 (0.98) | 47.375 → 48.550 (0.98) |  | 1.66 → 1.66 |
| `filter-custom` | 100,000 | 10.152 → 11.610 (0.87) | 9.050 → 8.360 (1.08) |  | 1.12 → 1.38 |
| `filter-includesString` | 100,000 | 8.150 → 7.275 (1.12) | 7.085 → 6.338 (1.12) |  | 1.15 → 1.14 |
| `filter-includesStringSensitive` | 100,000 | 6.450 → 6.370 (1.01) | 7.240 → 6.330 (1.14) |  | 0.89 → 1.00 |

Not measured yet: `filter-arrIncludes` at 100,000, `filter-arrIncludesSome` at 100,000.

## The speed gate

Step 1 may take at most 1.20 times as long as the spike, our earlier prototype in `spike/`, on its 5 page tasks at 100,000 rows. The numbers are our time divided by the spike's, each the median of 5 pages. There is one row for each `gate-*.json` in this folder.

| Run | Started (UTC) | Machine | Our table | Load | `page-open` | `page-sort-number` | `page-sort-text` | `page-flip` | `page-filter` |  |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 2026-12-29 18:10 | Apple M3 Max, 36 GB, Darwin 27.2.0, Chromium 161.0.8219.4 | `699ff80` | 3.74 to 5.25 | 1.145 | 0.674 | 1.083 | 0.674 | 1.079 | passed |
| 2 | 2026-12-29 18:23 | Apple M3 Max, 36 GB, Darwin 27.2.0, Chromium 161.0.8219.4 | `699ff80` | 2.76 to 4.35 | **1.242** | 0.705 | 1.192 | 0.645 | 1.138 | **failed**, too slow in `page-open` |
| 3 | 2026-12-29 18:31 | Apple M3 Max, 36 GB, Darwin 27.2.0, Chromium 161.0.8219.4 | `96f6fdd` | 2.17 to 3.25 | 1.092 | 0.701 | 1.055 | 0.628 | 1.010 | passed |
| 4 | 2026-12-29 18:36 | Apple M3 Max, 36 GB, Darwin 27.2.0, Chromium 161.0.8219.4 | `96f6fdd` | 2.10 to 2.94 | 1.064 | 0.741 | 1.054 | 0.638 | 0.997 | passed |
| 5 | 2026-12-29 18:48 | Apple M3 Max, 36 GB, Darwin 27.2.0, Chromium 161.0.8219.4 | `96f6fdd` | 2.64 to 3.07 | 1.104 | 0.714 | 1.033 | 0.639 | 0.961 | passed |
| 6 | 2026-12-29 19:41 | Apple M3 Max, 36 GB, Darwin 27.2.0, Chromium 161.0.8219.4 | `96f6fdd with changes` | 1.29 to 2.86 | 1.066 | 0.704 | 0.994 | 0.637 | 0.974 | passed |
| 7 | 2026-12-29 19:43 | Apple M3 Max, 36 GB, Darwin 27.2.0, Chromium 161.0.8219.4 | `96f6fdd with changes` | 2.51 to 3.32 | 1.061 | 0.671 | 1.017 | 0.653 | 0.976 | passed |
| 8 | 2026-12-29 19:47 | Apple M3 Max, 36 GB, Darwin 27.2.0, Chromium 161.0.8219.4 | `e0719e2` | 3.08 to 4.47 | 1.050 | 0.670 | 0.996 | 0.643 | 0.974 | passed |
| 9 | 2026-12-29 19:59 | Apple M3 Max, 36 GB, Darwin 27.2.0, Chromium 161.0.8219.4 | `e0719e2` | 4.09 to 5.69 | 1.043 | 0.678 | 0.957 | 0.657 | 0.985 | passed |
| 10 | 2026-12-29 20:36 | Apple M3 Max, 36 GB, Darwin 27.2.0, Chromium 161.0.8219.4 | `1285b96` | 1.55 to 2.22 | 1.028 | 0.652 | 1.033 | 0.653 | 0.952 | passed |

- **Runs that failed:** run 2 with `699ff80`.
- **After `699ff80`**, copying text into the engine was made faster (`96f6fdd`). The limit and the spike stayed as they were.
- **`96f6fdd with changes`** is the code of `e0719e2` just before it was committed. That commit reads single values faster. Before it, `sort-custom`, `filter-custom` and `read-values` were slower than TanStack at their largest size.

## Download size

Minified and compressed with Brotli, dependencies included, both measured the same way ([`size.ts`](../../src/size.ts)). An app downloads nearly all of ours, whatever it uses, but of TanStack only what it imports.

|  | Bytes |
| --- | --- |
| Ours, `1285b96` | 37,021 |
| TanStack: core table only | 6,627 |
| TanStack: sort, filter and paginate | 13,301 |
| TanStack: everything | 28,767 |

- **Compare ours with "sort, filter and paginate".** That part comes closest to what step 1 covers. Ours is **2.79 times as large**.
- **That part of TanStack does more** than sort, filter and paginate. Its core has headers, header groups and footer groups, nested rows (`getSubRows`), `getRowsInDisplayOrder`, the option `mergeOptions`, and state in atoms that can be watched one by one. Ours has none of these. Ours has the search over all columns, which that part leaves out.
- **"Everything" has far more in it:** besides headers and the rest of the core, it has grouping, aggregation, facets, expanding, row selection, cell selection and spanning, row pinning, and column visibility, order, pinning, sizing and resizing. Ours has none of these yet, and it will grow as they are added.

## Not measured

- Firefox, Safari, and any other machine.
- Memory.
- Programs outside a browser, such as a server in Node. There our table gives up the engine's memory at the end of each task. If a program keeps a table and reads it in many tasks, each one that needs the engine copies the columns and sorts again. TanStack sorts once and keeps the result, so there it can be faster than ours.
- Drawing the page. These times end when the table has returned its rows or values.
- The page tasks with both lists read.
- TanStack's other 29 scenarios, which need headers, grouping, totals, facets, nested rows, selection or column features. Those are planned for steps 2 and 3.
