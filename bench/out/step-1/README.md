# Results of step 1

Our table against TanStack Table 9.3.8, measured on 2026-12-29. Every run gave the same output in both.

| | Faster | Within noise | Slower |
|---|---|---|---|
| TanStack's 42 scenarios that step 1 covers, each at its largest size | 35 | 6 | **1** |
| The same at all of TanStack's sizes, 186 rows | 171 | 14 | **1** |
| 7 page tasks at 10,000, 100,000 and 1,000,000 rows, 21 rows | 21 | 0 | 0 |
| The first table of a fresh page, at 4 sizes ([below](#the-first-table-of-a-page)) | 2 | 0 | **2** |

**Where TanStack is faster:**

- **`filter-arrIncludesSome` at 100,000 rows.** We take 1.11 and 1.14 times as long. `filter-arrIncludes` and `filter-includesStringSensitive` are also slower at that size, but by too little to count.
- **The first table of a page**, if it is small. At 100 rows ours takes 3.47 ms and TanStack's 2.16 ms. At 1,000 rows it is 3.71 ms and 3.33 ms.

**"Faster" and "slower" mean by more than 10% in both of two passes. Anything else is "within noise".** This rule was chosen after a first look at the results. The rule before it compared the gap with how much the two passes differed, and it hid a clear loss (`sort-custom` at 100,000 rows then) because both libraries had drifted in the same direction. The first table of a page was measured in one pass.

## How it was measured

| | |
|---|---|
| Machine | Apple M3 Max with 14 cores, 36 GB, macOS (Darwin 27.2.0), on mains power |
| Browser | Chromium 161.0.8219.4, headless (Playwright 1.66.1) |
| TanStack | `@tanstack/table-core` 9.3.8 from npm |
| Our table | commit `e0719e2` |
| Load average | 2.42 to 6.14. Other apps were open, so the machine was not fully idle. Each row in the raw data has its own load |

- **TanStack's harness.** The scenarios, the TanStack driver, warm-up, sampling and output hashing are TanStack's own and unchanged. [Our driver](../../src/drivers/hemotable.ts) is one call. The page tasks are ours ([`pages.ts`](../../src/scenarios/pages.ts)).
- **Same conditions.** Both run in the same browser, on the same data, each case in a new page. They take turns going first.
- **Times** are the median of 5 to 40 samples in milliseconds, with the smallest and largest sample behind it. Every sample uses a new table.
- **Two passes.** Each case ran twice. The tables show the times of the first pass and the ratios of both. Ratios are rounded down.
- **Repeat runs of TanStack** differed by 2% in the middle. The largest differences were 49% (`sort-multi` at 1,000 rows) and 41% (`core-flat` at 50,000 and `growing-log` at 1,000). In the page tasks the largest was 2%.

Run it again, from `bench/`:

```sh
npm ci && npx playwright install chromium
node --test 'test/*.test.ts'
node src/run-hemotable.ts page-open,page-sort-number,page-sort-text,page-flip,page-filter,page-sort-intl,page-filter-intl 10000,100000,1000000 out/step-1/pages.json
node src/run-hemotable.ts step1 own out/step-1/scenarios.json
node src/cold-start.ts out/step-1/cold-start.json
node src/kept-table.ts out/step-1/kept-table.json
node src/gate.ts out/step-1/gate-10.json
node src/summary.ts out/step-1/pages.json out/step-1/scenarios.json    # prints the two large tables below
```

## Page tasks

What a person waits for in a table that shows 50 rows at a time. Only those 50 rows are read.

- **`page-flip` uses saved work.** The column was sorted before the clock started, and we keep its order. TanStack sorts again. It says nothing about a first sort.
- **`page-filter`** types four letters into a table that was sorted before the clock started.
- **The `-intl` tasks** are `page-sort-text` and `page-filter` with accents in the names. We gain less there, because JavaScript has to lower-case such text before the engine gets it.

| Scenario | Size | TanStack, ms | Ours, ms | TanStack ÷ ours | Again | Second pass differed, TanStack / ours | Faster |
|---|---|---|---|---|---|---|---|
| `page-open` | 10,000 rows | 7.642 (7.335 to 7.930) | 1.385 (1.182 to 1.680) | 5.51 | 6.20 | 0% / 11% | ours |
| `page-open` | 100,000 rows | 77.855 (75.920 to 78.295) | 11.500 (10.600 to 11.715) | 6.76 | 7.06 | 1% / 3% | ours |
| `page-open` | 1,000,000 rows | 1137.625 (1117.635 to 1165.830) | 106.560 (105.685 to 108.275) | 10.67 | 10.90 | 1% / 1% | ours |
| `page-sort-number` | 10,000 rows | 4.152 (3.980 to 4.435) | 0.347 (0.328 to 0.384) | 11.97 | 12.42 | 2% / 2% | ours |
| `page-sort-number` | 100,000 rows | 44.777 (42.680 to 48.780) | 2.818 (2.630 to 2.980) | 15.89 | 15.65 | 1% / 0% | ours |
| `page-sort-number` | 1,000,000 rows | 565.145 (545.050 to 582.490) | 32.215 (28.015 to 38.665) | 17.54 | 17.97 | 1% / 1% | ours |
| `page-sort-text` | 10,000 rows | 6.457 (6.230 to 6.660) | 1.135 (1.030 to 1.263) | 5.68 | 5.78 | 1% / 3% | ours |
| `page-sort-text` | 100,000 rows | 70.235 (69.745 to 74.205) | 10.465 (9.435 to 10.890) | 6.71 | 6.98 | 2% / 2% | ours |
| `page-sort-text` | 1,000,000 rows | 1095.950 (1084.670 to 1099.845) | 106.850 (104.045 to 107.270) | 10.25 | 10.16 | 1% / 1% | ours |
| `page-flip` | 10,000 rows | 5.380 (5.275 to 5.620) | 0.076 (0.070 to 0.080) | 70.60 | 72.37 | 0% / 2% | ours |
| `page-flip` | 100,000 rows | 63.220 (62.850 to 63.710) | 0.275 (0.271 to 0.279) | 229.89 | 236.65 | 0% / 3% | ours |
| `page-flip` | 1,000,000 rows | 918.445 (910.380 to 929.615) | 2.730 (2.700 to 2.765) | 336.42 | 344.62 | 1% / 2% | ours |
| `page-filter` | 10,000 rows | 6.015 (5.915 to 6.655) | 0.907 (0.817 to 1.078) | 6.63 | 6.70 | 0% / 1% | ours |
| `page-filter` | 100,000 rows | 67.550 (62.060 to 73.990) | 9.060 (8.775 to 9.865) | 7.45 | 7.20 | 2% / 6% | ours |
| `page-filter` | 1,000,000 rows | 779.930 (733.805 to 840.550) | 85.520 (83.420 to 87.000) | 9.11 | 9.07 | 1% / 0% | ours |
| `page-sort-intl` | 10,000 rows | 6.320 (6.135 to 6.485) | 3.365 (3.020 to 3.650) | 1.87 | 1.89 | 1% / 1% | ours |
| `page-sort-intl` | 100,000 rows | 66.735 (66.205 to 68.030) | 26.182 (24.390 to 27.120) | 2.54 | 2.51 | 1% / 0% | ours |
| `page-sort-intl` | 1,000,000 rows | 1052.380 (1024.915 to 1055.760) | 283.960 (280.610 to 287.785) | 3.70 | 3.60 | 2% / 1% | ours |
| `page-filter-intl` | 10,000 rows | 6.485 (5.965 to 6.650) | 3.103 (2.790 to 3.415) | 2.09 | 2.06 | 0% / 1% | ours |
| `page-filter-intl` | 100,000 rows | 58.125 (57.145 to 61.565) | 23.703 (22.595 to 24.875) | 2.45 | 2.43 | 2% / 3% | ours |
| `page-filter-intl` | 1,000,000 rows | 792.065 (754.420 to 805.655) | 254.735 (250.000 to 258.040) | 3.10 | 3.07 | 0% / 1% | ours |

## TanStack's scenarios

- **`growing-log`** is the largest win because new data costs us nothing until it is read, and the scenario reads one page.
- **`server-side-list`** registers row selection in TanStack, as the scenario asks. Our table does not have that yet. Nothing in the scenario reads it.
- **`many-tables` and `open-and-close`** count tables, not rows.

| Scenario | Size | TanStack, ms | Ours, ms | TanStack ÷ ours | Again | Second pass differed, TanStack / ours | Faster |
|---|---|---|---|---|---|---|---|
| `search-as-you-type` | 100 rows | 0.233 (0.211 to 0.253) | 0.176 (0.160 to 0.188) | 1.32 | 1.26 | 2% / 3% | ours |
| `search-as-you-type` | 1,000 rows | 1.670 (1.598 to 1.735) | 0.374 (0.340 to 0.411) | 4.46 | 4.52 | 1% / 2% | ours |
| `search-as-you-type` | 10,000 rows | 12.455 (12.235 to 12.690) | 1.555 (1.442 to 1.853) | 8.00 | 8.18 | 0% / 2% | ours |
| `search-as-you-type` | 50,000 rows | 62.785 (59.230 to 65.515) | 7.080 (6.850 to 7.800) | 8.86 | 8.73 | 2% / 1% | ours |
| `search-as-you-type` | 100,000 rows | 129.830 (127.190 to 131.685) | 16.763 (16.360 to 17.005) | 7.74 | 7.90 | 0% / 2% | ours |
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

## The first table of a page

Our table compiles and starts its engine the first time a page sorts or searches. That is part of the first `page-open` a visitor sees, but **the tables above do not show it**: the harness warms up for at least 150 ms first. So it was measured on its own, in 25 new pages per contender and size, one run each, without a warm-up. The table is opened, sorted by name, and 50 rows are read.

| Rows | TanStack, ms | Ours, ms | Of which the engine's start, ms | TanStack ÷ ours |
|---|---|---|---|---|
| 100 | 2.155 (2.020 to 2.445) | 3.465 (3.265 to 3.735) | 1.375 (1.315 to 1.540) | **0.62** |
| 1,000 | 3.325 (3.130 to 3.630) | 3.710 (3.465 to 4.090) | 1.360 (1.230 to 1.450) | **0.89** |
| 10,000 | 8.925 (8.565 to 9.660) | 5.270 (4.960 to 5.945) | 1.360 (1.305 to 1.565) | 1.69 |
| 100,000 | 97.130 (94.045 to 99.310) | 20.600 (20.005 to 22.040) | 1.375 (1.300 to 1.605) | 4.71 |

- **At 100 rows we lose**, by 1.3 ms. That is the engine's start.
- **At 1,000 rows we lose** by 0.4 ms. In an earlier run, on commit `96f6fdd`, the ratio was 0.94, so it is close.
- The engine's start was timed in pages of its own, so it is not an exact part of the time next to it. Downloading and parsing the script is in none of these numbers.

## The harness costs small cases compiled code

The harness forces a garbage collection before each sample. If no table is alive at that moment, V8 throws away compiled code that was made for tables, and the sample runs partly in slower code. V8's own trace (`--trace-deopt`) showed this for both libraries in `core-flat` at 1,000 rows, and showed none of it with one table kept alive.

An app has a table on screen, so it should not see this. TanStack's harness was not changed for it, and **all results above include it**. It costs us more than TanStack in the small cases. In each cell: as measured → with one used table kept alive (how many times as long the first took). Medians of three pages each, in ms.

| Scenario | Size | TanStack | Ours | Spike |
|---|---|---|---|---|
| `page-open` | 100,000 | 81.025 → 80.350 (1.01) | 11.615 → 11.535 (1.01) | 10.885 → 11.145 (0.98) |
| `page-sort-number` | 100,000 | 45.993 → 46.250 (0.99) | 2.890 → 2.905 (0.99) | 3.840 → 4.420 (0.87) |
| `page-sort-text` | 100,000 | 73.115 → 71.285 (1.03) | 11.007 → 10.815 (1.02) | 11.025 → 10.745 (1.03) |
| `page-flip` | 100,000 | 65.385 → 64.355 (1.02) | 0.280 → 0.276 (1.01) | 0.430 → 0.427 (1.01) |
| `page-filter` | 100,000 | 70.595 → 70.945 (1.00) | 9.705 → 9.570 (1.01) | 10.155 → 9.885 (1.03) |
| `page-open` | 1,000 | 1.429 → 1.435 (1.00) | 0.261 → 0.256 (1.02) | |
| `core-flat` | 1,000 | 0.099 → 0.080 (1.24) | 0.019 → 0.011 (1.71) | |
| `filter-equals` | 1,000 | 0.079 → 0.071 (1.11) | 0.031 → 0.022 (1.44) | |
| `filter-custom` | 1,000 | 0.140 → 0.113 (1.24) | 0.129 → 0.086 (1.50) | |
| `sort-custom` | 1,000 | 0.536 → 0.517 (1.04) | 0.478 → 0.360 (1.33) | |
| `many-tables` | 100 | 7.080 → 6.153 (1.15) | 4.315 → 2.995 (1.44) | |
| `read-values` | 200,000 | 23.225 → 30.317 (0.77) | 14.095 → 15.480 (0.91) | |
| `filter-global` | 200,000 | 43.337 → 44.340 (0.98) | 41.532 → 37.582 (1.11) | |
| `sort-custom` | 100,000 | 79.070 → 80.845 (0.98) | 47.375 → 48.550 (0.98) | |
| `filter-custom` | 100,000 | 10.152 → 11.610 (0.87) | 9.050 → 8.360 (1.08) | |
| `filter-includesString` | 100,000 | 8.150 → 7.275 (1.12) | 7.085 → 6.338 (1.12) | |
| `filter-includesStringSensitive` | 100,000 | 6.450 → 6.370 (1.01) | 7.240 → 6.330 (1.14) | |

So small tables are probably faster in an app than the tables above say, and ours gain more. At 1,000 rows `sort-custom` and `filter-custom` are within noise as measured. With a table kept alive we take 0.70 and 0.77 of TanStack's time.

## The speed gate

Step 1 may be at most 20% slower than the spike on its five page tasks at 100,000 rows. The numbers are our time divided by the spike's, each the median of five pages. These are all the runs there were.

| Run | Started (UTC) | Our table | Load | `page-open` | `page-sort-number` | `page-sort-text` | `page-flip` | `page-filter` | |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 18:10 | `699ff80` | 3.74 to 5.25 | 1.145 | 0.674 | 1.083 | 0.674 | 1.079 | passed |
| 2 | 18:23 | `699ff80` | 2.76 to 4.35 | **1.242** | 0.705 | 1.192 | 0.645 | 1.138 | **failed** |
| 3 | 18:31 | `96f6fdd` | 2.17 to 3.25 | 1.092 | 0.701 | 1.055 | 0.628 | 1.010 | passed |
| 4 | 18:36 | `96f6fdd` | 2.10 to 2.94 | 1.064 | 0.741 | 1.054 | 0.638 | 0.997 | passed |
| 5 | 18:48 | `96f6fdd` | 2.64 to 3.07 | 1.104 | 0.714 | 1.033 | 0.639 | 0.961 | passed |
| 6 | 19:41 | `e0719e2`, not committed yet | 1.29 to 2.86 | 1.066 | 0.704 | 0.994 | 0.637 | 0.974 | passed |
| 7 | 19:43 | `e0719e2`, not committed yet | 2.51 to 3.32 | 1.061 | 0.671 | 1.017 | 0.653 | 0.976 | passed |
| 8 | 19:47 | `e0719e2` | 3.08 to 4.47 | 1.050 | 0.670 | 0.996 | 0.643 | 0.974 | passed |
| 9 | 19:59 | `e0719e2` | 4.09 to 5.69 | 1.043 | 0.678 | 0.957 | 0.657 | 0.985 | passed |

Run 2 failed, so copying text into the engine was made faster (commit `96f6fdd`). The limit and the spike were not touched.

After run 5, reading single values was made faster (commit `e0719e2`), because `sort-custom`, `filter-custom` and `read-values` were slower than TanStack. All results in the other sections are from that commit.

## Not measured

- Firefox, Safari, and any other machine. The machine's other apps were not closed.
- Memory.
- Download size, side by side. Ours is 37,474 bytes minified and compressed with Brotli, with everything in it. The design document gives 13.4 KB for TanStack's sorting, filtering and paging, so a simple table downloads more with ours.
- Drawing the page. These times end when the values have been read.
- TanStack's other 29 scenarios, which need grouping, totals, facets, nested rows, selection or column features. They come with steps 2 and 3.
