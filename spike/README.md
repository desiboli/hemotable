# Spike: is Blood fast enough to be worth it?

Throwaway code that answers one question before the design: how much faster than TanStack Table 9.3.8 can a Blood engine be, with the same output? It stays as evidence and is not a base for the product.

## Results

Median milliseconds on an Apple M3 Max with 36 GB, in Chromium 161.0.8219.4. Every run's output matched TanStack's. A page shows 50 rows.

| Task | Rows | TanStack | Blood inside TanStack | Blood table |
|---|---|---|---|---|
| Open, sorted by name | 1M | 1,280.86 | 198.81 | 99.42 |
| First sort, number | 1M | 611.04 | 50.25 | 33.16 |
| First sort, text | 1M | 1,569.53 | 106.35 | 113.55 |
| Flip the sort direction (saved order) | 1M | 1,046.59 | 114.61 | 4.69 |
| Type 4 letters in a filter | 1M | 796.19 | 296.82 | 83.50 |
| Open, sorted by name | 100k | 79.70 | 20.41 | 10.61 |
| First sort, number | 100k | 44.28 | 5.50 | 3.91 |
| First sort, text | 100k | 78.13 | 11.71 | 10.25 |
| Flip the sort direction (saved order) | 100k | 66.56 | 11.95 | 0.43 |
| Type 4 letters in a filter | 100k | 65.52 | 33.45 | 9.12 |

Repeat TanStack runs differed by up to 21% at 1M rows and 15% at 100k. The raw results are in `bench/out/`. `chart/chart.html` draws them.

## What is here

| Path | What it is |
|---|---|
| `engine/` | The Blood engine: sorting and text search |
| `bench/` | TanStack's own benchmark project (MIT, see `bench/LICENSE`) with our additions, listed below |
| `probes/` | Checks made for the design and the plan: keeping tables in the engine between calls (`state.mjs`), non-English text (`text/`), and a skeleton of the planned engine (`engine/`, results in `engine/results.txt`) |
| `chart/` | The results chart. `node spike/chart/chart.mjs` redraws it |

Added to TanStack's benchmark project:

- `src/blood/`: the engine's JavaScript side, `oracle.ts` (random tables compared with TanStack) and `unicode.ts` (the same for non-English text)
- `src/drivers/blood-in-tanstack.ts` and `blood-table.ts`: the two designs that were compared
- `src/scenarios/pages.ts`: the five tasks in the table above
- `test/behaviour/`: 21 tests of what a user sees, proven against TanStack 9.3.8. The real table must pass the same files
- `src/run-blood.ts`, `baseline.ts`, `costs.ts`, `rows.ts`: the runners
- `package.json` points `table-v9-latest` at 9.3.8 in place of 9.3.7, and `package-lock.json` replaces the pnpm lockfile

## Run it

```sh
sh spike/build.sh                               # check, test and build the engine and the probes
cd spike/bench
npm ci && npx playwright install chromium       # first time only
node src/blood/oracle.ts                        # 520 comparisons with TanStack
node src/blood/unicode.ts                       # 400 more, with non-English text
node --test 'test/behaviour/*.test.ts'          # the 21 behaviour tests
node src/run-blood.ts page-open,page-filter 100000 out/mine.json
node src/baseline.ts out/baseline.json          # TanStack alone on all 71 of its scenarios
node src/costs.ts out/costs.json                # what the design's building blocks cost
node src/rows.ts                                # what handing out every row costs
```

Close other apps before timing anything.

## What it does not do

Null, undefined or mixed columns, custom functions, grouping, totals, facets, search across columns, nested rows, selection and every column feature. The benchmarked engine sorts and searches ASCII text only. `probes/text` and `bench/src/blood/unicode.ts` hold the two small changes that make other text sort correctly.
