# Results of step 1

Our table against TanStack Table 9.3.8, measured on 2026-12-29. Every run gave the same output in both.

| | Faster | Within noise | Slower |
|---|---|---|---|
| TanStack's 42 scenarios that step 1 covers, each at its largest size | 34 | 5 | **3** |
| The same at all of TanStack's sizes, 186 rows | 163 | 13 | **10** |
| 7 page tasks at 10,000, 100,000 and 1,000,000 rows, 21 rows | 21 | 0 | 0 |
| The first table of a fresh page, at 4 sizes ([below](#the-first-table-of-a-page)) | 2 | 1 | **1** |

**Where TanStack is faster:**

- **Custom sort functions** (`sort-custom`), at every size. We take 1.2 to 1.7 times as long.
- **Custom filter functions** (`filter-custom`), at every size. We take 1.2 to 1.65 times as long.
- **Reading single values from every row** (`read-values`), from 100,000 rows. We take 1.1 to 1.5 times as long.
- **The first table of a page**, if it is small. At 100 rows ours takes 3.45 ms and TanStack's 2.11 ms.

"Faster" and "slower" mean by more than 10% in both of two passes. Anything else is "within noise".

## How it was measured

| | |
|---|---|
| Machine | Apple M3 Max with 14 cores, 36 GB, macOS (Darwin 27.2.0), on mains power |
| Browser | Chromium 161.0.8219.4, headless (Playwright 1.66.1) |
| TanStack | `@tanstack/table-core` 9.3.8 from npm |
| Our table | commit `96f6fdd` |
| Load average | 1.95 to 4.1. Other apps were open, so the machine was not fully idle. Each row in the raw data has its own load |

- **TanStack's harness.** The scenarios, the TanStack driver, warm-up, sampling and output hashing are TanStack's own and unchanged. [Our driver](../../src/drivers/hemotable.ts) is one call. The page tasks are ours ([`pages.ts`](../../src/scenarios/pages.ts)).
- **Same conditions.** Both run in the same browser, on the same data, each case in a new page. They take turns going first.
- **Times** are the median of 5 to 40 samples in milliseconds, with the smallest and largest sample behind it. Every sample uses a new table.
- **Two passes.** Each case ran twice. The tables show the times of the first pass and the ratios of both. Ratios are rounded down.
- **Repeat runs of TanStack** differed by 2% in the middle. The largest differences were 103% (`sort-alphanumeric` at 1,000 rows), 62% (`sort-alphanumericCaseSensitive` at 1,000) and 34% (`filter-equalsString` at 50,000). In the page tasks the largest was 5%.

Run it again, from `bench/`:

```sh
npm ci && npx playwright install chromium
node --test 'test/*.test.ts'
node src/run-hemotable.ts page-open,page-sort-number,page-sort-text,page-flip,page-filter,page-sort-intl,page-filter-intl 10000,100000,1000000 out/step-1/pages.json
node src/run-hemotable.ts step1 own out/step-1/scenarios.json
node src/cold-start.ts out/step-1/cold-start.json
node src/kept-table.ts out/step-1/kept-table.json
node src/gate.ts out/step-1/gate-6.json
node src/summary.ts out/step-1/pages.json out/step-1/scenarios.json    # prints the two large tables below
```

## Page tasks

What a person waits for in a table that shows 50 rows at a time. Only those 50 rows are read.

- **`page-flip` uses saved work.** The column was sorted before the clock started, and we keep its order. TanStack sorts again. It says nothing about a first sort.
- **`page-filter`** types four letters into a table that was sorted before the clock started.
- **The `-intl` tasks** are `page-sort-text` and `page-filter` with accents in the names. We gain less there, because JavaScript has to lower-case such text before the engine gets it.

| Scenario | Size | TanStack, ms | Ours, ms | TanStack ÷ ours | Again | Second pass differed, TanStack / ours | Faster |
|---|---|---|---|---|---|---|---|
| `page-open` | 10,000 rows | 7.730 (7.495 to 8.260) | 1.424 (1.330 to 1.515) | 5.42 | 6.31 | 0% / 14% | ours |
| `page-open` | 100,000 rows | 76.720 (74.460 to 76.805) | 10.845 (9.995 to 11.295) | 7.07 | 7.03 | 0% / 1% | ours |
| `page-open` | 1,000,000 rows | 1125.550 (1087.510 to 1152.365) | 103.425 (102.740 to 106.785) | 10.88 | 10.68 | 2% / 0% | ours |
| `page-sort-number` | 10,000 rows | 4.283 (4.090 to 4.405) | 0.335 (0.273 to 0.441) | 12.78 | 12.18 | 3% / 2% | ours |
| `page-sort-number` | 100,000 rows | 43.597 (42.060 to 45.635) | 2.755 (2.570 to 2.910) | 15.82 | 15.87 | 0% / 0% | ours |
| `page-sort-number` | 1,000,000 rows | 546.315 (535.270 to 566.270) | 32.290 (27.890 to 41.585) | 16.91 | 17.17 | 1% / 0% | ours |
| `page-sort-text` | 10,000 rows | 6.407 (6.160 to 6.640) | 1.159 (1.045 to 1.248) | 5.52 | 5.57 | 0% / 1% | ours |
| `page-sort-text` | 100,000 rows | 69.495 (68.125 to 70.105) | 9.920 (9.240 to 10.560) | 7.00 | 6.84 | 1% / 3% | ours |
| `page-sort-text` | 1,000,000 rows | 1030.885 (1016.075 to 1035.615) | 104.940 (102.330 to 106.140) | 9.82 | 9.90 | 0% / 0% | ours |
| `page-flip` | 10,000 rows | 5.335 (5.235 to 5.530) | 0.074 (0.072 to 0.082) | 71.68 | 71.03 | 0% / 1% | ours |
| `page-flip` | 100,000 rows | 62.340 (61.530 to 63.800) | 0.270 (0.262 to 0.276) | 230.88 | 236.62 | 0% / 2% | ours |
| `page-flip` | 1,000,000 rows | 882.140 (879.410 to 893.155) | 2.665 (2.630 to 2.735) | 331.00 | 323.46 | 0% / 2% | ours |
| `page-filter` | 10,000 rows | 6.295 (5.900 to 6.785) | 0.948 (0.895 to 1.155) | 6.63 | 6.51 | 1% / 3% | ours |
| `page-filter` | 100,000 rows | 63.455 (60.250 to 67.965) | 9.305 (8.290 to 9.565) | 6.81 | 7.06 | 3% / 0% | ours |
| `page-filter` | 1,000,000 rows | 742.495 (729.960 to 839.160) | 86.145 (83.385 to 86.730) | 8.61 | 8.76 | 1% / 1% | ours |
| `page-sort-intl` | 10,000 rows | 6.257 (6.060 to 6.775) | 3.355 (3.105 to 3.795) | 1.86 | 2.03 | 1% / 7% | ours |
| `page-sort-intl` | 100,000 rows | 66.605 (65.980 to 73.590) | 26.233 (25.200 to 27.090) | 2.53 | 2.53 | 0% / 0% | ours |
| `page-sort-intl` | 1,000,000 rows | 1000.905 (990.575 to 1029.800) | 284.990 (280.025 to 289.725) | 3.51 | 3.52 | 1% / 0% | ours |
| `page-filter-intl` | 10,000 rows | 6.105 (5.980 to 6.640) | 2.955 (2.775 to 3.395) | 2.06 | 1.97 | 5% / 10% | ours |
| `page-filter-intl` | 100,000 rows | 56.110 (55.860 to 60.445) | 24.160 (22.255 to 24.480) | 2.32 | 2.34 | 2% / 1% | ours |
| `page-filter-intl` | 1,000,000 rows | 780.795 (754.010 to 801.665) | 263.825 (251.270 to 279.340) | 2.95 | 3.14 | 4% / 2% | ours |

## TanStack's scenarios

- **`growing-log`** is the largest win because new data costs us nothing until it is read, and the scenario reads one page.
- **`server-side-list`** registers row selection in TanStack, as the scenario asks. Our table does not have that yet. Nothing in the scenario reads it.
- **`many-tables` and `open-and-close`** count tables, not rows.

| Scenario | Size | TanStack, ms | Ours, ms | TanStack ÷ ours | Again | Second pass differed, TanStack / ours | Faster |
|---|---|---|---|---|---|---|---|
| `search-as-you-type` | 100 rows | 0.206 (0.200 to 0.240) | 0.155 (0.143 to 0.202) | 1.33 | 1.48 | 7% / 4% | ours |
| `search-as-you-type` | 1,000 rows | 1.655 (1.588 to 1.767) | 0.353 (0.293 to 0.387) | 4.68 | 5.01 | 3% / 4% | ours |
| `search-as-you-type` | 10,000 rows | 12.240 (12.070 to 12.365) | 1.561 (1.430 to 1.665) | 7.83 | 7.96 | 2% / 0% | ours |
| `search-as-you-type` | 50,000 rows | 59.365 (59.010 to 61.975) | 7.020 (6.745 to 7.450) | 8.45 | 8.75 | 3% / 1% | ours |
| `search-as-you-type` | 100,000 rows | 128.395 (126.210 to 130.650) | 16.412 (15.640 to 18.005) | 7.82 | 8.50 | 5% / 3% | ours |
| `server-side-list` | 10 rows per page | 0.599 (0.557 to 0.631) | 0.353 (0.314 to 0.378) | 1.70 | 1.41 | 10% / 8% | ours |
| `server-side-list` | 50 rows per page | 1.722 (1.623 to 1.797) | 1.009 (0.958 to 1.133) | 1.70 | 1.72 | 2% / 1% | ours |
| `server-side-list` | 100 rows per page | 3.023 (2.515 to 3.355) | 1.800 (1.567 to 2.037) | 1.67 | 1.75 | 5% / 0% | ours |
| `server-side-list` | 250 rows per page | 7.332 (7.000 to 7.865) | 3.945 (3.795 to 4.140) | 1.85 | 1.83 | 0% / 1% | ours |
| `server-side-list` | 500 rows per page | 10.202 (9.800 to 11.020) | 6.177 (6.070 to 6.320) | 1.65 | 1.64 | 0% / 1% | ours |
| `refresh-data` | 100 rows | 0.453 (0.398 to 0.513) | 0.183 (0.172 to 0.221) | 2.46 | 2.10 | 6% / 10% | ours |
| `refresh-data` | 1,000 rows | 1.620 (1.573 to 1.832) | 0.502 (0.457 to 0.520) | 3.22 | 3.14 | 2% / 1% | ours |
| `refresh-data` | 10,000 rows | 11.345 (11.065 to 12.175) | 2.488 (2.160 to 2.800) | 4.56 | 5.04 | 0% / 10% | ours |
| `refresh-data` | 50,000 rows | 56.130 (44.040 to 56.870) | 10.205 (9.975 to 10.520) | 5.50 | 5.43 | 0% / 1% | ours |
| `refresh-data` | 100,000 rows | 123.185 (99.315 to 124.255) | 20.973 (20.560 to 21.575) | 5.87 | 5.75 | 1% / 1% | ours |
| `growing-log` | 100 rows at start | 1.449 (1.332 to 1.547) | 0.374 (0.300 to 0.411) | 3.87 | 3.78 | 0% / 2% | ours |
| `growing-log` | 1,000 rows at start | 2.127 (2.000 to 2.590) | 0.366 (0.330 to 0.471) | 5.81 | 4.58 | 13% / 11% | ours |
| `growing-log` | 10,000 rows at start | 9.370 (8.900 to 9.615) | 0.347 (0.323 to 0.395) | 26.96 | 23.61 | 1% / 13% | ours |
| `growing-log` | 50,000 rows at start | 45.290 (44.975 to 46.465) | 0.389 (0.383 to 0.411) | 116.42 | 117.94 | 0% / 1% | ours |
| `growing-log` | 100,000 rows at start | 62.325 (61.495 to 67.885) | 0.427 (0.416 to 0.470) | 145.96 | 147.50 | 1% / 0% | ours |
| `many-tables` | 1 tables | 0.141 (0.117 to 0.170) | 0.078 (0.074 to 0.098) | 1.81 | 1.66 | 9% / 0% | ours |
| `many-tables` | 10 tables | 1.226 (0.987 to 1.372) | 0.644 (0.520 to 0.697) | 1.90 | 1.89 | 0% / 1% | ours |
| `many-tables` | 50 tables | 4.370 (4.150 to 5.145) | 2.752 (2.490 to 3.010) | 1.58 | 1.68 | 2% / 4% | ours |
| `many-tables` | 100 tables | 6.890 (6.765 to 7.005) | 4.085 (3.765 to 4.265) | 1.68 | 1.66 | 1% / 3% | ours |
| `many-tables` | 250 tables | 15.470 (15.280 to 16.505) | 8.425 (8.045 to 9.455) | 1.83 | 1.83 | 1% / 1% | ours |
| `open-and-close` | 1 times opened | 1.417 (1.325 to 1.532) | 0.272 (0.215 to 0.312) | 5.21 | 4.93 | 1% / 6% | ours |
| `open-and-close` | 10 times opened | 7.005 (6.775 to 7.500) | 1.980 (1.852 to 2.172) | 3.53 | 3.59 | 0% / 2% | ours |
| `open-and-close` | 50 times opened | 27.245 (27.045 to 27.615) | 7.435 (7.350 to 7.835) | 3.66 | 3.64 | 0% / 1% | ours |
| `open-and-close` | 100 times opened | 54.450 (53.970 to 55.060) | 14.190 (13.905 to 15.105) | 3.83 | 3.91 | 1% / 1% | ours |
| `open-and-close` | 250 times opened | 135.130 (132.985 to 135.895) | 34.305 (33.210 to 35.190) | 3.93 | 4.12 | 1% / 4% | ours |
| `core-flat` | 100 rows | 0.015 (0.013 to 0.016) | 0.004 (0.004 to 0.006) | 3.43 | 3.46 | 2% / 1% | ours |
| `core-flat` | 1,000 rows | 0.105 (0.101 to 0.110) | 0.021 (0.020 to 0.022) | 5.13 | 4.49 | 11% / 1% | ours |
| `core-flat` | 10,000 rows | 0.917 (0.885 to 1.023) | 0.200 (0.191 to 0.247) | 4.58 | 4.61 | 0% / 1% | ours |
| `core-flat` | 50,000 rows | 3.605 (2.915 to 3.760) | 1.115 (1.080 to 1.210) | 3.23 | 2.58 | 16% / 5% | ours |
| `core-flat` | 100,000 rows | 6.025 (5.700 to 7.360) | 2.985 (2.255 to 3.170) | 2.01 | 2.34 | 4% / 11% | ours |
| `core-flat` | 200,000 rows | 9.710 (8.240 to 10.575) | 3.930 (3.800 to 5.010) | 2.47 | 2.15 | 2% / 12% | ours |
| `read-values` | 100 rows | 0.025 (0.021 to 0.026) | 0.024 (0.023 to 0.025) | 1.04 | 1.03 | 1% / 0% | **within noise** |
| `read-values` | 1,000 rows | 0.184 (0.165 to 0.212) | 0.187 (0.180 to 0.194) | 0.98 | 0.96 | 1% / 2% | **within noise** |
| `read-values` | 10,000 rows | 1.772 (1.602 to 2.043) | 1.632 (1.500 to 1.830) | 1.08 | 1.07 | 2% / 1% | **within noise** |
| `read-values` | 50,000 rows | 8.072 (6.755 to 9.170) | 8.785 (8.060 to 9.175) | 0.91 | 0.90 | 1% / 1% | **within noise** |
| `read-values` | 100,000 rows | 12.858 (11.715 to 13.515) | 16.998 (16.280 to 17.920) | 0.75 | 0.88 | 20% / 2% | **TanStack** |
| `read-values` | 200,000 rows | 23.605 (22.095 to 23.890) | 33.895 (33.130 to 35.135) | 0.69 | 0.68 | 3% / 1% | **TanStack** |
| `filter-columns` | 100 rows | 0.034 (0.028 to 0.038) | 0.027 (0.025 to 0.029) | 1.25 | 1.16 | 6% / 1% | ours |
| `filter-columns` | 1,000 rows | 0.207 (0.195 to 0.226) | 0.103 (0.094 to 0.125) | 2.00 | 1.93 | 1% / 4% | ours |
| `filter-columns` | 10,000 rows | 1.945 (1.852 to 2.058) | 0.928 (0.850 to 1.030) | 2.09 | 2.10 | 1% / 0% | ours |
| `filter-columns` | 50,000 rows | 7.430 (6.090 to 7.870) | 5.053 (4.350 to 5.905) | 1.47 | 1.44 | 1% / 1% | ours |
| `filter-columns` | 100,000 rows | 13.490 (12.485 to 14.655) | 10.460 (9.330 to 11.610) | 1.28 | 1.36 | 5% / 1% | ours |
| `filter-columns` | 200,000 rows | 23.740 (22.325 to 25.755) | 20.580 (19.030 to 22.045) | 1.15 | 1.14 | 1% / 0% | ours |
| `filter-global` | 100 rows | 0.060 (0.051 to 0.065) | 0.049 (0.046 to 0.059) | 1.23 | 1.05 | 1% / 18% | **within noise** |
| `filter-global` | 1,000 rows | 0.343 (0.279 to 0.380) | 0.210 (0.197 to 0.257) | 1.63 | 1.73 | 5% / 1% | ours |
| `filter-global` | 10,000 rows | 3.193 (2.850 to 3.860) | 1.580 (1.370 to 1.733) | 2.02 | 2.10 | 1% / 3% | ours |
| `filter-global` | 50,000 rows | 13.895 (12.505 to 14.885) | 8.165 (7.465 to 8.580) | 1.70 | 1.64 | 5% / 1% | ours |
| `filter-global` | 100,000 rows | 23.840 (21.795 to 25.500) | 18.105 (17.445 to 19.660) | 1.31 | 1.35 | 2% / 1% | ours |
| `filter-global` | 200,000 rows | 43.525 (41.995 to 44.590) | 41.910 (38.310 to 43.825) | 1.03 | 1.09 | 0% / 5% | **within noise** |
| `sort-multi` | 100 rows | 0.071 (0.060 to 0.088) | 0.052 (0.048 to 0.057) | 1.35 | 1.35 | 3% / 3% | ours |
| `sort-multi` | 1,000 rows | 1.245 (1.172 to 1.315) | 0.226 (0.203 to 0.274) | 5.50 | 5.77 | 0% / 5% | ours |
| `sort-multi` | 10,000 rows | 9.965 (9.140 to 10.540) | 1.530 (1.415 to 1.758) | 6.51 | 6.26 | 5% / 2% | ours |
| `sort-multi` | 50,000 rows | 50.740 (50.020 to 52.495) | 6.950 (6.445 to 7.530) | 7.30 | 7.22 | 1% / 2% | ours |
| `sort-multi` | 100,000 rows | 113.695 (110.275 to 116.115) | 15.530 (14.280 to 15.875) | 7.32 | 7.24 | 1% / 1% | ours |
| `sort-multi` | 200,000 rows | 248.375 (240.465 to 251.680) | 32.085 (31.505 to 35.900) | 7.74 | 7.78 | 1% / 1% | ours |
| `paginate` | 100 rows | 0.187 (0.179 to 0.210) | 0.150 (0.124 to 0.177) | 1.24 | 1.15 | 0% / 7% | ours |
| `paginate` | 1,000 rows | 0.188 (0.176 to 0.211) | 0.154 (0.138 to 0.165) | 1.22 | 1.20 | 2% / 0% | ours |
| `paginate` | 10,000 rows | 0.220 (0.209 to 0.232) | 0.138 (0.132 to 0.144) | 1.59 | 1.54 | 3% / 1% | ours |
| `paginate` | 50,000 rows | 0.215 (0.205 to 0.222) | 0.162 (0.148 to 0.173) | 1.32 | 1.35 | 1% / 1% | ours |
| `paginate` | 100,000 rows | 0.251 (0.221 to 0.261) | 0.169 (0.164 to 0.180) | 1.48 | 1.40 | 6% / 0% | ours |
| `paginate` | 200,000 rows | 0.243 (0.239 to 0.277) | 0.173 (0.170 to 0.187) | 1.40 | 1.28 | 1% / 11% | ours |
| `sort-alphanumeric` | 1,000 rows | 0.619 (0.600 to 0.638) | 0.100 (0.094 to 0.115) | 6.16 | 12.40 | 103% / 1% | ours |
| `sort-alphanumeric` | 10,000 rows | 6.793 (6.690 to 6.960) | 0.758 (0.687 to 0.877) | 8.95 | 8.44 | 1% / 5% | ours |
| `sort-alphanumeric` | 50,000 rows | 35.895 (34.870 to 37.655) | 3.985 (3.610 to 4.620) | 9.00 | 9.08 | 1% / 1% | ours |
| `sort-alphanumeric` | 100,000 rows | 76.245 (76.055 to 78.700) | 8.668 (8.165 to 9.340) | 8.79 | 8.97 | 1% / 1% | ours |
| `sort-alphanumericCaseSensitive` | 1,000 rows | 0.656 (0.638 to 0.683) | 0.098 (0.086 to 0.113) | 6.66 | 10.61 | 62% / 2% | ours |
| `sort-alphanumericCaseSensitive` | 10,000 rows | 6.790 (6.610 to 7.280) | 0.722 (0.693 to 0.775) | 9.40 | 9.39 | 0% / 0% | ours |
| `sort-alphanumericCaseSensitive` | 50,000 rows | 36.395 (35.830 to 39.380) | 4.035 (3.570 to 4.305) | 9.01 | 9.03 | 0% / 0% | ours |
| `sort-alphanumericCaseSensitive` | 100,000 rows | 81.785 (81.110 to 85.620) | 8.565 (8.280 to 8.875) | 9.54 | 9.30 | 1% / 2% | ours |
| `sort-text` | 1,000 rows | 0.480 (0.458 to 0.496) | 0.139 (0.113 to 0.155) | 3.45 | 3.28 | 0% / 5% | ours |
| `sort-text` | 10,000 rows | 5.835 (5.700 to 6.050) | 1.198 (1.103 to 1.410) | 4.87 | 4.65 | 1% / 4% | ours |
| `sort-text` | 50,000 rows | 30.770 (30.090 to 31.430) | 5.975 (5.525 to 6.230) | 5.14 | 5.04 | 2% / 0% | ours |
| `sort-text` | 100,000 rows | 65.485 (64.400 to 71.895) | 12.220 (11.530 to 12.760) | 5.35 | 5.45 | 2% / 0% | ours |
| `sort-textCaseSensitive` | 1,000 rows | 0.497 (0.480 to 0.555) | 0.132 (0.114 to 0.165) | 3.76 | 3.83 | 2% / 1% | ours |
| `sort-textCaseSensitive` | 10,000 rows | 6.015 (5.660 to 6.195) | 1.134 (1.045 to 1.267) | 5.30 | 5.26 | 1% / 2% | ours |
| `sort-textCaseSensitive` | 50,000 rows | 32.775 (32.195 to 34.005) | 6.000 (5.575 to 6.230) | 5.46 | 5.53 | 1% / 0% | ours |
| `sort-textCaseSensitive` | 100,000 rows | 76.025 (75.060 to 76.895) | 12.350 (11.400 to 13.005) | 6.15 | 6.22 | 3% / 1% | ours |
| `sort-datetime` | 1,000 rows | 0.372 (0.353 to 0.402) | 0.059 (0.055 to 0.080) | 6.29 | 6.32 | 1% / 0% | ours |
| `sort-datetime` | 10,000 rows | 4.355 (4.125 to 4.480) | 0.459 (0.411 to 0.505) | 9.47 | 10.68 | 2% / 13% | ours |
| `sort-datetime` | 50,000 rows | 21.240 (20.785 to 21.830) | 2.830 (2.280 to 3.365) | 7.50 | 7.70 | 0% / 3% | ours |
| `sort-datetime` | 100,000 rows | 44.615 (43.980 to 45.135) | 5.045 (4.520 to 5.645) | 8.84 | 9.31 | 1% / 4% | ours |
| `sort-basic` | 1,000 rows | 0.345 (0.333 to 0.360) | 0.065 (0.056 to 0.072) | 5.32 | 5.06 | 2% / 3% | ours |
| `sort-basic` | 10,000 rows | 3.988 (3.775 to 4.380) | 0.411 (0.375 to 0.456) | 9.70 | 9.73 | 1% / 1% | ours |
| `sort-basic` | 50,000 rows | 19.055 (18.315 to 20.135) | 2.320 (2.175 to 2.445) | 8.21 | 8.08 | 0% / 2% | ours |
| `sort-basic` | 100,000 rows | 38.620 (37.840 to 40.180) | 4.930 (4.675 to 5.395) | 7.83 | 7.70 | 1% / 3% | ours |
| `sort-custom` | 1,000 rows | 0.511 (0.446 to 0.574) | 0.865 (0.848 to 0.965) | 0.59 | 0.59 | 1% / 1% | **TanStack** |
| `sort-custom` | 10,000 rows | 6.695 (6.525 to 6.930) | 7.985 (7.705 to 8.255) | 0.83 | 0.81 | 1% / 2% | **TanStack** |
| `sort-custom` | 50,000 rows | 33.650 (33.270 to 36.820) | 45.913 (44.930 to 47.285) | 0.73 | 0.74 | 2% / 0% | **TanStack** |
| `sort-custom` | 100,000 rows | 73.240 (71.525 to 75.550) | 98.305 (96.455 to 101.075) | 0.74 | 0.75 | 1% / 1% | **TanStack** |
| `filter-includesString` | 1,000 rows | 0.110 (0.104 to 0.117) | 0.063 (0.060 to 0.074) | 1.73 | 1.79 | 2% / 1% | ours |
| `filter-includesString` | 10,000 rows | 1.172 (1.078 to 1.257) | 0.523 (0.469 to 0.664) | 2.24 | 2.26 | 1% / 2% | ours |
| `filter-includesString` | 50,000 rows | 4.148 (3.090 to 4.705) | 2.950 (2.675 to 3.505) | 1.40 | 1.32 | 4% / 2% | ours |
| `filter-includesString` | 100,000 rows | 7.890 (6.300 to 8.435) | 6.655 (5.655 to 7.285) | 1.18 | 1.17 | 1% / 1% | ours |
| `filter-includesStringSensitive` | 1,000 rows | 0.105 (0.096 to 0.114) | 0.063 (0.056 to 0.077) | 1.66 | 1.56 | 5% / 1% | ours |
| `filter-includesStringSensitive` | 10,000 rows | 1.096 (1.010 to 1.163) | 0.549 (0.465 to 0.660) | 1.99 | 2.15 | 3% / 4% | ours |
| `filter-includesStringSensitive` | 50,000 rows | 3.688 (2.755 to 4.180) | 2.885 (2.665 to 3.340) | 1.27 | 1.34 | 8% / 3% | ours |
| `filter-includesStringSensitive` | 100,000 rows | 6.525 (5.170 to 6.985) | 6.632 (5.625 to 7.105) | 0.98 | 0.94 | 4% / 0% | **within noise** |
| `filter-equalsString` | 1,000 rows | 0.093 (0.087 to 0.102) | 0.044 (0.039 to 0.050) | 2.11 | 2.16 | 1% / 3% | ours |
| `filter-equalsString` | 10,000 rows | 0.872 (0.805 to 0.950) | 0.310 (0.275 to 0.341) | 2.81 | 2.82 | 0% / 1% | ours |
| `filter-equalsString` | 50,000 rows | 2.445 (2.265 to 3.575) | 1.438 (1.395 to 1.547) | 1.70 | 2.20 | 34% / 3% | ours |
| `filter-equalsString` | 100,000 rows | 6.040 (4.760 to 7.010) | 3.055 (2.920 to 5.170) | 1.97 | 1.45 | 1% / 35% | ours |
| `filter-equals` | 1,000 rows | 0.081 (0.076 to 0.089) | 0.029 (0.026 to 0.033) | 2.78 | 2.70 | 4% / 7% | ours |
| `filter-equals` | 10,000 rows | 0.815 (0.783 to 0.847) | 0.168 (0.150 to 0.193) | 4.84 | 5.08 | 1% / 6% | ours |
| `filter-equals` | 50,000 rows | 3.010 (1.965 to 3.295) | 0.823 (0.778 to 0.898) | 3.65 | 3.12 | 15% / 1% | ours |
| `filter-equals` | 100,000 rows | 5.490 (4.075 to 6.595) | 2.985 (1.930 to 4.095) | 1.83 | 1.49 | 1% / 24% | ours |
| `filter-weakEquals` | 1,000 rows | 0.082 (0.075 to 0.092) | 0.029 (0.025 to 0.034) | 2.81 | 2.58 | 2% / 7% | ours |
| `filter-weakEquals` | 10,000 rows | 0.788 (0.707 to 0.810) | 0.168 (0.146 to 0.182) | 4.70 | 4.37 | 1% / 9% | ours |
| `filter-weakEquals` | 50,000 rows | 2.925 (1.970 to 3.270) | 0.837 (0.808 to 0.975) | 3.49 | 3.57 | 2% / 1% | ours |
| `filter-weakEquals` | 100,000 rows | 5.170 (3.955 to 5.905) | 2.887 (1.940 to 4.120) | 1.79 | 1.82 | 2% / 0% | ours |
| `filter-inNumberRange` | 1,000 rows | 0.100 (0.092 to 0.110) | 0.031 (0.024 to 0.035) | 3.21 | 3.28 | 1% / 2% | ours |
| `filter-inNumberRange` | 10,000 rows | 0.945 (0.892 to 1.007) | 0.164 (0.148 to 0.193) | 5.77 | 6.08 | 0% / 5% | ours |
| `filter-inNumberRange` | 50,000 rows | 3.580 (2.575 to 4.280) | 1.365 (1.258 to 1.522) | 2.62 | 2.39 | 11% / 3% | ours |
| `filter-inNumberRange` | 100,000 rows | 7.222 (5.545 to 7.560) | 2.865 (2.405 to 4.360) | 2.52 | 2.31 | 8% / 0% | ours |
| `filter-arrIncludes` | 1,000 rows | 0.097 (0.091 to 0.105) | 0.062 (0.056 to 0.080) | 1.57 | 1.57 | 2% / 2% | ours |
| `filter-arrIncludes` | 10,000 rows | 0.912 (0.842 to 0.958) | 0.463 (0.398 to 0.488) | 1.96 | 2.03 | 3% / 1% | ours |
| `filter-arrIncludes` | 50,000 rows | 2.750 (2.430 to 3.980) | 2.975 (2.455 to 4.045) | 0.92 | 1.03 | 22% / 9% | **within noise** |
| `filter-arrIncludes` | 100,000 rows | 5.955 (4.660 to 7.030) | 5.912 (4.935 to 6.855) | 1.00 | 0.92 | 5% / 4% | **within noise** |
| `filter-arrIncludesAll` | 1,000 rows | 0.095 (0.088 to 0.105) | 0.060 (0.053 to 0.071) | 1.58 | 1.40 | 1% / 14% | ours |
| `filter-arrIncludesAll` | 10,000 rows | 1.147 (1.067 to 1.203) | 0.439 (0.399 to 0.504) | 2.61 | 2.65 | 1% / 1% | ours |
| `filter-arrIncludesAll` | 50,000 rows | 4.090 (3.215 to 4.735) | 2.930 (2.360 to 3.900) | 1.39 | 1.10 | 4% / 22% | ours |
| `filter-arrIncludesAll` | 100,000 rows | 7.330 (6.050 to 7.880) | 5.800 (4.765 to 6.720) | 1.26 | 1.12 | 8% / 3% | ours |
| `filter-arrIncludesSome` | 1,000 rows | 0.109 (0.100 to 0.119) | 0.069 (0.057 to 0.077) | 1.57 | 1.61 | 2% / 5% | ours |
| `filter-arrIncludesSome` | 10,000 rows | 1.145 (1.043 to 1.230) | 0.524 (0.495 to 0.611) | 2.18 | 2.28 | 0% / 4% | ours |
| `filter-arrIncludesSome` | 50,000 rows | 3.683 (2.660 to 4.240) | 3.653 (2.810 to 4.330) | 1.00 | 1.12 | 0% / 10% | **within noise** |
| `filter-arrIncludesSome` | 100,000 rows | 6.905 (5.245 to 7.120) | 6.438 (5.720 to 7.590) | 1.07 | 0.96 | 8% / 2% | **within noise** |
| `filter-custom` | 1,000 rows | 0.140 (0.131 to 0.148) | 0.221 (0.190 to 0.279) | 0.63 | 0.60 | 10% / 14% | **TanStack** |
| `filter-custom` | 10,000 rows | 1.418 (1.322 to 1.530) | 2.272 (1.735 to 3.045) | 0.62 | 0.62 | 0% / 0% | **TanStack** |
| `filter-custom` | 50,000 rows | 5.645 (3.895 to 6.070) | 7.748 (6.570 to 8.705) | 0.72 | 0.72 | 3% / 3% | **TanStack** |
| `filter-custom` | 100,000 rows | 10.235 (8.595 to 10.955) | 12.335 (11.120 to 13.765) | 0.82 | 0.81 | 1% / 1% | **TanStack** |
| `filter-equalsStringSensitive` | 1,000 rows | 0.088 (0.079 to 0.097) | 0.033 (0.028 to 0.038) | 2.63 | 2.57 | 2% / 0% | ours |
| `filter-equalsStringSensitive` | 10,000 rows | 0.833 (0.778 to 0.878) | 0.204 (0.177 to 0.226) | 4.08 | 4.12 | 2% / 1% | ours |
| `filter-equalsStringSensitive` | 50,000 rows | 3.075 (2.060 to 3.320) | 1.023 (0.968 to 1.210) | 3.00 | 2.62 | 13% / 0% | ours |
| `filter-equalsStringSensitive` | 100,000 rows | 5.620 (4.375 to 6.435) | 3.210 (2.140 to 4.500) | 1.75 | 1.69 | 2% / 1% | ours |
| `filter-startsWith` | 1,000 rows | 0.094 (0.084 to 0.099) | 0.064 (0.055 to 0.085) | 1.47 | 1.48 | 0% / 1% | ours |
| `filter-startsWith` | 10,000 rows | 0.917 (0.827 to 0.980) | 0.461 (0.411 to 0.493) | 1.99 | 2.02 | 3% / 1% | ours |
| `filter-startsWith` | 50,000 rows | 3.310 (2.345 to 3.830) | 3.335 (2.395 to 3.955) | 0.99 | 0.99 | 2% / 2% | **within noise** |
| `filter-startsWith` | 100,000 rows | 7.200 (5.850 to 8.175) | 6.858 (4.920 to 8.570) | 1.04 | 1.14 | 4% / 5% | **within noise** |
| `filter-endsWith` | 1,000 rows | 0.093 (0.086 to 0.100) | 0.051 (0.045 to 0.058) | 1.85 | 2.16 | 1% / 13% | ours |
| `filter-endsWith` | 10,000 rows | 0.897 (0.797 to 0.953) | 0.315 (0.275 to 0.331) | 2.84 | 2.85 | 1% / 1% | ours |
| `filter-endsWith` | 50,000 rows | 3.685 (2.560 to 3.865) | 2.465 (2.120 to 2.940) | 1.49 | 1.54 | 0% / 3% | ours |
| `filter-endsWith` | 100,000 rows | 5.625 (4.575 to 6.430) | 3.940 (3.580 to 6.290) | 1.42 | 1.23 | 12% / 2% | ours |
| `filter-empty` | 1,000 rows | 0.085 (0.077 to 0.092) | 0.055 (0.051 to 0.068) | 1.54 | 1.45 | 0% / 6% | ours |
| `filter-empty` | 10,000 rows | 0.869 (0.800 to 0.907) | 0.353 (0.313 to 0.384) | 2.46 | 2.42 | 1% / 1% | ours |
| `filter-empty` | 50,000 rows | 3.795 (2.575 to 4.745) | 1.652 (1.517 to 2.400) | 2.29 | 2.26 | 3% / 5% | ours |
| `filter-empty` | 100,000 rows | 6.475 (5.105 to 7.055) | 5.315 (4.045 to 7.080) | 1.21 | 1.23 | 2% / 1% | ours |
| `filter-notEmpty` | 1,000 rows | 0.099 (0.093 to 0.110) | 0.059 (0.050 to 0.067) | 1.66 | 1.66 | 1% / 1% | ours |
| `filter-notEmpty` | 10,000 rows | 0.983 (0.937 to 1.057) | 0.363 (0.331 to 0.400) | 2.70 | 3.16 | 19% / 2% | ours |
| `filter-notEmpty` | 50,000 rows | 4.040 (2.615 to 4.555) | 2.650 (1.850 to 3.660) | 1.52 | 1.41 | 0% / 8% | ours |
| `filter-notEmpty` | 100,000 rows | 6.635 (5.190 to 7.135) | 5.100 (3.710 to 7.190) | 1.30 | 1.63 | 3% / 18% | ours |
| `filter-arrHas` | 1,000 rows | 0.097 (0.088 to 0.104) | 0.035 (0.032 to 0.040) | 2.75 | 2.61 | 6% / 1% | ours |
| `filter-arrHas` | 10,000 rows | 0.902 (0.793 to 0.935) | 0.234 (0.214 to 0.254) | 3.85 | 3.80 | 1% / 0% | ours |
| `filter-arrHas` | 50,000 rows | 3.058 (2.440 to 3.705) | 1.134 (1.108 to 1.227) | 2.69 | 2.28 | 14% / 1% | ours |
| `filter-arrHas` | 100,000 rows | 6.190 (4.610 to 7.105) | 3.282 (2.350 to 4.415) | 1.88 | 1.72 | 7% / 2% | ours |
| `filter-between` | 1,000 rows | 0.107 (0.097 to 0.119) | 0.032 (0.028 to 0.038) | 3.38 | 3.37 | 1% / 2% | ours |
| `filter-between` | 10,000 rows | 1.207 (1.075 to 1.360) | 0.163 (0.148 to 0.179) | 7.42 | 7.61 | 1% / 2% | ours |
| `filter-between` | 50,000 rows | 3.813 (2.670 to 4.475) | 1.106 (0.985 to 1.245) | 3.44 | 3.26 | 6% / 1% | ours |
| `filter-between` | 100,000 rows | 7.355 (5.795 to 7.790) | 2.925 (2.380 to 3.925) | 2.51 | 2.53 | 0% / 1% | ours |
| `filter-betweenInclusive` | 1,000 rows | 0.109 (0.099 to 0.118) | 0.033 (0.029 to 0.037) | 3.32 | 3.33 | 2% / 2% | ours |
| `filter-betweenInclusive` | 10,000 rows | 1.200 (1.112 to 1.463) | 0.161 (0.142 to 0.183) | 7.44 | 7.31 | 1% / 1% | ours |
| `filter-betweenInclusive` | 50,000 rows | 3.787 (2.690 to 4.455) | 1.340 (1.218 to 1.445) | 2.82 | 2.65 | 5% / 1% | ours |
| `filter-betweenInclusive` | 100,000 rows | 7.740 (6.180 to 8.440) | 2.970 (2.525 to 3.955) | 2.60 | 2.51 | 3% / 1% | ours |
| `filter-greaterThan` | 1,000 rows | 0.095 (0.093 to 0.101) | 0.030 (0.025 to 0.040) | 3.16 | 3.17 | 1% / 0% | ours |
| `filter-greaterThan` | 10,000 rows | 0.972 (0.932 to 1.063) | 0.157 (0.144 to 0.181) | 6.19 | 7.46 | 17% / 3% | ours |
| `filter-greaterThan` | 50,000 rows | 3.410 (2.640 to 4.440) | 1.131 (1.055 to 1.172) | 3.01 | 2.92 | 1% / 2% | ours |
| `filter-greaterThan` | 100,000 rows | 6.965 (5.695 to 7.825) | 2.910 (2.425 to 3.960) | 2.39 | 2.05 | 13% / 1% | ours |
| `filter-greaterThanOrEqualTo` | 1,000 rows | 0.100 (0.094 to 0.117) | 0.031 (0.028 to 0.037) | 3.22 | 3.29 | 2% / 0% | ours |
| `filter-greaterThanOrEqualTo` | 10,000 rows | 1.180 (1.110 to 1.348) | 0.155 (0.137 to 0.173) | 7.59 | 7.44 | 4% / 2% | ours |
| `filter-greaterThanOrEqualTo` | 50,000 rows | 3.712 (2.590 to 4.470) | 1.104 (1.002 to 1.155) | 3.36 | 2.99 | 9% / 2% | ours |
| `filter-greaterThanOrEqualTo` | 100,000 rows | 7.037 (5.545 to 7.770) | 2.987 (2.460 to 3.970) | 2.35 | 2.23 | 7% / 1% | ours |
| `filter-lessThan` | 1,000 rows | 0.105 (0.095 to 0.117) | 0.033 (0.027 to 0.038) | 3.21 | 3.27 | 2% / 4% | ours |
| `filter-lessThan` | 10,000 rows | 1.172 (1.120 to 1.325) | 0.164 (0.148 to 0.192) | 7.15 | 7.00 | 2% / 0% | ours |
| `filter-lessThan` | 50,000 rows | 3.695 (2.590 to 4.265) | 1.112 (1.045 to 1.190) | 3.32 | 3.10 | 4% / 2% | ours |
| `filter-lessThan` | 100,000 rows | 7.362 (5.710 to 7.720) | 2.978 (2.455 to 3.970) | 2.47 | 2.52 | 1% / 1% | ours |
| `filter-lessThanOrEqualTo` | 1,000 rows | 0.103 (0.095 to 0.119) | 0.031 (0.028 to 0.036) | 3.29 | 3.23 | 1% / 1% | ours |
| `filter-lessThanOrEqualTo` | 10,000 rows | 1.175 (1.105 to 1.280) | 0.166 (0.152 to 0.189) | 7.07 | 6.74 | 0% / 5% | ours |
| `filter-lessThanOrEqualTo` | 50,000 rows | 3.395 (2.605 to 4.220) | 1.104 (0.987 to 1.177) | 3.07 | 3.38 | 10% / 0% | ours |
| `filter-lessThanOrEqualTo` | 100,000 rows | 7.565 (5.675 to 7.810) | 2.920 (2.450 to 3.980) | 2.59 | 2.11 | 19% / 1% | ours |
| `filter-inDateRange` | 1,000 rows | 0.093 (0.084 to 0.106) | 0.053 (0.044 to 0.064) | 1.74 | 1.70 | 3% / 5% | ours |
| `filter-inDateRange` | 10,000 rows | 0.932 (0.875 to 0.998) | 0.294 (0.258 to 0.330) | 3.16 | 3.12 | 1% / 1% | ours |
| `filter-inDateRange` | 50,000 rows | 3.235 (2.610 to 3.990) | 2.435 (1.895 to 2.815) | 1.32 | 1.21 | 12% / 5% | ours |
| `filter-inDateRange` | 100,000 rows | 5.820 (4.745 to 6.760) | 3.897 (3.240 to 5.030) | 1.49 | 1.49 | 2% / 3% | ours |

## The first table of a page

Our table compiles and starts its engine the first time a page sorts or searches. That is part of the first `page-open` a visitor sees, but **the tables above do not show it**: the harness warms up for at least 150 ms first. So it was measured on its own, in 25 new pages per contender and size, one run each, without a warm-up. The table is opened, sorted by name, and 50 rows are read.

| Rows | TanStack, ms | Ours, ms | Of which the engine's start, ms | TanStack ÷ ours |
|---|---|---|---|---|
| 100 | 2.110 (2.005 to 2.225) | 3.445 (3.265 to 3.835) | 1.330 (1.255 to 1.695) | **0.61** |
| 1,000 | 3.530 (3.095 to 4.010) | 3.735 (3.435 to 4.680) | 1.365 (1.250 to 1.600) | **0.94** |
| 10,000 | 8.820 (8.480 to 10.010) | 5.150 (5.020 to 6.035) | 1.380 (1.315 to 1.595) | 1.71 |
| 100,000 | 96.100 (93.315 to 100.130) | 20.220 (19.745 to 21.295) | 1.355 (1.285 to 1.470) | 4.75 |

- **At 100 rows we lose**, by 1.3 ms. That is the engine's start.
- **At 1,000 rows** the two are within noise.
- The engine's start was timed in pages of its own, so it is not an exact part of the time next to it. Downloading and parsing the script is in none of these numbers.

## The harness costs small cases compiled code

The harness forces a garbage collection before each sample. If no table is alive at that moment, V8 throws away compiled code that was made for tables, and the sample runs partly in slower code. V8's own trace (`--trace-deopt`) showed this for both libraries in `core-flat` at 1,000 rows, and showed none of it with one table kept alive.

An app has a table on screen, so it should not see this. TanStack's harness was not changed for it, and **all results above include it**. It costs us more than TanStack in the small cases. In each cell: as measured → with one used table kept alive (how many times as long the first took). Medians of three pages each, in ms.

| Scenario | Size | TanStack | Ours | Spike |
|---|---|---|---|---|
| `page-open` | 100,000 | 77.080 → 73.680 (1.05) | 10.908 → 10.947 (1.00) | 10.075 → 9.880 (1.02) |
| `page-sort-number` | 100,000 | 44.487 → 44.155 (1.01) | 2.698 → 2.705 (1.00) | 3.875 → 4.060 (0.95) |
| `page-sort-text` | 100,000 | 69.250 → 67.995 (1.02) | 10.370 → 10.065 (1.03) | 9.860 → 9.805 (1.01) |
| `page-flip` | 100,000 | 62.715 → 60.045 (1.04) | 0.269 → 0.269 (1.00) | 0.426 → 0.423 (1.01) |
| `page-filter` | 100,000 | 65.140 → 64.240 (1.01) | 9.215 → 9.175 (1.00) | 9.180 → 9.020 (1.02) |
| `page-open` | 1,000 | 1.469 → 1.471 (1.00) | 0.262 → 0.278 (0.94) | |
| `core-flat` | 1,000 | 0.106 → 0.079 (1.34) | 0.020 → 0.014 (1.47) | |
| `filter-equals` | 1,000 | 0.078 → 0.074 (1.06) | 0.031 → 0.020 (1.52) | |
| `filter-custom` | 1,000 | 0.136 → 0.112 (1.21) | 0.228 → 0.131 (1.74) | |
| `sort-custom` | 1,000 | 0.524 → 0.499 (1.05) | 0.880 → 0.691 (1.27) | |
| `many-tables` | 100 | 6.905 → 6.067 (1.14) | 4.123 → 3.120 (1.32) | |
| `read-values` | 200,000 | 22.340 → 28.905 (0.77) | 33.775 → 33.965 (0.99) | |
| `filter-global` | 200,000 | 43.480 → 43.235 (1.01) | 38.928 → 35.088 (1.11) | |
| `sort-custom` | 100,000 | 78.065 → 78.420 (1.00) | 100.425 → 103.180 (0.97) | |
| `filter-custom` | 100,000 | 10.230 → 11.168 (0.92) | 12.905 → 11.900 (1.08) | |
| `filter-includesString` | 100,000 | 8.065 → 6.860 (1.18) | 6.640 → 6.003 (1.11) | |
| `filter-includesStringSensitive` | 100,000 | 6.328 → 5.938 (1.07) | 7.325 → 6.170 (1.19) | |

It explains only a part of the losses. With a table kept alive we still take 1.32 times as long as TanStack in `sort-custom` at 100,000 rows and 1.18 times in `read-values`. In `filter-custom` it is 1.07 times at 100,000 rows and 1.17 times at 1,000.

## The speed gate

Step 1 may be at most 20% slower than the spike on its five page tasks at 100,000 rows. The numbers are our time divided by the spike's, each the median of five pages. These are all the runs there were.

| Run | Started (UTC) | Our table | Load | `page-open` | `page-sort-number` | `page-sort-text` | `page-flip` | `page-filter` | |
|---|---|---|---|---|---|---|---|---|---|
| 1 | 18:10 | `699ff80` | 3.74 to 5.25 | 1.145 | 0.674 | 1.083 | 0.674 | 1.079 | passed |
| 2 | 18:23 | `699ff80` | 2.76 to 4.35 | **1.242** | 0.705 | 1.192 | 0.645 | 1.138 | **failed** |
| 3 | 18:31 | `96f6fdd` | 2.17 to 3.25 | 1.092 | 0.701 | 1.055 | 0.628 | 1.010 | passed |
| 4 | 18:36 | `96f6fdd` | 2.10 to 2.94 | 1.064 | 0.741 | 1.054 | 0.638 | 0.997 | passed |
| 5 | 18:48 | `96f6fdd` | 2.64 to 3.07 | 1.104 | 0.714 | 1.033 | 0.639 | 0.961 | passed |

Run 2 failed, so copying text into the engine was made faster (commit `96f6fdd`). The limit and the spike were not touched. The results in the other sections are from after that change.

## Not measured

- Firefox, Safari, and any other machine. The machine's other apps were not closed.
- Memory.
- Download size, side by side. Ours is 37,375 bytes minified and compressed with Brotli, with everything in it. The design document gives 13.4 KB for TanStack's sorting, filtering and paging, so a simple table downloads more with ours.
- Drawing the page. These times end when the values have been read.
- TanStack's other 29 scenarios, which need grouping, totals, facets, nested rows, selection or column features. They come with steps 2 and 3.
