# Benchmarks

Measures our table (`../table`) against TanStack Table 9.3.8 with TanStack's own benchmark harness. **The results are in [`out/step-1/README.md`](out/step-1/README.md)**, with the commands that produced them.

This folder is a copy of `benchmarks/` from [TanStack Table](https://github.com/TanStack/table) at commit `fd32d8eaf8140fc2c1eba45fa923d50c171a0cf4`, under its MIT license ([`LICENSE`](LICENSE)). It uses npm here: `npm ci && npx playwright install chromium`. Added or changed by us:

| File | What it is |
|---|---|
| `src/drivers/hemotable.ts` | Our table behind the interface of TanStack's drivers |
| `src/step1.ts` | The 42 scenarios that step 1 covers |
| `src/scenarios/pages.ts`, added to `src/scenarios/index.ts` | Page tasks: open, sort, flip and filter a table that shows 50 rows |
| `src/run-hemotable.ts` | Runs scenarios for both, twice, and compares the output. The one that goes second goes first the second time |
| `src/variants.ts` | The scenarios made harder for us: with the lists or the rows read that we make late, and without the work we save |
| `src/gate.ts` | Fails if we take more than 1.2 times as long as the prototype in `../spike` |
| `src/cold-start.ts` | The first table of a new page, with the engine's start, twice |
| `src/kept-table.ts` | What the harness's forced garbage collections cost each side |
| `src/size.ts` | The download size of both, measured as in `src/bundle-size.ts`. Fails if ours is over 40 KB (40,000 bytes) |
| `src/summary.ts` | Decides who is faster, and puts results in tables |
| `src/readme.ts` | Writes the results page from the measured files |
| `src/measure.ts` | `npm run measure`: takes every measurement in order, then writes the page. It stops at the first step that fails |
| `src/browser.ts` | What the runners share |
| `test/hemotable.test.ts` | Checks that our output equals TanStack's in all 42 scenarios |
| `test/variants.test.ts` | Checks that the harder variants return the same, read what they should, and leave out no scenario that starts from saved work. Also that the page names every scenario in which we do not make all rows |
| `test/readme.test.ts` | Checks that the results page fits its files, stays true when their numbers change, and is not written from half of them |
| `test/measure.test.ts` | Checks with stubs that the measuring scripts stop when something breaks |
| `package.json`, `package-lock.json` | TanStack Table 9.3.8 in place of 9.3.7, npm's lockfile, and the script `measure` |

TanStack's own text follows. Its commands compare TanStack's versions with each other.

---

## Table benchmarks

Compares speed, memory and bundle size of three `@tanstack/table-core` versions: the last v8 release, the first v9 release, and the newest v9. Each run writes one report. Benchmarks run by hand on your machine, never in CI.

### Run

```sh
cd benchmarks
pnpm install
pnpm exec playwright install chromium
pnpm bench
```

Close other apps first and leave the machine alone while it runs. The report fills in as scenarios finish, so you can open it early and reload.

| Command                            | What it does                                                       |
| ---------------------------------- | ------------------------------------------------------------------ |
| `pnpm bench`                       | Measures the installed latest release. Writes `reports/<version>/` |
| `pnpm bench --local`               | Measures this checkout in place of the latest release              |
| `pnpm bench --only sort,core-flat` | Runs some groups or scenario ids                                   |
| `pnpm bench --quick`               | Skips sizes above 10,000                                           |
| `pnpm report <folder>`             | Rebuilds a report from its saved results after a template change   |
| `pnpm update-latest`               | Installs the newest release                                        |
| `pnpm test`                        | Checks that every version returns the same output                  |

`--local`, `--only` and `--quick` write to `reports/local/`, which git ignores. `--local` builds `table-core` first.

### How it measures

- **Browser.** Each case runs in a new Chromium page that holds one version.
- **Speed.** The median of at least 5 samples after a warm-up. Every sample uses a fresh table, and earlier stages, such as creating rows before a sort, are not timed.
- **Memory.** Heap that remains after garbage collection, without the data passed to the table.
- **Bundle size.** Minified and Brotli-compressed, with dependencies included.
- **Noise.** Each scenario measures the newest version a second time at its largest size. The report shows how far apart the two readings are.
- **Output.** Each run compares a hash of the output between versions, and the report names any scenario and size that differs. Averages leave out a scenario whose output differs at its largest size.

A version that crashes or takes longer than two minutes shows "no result" at that size, is not tried at larger ones, and is listed at the top of the report.

### Add a scenario

Add an entry to a file in `src/scenarios/`. `prepare` is not timed and `run` is. Return the output from `run` so versions can be compared. The two drivers in `src/drivers/` hide most API differences, and `major` is there for the rest. Then run `pnpm test`.

This folder has its own `pnpm-workspace.yaml` because the root workspace replaces every `@tanstack/table-core` with local source.
